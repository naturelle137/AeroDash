import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { testPohAircraft } from '../../tests/fixtures/poh-aircraft'
import { fleetRepository } from '@/modules/aircraft/services/fleet.repository'
import { wipeAllLocalData, exportAllProfiles, serializeBulkExport } from '@/modules/aircraft/services/data-rights.service'
import { useFleetStore } from '@/modules/aircraft/stores/fleet.store'
import { loadRestoredSignoffs } from '@/modules/aircraft/services/restored-signoff'
import { createManualRunwayRecord, verifyManualRunwayRecord } from '@/core/logic/manual-runway'
import { groupRunwayRecords, recoverAerodromes, serializeAerodromes, aerodromeRecords, setWeatherStation } from '@/core/logic/aerodrome-library'
import { emptyFlightPlan } from '@/modules/flight-plan/services/flight-plan.repository'
import type { AircraftProfile } from '@/core/adapters/aircraft.schema'
import { dataDigest, exportPersonalData } from './personal-data-export'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import type { AircraftContext } from '@/modules/mass-balance/stores/mass-balance.types'
import { useSessionPersistenceStore } from './session-persistence.store'
import { applyRestore, deviceDigest, parseDataFile, planRestore, type Choices } from './data-file'
import { RESTORE_DB_NAME, recoverInterruptedRestore, restoreNotice, writeAllOrNothing } from './restore-journal'

const LIBRARY = 'aerodash.performance.recent-airports.v1'
const RUNWAY = 'aerodash.performance.manual-runway.v1'
const PLAN = 'aerodash.flight-plan.v1'
const SESSION = 'aerodash:session:payload'
const STASH = 'aerodash:session:by-aircraft'
const DRAFT = 'aerodash:flightprep:draft'
const SLOT = 'aerodash.return-slot.v1'
const ID = '00000000-0000-4000-a000-000000000428'
const LOCAL_ID = '00000000-0000-4000-a000-000000000001'

const stored = (key: string) => JSON.parse(localStorage.getItem(key) ?? 'null')
const snapshot = async () => ({ local: { ...localStorage }, rows: await fleetRepository.readRawRows() })

/** Synthetic values only. */
function aircraft(patch: Partial<AircraftProfile> = {}): AircraftProfile {
  return { ...testPohAircraft(), verification: { verifiedOn: '2026-02-01', verifiedBy: 'AB', pohRevision: 'Rev 3', sourceWeighingDate: '2026-01-01' },
    loadPoints: [{ name: 'Pilot', kind: 'occupant', occupancy: 'required', arm: 1, armLookup: [], operationalLimit: 150, defaultQuantity: 0, unit: 'kg', allowableCategories: null, fuelTank: null }], ...patch } as AircraftProfile
}
const runway = (icao: string, designator: string, tora = 900) => createManualRunwayRecord({ aerodrome: icao, icao, designator, tora: { value: tora, unit: 'm' }, lda: { value: 800, unit: 'm' }, fieldElevation: { value: 100, unit: 'ft' }, surface: { type: 'paved', condition: 'dry' } }, new Date('2026-03-01T00:00:00Z'))
const session = (weight: number, aircraftId = ID) => ({ version: 1, aircraftId, activeCategory: 'Normal', stations: [{ index: 0, weight, touched: true, verified: true }], savedAt: '2026-03-01T00:00:00Z' })
const draft = (trip: string, aircraftId = ID) => ({ aircraftId, savedAt: '2026-03-01T00:00:00Z',
  fuel: { method: 'duration', sequence: '', directTripFuel: '', consumption: '30', trip, reserve: '45' },
  performance: { temperature: '15', pressureAltitude: { method: '', direct: '', qnh: '', qnhUnit: 'hPa', elevation: '', elevationUnit: 'ft' }, corrections: { takeoff: { headwind: '', slope: '' }, landing: { headwind: '', slope: '' } }, safetyFactors: { takeoff: { preset: 'poh-afm', custom: '' }, landing: { preset: 'poh-afm', custom: '' } }, obstacle: { height: '', heightUnit: 'ft', distance: '', distanceUnit: 'm' } } })
const plan = () => ({ ...emptyFlightPlan(), destination: { aerodrome: 'EDBB', designator: '27' }, alternate: { aerodrome: 'EDCC', designator: '18' } })

