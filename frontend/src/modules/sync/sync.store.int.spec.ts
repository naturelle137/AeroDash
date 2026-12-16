import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { _resetFleetDbHandleForTest, create, findAll, findAllWithDiagnostics, findById, fleetRepository } from '@/modules/aircraft/services/fleet.repository'
import { _resetIntegrityKeyForTest } from '@/shared/storage/at-rest-integrity'
import { useFleetStore } from '@/modules/aircraft/stores/fleet.store'
import { useNotificationsStore } from '@/stores/notifications.store'
import { useAuthStore } from './auth.store'
import type { PushChange } from './sync-engine'
import { FakeServer, WS } from './sync-server.fixtures'
import { useSyncPrivacyStore } from './sync-privacy.store'
import { useSyncStore } from './sync.store'
import { syntheticProfile } from './workspace.fixtures'

const A = '00000000-0000-4000-a000-0000000000a1'
const B = '00000000-0000-4000-a000-0000000000a2'

let server: FakeServer

/** A signed-in pilot whose API is the in-memory server. */
function signIn() {
  const auth = useAuthStore()
  auth.status = 'signed-in'
  auth.account = { user: { id: 'u1', email: null, displayName: 'Syn Pilot' }, workspace: { id: WS, kind: 'personal', name: 'Personal workspace' } }
  auth.apiGet = (async (path: string) => server.pull(Number(new URL(`http://x${path}`).searchParams.get('since')))) as typeof auth.apiGet
  auth.apiPost = (async (_path: string, body: { changes: PushChange[] }) => ({ results: await server.push(body.changes) })) as typeof auth.apiPost
  return auth
}

beforeEach(() => {
  Object.defineProperty(globalThis, 'indexedDB', { value: new IDBFactory(), writable: true, configurable: true })
  _resetFleetDbHandleForTest()
  _resetIntegrityKeyForTest()
  localStorage.clear()
  setActivePinia(createPinia())
  server = new FakeServer('personal')
})

describe('personal fleet sync', () => {
  it('does nothing until the pilot switches it on', async () => {
    await create(syntheticProfile('D-EAAA', A))
    signIn()
    const sync = useSyncStore()
    await sync.syncNow()
    expect(server.rows.size).toBe(0)
    expect(sync.enabled).toBe(false)
  })

  it('switching on uploads nothing that was already on the device until it is released explicitly', async () => {
    await create(syntheticProfile('D-EAAA', A))
    signIn()
    const sync = useSyncStore()
    await sync.enable()
    expect(server.rows.size).toBe(0)
    expect(sync.heldCount).toBe(1)
    await create(syntheticProfile('D-EBBB', B))
    await sync.syncNow()
    expect([...server.rows.keys()]).toEqual([B])
    sync.uploadExisting()
    await vi.waitFor(() => expect([...server.rows.keys()].sort()).toEqual([A, B]))
    expect(sync.heldCount).toBe(0)
  })

  it('pulls records from another device into IndexedDB and the fleet store', async () => {
    server.setRemote(syntheticProfile('D-EREM', A))
    signIn()
    const sync = useSyncStore()
    await sync.enable()
    expect((await findAll()).map((p) => p.registration)).toEqual(['D-EREM'])
    expect(useFleetStore().profiles.map((p) => p.registration)).toEqual(['D-EREM'])
    expect(sync.status).toBe('idle')
    expect(sync.lastSyncedAt).not.toBeNull()
  })

  it('keeps offline edits and uploads them on the next successful pass', async () => {
    signIn()
    const sync = useSyncStore()
    await sync.enable()
    await create(syntheticProfile('D-EAAA', A))
    const auth = useAuthStore()
    const online = auth.apiGet
    auth.apiGet = (() => Promise.reject(new Error('offline'))) as typeof auth.apiGet
    await sync.syncNow()
    expect(sync.status).toBe('error')
    expect(server.rows.size).toBe(0)
    expect(await findById(A)).toBeDefined()
    auth.apiGet = online
    await sync.syncNow()
    expect(server.rows.get(A)?.version).toBe(1)
    expect(sync.status).toBe('idle')
  })

  it('survives a restart: the agreed state is read back from the device', async () => {
    signIn()
    const first = useSyncStore()
    await first.enable()
    await create(syntheticProfile('D-EAAA', A))
    await first.syncNow()
    setActivePinia(createPinia())
    signIn()
    const second = useSyncStore()
    await second.syncNow()
    expect(server.pushes).toHaveLength(1)
    expect(Object.keys(second.states[WS]!.records)).toEqual([A])
  })

  it('does not delete anything on the server while a stored record is unreadable', async () => {
    signIn()
    const sync = useSyncStore()
    await sync.enable()
    await create(syntheticProfile('D-EAAA', A))
    await sync.syncNow()
    // A record from a newer build is dropped from the list and must not look like a deletion.
    const db = await new Promise<IDBDatabase>((res) => {
      const req = indexedDB.open('aerodash-fleet')
      req.onsuccess = () => res(req.result)
    })
    await new Promise<void>((res) => {
      const tx = db.transaction('aircraft_profiles', 'readwrite')
      tx.objectStore('aircraft_profiles').put({ id: B, schemaVersion: 999 })
      tx.objectStore('aircraft_profiles').delete(A)
      tx.oncomplete = () => res()
    })
    await sync.syncNow()
    expect(server.rows.get(A)?.deleted).toBe(false)
  })

  it('shows a rejected incoming record as an ERROR and leaves the local profile unchanged', async () => {
    signIn()
    const sync = useSyncStore()
    await sync.enable()
    await create(syntheticProfile('D-EAAA', A))
    await sync.syncNow()
    const before = await findById(A)
    server.setRemote({ ...(server.rows.get(A)!.profile as object), loadPoints: 'corrupt' })
    await sync.syncNow()
    expect(await findById(A)).toEqual(before)
    expect(useNotificationsStore().forModules(['sync']).map((n) => [n.severity, n.id])).toEqual([['ERROR', `SYNC_RECORD_REJECTED:${A}`]])
  })

  it('notifies on conflict only, not on routine passes', async () => {
    signIn()
    const sync = useSyncStore()
    await sync.enable()
    await create(syntheticProfile('D-EAAA', A))
    await sync.syncNow()
    await sync.syncNow()
    expect(useNotificationsStore().forModules(['sync'])).toEqual([])
  })

  it('stops polling and sends nothing after the pilot switches it off', async () => {
    signIn()
    const sync = useSyncStore()
    await sync.enable()
    sync.disable()
    await create(syntheticProfile('D-EAAA', A))
    await sync.syncNow()
    expect(server.rows.size).toBe(0)
    expect(useSyncPrivacyStore().prefsFor(WS).enabled).toBe(false)
  })

  it('shares one pass between concurrent triggers', async () => {
    signIn()
    const sync = useSyncStore()
    await sync.enable()
    const pull = vi.spyOn(server, 'pull')
    await Promise.all([sync.syncNow(), sync.syncNow(), sync.syncNow()])
    expect(pull).toHaveBeenCalledTimes(1)
  })
})

