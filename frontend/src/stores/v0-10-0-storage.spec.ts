// What a v0.10.0 build left on a device must open with the same values.
import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import stored from '../../tests/fixtures/v0.10.0-storage.json'
import { fleetRepository } from '@/modules/aircraft/services/fleet.repository'
import { loadRecentAirports } from '@/modules/airport/services/recent-airports.repository'
import { useFlightPrepDraftStore } from './flightprep-draft.store'
import { useSessionPersistenceStore } from './session-persistence.store'

async function putAircraft(row: object) {
  await fleetRepository.readRawRows() // creates the database at its current version
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('aerodash-fleet')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('aircraft_profiles', 'readwrite')
    tx.objectStore('aircraft_profiles').put(row)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
  db.close()
}

describe('data stored with v0.10.0', () => {
  it('opens the aircraft, both aerodromes and the preparation unchanged', async () => {
    setActivePinia(createPinia())
    for (const [key, value] of Object.entries(stored.localStorage)) localStorage.setItem(key, JSON.stringify(value))
    await putAircraft(stored.aircraft)
    const id = stored.aircraft.id

    const [profile, ...others] = await fleetRepository.findAll()
    expect(others).toEqual([])
    expect(profile).toMatchObject({ id, registration: 'D-ESYN', status: 'verified', verification: stored.aircraft.verification,
      weighingReports: stored.aircraft.weighingReports, certificationCategories: stored.aircraft.certificationCategories })

    const library = loadRecentAirports() ?? []
    const before = stored.localStorage['aerodash.performance.recent-airports.v1']
    expect(library.map((record) => record.runway)).toEqual(before.map((record) => record.runway))

    const session = await useSessionPersistenceStore().restoreSession()
    expect(session?.stations.map((station) => station.weight)).toEqual([160, 70, 20, 140])

    const draft = useFlightPrepDraftStore().load(id)
    const written = stored.localStorage['aerodash:flightprep:draft'].drafts[id as keyof typeof stored.localStorage['aerodash:flightprep:draft']['drafts']]
    expect(draft).toMatchObject({ weather: written.weather, fuel: written.fuel })
    expect(draft?.performance.obstacle).toEqual({ height: '15', heightUnit: 'ft', distance: '400', distanceUnit: 'm' })
  })
})