async function deviceA() {
  await fleetRepository.create(aircraft())
  localStorage.setItem(LIBRARY, serializeAerodromes(groupRunwayRecords([runway('EDAA', '09'), runway('EDBB', '27'), runway('EDCC', '18')])))
  localStorage.setItem(RUNWAY, JSON.stringify(verifyManualRunwayRecord(runway('EDAA', '09'), new Date('2026-03-02T00:00:00Z'))))
  localStorage.setItem(PLAN, JSON.stringify(plan()))
  localStorage.setItem(SESSION, JSON.stringify(session(82)))
  localStorage.setItem(DRAFT, JSON.stringify({ version: 1, drafts: { [ID]: draft('60') } }))
  localStorage.setItem(SLOT, JSON.stringify({ version: 1, holds: 'outbound', departure: { aerodrome: 'EDAA', designator: '09' }, plan: plan(), session: session(70), entries: draft('50'), wind: { runwayHeading: '90', windDirection: '', windSpeed: '', unit: 'kt' } }))
}
const save = async () => JSON.stringify(await exportPersonalData())
async function emptyDevice() {
  expect((await wipeAllLocalData()).complete).toBe(true)
  // A new device stores an empty flight plan at its first start.
  localStorage.setItem(PLAN, JSON.stringify(emptyFlightPlan()))
}
async function restore(file: string, choices: Choices = {}) {
  const incoming = await parseDataFile(file)
  const seen = await planRestore(incoming, choices)
  await applyRestore(incoming, choices, seen.basis)
  return seen
}
/** The same file with one value changed and, when `reseal`, a matching checksum. */
async function altered(file: string, change: (body: Record<string, unknown>) => void, reseal = true) {
  const { digest, ...body } = JSON.parse(file) as Record<string, unknown>
  change(body)
  return JSON.stringify({ ...body, digest: reseal ? await dataDigest(body) : digest })
}

beforeEach(async () => {
  setActivePinia(createPinia())
  localStorage.clear()
  await wipeAllLocalData()
})

