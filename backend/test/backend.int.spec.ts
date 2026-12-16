import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { AircraftProfileSchema } from '@aerodash/schema'
import { buildApp } from '../src/app'
import { migrate } from '../src/migrate'
import { createTokenVerifier } from '../src/auth/token-verifier'
import { validProfile } from './fixtures'
import { AUDIENCE, ISSUER, startMockIdp } from './mock-idp'

const migrationsDir = fileURLToPath(new URL('../migrations', import.meta.url))
const databaseUrl = process.env['DATABASE_URL']
if (!databaseUrl) throw new Error('DATABASE_URL must point at a disposable PostgreSQL database')

const pool = new pg.Pool({ connectionString: databaseUrl })

beforeAll(async () => {
  await pool.query('DROP SCHEMA public CASCADE')
  await pool.query('CREATE SCHEMA public')
})
afterAll(() => pool.end())

describe('migrations', () => {
  it('applies pending migrations once and records them', async () => {
    const first = await migrate(pool, migrationsDir)
    expect(first).toEqual([
      '0001_instance_meta.sql',
      '0002_users_workspaces.sql',
      '0003_organizations.sql',
      '0004_share_codes.sql',
      '0005_sync.sql',
      '0006_signing_keys.sql',
    ])
    expect(await migrate(pool, migrationsDir)).toEqual([])

    const meta = await pool.query("SELECT value FROM instance_meta WHERE key = 'schema_baseline'")
    expect(meta.rows).toEqual([{ value: '1' }])
    const log = await pool.query('SELECT name FROM schema_migrations')
    expect(log.rows.map((r) => r.name).sort()).toEqual([
      '0001_instance_meta.sql',
      '0002_users_workspaces.sql',
      '0003_organizations.sql',
      '0004_share_codes.sql',
      '0005_sync.sql',
      '0006_signing_keys.sql',
    ])
  })
})

describe('http against PostgreSQL', () => {
  it('GET /health is ok with a live database', async () => {
    const app = await buildApp({ pool, logLevel: 'silent' })
    const res = await app.inject('/health')
    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({ status: 'ok' })
  })

  it('GET /health is 503 when the database is unreachable', async () => {
    const dead = new pg.Pool({ connectionString: 'postgres://nobody@127.0.0.1:1/none' })
    const app = await buildApp({ pool: dead, logLevel: 'silent' })
    const res = await app.inject('/health')
    expect(res.statusCode).toBe(503)
    await dead.end()
  })
})

describe('shared aircraft schema in the backend', () => {
  it('accepts the synthetic valid profile', () => {
    expect(AircraftProfileSchema.safeParse(validProfile()).success).toBe(true)
  })

  it('rejects an invalid profile (non-finite mass, empty registration)', () => {
    const bad = validProfile()
    bad['registration'] = ''
    ;(bad['certificationCategories'] as { mtom: number }[])[0]!.mtom = Infinity
    const result = AircraftProfileSchema.safeParse(bad)
    expect(result.success).toBe(false)
  })
})

describe('sign-in against PostgreSQL and a mock OIDC provider', () => {
  it('creates one user and one personal workspace per identity, even for concurrent first requests', async () => {
    const idp = await startMockIdp()
    const verifier = createTokenVerifier({
      issuer: ISSUER,
      audience: AUDIENCE,
      jwksUri: `${idp.url}/jwks`,
    })
    const app = await buildApp({ pool, logLevel: 'silent', verifier })
    const headers = { authorization: `Bearer ${await idp.sign({ email: 'syn@example.test' })}` }

    const results = await Promise.all([1, 2, 3, 4].map(() => app.inject({ url: '/me', headers })))
    expect(results.map((r) => r.statusCode)).toEqual([200, 200, 200, 200])
    expect(new Set(results.map((r) => r.json().workspace.id)).size).toBe(1)

    const counts = await pool.query(
      `SELECT (SELECT count(*) FROM users)::int AS users, (SELECT count(*) FROM workspaces WHERE kind = 'personal')::int AS ws`,
    )
    expect(counts.rows).toEqual([{ users: 1, ws: 1 }])

    for (const token of [
      await idp.sign({}, { exp: Math.floor(Date.now() / 1000) - 60 }),
      await idp.sign({}, { aud: 'other' }),
      await idp.sign({}, { iss: 'https://evil.example.test' }),
    ]) {
      expect(
        (await app.inject({ url: '/me', headers: { authorization: `Bearer ${token}` } }))
          .statusCode,
      ).toBe(401)
    }
    expect((await app.inject('/me')).statusCode).toBe(401)
    expect((await pool.query('SELECT count(*)::int AS n FROM users')).rows).toEqual([{ n: 1 }])
    await idp.close()
  })
})
