import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { loadAerodromes } from '../services/recent-airports.repository'
import { useManualRunwayStore } from './manual-runway.store'

beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })

// Synthetic values only; no published aerodrome declaration.
function withDeparture() {
  const store = useManualRunwayStore()
  store.load()
  Object.assign(store.draft, {
    icao: 'TEST', designator: '07', heading: '70', toraUnit: 'm', tora: '900', ldaUnit: 'm', lda: '800',
    fieldElevation: '500', fieldElevationUnit: 'ft', surfaceType: 'paved', surfaceCondition: 'dry', source: 'Synthetic sheet',
  })
  expect(store.save()).toBe(true)
  return store
}

describe('opposite direction', () => {
  it('stores it in the same aerodrome, keeps the departure and survives a reload', () => {
    const store = withDeparture()
    expect(store.verifyCurrent()).toBe(true)
    expect(store.startOpposite(store.recent[0]!)).toBe(true)
    expect(store.saveOpposite()).toBe(false)
    Object.assign(store.draft, { tora: '850', lda: '750' })
    expect(store.saveOpposite()).toBe(true)
    expect(store.current?.record.runway.designator).toBe('07')
    expect(store.verification.state).toBe('verified')
    expect(loadAerodromes()).toHaveLength(1)

    setActivePinia(createPinia())
    const reloaded = useManualRunwayStore()
    reloaded.load()
    expect(reloaded.recent.map((record) => [record.runway.designator, record.runway.heading, record.runway.tora.value]).sort()).toEqual([['07', 70, 900], ['25', 250, 850]])
    expect(reloaded.canAddOpposite(reloaded.recent[0]!)).toBe(false)
  })

  it('carries a corrected shared value to the departure and withdraws only its verification', () => {
    const store = withDeparture()
    store.verifyCurrent()
    store.startOpposite(store.recent[0]!)
    Object.assign(store.draft, { tora: '850', lda: '750', fieldElevation: '520' })
    expect(store.saveOpposite()).toBe(true)
    expect(store.saved?.runway.fieldElevation.value).toBe(520)
    expect(store.draft.fieldElevation).toBe('520')
    expect(store.isFieldVerified('fieldElevation')).toBe(false)
    expect(store.isFieldVerified('tora')).toBe(true)
    expect(store.saved?.runway.tora.value).toBe(900)
  })

  it('carries an elevation edit of the departure to the opposite direction', () => {
    const store = withDeparture()
    store.startOpposite(store.recent[0]!)
    Object.assign(store.draft, { tora: '850', lda: '750' })
    store.saveOpposite()
    store.draft.fieldElevation = '540'
    expect(store.save()).toBe(true)
    expect(store.recent.map((record) => record.runway.fieldElevation.value)).toEqual([540, 540])
  })

  it('refuses a designator that is already saved and leaves the library as it was', () => {
    const store = withDeparture()
    store.startOpposite(store.recent[0]!)
    Object.assign(store.draft, { designator: '07', tora: '850', lda: '750' })
    expect(store.saveOpposite()).toBe(false)
    expect(store.recent).toHaveLength(1)
    expect(store.recent[0]!.runway.tora.value).toBe(900)
  })

  it.each<[string, Record<string, unknown>, Record<string, unknown>]>([
    ['ICAO indicator of another saved aerodrome', {}, { icao: 'TESU' }],
    ['ICAO indicator of an unsaved aerodrome', {}, { icao: 'TESV' }],
    ['airport name of a strip without ICAO', { noIcao: true, icao: '', airportName: 'Wiese' }, { airportName: 'Weide' }],
    ['ICAO choice', { noIcao: true, icao: '', airportName: 'TEST' }, { noIcao: false, icao: 'TEST' }],
  ])('refuses a changed %s and leaves the library as it was', (_name, own, changed) => {
    const store = withDeparture()
    Object.assign(store.draft, own)
    expect(store.save()).toBe(true)
    const origin = store.saved!.runway
    expect(store.startEntry('destination')).toBe(true)
    Object.assign(store.draft, {
      icao: 'TESU', designator: '25', toraUnit: 'm', tora: '700', ldaUnit: 'm', lda: '600',
      fieldElevation: '100', fieldElevationUnit: 'ft', surfaceType: 'paved', surfaceCondition: 'dry',
    })
    expect(store.saveEntry()).not.toBeNull()
    const before = loadAerodromes()

    expect(store.startOpposite(store.recent.find((record) => record.runway.aerodrome === origin.aerodrome && record.runway.designator === '07')!)).toBe(true)
    Object.assign(store.draft, { tora: '850', lda: '750', ...changed })
    expect(store.saveOpposite()).toBe(false)
    expect(store.notice).toContain('same aerodrome')
    expect(store.oppositeOf).not.toBeNull()
    expect(loadAerodromes()).toEqual(before)
    expect(store.saved?.runway).toEqual(origin)
  })

  it('leaves everything unchanged when cancelled', () => {
    const store = withDeparture()
    store.startOpposite(store.recent[0]!)
    store.cancelEntry()
    expect(store.oppositeOf).toBeNull()
    expect(store.draft.designator).toBe('07')
    expect(store.recent).toHaveLength(1)
  })
})
