import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { fileURLToPath } from 'node:url'
import type { FastifyInstance } from 'fastify'
import pg from 'pg'
import { buildApp } from '../src/app'
import { migrate } from '../src/migrate'
import { createTokenVerifier, type TokenVerifier } from '../src/auth/token-verifier'
import { MAX_ACTIVE_SHARES, purgeShares } from '../src/share/routes'
import { validProfile } from './fixtures'
import { AUDIENCE, ISSUER, startMockIdp, type MockIdp } from './mock-idp'

const migrationsDir = fileURLToPath(new URL('../migrations', import.meta.url))
const databaseUrl = process.env['DATABASE_URL']
if (!databaseUrl) throw new Error('DATABASE_URL must point at a disposable PostgreSQL database')
const pool = new pg.Pool({ connectionString: databaseUrl })

let idp: MockIdp
let verifier: TokenVerifier
let app: FastifyInstance
const tokens: Record<string, string> = {}

const call = (who: string | null, method: 'GET' | 'POST' | 'DELETE', url: string, payload?: unknown, server = app) =>
  server.inject({
    method,
    url,
    headers: who ? { authorization: `Bearer ${tokens[who]}` } : {},
    ...(payload === undefined ? {} : { payload: payload as object }),
  })

/** Synthetic data throughout; the sensitive fields below must never reach a share snapshot. */
const sensitiveProfile = () => ({
  ...validProfile(),
  status: 'verified',
  ownerId: 'owner-secret',
  passengerProfiles: [{ name: 'Jane Passenger', standardWeight: 80, unit: 'kg' }],
  costPerHour: 123.45,
  fuelCostIncluded: true,
  verification: { verifiedOn: '2025-02-01', verifiedBy: 'JS', pohRevision: 'Rev 7', sourceWeighingDate: '2025-01-15' },
})

const publish = async (who = 'pilot', extra: Record<string, unknown> = {}) => {
  const res = await call(who, 'POST', '/share-codes', { profile: sensitiveProfile(), ...extra })
  expect(res.statusCode).toBe(201)
  return res.json() as { id: string; code: string; expiresAt: string; profile: Record<string, unknown> }
}

beforeAll(async () => {
  await pool.query('DROP SCHEMA public CASCADE')
  await pool.query('CREATE SCHEMA public')
  await migrate(pool, migrationsDir)
  idp = await startMockIdp()
  verifier = createTokenVerifier({ issuer: ISSUER, audience: AUDIENCE, jwksUri: `${idp.url}/jwks` })
  app = await buildApp({ pool, logLevel: process.env['TEST_LOG'] ?? 'silent', rateLimitMax: 10_000, redeemRateLimitMax: 10_000, verifier })
  for (const who of ['pilot', 'other', 'busy']) tokens[who] = await idp.sign({ email: `${who}@example.test` }, { sub: who })
})
afterAll(async () => {
  await idp.close()
  await pool.end()
})

describe('publishing', () => {
  it('stores only the minimised payload and the hash of a 130-bit code', async () => {
    const out = await publish()
    expect(out.code).toMatch(/^[0-9A-HJKMNP-TV-Z]{5}(-[0-9A-HJKMNP-TV-Z]{5}){4}-[0-9A-HJKMNP-TV-Z]$/)
    const { rows } = await pool.query('SELECT token_hash, snapshot, label FROM share_snapshots WHERE id = $1', [out.id])
    const stored = JSON.stringify(rows[0].snapshot)
    for (const secret of ['Jane Passenger', '123.45', 'owner-secret', 'Rev 7', '"JS"', 'verifiedBy']) expect(stored).not.toContain(secret)
    expect(rows[0].snapshot).toMatchObject({ status: 'draft', ownerId: null, shareCode: null, passengerProfiles: [], registration: 'D-EBPF' })
    expect(rows[0].snapshot.verification).toBeUndefined()
    expect(out.profile).toEqual(rows[0].snapshot)
    expect(rows[0].token_hash).toHaveLength(32)
    expect(JSON.stringify(rows[0])).not.toContain(out.code.replaceAll('-', ''))
  })

  it('gives every code its own snapshot and never repeats a code', async () => {
    const codes = []
    for (let i = 0; i < 5; i++) codes.push(await publish())
    expect(new Set(codes.map((c) => c.code)).size).toBe(5)
  })

  it('defaults the lifetime to 7 days and caps it at 30', async () => {
    const days = (iso: string) => Math.round((Date.parse(iso) - Date.now()) / 86_400_000)
    expect(days((await publish()).expiresAt)).toBe(7)
    expect(days((await publish('pilot', { ttlDays: 30 })).expiresAt)).toBe(30)
    for (const ttlDays of [0, 31, 1.5, '7', null]) {
      expect((await call('pilot', 'POST', '/share-codes', { profile: sensitiveProfile(), ttlDays })).statusCode).toBe(400)
    }
  })

  it('rejects a payload that fails the canonical schema, and requires sign-in', async () => {
    const bad = { ...sensitiveProfile(), certificationCategories: [] }
    const before = (await pool.query('SELECT count(*)::int AS n FROM share_snapshots')).rows[0].n
    const res = await call('pilot', 'POST', '/share-codes', { profile: bad })
    expect([res.statusCode, res.json()]).toEqual([422, { error: 'invalid_profile' }])
    expect((await call('pilot', 'POST', '/share-codes', { profile: 'x' })).statusCode).toBe(422)
    expect((await call(null, 'POST', '/share-codes', { profile: sensitiveProfile() })).statusCode).toBe(401)
    expect((await pool.query('SELECT count(*)::int AS n FROM share_snapshots')).rows[0].n).toBe(before)
  })

  it('limits the active codes per account', async () => {
    let last = 201
    for (let i = 0; i < MAX_ACTIVE_SHARES + 1; i++) {
      last = (await call('busy', 'POST', '/share-codes', { profile: sensitiveProfile() })).statusCode
    }
    expect(last).toBe(429)
    const active = await call('busy', 'GET', '/share-codes')
    expect(active.json()).toHaveLength(MAX_ACTIVE_SHARES)
  })
})

