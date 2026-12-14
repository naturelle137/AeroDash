import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { AircraftProfileSchema } from '@aerodash/schema'
import { buildApp } from '../src/app'
import { migrate } from '../src/migrate'
import { validProfile } from './fixtures'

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
    expect(first).toEqual(['0001_instance_meta.sql'])
    expect(await migrate(pool, migrationsDir)).toEqual([])

    const meta = await pool.query("SELECT value FROM instance_meta WHERE key = 'schema_baseline'")
    expect(meta.rows).toEqual([{ value: '1' }])
    const log = await pool.query('SELECT name FROM schema_migrations')
    expect(log.rows).toEqual([{ name: '0001_instance_meta.sql' }])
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
