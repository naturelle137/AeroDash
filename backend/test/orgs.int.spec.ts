import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createHash, generateKeyPairSync } from 'node:crypto'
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
const ids: Record<string, string> = {}

const call = (who: string | null, method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, payload?: unknown) =>
  app.inject({
    method,
    url,
    headers: who ? { authorization: `Bearer ${tokens[who]}` } : {},
    ...(payload === undefined ? {} : { payload: payload as object }),
  })

const profile = (over: Record<string, unknown> = {}) => ({ ...validProfile(), ...over })

let orgWs = ''
let otherWs = ''
let aircraftId = ''
let personalWs = ''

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
  for (const who of ['admin', 'fleet', 'member', 'member2', 'outsider']) {
    tokens[who] = await idp.sign({ email: `${who}@example.test` }, { sub: who })
    const me = await call(who, 'GET', '/me')
    ids[who] = me.json().user.id
  }
  personalWs = (await call('admin', 'GET', '/me')).json().workspace.id
  orgWs = (await call('admin', 'POST', '/organizations', { name: 'Syn Flying Club' })).json().workspace.id
  otherWs = (await call('outsider', 'POST', '/organizations', { name: 'Other Club' })).json().workspace.id
  for (const [who, role] of [['fleet', 'fleet_admin'], ['member', 'member'], ['member2', 'member']] as const) {
    expect((await call('admin', 'POST', `/workspaces/${orgWs}/members`, { email: `${who}@example.test`, role })).statusCode).toBe(201)
  }
  aircraftId = (await call('fleet', 'POST', `/workspaces/${orgWs}/aircraft`, profile())).json().id
})
afterAll(async () => {
  await idp.close()
  await pool.end()
})

describe('role × operation matrix on the organization workspace', () => {
  // [role, list, create, update, delete, list members, add member, own plan create]
  const matrix = [
    ['admin', 200, 201, 200, 204, 200, 409, 201],
    ['fleet', 200, 201, 200, 204, 403, 403, 201],
    ['member', 200, 403, 403, 403, 403, 403, 201],
    ['outsider', 404, 404, 404, 404, 404, 404, 404],
  ] as const

  it.each(matrix)('%s', async (who, list, create, update, del, members, addMember, plan) => {
    const w = `/workspaces/${orgWs}`
    expect((await call(who, 'GET', `${w}/aircraft`)).statusCode).toBe(list)
    const made = await call(who, 'POST', `${w}/aircraft`, profile({ registration: `D-E${who.toUpperCase().slice(0, 3)}` }))
    expect(made.statusCode).toBe(create)
    const target = made.statusCode === 201 ? made.json().id : aircraftId
    expect((await call(who, 'PUT', `${w}/aircraft/${target}`, profile({ model: 'Updated' }))).statusCode).toBe(update)
    const removable = made.statusCode === 201 ? target : '00000000-0000-4000-8000-000000000000'
    expect((await call(who, 'DELETE', `${w}/aircraft/${removable}`)).statusCode).toBe(del)
    expect((await call(who, 'GET', `${w}/members`)).statusCode).toBe(members)
    expect((await call(who, 'POST', `${w}/members`, { email: 'member@example.test', role: 'member' })).statusCode).toBe(addMember)
    const created = await call(who, 'POST', `${w}/flight-plans`, { aircraftId, name: 'Plan', data: validPlanData() })
    expect(created.statusCode).toBe(plan)
  })

  it('lets a member read the aircraft but leaves the stored profile unchanged by a rejected write', async () => {
    const before = (await call('member', 'GET', `/workspaces/${orgWs}/aircraft/${aircraftId}`)).json()
    expect((await call('member', 'PUT', `/workspaces/${orgWs}/aircraft/${aircraftId}`, profile({ model: 'Tampered' }))).statusCode).toBe(403)
    expect((await call('member', 'GET', `/workspaces/${orgWs}/aircraft/${aircraftId}`)).json()).toEqual(before)
  })

  it('keeps operating costs off the server', async () => {
    const res = await call('fleet', 'POST', `/workspaces/${orgWs}/aircraft`, profile({ registration: 'D-ECST', costPerHour: 150, fuelCostIncluded: true }))
    expect(res.statusCode).toBe(201)
    expect(res.json()).not.toHaveProperty('costPerHour')
    expect(res.json()).not.toHaveProperty('fuelCostIncluded')
    expect(res.json().passengerProfiles).toEqual([])
  })

  it('returns an updated profile containing markup as JSON', async () => {
    const model = '<img src=x onerror=alert(1)>'
    const res = await call('fleet', 'PUT', `/workspaces/${orgWs}/aircraft/${aircraftId}`, profile({ model }))
    expect(res.statusCode).toBe(200)
    expect(res.headers['content-type']).toMatch(/^application\/json\b/)
    expect(res.json().model).toBe(model)
  })

  it('requires a valid token', async () => {
    expect((await call(null, 'GET', `/workspaces/${orgWs}/aircraft`)).statusCode).toBe(401)
    expect((await call(null, 'GET', '/workspaces')).statusCode).toBe(401)
  })

  it('rejects an invalid profile and a malformed id', async () => {
    const bad = profile({ registration: '' })
    expect((await call('fleet', 'POST', `/workspaces/${orgWs}/aircraft`, bad)).statusCode).toBe(422)
    expect((await call('fleet', 'GET', `/workspaces/${orgWs}/aircraft/not-a-uuid`)).statusCode).toBe(404)
    expect((await call('member', 'GET', '/workspaces/not-a-uuid/aircraft')).statusCode).toBe(404)
  })
})