describe('importing', () => {
  it('returns the minimised draft to another account, however the code was typed', async () => {
    const { code } = await publish()
    for (const typed of [code, code.replaceAll('-', '').toLowerCase(), ` ${code.toLowerCase()} `]) {
      const res = await call('other', 'POST', '/share-codes/redeem', { code: typed })
      expect(res.statusCode).toBe(200)
      expect(res.json().profile).toMatchObject({ registration: 'D-EBPF', status: 'draft', ownerId: null, passengerProfiles: [] })
      expect(JSON.stringify(res.json())).not.toContain('Jane Passenger')
    }
  })

  it('rejects unknown, malformed and unauthenticated lookups', async () => {
    const unknown = await call('other', 'POST', '/share-codes/redeem', { code: '0'.repeat(26) })
    expect([unknown.statusCode, unknown.json()]).toEqual([404, { error: 'unknown_code' }])
    for (const code of ['', 'short', 'U'.repeat(26), '!'.repeat(26), 12]) {
      expect((await call('other', 'POST', '/share-codes/redeem', { code })).statusCode).toBe(400)
    }
    expect((await call(null, 'POST', '/share-codes/redeem', { code: '0'.repeat(26) })).statusCode).toBe(401)
  })

  it('rejects an expired code', async () => {
    const { id, code } = await publish()
    await pool.query("UPDATE share_snapshots SET created_at = now() - interval '8 days', expires_at = now() - interval '1 day' WHERE id = $1", [id])
    const res = await call('other', 'POST', '/share-codes/redeem', { code })
    expect([res.statusCode, res.json()]).toEqual([410, { error: 'expired' }])
  })

  it('rejects a stored payload that no longer passes the schema, and minimises one that carries private fields', async () => {
    const broken = await publish()
    await pool.query("UPDATE share_snapshots SET snapshot = snapshot - 'weighingReports' WHERE id = $1", [broken.id])
    const res = await call('other', 'POST', '/share-codes/redeem', { code: broken.code })
    expect([res.statusCode, res.json()]).toEqual([422, { error: 'invalid_payload' }])

    const leaky = await publish()
    await pool.query('UPDATE share_snapshots SET snapshot = $2 WHERE id = $1', [leaky.id, JSON.stringify(sensitiveProfile())])
    const out = await call('other', 'POST', '/share-codes/redeem', { code: leaky.code })
    expect(out.statusCode).toBe(200)
    expect(JSON.stringify(out.json())).not.toMatch(/Jane Passenger|123\.45|owner-secret|Rev 7/)
  })

  it('rate-limits lookups per client', async () => {
    const limited = await buildApp({ pool, logLevel: 'silent', rateLimitMax: 10_000, redeemRateLimitMax: 3, verifier })
    const codes: number[] = []
    for (let i = 0; i < 5; i++) codes.push((await call('other', 'POST', '/share-codes/redeem', { code: '1'.repeat(26) }, limited)).statusCode)
    expect(codes).toEqual([404, 404, 404, 429, 429])
    await limited.close()
  })
})

describe('revocation, listing and purge', () => {
  it('revokes at once, only for the publisher, and says so', async () => {
    const { id, code } = await publish()
    expect((await call('other', 'DELETE', `/share-codes/${id}`)).statusCode).toBe(404)
    expect((await call('other', 'POST', '/share-codes/redeem', { code })).statusCode).toBe(200)
    expect((await call('pilot', 'DELETE', `/share-codes/${id}`)).statusCode).toBe(204)
    expect((await call('pilot', 'DELETE', `/share-codes/${id}`)).statusCode).toBe(204)
    const res = await call('other', 'POST', '/share-codes/redeem', { code })
    expect([res.statusCode, res.json()]).toEqual([410, { error: 'revoked' }])
    expect((await call('pilot', 'DELETE', '/share-codes/not-a-uuid')).statusCode).toBe(404)
  })

  it('lists only the caller\'s codes, without the code or snapshot', async () => {
    const { id } = await publish('other')
    await call('other', 'DELETE', `/share-codes/${id}`)
    const list = (await call('other', 'GET', '/share-codes')).json() as Array<Record<string, unknown>>
    expect(list.find((e) => e['id'] === id)).toMatchObject({ status: 'revoked', label: 'D-EBPF — Klemm 107B' })
    expect(Object.keys(list[0]!).sort()).toEqual(['createdAt', 'expiresAt', 'id', 'label', 'status'])
    const mine = new Set((await pool.query('SELECT id FROM share_snapshots WHERE publisher_user_id = (SELECT id FROM users WHERE subject = $1)', ['other'])).rows.map((r) => r.id))
    expect(list.every((e) => mine.has(e['id']))).toBe(true)
  })

  it('purges lapsed snapshots after the grace period and keeps live ones', async () => {
    const live = await publish()
    const old = await publish()
    const revoked = await publish()
    await pool.query("UPDATE share_snapshots SET created_at = now() - interval '9 days', expires_at = now() - interval '2 hours' WHERE id = $1", [old.id])
    await pool.query("UPDATE share_snapshots SET revoked_at = now() - interval '2 hours' WHERE id = $1", [revoked.id])
    await purgeShares(pool)
    const ids = new Set((await pool.query('SELECT id FROM share_snapshots')).rows.map((r) => r.id))
    expect([ids.has(live.id), ids.has(old.id), ids.has(revoked.id)]).toEqual([true, false, false])
  })
})
