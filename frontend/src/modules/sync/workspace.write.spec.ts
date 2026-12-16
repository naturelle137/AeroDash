import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useActiveAircraftStore } from '@/modules/aircraft/stores/active-aircraft.store'
import { useNotificationsStore } from '@/stores/notifications.store'
import { useAuthStore } from './auth.store'
import { FakeServer } from './sync-server.fixtures'
import { syntheticProfile } from './workspace.fixtures'
import { OrgWriteError, useWorkspaceStore, type WorkspaceRole, type WorkspaceSummary } from './workspace.store'

const ORG_ID = '00000000-0000-4000-8000-0000000000a1'
const A1 = '11111111-1111-4111-a111-111111111111'
const org = (role: WorkspaceRole): WorkspaceSummary => ({ id: ORG_ID, kind: 'organization', name: 'Syn Flying Club', role })

async function setup(role: WorkspaceRole, seed = true) {
  const server = new FakeServer('organization')
  if (seed) server.setRemote(syntheticProfile('D-EAAA', A1))
  const auth = useAuthStore()
  auth.status = 'signed-in'
  auth.apiGet = vi.fn<(path: string) => Promise<unknown>>(async (path) => {
    if (path === '/workspaces') return [org(role)]
    return server.pull(Number(new URL(`http://x${path}`).searchParams.get('since')))
  }) as unknown as typeof auth.apiGet
  const post = vi.fn<(path: string, body: unknown) => Promise<unknown>>(async (_path, body) => ({ results: await server.push((body as { changes: never[] }).changes) }))
  auth.apiPost = post as unknown as typeof auth.apiPost
  const store = useWorkspaceStore()
  await store.refresh()
  store.select(ORG_ID)
  await vi.waitFor(() => expect(store.source).toBe('live'))
  return { server, store, post, auth }
}

const errorNotices = () => useNotificationsStore().forModules(['sync']).filter((n) => n.severity === 'ERROR')
const cached = () => JSON.parse(localStorage.getItem('aerodash:orgFleet:v1') ?? '{}')[ORG_ID]

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