describe('workspace isolation', () => {
  it('lists only workspaces the caller belongs to', async () => {
    const mine = (await call('member', 'GET', '/workspaces')).json() as { id: string; kind: string; role: string }[]
    expect(mine.map((w) => [w.kind, w.role]).sort()).toEqual([['organization', 'member'], ['personal', 'owner']])
    expect(mine.map((w) => w.id)).not.toContain(otherWs)
  })

  it('answers cross-workspace reads and writes with 404, indistinguishable from a missing workspace', async () => {
    const missing = '00000000-0000-4000-8000-0000000000aa'
    for (const [method, path, body] of [
      ['GET', `/aircraft`, undefined],
      ['POST', `/aircraft`, profile()],
      ['GET', `/flight-plans`, undefined],
      ['POST', `/flight-plans`, { aircraftId, name: 'x', data: validPlanData() }],
      ['GET', `/members`, undefined],
    ] as const) {
      const foreign = await call('member', method, `/workspaces/${otherWs}${path}`, body)
      const absent = await call('member', method, `/workspaces/${missing}${path}`, body)
      expect([foreign.statusCode, foreign.json()]).toEqual([404, { error: 'not_found' }])
      expect([absent.statusCode, absent.json()]).toEqual([404, { error: 'not_found' }])
    }
    // Another user's personal workspace is equally closed, even to an organization admin.
    expect((await call('outsider', 'GET', `/workspaces/${personalWs}/aircraft`)).statusCode).toBe(404)
    expect((await call('fleet', 'POST', `/workspaces/${personalWs}/aircraft`, profile())).statusCode).toBe(404)
  })

  it('does not serve an aircraft through another workspace path', async () => {
    const own = (await call('outsider', 'GET', '/me')).json().workspace.id
    expect((await call('outsider', 'GET', `/workspaces/${own}/aircraft/${aircraftId}`)).statusCode).toBe(404)
    expect((await call('outsider', 'PUT', `/workspaces/${own}/aircraft/${aircraftId}`, profile())).statusCode).toBe(404)
    expect((await call('outsider', 'DELETE', `/workspaces/${own}/aircraft/${aircraftId}`)).statusCode).toBe(404)
    expect((await call('fleet', 'GET', `/workspaces/${orgWs}/aircraft/${aircraftId}`)).statusCode).toBe(200)
  })

  it('keeps personal aircraft private to the owner, who has full access', async () => {
    const w = `/workspaces/${personalWs}`
    const made = await call('admin', 'POST', `${w}/aircraft`, profile({ registration: 'D-EPER' }))
    expect(made.statusCode).toBe(201)
    expect((await call('admin', 'PUT', `${w}/aircraft/${made.json().id}`, profile({ model: 'X' }))).statusCode).toBe(200)
    expect((await call('member', 'GET', `${w}/aircraft`)).statusCode).toBe(404)
    expect(((await call('admin', 'GET', `/workspaces/${orgWs}/aircraft`)).json() as { registration: string }[]).map((p) => p.registration)).not.toContain('D-EPER')
    expect((await call('admin', 'DELETE', `${w}/aircraft/${made.json().id}`)).statusCode).toBe(204)
  })

  it('refuses to delete an aircraft that still has flight plans and keeps every plan', async () => {
    const w = `/workspaces/${orgWs}`
    const target = (await call('admin', 'POST', `${w}/aircraft`, profile({ registration: 'D-EUSE' }))).json().id
    const plan = await call('member', 'POST', `${w}/flight-plans`, { aircraftId: target, name: 'Keep me', data: validPlanData() })
    expect(plan.statusCode).toBe(201)
    for (const who of ['admin', 'fleet']) {
      const res = await call(who, 'DELETE', `${w}/aircraft/${target}`)
      expect([res.statusCode, res.json()]).toEqual([409, { error: 'aircraft_in_use' }])
    }
    expect((await call('member', 'GET', `${w}/flight-plans/${plan.json().id}`)).statusCode).toBe(200)
    expect((await call('member', 'DELETE', `${w}/flight-plans/${plan.json().id}`)).statusCode).toBe(204)
    expect((await call('admin', 'DELETE', `${w}/aircraft/${target}`)).statusCode).toBe(204)
  })

  it('refuses a flight plan on an aircraft of another workspace', async () => {
    const foreign = (await call('outsider', 'POST', `/workspaces/${otherWs}/aircraft`, profile({ registration: 'D-EOTH' }))).json().id
    const res = await call('member', 'POST', `/workspaces/${orgWs}/flight-plans`, { aircraftId: foreign, name: 'x', data: validPlanData() })
    expect([res.statusCode, res.json()]).toEqual([422, { error: 'unknown_aircraft' }])
  })
})

