import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import type { FastifyInstance } from 'fastify'
import pg from 'pg'
import { buildApp } from '../src/app'
import { migrate } from '../src/migrate'
import { createTokenVerifier } from '../src/auth/token-verifier'
import { validPlanData, validProfile } from './fixtures'
import { AUDIENCE, ISSUER, startMockIdp, type MockIdp } from './mock-idp'

const migrationsDir = fileURLToPath(new URL('../migrations', import.meta.url))
const databaseUrl = process.env['DATABASE_URL']
if (!databaseUrl) throw new Error('DATABASE_URL must point at a disposable PostgreSQL database')
const pool = new pg.Pool({ connectionString: databaseUrl })

let idp: MockIdp
let app: FastifyInstance
const tokens: Record<string, string> = {}
let orgWs = ''
let personalWs = ''

const call = (who: string | null, method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: unknown) =>
  app.inject({
    method,
    url,
    headers: who ? { authorization: `Bearer ${tokens[who]}` } : {},
    ...(payload === undefined ? {} : { payload: payload as object }),
  })

const profile = (id: string, over: Record<string, unknown> = {}) => ({ ...validProfile(), id, ...over })
const push = (who: string, ws: string, changes: unknown[]) => call(who, 'POST', `/workspaces/${ws}/sync`, { changes })
const pull = async (who: string, ws: string, since = 0) => (await call(who, 'GET', `/workspaces/${ws}/sync?since=${since}`)).json()

beforeAll(async () => {
  await pool.query('DROP SCHEMA public CASCADE')
  await pool.query('CREATE SCHEMA public')
  await migrate(pool, migrationsDir)
  idp = await startMockIdp()
  app = await buildApp({
    pool,
    logLevel: process.env['TEST_LOG'] ?? 'silent',
    rateLimitMax: 10_000,
    verifier: createTokenVerifier({ issuer: ISSUER, audience: AUDIENCE, jwksUri: `${idp.url}/jwks` }),
  })
  for (const who of ['admin', 'fleet', 'member', 'outsider']) {
    tokens[who] = await idp.sign({ email: `${who}@example.test` }, { sub: who })
    await call(who, 'GET', '/me')
  }
  personalWs = (await call('admin', 'GET', '/me')).json().workspace.id
  orgWs = (await call('admin', 'POST', '/organizations', { name: 'Syn Flying Club' })).json().workspace.id
  for (const [who, role] of [['fleet', 'fleet_admin'], ['member', 'member']] as const) {
    expect((await call('admin', 'POST', `/workspaces/${orgWs}/members`, { email: `${who}@example.test`, role })).statusCode).toBe(201)
  }
})
afterAll(async () => {
  await idp.close()
  await pool.end()
})

describe('versions and the change cursor', () => {
  it('creates at version 1, bumps on every update and serves changes after the cursor', async () => {
    const id = randomUUID()
    const created = (await push('admin', personalWs, [{ id, baseVersion: 0, profile: profile(id) }])).json()
    expect(created.results).toEqual([{ id, status: 'applied', version: 1 }])
    const first = await pull('admin', personalWs)
    expect(first.records.find((r: { id: string }) => r.id === id)).toMatchObject({ version: 1, deleted: false })
    const updated = (await push('admin', personalWs, [{ id, baseVersion: 1, profile: profile(id, { model: 'Rev B' }) }])).json()
    expect(updated.results[0]).toMatchObject({ status: 'applied', version: 2 })
    const delta = await pull('admin', personalWs, first.cursor)
    expect(delta.records).toHaveLength(1)
    expect(delta.records[0]).toMatchObject({ id, version: 2, profile: { model: 'Rev B', ownerId: personalWs } })
    expect((await pull('admin', personalWs, delta.cursor)).records).toEqual([])
  })

  it('pages large change sets', async () => {
    const ws = (await call('outsider', 'GET', '/me')).json().workspace.id
    for (let batch = 0; batch < 11; batch++) {
      const changes = Array.from({ length: 50 }, () => {
        const id = randomUUID()
        return { id, baseVersion: 0, profile: profile(id) }
      })
      expect((await push('outsider', ws, changes)).statusCode).toBe(200)
    }
    const first = await pull('outsider', ws)
    expect(first.records).toHaveLength(500)
    expect(first.hasMore).toBe(true)
    const rest = await pull('outsider', ws, first.cursor)
    expect(rest.records).toHaveLength(50)
    expect(rest.hasMore).toBe(false)
  })

  it('refuses more than 50 changes in one push and malformed requests', async () => {
    const many = Array.from({ length: 51 }, () => ({ id: randomUUID(), baseVersion: 0, deleted: true }))
    expect((await push('admin', personalWs, many)).statusCode).toBe(400)
    expect((await call('admin', 'GET', `/workspaces/${personalWs}/sync?since=-1`)).statusCode).toBe(400)
    expect((await call('admin', 'POST', `/workspaces/${personalWs}/sync`, { changes: [{ id: 'x', baseVersion: 0 }] })).statusCode).toBe(400)
  })
})