/** The raw stored row, as a storage editor would see it. */
async function rawRow(id: string): Promise<Record<string, unknown>> {
  const db = await fleetRepository.openDB()
  return new Promise((resolve) => {
    const get = db.transaction('aircraft_profiles').objectStore('aircraft_profiles').get(id)
    get.onsuccess = () => resolve(get.result as Record<string, unknown>)
  })
}

describe('sync and the at-rest integrity seal', () => {
  it('seals a pulled record locally and loads it without demotion', async () => {
    server.setRemote(syntheticProfile('D-EREM', A))
    signIn()
    const sync = useSyncStore()
    await sync.enable()
    expect((await rawRow(A))['integrity']).toMatch(/^[0-9a-f]{64}$/)
    const loaded = await findAllWithDiagnostics()
    expect(loaded.tampered).toEqual([])
    expect(loaded.profiles[0]).not.toHaveProperty('integrity')
  })

  it('stores its own seal for a pulled record even when the server copy claims another', async () => {
    server.setRemote({ ...syntheticProfile('D-EREM', A), integrity: 'f'.repeat(64) })
    signIn()
    await useSyncStore().enable()
    expect((await rawRow(A))['integrity']).not.toBe('f'.repeat(64))
    expect((await findAllWithDiagnostics()).tampered).toEqual([])
  })

  it('sends a sealed local record without the seal', async () => {
    signIn()
    const sync = useSyncStore()
    await sync.enable()
    await create(syntheticProfile('D-EAAA', A))
    expect((await rawRow(A))['integrity']).toBeDefined()
    await sync.syncNow()
    expect(server.pushes).toHaveLength(1)
    expect(server.pushes[0]!.profile).not.toHaveProperty('integrity')
    expect(JSON.stringify(server.pushes)).not.toContain('integrity')
  })

  it('does not push a record changed outside the app as verified', async () => {
    signIn()
    const sync = useSyncStore()
    await sync.enable()
    await create({ ...syntheticProfile('D-EAAA', A), status: 'verified' })
    const db = await fleetRepository.openDB()
    await new Promise<void>((res) => {
      const tx = db.transaction('aircraft_profiles', 'readwrite')
      const store = tx.objectStore('aircraft_profiles')
      const get = store.get(A)
      get.onsuccess = () => store.put({ ...get.result, registration: 'D-EEDT' })
      tx.oncomplete = () => res()
    })
    await sync.syncNow()
    expect(server.pushes.at(-1)!.profile).toMatchObject({ registration: 'D-EEDT', status: 'draft' })
  })
})