describe('forged owner', () => {
  it('never grants access from an imported ownerId, and the server overwrites it', async () => {
    // A member who claims to own the profile still cannot write.
    for (const ownerId of [ids['member'], ids['admin'], orgWs, 'member@example.test']) {
      expect((await call('member', 'POST', `/workspaces/${orgWs}/aircraft`, profile({ ownerId }))).statusCode).toBe(403)
      expect((await call('member', 'PUT', `/workspaces/${orgWs}/aircraft/${aircraftId}`, profile({ ownerId }))).statusCode).toBe(403)
    }
    // An outsider importing a profile that names the organization stays outside it.
    const own = (await call('outsider', 'GET', '/me')).json().workspace.id
    const forged = await call('outsider', 'POST', `/workspaces/${own}/aircraft`, profile({ ownerId: orgWs, registration: 'D-EFRG' }))
    expect(forged.statusCode).toBe(201)
    expect(forged.json().ownerId).toBe(own)
    expect((await call('outsider', 'GET', `/workspaces/${orgWs}/aircraft`)).statusCode).toBe(404)
    // A permitted writer's forged id and owner are replaced as well.
    const stored = await call('fleet', 'POST', `/workspaces/${orgWs}/aircraft`, profile({ ownerId: ids['outsider'], id: forged.json().id, registration: 'D-ESTR' }))
    expect(stored.statusCode).toBe(201)
    expect(stored.json().ownerId).toBe(orgWs)
    expect(stored.json().id).not.toBe(forged.json().id)
  })
})