describe('version mismatch', () => {
  it('personal: answers with the stored record and leaves it unchanged', async () => {
    const id = randomUUID()
    await push('admin', personalWs, [{ id, baseVersion: 0, profile: profile(id) }])
    await push('admin', personalWs, [{ id, baseVersion: 1, profile: profile(id, { model: 'Device A' }) }])
    const res = (await push('admin', personalWs, [{ id, baseVersion: 1, profile: profile(id, { model: 'Device B' }) }])).json()
    expect(res.results[0]).toMatchObject({ status: 'conflict', rule: 'version-mismatch', version: 2, deleted: false, profile: { model: 'Device A' } })
    expect((await call('admin', 'GET', `/workspaces/${personalWs}/aircraft/${id}`)).json().model).toBe('Device A')
  })

  it('organization: the stored record wins and the overruled change is audited', async () => {
    const id = randomUUID()
    await push('fleet', orgWs, [{ id, baseVersion: 0, profile: profile(id) }])
    await push('admin', orgWs, [{ id, baseVersion: 1, profile: profile(id, { model: 'Admin edit' }) }])
    const res = (await push('fleet', orgWs, [{ id, baseVersion: 1, profile: profile(id, { model: 'Stale edit' }) }])).json()
    expect(res.results[0]).toMatchObject({ status: 'conflict', rule: 'organization-wins', version: 2, profile: { model: 'Admin edit' } })
    expect((await call('member', 'GET', `/workspaces/${orgWs}/aircraft/${id}`)).json().model).toBe('Admin edit')
    const audit = await pool.query('SELECT outcome, rule, base_version, server_version FROM sync_audit WHERE record_id = $1', [id])
    expect(audit.rows).toEqual([{ outcome: 'conflict', rule: 'organization-wins', base_version: 1, server_version: 2 }])
  })

  it('rejects creating an id that already exists as a conflict, not an overwrite', async () => {
    const id = randomUUID()
    await push('fleet', orgWs, [{ id, baseVersion: 0, profile: profile(id, { model: 'First' }) }])
    const again = (await push('fleet', orgWs, [{ id, baseVersion: 0, profile: profile(id, { model: 'Second' }) }])).json()
    expect(again.results[0]).toMatchObject({ status: 'conflict', profile: { model: 'First' } })
  })

  it('the same id may live in two workspaces', async () => {
    const id = randomUUID()
    expect((await push('admin', personalWs, [{ id, baseVersion: 0, profile: profile(id) }])).json().results[0].status).toBe('applied')
    expect((await push('fleet', orgWs, [{ id, baseVersion: 0, profile: profile(id) }])).json().results[0].status).toBe('applied')
  })
})

describe('schema revalidation on ingest', () => {
  it('rejects a corrupted profile, keeps the stored one and still applies the valid siblings', async () => {
    const good = randomUUID()
    const bad = randomUUID()
    const keep = randomUUID()
    await push('admin', personalWs, [{ id: keep, baseVersion: 0, profile: profile(keep, { model: 'Stored' }) }])
    const res = (
      await push('admin', personalWs, [
        { id: keep, baseVersion: 1, profile: { ...profile(keep), loadPoints: 'corrupt' } },
        { id: bad, baseVersion: 0, profile: { ...profile(bad), registration: '' } },
        { id: good, baseVersion: 0, profile: profile(good) },
      ])
    ).json()
    expect(res.results.map((r: { status: string }) => r.status)).toEqual(['rejected', 'rejected', 'applied'])
    expect(res.results[0]).toMatchObject({ reason: 'invalid_profile' })
    expect((await call('admin', 'GET', `/workspaces/${personalWs}/aircraft/${keep}`)).json().model).toBe('Stored')
    expect((await call('admin', 'GET', `/workspaces/${personalWs}/aircraft/${bad}`)).statusCode).toBe(404)
    const rejected = await pool.query("SELECT rule FROM sync_audit WHERE record_id = $1 AND outcome = 'rejected'", [keep])
    expect(rejected.rows).toEqual([{ rule: 'invalid_profile' }])
  })

  it('rejects a profile whose id differs from the change id and a delete of a record never created', async () => {
    const id = randomUUID()
    const res = (
      await push('admin', personalWs, [
        { id, baseVersion: 0, profile: profile(randomUUID()) },
        { id: randomUUID(), baseVersion: 0, deleted: true },
        { id: randomUUID(), baseVersion: 3, deleted: true },
      ])
    ).json()
    expect(res.results.map((r: { reason: string }) => r.reason)).toEqual(['invalid_profile', 'invalid_change', 'unknown_record'])
  })

  it('never stores passenger names or costs in an organization, and keeps them for the personal owner', async () => {
    const extras = { costPerHour: 150, fuelCostIncluded: true, passengerProfiles: [{ name: 'Syn Passenger', standardWeight: 70, unit: 'kg' }] }
    const orgId = randomUUID()
    await push('fleet', orgWs, [{ id: orgId, baseVersion: 0, profile: profile(orgId, extras) }])
    const stored = (await call('member', 'GET', `/workspaces/${orgWs}/aircraft/${orgId}`)).json()
    expect(stored).not.toHaveProperty('costPerHour')
    expect(stored.passengerProfiles).toEqual([])
    const ownId = randomUUID()
    const res = (await push('admin', personalWs, [{ id: ownId, baseVersion: 0, profile: profile(ownId, extras) }])).json()
    expect(res.results[0].status).toBe('applied')
    expect((await call('admin', 'GET', `/workspaces/${personalWs}/aircraft/${ownId}`)).json().costPerHour).toBe(150)
  })
})