describe('one file saves and restores everything', () => {
  it('brings an empty device to the state of the saved one', async () => {
    await deviceA()
    const file = await save()
    await emptyDevice()
    const seen = await restore(file)
    expect(seen.items.map((item) => [item.kind, item.state])).toEqual([['aircraft', 'new'], ['aerodrome', 'new'], ['aerodrome', 'new'], ['aerodrome', 'new'], ['preparation', 'new'], ['flight', 'new']])
    const [profile] = (await fleetRepository.findAll())
    expect(profile).toMatchObject({ id: ID, registration: 'D-TEST', status: 'draft' })
    expect(profile!.verification).toBeUndefined()
    expect(loadRestoredSignoffs()[ID]).toEqual({ verifiedOn: '2026-02-01', verifiedBy: 'AB', pohRevision: 'Rev 3' })
    expect(aerodromeRecords(recoverAerodromes(localStorage.getItem(LIBRARY))!).map((r) => r.runway.aerodrome)).toEqual(['EDAA', 'EDBB', 'EDCC'])
    expect(stored(RUNWAY).runway.aerodrome).toBe('EDAA')
    expect(stored(RUNWAY).verification).toBeUndefined()
    expect(stored(PLAN)).toEqual(plan())
    expect(stored(SESSION)).toMatchObject(session(82))
    expect(stored(SESSION).integrity).toMatch(/^[0-9a-f]{64}$/)
    expect(stored(DRAFT).drafts[ID]).toEqual(draft('60'))
    expect(stored(SLOT).session.stations[0].weight).toBe(70)
    // Read again, the same file holds nothing new and writes nothing.
    const again = await planRestore(await parseDataFile(file))
    expect(again.items.every((item) => item.state === 'same')).toBe(true)
    expect(again.writes).toEqual({ local: {}, fleet: [] })
  })

  it('carries an empty station entry through the active loading and the return flight', async () => {
    await deviceA()
    const incomplete = (weight: number | null) => ({ ...session(1), stations: [{ index: 0, weight, touched: true, verified: true }] })
    localStorage.setItem(SESSION, JSON.stringify(incomplete(null)))
    localStorage.setItem(SLOT, JSON.stringify({ ...stored(SLOT), session: incomplete(null) }))
    const file = await save()
    await emptyDevice()
    await restore(file)
    expect(stored(SESSION).stations[0].weight).toBeNull()
    expect(stored(SLOT).session.stations[0].weight).toBeNull()
  })

  it('keeps what is here unless the pilot picks the file, item by item', async () => {
    await deviceA()
    const file = await save()
    await fleetRepository.update(aircraft({ model: 'Changed here' }))
    localStorage.setItem(LIBRARY, serializeAerodromes(groupRunwayRecords([runway('EDAA', '09', 950), runway('EDBB', '27')])))
    localStorage.setItem(SESSION, JSON.stringify(session(95)))
    const before = await snapshot()

    const seen = await planRestore(await parseDataFile(file))
    const states = Object.fromEntries(seen.items.map((item) => [item.key, item.state]))
    expect(states).toMatchObject({ [`aircraft:${ID}`]: 'conflict', 'aerodrome:edaa': 'conflict', 'aerodrome:edbb': 'same', 'aerodrome:edcc': 'new', [`preparation:${ID}`]: 'conflict', 'flight:current': 'same' })
    await restore(file)
    // Only the aerodrome this device lacked was added.
    expect((await snapshot()).rows).toEqual(before.rows)
    expect(stored(SESSION).stations[0].weight).toBe(95)
    expect(stored(RUNWAY).runway.tora.value).toBe(900)
    expect(aerodromeRecords(recoverAerodromes(localStorage.getItem(LIBRARY))!).map((r) => [r.runway.aerodrome, r.runway.tora.value])).toEqual([['EDAA', 950], ['EDBB', 900], ['EDCC', 900]])

    await restore(file, { [`aircraft:${ID}`]: 'file', 'aerodrome:edaa': 'file', [`preparation:${ID}`]: 'file' })
    expect((await fleetRepository.findAll()).map((p) => [p.id, p.model, p.status])).toEqual([[ID, 'Test POH wiring only', 'draft']])
    expect(stored(SESSION).stations[0].weight).toBe(82)
    expect(aerodromeRecords(recoverAerodromes(localStorage.getItem(LIBRARY))!)[0]!.runway.tora.value).toBe(900)
  })

  it('shows the departure with the library values the pilot chose', async () => {
    await deviceA()
    const file = await save()
    await emptyDevice()
    localStorage.setItem(LIBRARY, serializeAerodromes(groupRunwayRecords([runway('EDAA', '09', 650)])))
    await restore(file)
    expect(stored(RUNWAY).runway.tora.value).toBe(650)
  })

  it('attaches the preparation to the aircraft of the same registration that is already here', async () => {
    await deviceA()
    const file = await save()
    await emptyDevice()
    await fleetRepository.create(aircraft({ id: LOCAL_ID }))
    const seen = await restore(file)
    expect(seen.items[0]).toMatchObject({ kind: 'aircraft', state: 'same' })
    expect((await fleetRepository.findAll()).map((p) => p.id)).toEqual([LOCAL_ID])
    expect(stored(SESSION).aircraftId).toBe(LOCAL_ID)
    expect(Object.keys(stored(DRAFT).drafts)).toEqual([LOCAL_ID])
    expect(stored(SLOT).session.aircraftId).toBe(LOCAL_ID)
  })

  it('never puts loads on stations of another layout', async () => {
    await deviceA()
    const file = await save()
    await emptyDevice()
    await fleetRepository.create(aircraft({ loadPoints: [{ ...aircraft().loadPoints[0]!, name: 'Baggage' }] }))
    const seen = await restore(file)
    expect(seen.items.find((item) => item.kind === 'preparation')).toMatchObject({ misfit: true })
    expect(localStorage.getItem(SESSION)).toBeNull()
    expect(localStorage.getItem(DRAFT)).toBeNull()
  })

  it('reads a fleet backup and a former personal data copy', async () => {
    await deviceA()
    const backup = serializeBulkExport((await exportAllProfiles()).envelope)
    const { digest: _digest, flightPlan: _plan, aerodromeLibrary: _library, unitPreferences: _units, restoredSignoffs: _signoffs, activeAircraftId: _active, ...former } = await exportPersonalData()
    await emptyDevice()
    await restore(backup)
    expect((await fleetRepository.findAll()).map((p) => [p.registration, p.status])).toEqual([['D-TEST', 'draft']])
    await emptyDevice()
    await restore(JSON.stringify({ ...former, version: 1 }))
    expect(stored(SESSION).stations[0].weight).toBe(82)
    expect(aerodromeRecords(recoverAerodromes(localStorage.getItem(LIBRARY))!)).toHaveLength(3)
  })

  it.each([
    ['edited', 'data.err.edited', (file: string) => altered(file, (body) => { body.sessions = [] }, false)],
    ['cut off', 'data.err.damaged', async (file: string) => file.slice(0, -20)],
    ['holding an invalid value', 'data.err.damaged', (file: string) => altered(file, (body) => { body.drafts = [{ aircraftId: ID }] })],
    ['holding an invalid runway', 'data.err.damaged', (file: string) => altered(file, (body) => { body.manualRunway = { schemaVersion: 8 } })],
    ['from a newer app', 'data.err.newer', async (file: string) => JSON.stringify({ ...JSON.parse(file), version: 3 })],
    ['holding a newer session', 'data.err.newer', (file: string) => altered(file, (body) => { body.sessions = [{ ...session(1), version: 2 }] })],
    ['too large', 'data.err.tooLarge', async (file: string) => file + ' '.repeat(8 * 1024 * 1024)],
    ['of another kind', 'data.err.foreign', async () => '{"format":"something-else"}'],
    ['relabelled as the former format', 'data.err.damaged', async (file: string) => JSON.stringify({ ...JSON.parse(file), version: 1 })],
  ])('refuses a file %s and changes nothing', async (_case, key, make) => {
    await deviceA()
    const file = await make(await save())
    await emptyDevice()
    const before = await snapshot()
    await expect(parseDataFile(file)).rejects.toMatchObject({ key })
    expect(await snapshot()).toEqual(before)
  })

  it('changes nothing when the storage fills up part way', async () => {
    await deviceA()
    const file = await save()
    await emptyDevice()
    await fleetRepository.create(aircraft({ id: LOCAL_ID, registration: 'D-OTHR' }))
    const before = await snapshot()
    const setItem = Storage.prototype.setItem
    let written = 0
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
      if (key === DRAFT && written++ === 0) throw new DOMException('full', 'QuotaExceededError')
      setItem.call(this, key, value)
    })
    await expect(restore(file)).rejects.toMatchObject({ key: 'data.err.full' })
    full.mockRestore()
    expect(written).toBe(1)
    expect(await snapshot()).toEqual(before)
  })

  it('changes nothing when the fleet write fails after the preparations were written', async () => {
    await deviceA()
    const file = await save()
    await emptyDevice()
    const before = await snapshot()
    const write = vi.spyOn(fleetRepository, 'writeRawRows').mockRejectedValueOnce(new Error('aborted'))
    await expect(restore(file)).rejects.toMatchObject({ key: 'data.err.write' })
    write.mockRestore()
    expect(await snapshot()).toEqual(before)
  })

  it('undoes an interrupted restore at the next start', async () => {
    localStorage.setItem(PLAN, JSON.stringify(emptyFlightPlan()))
    localStorage.setItem(LIBRARY, 'previous')
    await fleetRepository.create(aircraft())
    const before = await snapshot()
    // The tab closes after the writes: the journal is never removed.
    const remove = vi.spyOn(IDBObjectStore.prototype, 'delete').mockImplementationOnce(() => new Promise(() => {}) as never)
    const write = vi.spyOn(fleetRepository, 'writeRawRows').mockImplementationOnce(() => new Promise(() => {}))
    void writeAllOrNothing({ local: { [LIBRARY]: 'half', [SESSION]: 'half' }, fleet: [{ id: ID }, { id: 'new' }] })
    await vi.waitFor(() => expect(write).toHaveBeenCalled())
    write.mockRestore()
    remove.mockRestore()
    expect(localStorage.getItem(LIBRARY)).toBe('half')
    await recoverInterruptedRestore()
    expect(await snapshot()).toEqual(before)
    expect(restoreNotice.value).toBe('data.undone')
    expect(indexedDB.databases && (await indexedDB.databases()).some((db) => db.name === RESTORE_DB_NAME)).toBe(true)
    restoreNotice.value = null
    await recoverInterruptedRestore()
    expect(restoreNotice.value).toBeNull()
  })

  it('refuses when the device data changed after the list was shown', async () => {
    await deviceA()
    const file = await save()
    const incoming = await parseDataFile(file)
    const seen = await planRestore(incoming)
    localStorage.setItem(SESSION, JSON.stringify(session(99)))
    await expect(applyRestore(incoming, {}, seen.basis)).rejects.toMatchObject({ key: 'data.err.changed' })
    expect(stored(SESSION).stations[0].weight).toBe(99)
  })

  it('never writes over data this build cannot read', async () => {
    await deviceA()
    const file = await save()
    localStorage.setItem(LIBRARY, '{"version":9}')
    await expect(planRestore(await parseDataFile(file))).rejects.toMatchObject({ key: 'data.err.localUnreadable' })
  })

  it('keeps the preparation through the one verification a restored aircraft needs', async () => {
    await deviceA()
    const file = await save()
    await emptyDevice()
    await restore(file)
    const fleet = useFleetStore()
    await fleet.loadAll()
    const verified = await fleet.verifyProfile(ID, loadRestoredSignoffs()[ID]!)
    expect(verified.id).not.toBe(ID)
    expect(stored(SESSION)).toMatchObject({ aircraftId: verified.id })
    expect(Object.keys(stored(DRAFT).drafts)).toEqual([verified.id])
    expect(stored(DRAFT).drafts[verified.id].aircraftId).toBe(verified.id)
    expect(stored(SLOT).session.aircraftId).toBe(verified.id)
    expect(stored(STASH)).toBeNull()
    expect(loadRestoredSignoffs()).toEqual({})
  })
})