describe('members', () => {
  it('manages roles and keeps at least one admin', async () => {
    const w = `/workspaces/${orgWs}`
    expect((await call('admin', 'DELETE', `${w}/members/${ids['admin']}`)).json()).toEqual({ error: 'last_admin' })
    expect((await call('admin', 'PATCH', `${w}/members/${ids['admin']}`, { role: 'member' })).statusCode).toBe(409)
    expect((await call('admin', 'PATCH', `${w}/members/${ids['member2']}`, { role: 'admin' })).statusCode).toBe(200)
    // Two admins demote each other at once: one succeeds; the other is refused either by the role check
    // (403, the winner already demoted it) or by the database guard (409).
    const both = await Promise.all([
      call('admin', 'PATCH', `${w}/members/${ids['member2']}`, { role: 'member' }),
      call('member2', 'PATCH', `${w}/members/${ids['admin']}`, { role: 'member' }),
    ])
    const codes = both.map((r) => r.statusCode).sort()
    expect(codes[0]).toBe(200)
    expect([403, 409]).toContain(codes[1])
    const roles = (await pool.query("SELECT count(*)::int AS n FROM memberships WHERE organization_id = (SELECT organization_id FROM workspaces WHERE id = $1) AND role = 'admin'", [orgWs])).rows
    expect(roles).toEqual([{ n: 1 }])
  })

  it('rejects unknown and duplicate members, and removed members lose access', async () => {
    // member2 or admin is the sole admin now; find who.
    const adminWho = (await call('admin', 'GET', `/workspaces/${orgWs}/members`)).statusCode === 200 ? 'admin' : 'member2'
    const w = `/workspaces/${orgWs}`
    expect((await call(adminWho, 'POST', `${w}/members`, { email: 'nobody@example.test', role: 'member' })).statusCode).toBe(404)
    expect((await call(adminWho, 'POST', `${w}/members`, { email: 'MEMBER@example.test', role: 'member' })).statusCode).toBe(409)
    expect((await call(adminWho, 'POST', `${w}/members`, { email: 'member@example.test', role: 'owner' })).statusCode).toBe(400)
    expect((await call(adminWho, 'DELETE', `${w}/members/${ids['member']}`)).statusCode).toBe(204)
    expect((await call('member', 'GET', `${w}/aircraft`)).statusCode).toBe(404)
    expect((await call(adminWho, 'DELETE', `${w}/members/${ids['member']}`)).statusCode).toBe(404)
  })

  it('lets a user be erased even when they are the last admin', async () => {
    const created = (await call('outsider', 'POST', '/organizations', { name: 'Gone' })).json().workspace.id
    await pool.query('DELETE FROM users WHERE id = $1', [ids['outsider']])
    expect((await pool.query('SELECT 1 FROM memberships WHERE organization_id = (SELECT organization_id FROM workspaces WHERE id = $1)', [created])).rowCount).toBe(0)
  })
})

describe('flight plans are personal', () => {
  it('shows and edits only the caller\'s own plans', async () => {
    const w = `/workspaces/${orgWs}`
    const mine = await call('member2', 'POST', `${w}/flight-plans`, { aircraftId, name: 'Mine', data: validPlanData({ entries: { fuel: { trip: '40' }, performance: {} } }) })
    expect(mine.statusCode).toBe(201)
    const id = mine.json().id
    expect((await call('member2', 'PUT', `${w}/flight-plans/${id}`, { aircraftId, name: 'Mine v2', data: validPlanData({ entries: { fuel: { trip: '45' }, performance: {} } }) })).json().name).toBe('Mine v2')
    for (const who of ['fleet', 'admin']) {
      expect((await call(who, 'GET', `${w}/flight-plans/${id}`)).statusCode).toBe(404)
      expect((await call(who, 'PUT', `${w}/flight-plans/${id}`, { aircraftId, name: 'Hijack', data: validPlanData() })).statusCode).toBe(404)
      expect((await call(who, 'DELETE', `${w}/flight-plans/${id}`)).statusCode).toBe(404)
      expect(((await call(who, 'GET', `${w}/flight-plans`)).json() as { id: string }[]).map((p) => p.id)).not.toContain(id)
    }
    expect((await call('member2', 'GET', `${w}/flight-plans/${id}`)).json().data).toEqual(validPlanData({ entries: { fuel: { trip: '45' }, performance: {} } }))
    expect((await call('member2', 'POST', `${w}/flight-plans`, { aircraftId, name: '', data: validPlanData() })).statusCode).toBe(400)
    // The envelope is strict: no field outside the schema (passenger names, results) is stored.
    for (const data of [{ ...validPlanData(), passengers: ['Syn Pilot'] }, validPlanData({ result: { cg: 1 } }), validPlanData({ version: 2 }), {}, validPlanData({ entries: { fuel: {}, performance: {}, passengerNames: [] } })]) {
      expect((await call('member2', 'POST', `${w}/flight-plans`, { aircraftId, name: 'Bad', data })).statusCode).toBe(400)
    }
    expect((await call('member2', 'DELETE', `${w}/flight-plans/${id}`)).statusCode).toBe(204)
  })
})