describe('organization aircraft writes', () => {
  it.each<WorkspaceRole>(['fleet_admin', 'admin'])('lets a %s create, edit and delete', async (role) => {
    const { store, server } = await setup(role)
    const base = syntheticProfile('D-EBBB', A1)
    const { id: _i, ownerId: _o, status: _s, schemaVersion: _v, ...data } = base
    const created = await store.createOrgAircraft(data)
    expect(created.status).toBe('draft')
    expect(created.ownerId).toBe(ORG_ID)
    expect(store.orgProfiles.map((p) => p.registration).sort()).toEqual(['D-EAAA', 'D-EBBB'])
    expect(server.rows.get(created.id)?.version).toBe(1)

    const edited = await store.updateOrgAircraft(created.id, { model: 'Rev C' })
    expect(edited.model).toBe('Rev C')
    expect(store.orgProfiles.find((p) => p.id === created.id)?.model).toBe('Rev C')
    expect(server.rows.get(created.id)?.version).toBe(2)

    await store.deleteOrgAircraft(created.id)
    expect(store.orgProfiles.map((p) => p.id)).toEqual([A1])
    expect(cached().profiles.map((p: { id: string }) => p.id)).toEqual([A1])
    expect(server.rows.get(created.id)?.deleted).toBe(true)
    expect(errorNotices()).toEqual([])
  })

  it('does not touch the server for a Member and leaves the copy unchanged', async () => {
    const { store, post } = await setup('member')
    await expect(store.updateOrgAircraft(A1, { model: 'X' })).rejects.toMatchObject({ failure: 'forbidden' })
    await expect(store.deleteOrgAircraft(A1)).rejects.toBeInstanceOf(OrgWriteError)
    expect(post).not.toHaveBeenCalled()
    expect(store.orgProfiles.map((p) => p.model)).toEqual(['107B'])
  })

  it('keeps the copy and shows an ERROR when the server refuses with 403', async () => {
    const { store, auth } = await setup('fleet_admin')
    auth.apiPost = vi.fn<() => Promise<unknown>>(async () => {
      throw new Error('request failed: 403')
    }) as unknown as typeof auth.apiPost
    await expect(store.updateOrgAircraft(A1, { model: 'X' })).rejects.toMatchObject({ failure: 'forbidden' })
    expect(store.orgProfiles[0]!.model).toBe('107B')
    expect(cached().profiles[0].model).toBe('107B')
    expect(errorNotices().map((n) => n.id)).toEqual([`ORG_WRITE_FAILED:${A1}`])
  })

  it('keeps the copy and shows an ERROR when offline', async () => {
    const { store, auth } = await setup('fleet_admin')
    auth.apiPost = vi.fn<() => Promise<unknown>>(async () => {
      throw new TypeError('Failed to fetch')
    }) as unknown as typeof auth.apiPost
    await expect(store.deleteOrgAircraft(A1)).rejects.toMatchObject({ failure: 'offline' })
    expect(store.orgProfiles.map((p) => p.id)).toEqual([A1])
    expect(errorNotices()).toHaveLength(1)
  })

  it('refuses a stale version, keeps the edit out and loads the current record', async () => {
    const { store, server } = await setup('fleet_admin')
    server.setRemote({ ...syntheticProfile('D-EAAA', A1), model: 'Changed elsewhere' })
    await expect(store.updateOrgAircraft(A1, { model: 'Mine' })).rejects.toMatchObject({ failure: 'stale' })
    expect(errorNotices()).toHaveLength(1)
    await vi.waitFor(() => expect(store.orgProfiles[0]!.model).toBe('Changed elsewhere'))
    expect(server.rows.get(A1)?.version).toBe(2)
  })

  it('reports an aircraft still used by flight plans as ERROR and keeps it', async () => {
    const { store, auth } = await setup('fleet_admin')
    auth.apiPost = vi.fn<() => Promise<unknown>>(async () => ({ results: [{ id: A1, status: 'rejected', reason: 'aircraft_in_use' }] })) as unknown as typeof auth.apiPost
    await expect(store.deleteOrgAircraft(A1)).rejects.toMatchObject({ failure: 'in_use' })
    expect(store.orgProfiles.map((p) => p.id)).toEqual([A1])
  })

  it('rejects an invalid aircraft before it is sent', async () => {
    const { store, post } = await setup('fleet_admin')
    await expect(store.updateOrgAircraft(A1, { registration: '!' })).rejects.toMatchObject({ failure: 'invalid' })
    await expect(store.updateOrgAircraft(A1, { loadPoints: 'x' as never })).rejects.toMatchObject({ failure: 'invalid' })
    expect(post).not.toHaveBeenCalled()
    expect(errorNotices()).toHaveLength(1)
  })

  it('drops passenger names and costs from what is sent and stored', async () => {
    const { store, server } = await setup('fleet_admin')
    const saved = await store.updateOrgAircraft(A1, {
      costPerHour: 99,
      passengerProfiles: [{ name: 'Syn Pax', standardWeight: 80, unit: 'kg' }] as never,
    })
    expect(saved.costPerHour).toBeUndefined()
    expect(saved.passengerProfiles).toEqual([])
    expect(JSON.stringify(server.pushes.at(-1))).not.toContain('Syn Pax')
  })

  it('updates and clears the active aircraft, and clears the notice after a later success', async () => {
    const { store, auth } = await setup('fleet_admin')
    const active = useActiveAircraftStore()
    active.setActiveProfile(store.orgProfiles[0]!)
    const ok = auth.apiPost
    auth.apiPost = vi.fn<() => Promise<unknown>>(async () => {
      throw new Error('request failed: 500')
    }) as unknown as typeof auth.apiPost
    await expect(store.updateOrgAircraft(A1, { model: 'Rev D' })).rejects.toBeInstanceOf(OrgWriteError)
    expect(errorNotices()).toHaveLength(1)
    auth.apiPost = ok
    await store.updateOrgAircraft(A1, { model: 'Rev D' })
    expect(errorNotices()).toEqual([])
    expect(active.activeProfile?.model).toBe('Rev D')
    await store.deleteOrgAircraft(A1)
    expect(active.activeProfile).toBeNull()
  })

  it('keeps organization aircraft usable offline after the write', async () => {
    const { store, auth } = await setup('fleet_admin')
    await store.updateOrgAircraft(A1, { model: 'Rev E' })
    auth.apiGet = vi.fn<() => Promise<unknown>>(async () => {
      throw new TypeError('Failed to fetch')
    }) as unknown as typeof auth.apiGet
    setActivePinia(createPinia())
    const next = useWorkspaceStore()
    expect(next.orgProfiles.map((p) => p.model)).toEqual(['Rev E'])
    expect(next.source).toBe('cached')
  })
})
