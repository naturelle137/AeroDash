import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { testPohAircraft } from '../../../../tests/fixtures/poh-aircraft'
import { fleetRepository as repo, _resetFleetDbHandleForTest } from '../services/fleet.repository'
import { useFleetStore } from '../stores/fleet.store'
import { useNotificationsStore } from '@/stores/notifications.store'
import { _resetIntegrityKeyForTest } from '@/shared/storage/at-rest-integrity'

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory()
  _resetFleetDbHandleForTest()
  _resetIntegrityKeyForTest()
  setActivePinia(createPinia())
  localStorage.clear()
})

/** Edits the stored row like a storage editor would, bypassing the repository. */
async function editRow(id: string, edit: (row: Record<string, unknown>) => void): Promise<void> {
  const db = await repo.openDB()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('aircraft_profiles', 'readwrite')
    const store = tx.objectStore('aircraft_profiles')
    const get = store.get(id)
    get.onsuccess = () => {
      edit(get.result as Record<string, unknown>)
      store.put(get.result)
    }
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

describe('fleet records are sealed at rest', () => {
  it('stores a seal and loads an untouched record without demotion', async () => {
    const profile = testPohAircraft()
    await repo.create(profile)
    const db = await repo.openDB()
    const stored = await new Promise<Record<string, unknown>>((resolve) => {
      const get = db.transaction('aircraft_profiles').objectStore('aircraft_profiles').get(profile.id)
      get.onsuccess = () => resolve(get.result as Record<string, unknown>)
    })
    expect(stored['integrity']).toMatch(/^[0-9a-f]{64}$/)
    const loaded = await repo.findAllWithDiagnostics()
    expect(loaded.tampered).toEqual([])
    expect(loaded.profiles[0]).toMatchObject({ id: profile.id, status: 'verified', registration: 'D-TEST' })
    expect(loaded.profiles[0]).not.toHaveProperty('integrity')
  })

  it('demotes an edited verified record to draft and reports it', async () => {
    const profile = testPohAircraft()
    expect(profile.status).toBe('verified')
    await repo.create(profile)
    await editRow(profile.id, (row) => { row['model'] = 'Edited outside the app' })
    const { profiles, tampered, diagnostics } = await repo.findAllWithDiagnostics()
    expect(tampered).toEqual([profile.id])
    expect(diagnostics).toEqual([])
    expect(profiles[0]!.status).toBe('draft')
    expect(profiles[0]!.verification).toBeUndefined()
    expect((await repo.findByIdWithDiagnostics(profile.id)).profile?.status).toBe('draft')
  })

  it('reseals after a legitimate update, ending the warning', async () => {
    const profile = testPohAircraft()
    await repo.create(profile)
    await editRow(profile.id, (row) => { row['model'] = 'Edited' })
    await repo.update({ ...profile, model: 'Rewritten in app' })
    const { profiles, tampered } = await repo.findAllWithDiagnostics()
    expect(tampered).toEqual([])
    expect(profiles[0]!.model).toBe('Rewritten in app')
  })

  it('loads records from an earlier build without a seal', async () => {
    const profile = testPohAircraft()
    await repo.create(profile)
    await editRow(profile.id, (row) => { delete row['integrity'] })
    const { profiles, tampered } = await repo.findAllWithDiagnostics()
    expect(tampered).toEqual([])
    expect(profiles[0]!.status).toBe('verified')
  })

  it('warns in the fleet store without counting the record as unreadable', async () => {
    const profile = testPohAircraft()
    await repo.create(profile)
    await editRow(profile.id, (row) => { row['model'] = 'Edited' })
    const fleet = useFleetStore()
    await fleet.loadAll()
    expect(fleet.profiles).toHaveLength(1)
    expect(fleet.profiles[0]!.status).toBe('draft')
    expect(fleet.unreadableProfileCount).toBe(0)
    const messages = useNotificationsStore().forModules(['fleet']).map((n) => n.message)
    expect(messages.some((m) => m.includes('integrity seal') && m.includes('D-TEST'))).toBe(true)
  })
})