describe('signing keys are the trust anchor of signed exchange files', () => {
  let sigWs = ''
  beforeAll(async () => {
    for (const who of ['sadmin', 'sfleet', 'smember', 'sstranger']) {
      tokens[who] = await idp.sign({ email: `${who}@example.test` }, { sub: who })
      ids[who] = (await call(who, 'GET', '/me')).json().user.id
    }
    sigWs = (await call('sadmin', 'POST', '/organizations', { name: 'Signing Club' })).json().workspace.id
    for (const [who, role] of [['sfleet', 'fleet_admin'], ['smember', 'member']] as const) {
      await call('sadmin', 'POST', `/workspaces/${sigWs}/members`, { email: `${who}@example.test`, role })
    }
  })

  const fresh = () => {
    const { publicKey } = generateKeyPairSync('ed25519')
    return publicKey.export({ format: 'jwk' }).x as string
  }

  it('lets fleet admins register keys, shows them to every member and refuses members and strangers', async () => {
    const w = `/workspaces/${sigWs}/signing-keys`
    const key = fresh()
    const created = await call('sfleet', 'POST', w, { publicKey: key })
    expect(created.statusCode).toBe(201)
    expect(created.json().keyId).toBe(createHash('sha256').update(Buffer.from(key, 'base64url')).digest('hex'))
    expect((await call('sfleet', 'POST', w, { publicKey: key })).statusCode).toBe(409)
    expect((await call('smember', 'POST', w, { publicKey: fresh() })).statusCode).toBe(403)
    expect((await call('sstranger', 'POST', w, { publicKey: fresh() })).statusCode).toBe(404)
    expect((await call('sfleet', 'POST', w, { publicKey: 'A'.repeat(43) })).statusCode).toBe(400)
    expect((await call('sfleet', 'POST', w, { publicKey: 'short' })).statusCode).toBe(400)
    const listed = (await call('smember', 'GET', w)).json() as { keyId: string; publicKey: string }[]
    expect(listed.map((k) => k.publicKey)).toContain(key)
    expect((await call('sstranger', 'GET', w)).statusCode).toBe(404)
  })

  it('stops trusting a key when its owner loses the signer role', async () => {
    const w = `/workspaces/${sigWs}/signing-keys`
    const key = fresh()
    expect((await call('sfleet', 'POST', w, { publicKey: key })).statusCode).toBe(201)
    expect((await call('sadmin', 'PATCH', `/workspaces/${sigWs}/members/${ids['sfleet']}`, { role: 'member' })).statusCode).toBe(200)
    expect(((await call('smember', 'GET', w)).json() as { publicKey: string }[]).map((k) => k.publicKey)).not.toContain(key)
    await call('sadmin', 'PATCH', `/workspaces/${sigWs}/members/${ids['sfleet']}`, { role: 'fleet_admin' })
    expect(((await call('smember', 'GET', w)).json() as { publicKey: string }[]).map((k) => k.publicKey)).toContain(key)
  })

  it('lets a signer withdraw only their own key unless an admin acts', async () => {
    const w = `/workspaces/${sigWs}/signing-keys`
    const key = fresh()
    const keyId = (await call('sfleet', 'POST', w, { publicKey: key })).json().keyId
    expect((await call('smember', 'DELETE', `${w}/${keyId}`)).statusCode).toBe(403)
    expect((await call('sadmin', 'DELETE', `${w}/${keyId}`)).statusCode).toBe(204)
    expect((await call('sadmin', 'DELETE', `${w}/${keyId}`)).statusCode).toBe(404)
    expect((await call('sadmin', 'DELETE', `${w}/nothex`)).statusCode).toBe(404)
  })
})