describe('change since the last copy', () => {
  it('ignores save times, the selection and untouched loads, and sees every real change', async () => {
    await deviceA()
    const before = await deviceDigest()
    localStorage.setItem(SESSION, JSON.stringify({ ...session(82), savedAt: '2026-04-01T00:00:00Z' }))
    localStorage.setItem(DRAFT, JSON.stringify({ version: 1, drafts: { [ID]: { ...draft('60'), savedAt: '2026-04-01T00:00:00Z' } } }))
    localStorage.setItem(STASH, JSON.stringify({ [LOCAL_ID]: { ...session(0, LOCAL_ID), stations: [{ index: 0, weight: 0, touched: false, verified: false }] } }))
    expect(await deviceDigest()).toBe(before)

    const changes: (() => unknown)[] = [
      () => localStorage.setItem(SESSION, JSON.stringify(session(83))),
      () => localStorage.setItem(DRAFT, JSON.stringify({ version: 1, drafts: { [ID]: draft('61') } })),
      () => localStorage.setItem(PLAN, JSON.stringify({ ...plan(), alternateMinutes: '25' })),
      () => localStorage.setItem(LIBRARY, serializeAerodromes(groupRunwayRecords([runway('EDAA', '09', 950)]))),
      () => fleetRepository.update(aircraft({ model: 'Other' })),
    ]
    let last = before
    for (const change of changes) {
      await change()
      const next = await deviceDigest()
      expect(next).not.toBe(last)
      last = next
    }
  })
})