describe('deletion propagation', () => {
  it('serves a tombstone to a device that was offline, then hides the record from the REST listing', async () => {
    const id = randomUUID()
    await push('admin', personalWs, [{ id, baseVersion: 0, profile: profile(id) }])
    const before = await pull('admin', personalWs)
    const del = (await push('admin', personalWs, [{ id, baseVersion: 1, deleted: true }])).json()
    expect(del.results[0]).toMatchObject({ status: 'applied', version: 2 })
    const delta = await pull('admin', personalWs, before.cursor)
    expect(delta.records).toEqual([{ id, version: 2, deleted: true, profile: null }])
    const list = (await call('admin', 'GET', `/workspaces/${personalWs}/aircraft`)).json() as { id: string }[]
    expect(list.map((p) => p.id)).not.toContain(id)
    expect((await call('admin', 'GET', `/workspaces/${personalWs}/aircraft/${id}`)).statusCode).toBe(404)
    expect((await call('admin', 'DELETE', `/workspaces/${personalWs}/aircraft/${id}`)).statusCode).toBe(404)
  })

  it('organization: members receive the tombstone; a stale delete conflicts; plans block deletion', async () => {
    const id = randomUUID()
    await push('fleet', orgWs, [{ id, baseVersion: 0, profile: profile(id) }])
    const plan = await call('member', 'POST', `/workspaces/${orgWs}/flight-plans`, { aircraftId: id, name: 'Keep', data: validPlanData() })
    const blocked = (await push('fleet', orgWs, [{ id, baseVersion: 1, deleted: true }])).json()
    expect(blocked.results[0]).toMatchObject({ status: 'rejected', reason: 'aircraft_in_use' })
    await call('member', 'DELETE', `/workspaces/${orgWs}/flight-plans/${plan.json().id}`)
    const stale = (await push('fleet', orgWs, [{ id, baseVersion: 7, deleted: true }])).json()
    expect(stale.results[0]).toMatchObject({ status: 'conflict', rule: 'organization-wins', version: 1, deleted: false })
    await push('fleet', orgWs, [{ id, baseVersion: 1, deleted: true }])
    const seen = (await pull('member', orgWs)).records.find((r: { id: string }) => r.id === id)
    expect(seen).toMatchObject({ deleted: true, profile: null })
    const afterDelete = await call('member', 'POST', `/workspaces/${orgWs}/flight-plans`, { aircraftId: id, name: 'x', data: validPlanData() })
    expect(afterDelete.statusCode).toBe(422)
  })

  it('lets a record be recreated over its tombstone from the tombstone version', async () => {
    const id = randomUUID()
    await push('admin', personalWs, [{ id, baseVersion: 0, profile: profile(id) }])
    await push('admin', personalWs, [{ id, baseVersion: 1, deleted: true }])
    const revive = (await push('admin', personalWs, [{ id, baseVersion: 2, profile: profile(id, { model: 'Back' }) }])).json()
    expect(revive.results[0]).toMatchObject({ status: 'applied', version: 3 })
    expect((await call('admin', 'GET', `/workspaces/${personalWs}/aircraft/${id}`)).json().model).toBe('Back')
  })
})

describe('offline edits merge on reconnect', () => {
  it('applies a queue of edits made while offline in order, each on the version the previous one produced', async () => {
    const id = randomUUID()
    await push('admin', personalWs, [{ id, baseVersion: 0, profile: profile(id) }])
    const a = (await push('admin', personalWs, [{ id, baseVersion: 1, profile: profile(id, { model: 'Offline 1' }) }])).json().results[0]
    const b = (await push('admin', personalWs, [{ id, baseVersion: a.version, profile: profile(id, { model: 'Offline 2' }) }])).json().results[0]
    expect(b).toMatchObject({ status: 'applied', version: 3 })
    expect((await pull('admin', personalWs)).records.find((r: { id: string }) => r.id === id).profile.model).toBe('Offline 2')
  })
})

describe('access', () => {
  it('lets members pull but not push, and keeps outsiders out', async () => {
    const id = randomUUID()
    expect((await call('member', 'GET', `/workspaces/${orgWs}/sync`)).statusCode).toBe(200)
    expect((await push('member', orgWs, [{ id, baseVersion: 0, profile: profile(id) }])).statusCode).toBe(403)
    expect((await call('outsider', 'GET', `/workspaces/${orgWs}/sync`)).statusCode).toBe(404)
    expect((await push('outsider', orgWs, [])).statusCode).toBe(404)
    expect((await call('outsider', 'GET', `/workspaces/${personalWs}/sync`)).statusCode).toBe(404)
    expect((await call(null, 'GET', `/workspaces/${orgWs}/sync`)).statusCode).toBe(401)
  })
})
