import { generateKeyPair } from 'jose'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildApp } from '../src/app'
import { loadConfig } from '../src/config'
import { createTokenVerifier } from '../src/auth/token-verifier'
import { ensureAccount } from '../src/auth/users'
import { AUDIENCE, ISSUER, startMockIdp, type MockIdp } from './mock-idp'

/** Pool double implementing just the account statements; mirrors the SQL semantics. */
function fakePool() {
  const users = new Map<string, { id: string; email: string | null; name: string | null }>()
  const workspaces = new Map<string, { id: string; name: string }>()
  return {
    users,
    workspaces,
    query: async (sql: string, params: unknown[] = []) => {
      if (sql.includes('INSERT INTO users')) {
        const [iss, sub, email, name] = params as [string, string, string | null, string | null]
        const key = `${iss}|${sub}`
        const prev = users.get(key)
        const row = { id: prev?.id ?? `u-${users.size + 1}`, email: email ?? prev?.email ?? null, name: name ?? prev?.name ?? null }
        users.set(key, row)
        return { rows: [{ id: row.id, email: row.email, display_name: row.name }] }
      }
      if (sql.includes('INSERT INTO workspaces')) {
        const uid = params[0] as string
        if (!workspaces.has(uid)) workspaces.set(uid, { id: `w-${uid}`, name: 'Personal workspace' })
        return { rows: [] }
      }
      return { rows: [workspaces.get(params[0] as string)] }
    },
  }
}

let idp: MockIdp
beforeAll(async () => {
  idp = await startMockIdp()
})
afterAll(() => idp.close())

const verifierFor = (over: Partial<Parameters<typeof createTokenVerifier>[0]> = {}) =>
  createTokenVerifier({ issuer: ISSUER, audience: AUDIENCE, jwksUri: `${idp.url}/jwks`, ...over })

describe('token verifier', () => {
  it('accepts a valid token and reads optional claims', async () => {
    const id = await verifierFor().verify(await idp.sign({ email: 'a@example.test', name: 'Syn Pilot' }))
    expect(id).toEqual({ issuer: ISSUER, subject: 'pilot-1', email: 'a@example.test', displayName: 'Syn Pilot' })
  })

  it('discovers the JWKS from the issuer when no URI is configured', async () => {
    const fetchImpl: typeof fetch = (input) =>
      fetch(String(input).replace(ISSUER, idp.url))
    const v = verifierFor({ jwksUri: undefined, fetchImpl })
    expect((await v.verify(await idp.sign())).subject).toBe('pilot-1')
  })

  it.each([
    ['expired', () => idp.sign({}, { exp: Math.floor(Date.now() / 1000) - 3600 })],
    ['wrong audience', () => idp.sign({}, { aud: 'someone-else' })],
    ['wrong issuer', () => idp.sign({}, { iss: 'https://evil.example.test' })],
    ['garbage', async () => 'not.a.jwt'],
    [
      'foreign signing key',
      async () => idp.sign({}, { key: (await generateKeyPair('RS256')).privateKey }),
    ],
  ])('rejects %s tokens', async (_name, make) => {
    await expect(verifierFor().verify(await make())).rejects.toThrow()
  })

  it('rejects an unsigned (alg none) token', async () => {
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
    const token = `${b64({ alg: 'none' })}.${b64({ sub: 'x', iss: ISSUER, aud: AUDIENCE, exp: 4_102_444_800 })}.`
    await expect(verifierFor().verify(token)).rejects.toThrow()
  })
})

describe('GET /me', () => {
  const setup = async () => {
    const pool = fakePool()
    const app = await buildApp({ pool: pool as never, logLevel: 'silent', verifier: verifierFor() })
    return { pool, app }
  }

  it('creates user and personal workspace on first sign-in and is stable afterwards', async () => {
    const { pool, app } = await setup()
    const headers = { authorization: `Bearer ${await idp.sign({ name: 'Syn Pilot' })}` }
    const first = await app.inject({ url: '/me', headers })
    expect(first.statusCode).toBe(200)
    expect(first.json().workspace.kind).toBe('personal')
    const second = await app.inject({ url: '/me', headers })
    expect(second.json()).toEqual(first.json())
    expect(pool.users.size).toBe(1)
    expect(pool.workspaces.size).toBe(1)
  })

  it.each([
    ['no header', {}],
    ['non-bearer scheme', { authorization: 'Basic abc' }],
    ['garbage token', { authorization: 'Bearer nope' }],
  ])('401 for %s', async (_n, headers) => {
    const { pool, app } = await setup()
    const res = await app.inject({ url: '/me', headers })
    expect(res.statusCode).toBe(401)
    expect(pool.users.size).toBe(0)
  })

  it('401 for expired, wrong-audience and wrong-issuer tokens without creating users', async () => {
    const { pool, app } = await setup()
    for (const token of [
      await idp.sign({}, { exp: Math.floor(Date.now() / 1000) - 60 }),
      await idp.sign({}, { aud: 'other' }),
      await idp.sign({}, { iss: 'https://evil.example.test' }),
    ]) {
      expect((await app.inject({ url: '/me', headers: { authorization: `Bearer ${token}` } })).statusCode).toBe(401)
    }
    expect(pool.users.size).toBe(0)
  })

  it('503 (not 401) when the key set cannot be retrieved', async () => {
    const pool = fakePool()
    const verifier = verifierFor({ jwksUri: 'http://127.0.0.1:1/jwks' })
    const app = await buildApp({ pool: pool as never, logLevel: 'silent', verifier })
    const res = await app.inject({ url: '/me', headers: { authorization: `Bearer ${await idp.sign()}` } })
    expect(res.statusCode).toBe(503)
  })

  it('has no /me route when sign-in is not configured', async () => {
    const app = await buildApp({ pool: fakePool() as never, logLevel: 'silent' })
    expect((await app.inject('/me')).statusCode).toBe(404)
  })

  it('answers CORS preflight only for configured origins', async () => {
    const app = await buildApp({ pool: fakePool() as never, logLevel: 'silent', verifier: verifierFor(), corsOrigins: ['https://app.example.test'] })
    const ok = await app.inject({ method: 'OPTIONS', url: '/me', headers: { origin: 'https://app.example.test', 'access-control-request-method': 'GET' } })
    expect(ok.headers['access-control-allow-origin']).toBe('https://app.example.test')
    const bad = await app.inject({ method: 'OPTIONS', url: '/me', headers: { origin: 'https://evil.example.test', 'access-control-request-method': 'GET' } })
    expect(bad.headers['access-control-allow-origin']).toBeUndefined()
  })
})

describe('config', () => {
  it('requires issuer and audience together', () => {
    expect(() => loadConfig({ DATABASE_URL: 'x', OIDC_ISSUER: ISSUER })).toThrow('OIDC_ISSUER')
    expect(loadConfig({ DATABASE_URL: 'x', OIDC_ISSUER: ISSUER, OIDC_AUDIENCE: 'a', CORS_ORIGINS: 'https://a.test, https://b.test' }).CORS_ORIGINS).toEqual(['https://a.test', 'https://b.test'])
  })
})

describe('ensureAccount', () => {
  it('keeps an earlier email when a later token omits it', async () => {
    const pool = fakePool()
    const base = { issuer: ISSUER, subject: 's', displayName: null }
    await ensureAccount(pool as never, { ...base, email: 'a@example.test' })
    const again = await ensureAccount(pool as never, { ...base, email: null })
    expect(again.user.email).toBe('a@example.test')
  })
})