describe('a preparation the app filled by itself is not an entry', () => {
  const point = aircraft().loadPoints[0]!
  const loadPoints = [
    point,
    { ...point, name: 'Baggage', kind: 'baggage', occupancy: undefined, defaultQuantity: 5 },
    { ...point, name: 'Fuel', kind: 'fuel', occupancy: undefined, unit: 'L', fuelTank: { fuelType: 'AvGas 100LL', usableCapacity: 100, unusableFuel: 3, density: 0.72, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] } },
  ] as AircraftProfile['loadPoints']

  /** The real stores: select the aircraft, let autosave write, and change what the case says. */
  async function prepare(change: (store: ReturnType<typeof useMassBalanceStore>) => void = () => {}) {
    const persistence = useSessionPersistenceStore()
    persistence.startWatching()
    const store = useMassBalanceStore()
    store.loadProfile(aircraft({ loadPoints }) as unknown as AircraftContext)
    await nextTick()
    change(store)
    await nextTick()
    persistence.flushPendingSave()
    await vi.waitFor(() => expect(stored(SESSION)?.stations).toHaveLength(3))
    return store
  }

  it.each([
    ['only selected', () => {}],
    ['loads reset', (store: ReturnType<typeof useMassBalanceStore>) => store.resetPayload()],
    ['a load typed and taken back', (store: ReturnType<typeof useMassBalanceStore>) => { store.updateStationWeight(0, 80); store.updateStationWeight(0, 0) }],
  ])('%s: no change since the copy', async (_name, change) => {
    await fleetRepository.create(aircraft({ loadPoints }))
    const before = await deviceDigest()
    await prepare(change)
    // The app itself marks stations as touched.
    expect(stored(SESSION).stations.some((station: { touched: boolean }) => station.touched)).toBe(true)
    expect(await deviceDigest()).toBe(before)
  })

  it.each([[0, 80], [0, Number.NaN], [1, 0], [2, 40]])('station %i set to %s is a change', async (index, weight) => {
    await fleetRepository.create(aircraft({ loadPoints }))
    const before = await deviceDigest()
    await prepare((store) => store.updateStationWeight(index, weight))
    expect(await deviceDigest()).not.toBe(before)
  })

  it('announces dropped loads only for loads that were entered', async () => {
    await fleetRepository.create(aircraft())
    const bare = await save()
    await fleetRepository.update(aircraft({ loadPoints }))
    const dropped = async () => (await planRestore(await parseDataFile(bare), { [`aircraft:${ID}`]: 'file' })).items[0]!.loadsDropped
    const store = await prepare()
    expect(await dropped()).toBeUndefined()
    store.updateStationWeight(0, 80)
    await nextTick()
    useSessionPersistenceStore().flushPendingSave()
    await vi.waitFor(async () => expect(await dropped()).toBe(true))
  })
})

describe('the preview names what the restore drops', () => {
  const stations = [{ ...aircraft().loadPoints[0]!, name: 'Other seat' }]

  it('a return flight that no longer fits a kept aircraft, and loads of a replaced one', async () => {
    await deviceA()
    const file = await save()
    await fleetRepository.update(aircraft({ loadPoints: stations }))
    localStorage.removeItem(RUNWAY)
    localStorage.removeItem(SLOT)
    const incoming = await parseDataFile(file)
    const item = async (choices: Choices, kind: string) => (await planRestore(incoming, choices)).items.find((entry) => entry.kind === kind)!
    expect((await item({ 'flight:current': 'file' }, 'flight')).returnDropped).toBe(true)
    expect((await item({}, 'flight')).returnDropped).toBeUndefined()
    // The file's aircraft fits the return flight again.
    expect((await item({ 'flight:current': 'file', [`aircraft:${ID}`]: 'file' }, 'flight')).returnDropped).toBeUndefined()

    localStorage.removeItem(DRAFT)
    localStorage.setItem(SESSION, JSON.stringify(session(90)))
    // Without the file's preparation for this aircraft, replacing it removes the loads here.
    const bare = await parseDataFile(await altered(file, (body) => { body.sessions = []; body.drafts = [] }))
    const replaced = await planRestore(bare, { [`aircraft:${ID}`]: 'file' })
    expect(replaced.items.find((entry) => entry.kind === 'aircraft')!.loadsDropped).toBe(true)
    expect((await planRestore(bare)).items.find((entry) => entry.kind === 'aircraft')!.loadsDropped).toBeUndefined()
  })

  it('the parts the file lists as left out', async () => {
    await deviceA()
    const file = await altered(await save(), (body) => { body.omissions = ['Unreadable aircraft profile'] })
    expect((await parseDataFile(file)).omissions).toEqual(['Unreadable aircraft profile'])
  })
})

describe('the weather station of an aerodrome', () => {
  function pickStation() {
    const library = recoverAerodromes(localStorage.getItem(LIBRARY))!
    localStorage.setItem(LIBRARY, serializeAerodromes(setWeatherStation(library, { aerodrome: 'EDAA', icao: 'EDAA' }, 'ZZZM')!))
    localStorage.setItem(RUNWAY, JSON.stringify({ ...stored(RUNWAY), runway: { ...stored(RUNWAY).runway, weatherStation: 'ZZZM' } }))
  }
  const stations = () => aerodromeRecords(recoverAerodromes(localStorage.getItem(LIBRARY))!).map((record) => record.runway.weatherStation)

  it('travels with the data copy to an empty device', async () => {
    await deviceA()
    pickStation()
    const file = await save()
    await emptyDevice()
    await restore(file)
    expect(stations()).toEqual(['ZZZM', undefined, undefined])
    expect(stored(RUNWAY).runway.weatherStation).toBe('ZZZM')
    expect((await planRestore(await parseDataFile(file))).items.every((item) => item.state === 'same')).toBe(true)
  })

  it('is a difference the pilot decides when only one side has it', async () => {
    await deviceA()
    const without = await save()
    pickStation()
    const seen = await planRestore(await parseDataFile(without))
    expect(seen.items.find((item) => item.key === 'aerodrome:edaa')?.state).toBe('conflict')
    await restore(without)
    expect(stations()[0]).toBe('ZZZM')
    await restore(without, { 'aerodrome:edaa': 'file' })
    expect(stations()).toEqual([undefined, undefined, undefined])
    expect(stored(RUNWAY).runway.weatherStation).toBeUndefined()
  })
})
