import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { _resetFleetDbHandleForTest } from '@/modules/aircraft/services/fleet.repository'
import PrivacyView from '@/views/PrivacyView.vue'
import { MANUAL_RUNWAY_STORAGE_KEY } from '../services/manual-runway.repository'
import { useManualRunwayStore } from './manual-runway.store'

beforeEach(() => {
  // The declared expiry dates below are fixed, so the clock is too.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-01T12:00:00.000Z') })
  Object.defineProperty(globalThis, 'indexedDB', { value: new IDBFactory(), configurable: true })
  _resetFleetDbHandleForTest()
  localStorage.clear()
  setActivePinia(createPinia())
})

afterEach(() => { vi.useRealTimers() })

// Synthetic values only; no published aerodrome declaration.
function enter(store: ReturnType<typeof useManualRunwayStore>) {
  Object.assign(store.draft, {
    icao: 'TEST', designator: '18', toraUnit: 'ft', tora: '3280', lda: '1000', ldaUnit: 'm',
    fieldElevation: '-100', fieldElevationUnit: 'ft', surfaceType: 'unpaved', surfaceCondition: 'damaged-turf',
  })
}

it('restores the exact original values and units in a fresh session', () => {
  const store = useManualRunwayStore()
  store.load()
  enter(store)
  expect(store.save(new Date('2026-11-12T08:00:00.000Z'))).toBe(true)
  expect(store.current?.display).toEqual({ toraM: '999.7', ldaM: '1000.0', fieldElevationM: '-30.5', fieldElevationFt: '-100.0' })

  setActivePinia(createPinia())
  const reloaded = useManualRunwayStore()
  reloaded.load()
  expect(reloaded.saved?.savedAt).toBe('2026-11-12T08:00:00.000Z')
  expect(reloaded.draft).toMatchObject({ toraUnit: 'ft', tora: '3280', lda: '1000', ldaUnit: 'm', fieldElevation: '-100', fieldElevationUnit: 'ft' })
  expect(reloaded.current).not.toBeNull()
  reloaded.draft.fieldElevationUnit = 'm'
  expect(reloaded.current).toBeNull()
  expect(reloaded.hasUnsavedChanges).toBe(true)
})

it.each(['{broken', JSON.stringify({ schemaVersion: 99 })])('preserves an unreadable current declaration when selecting history', (raw) => {
  const store = useManualRunwayStore()
  store.load()
  enter(store)
  expect(store.save()).toBe(true)
  const recent = store.recent[0]!
  localStorage.setItem(MANUAL_RUNWAY_STORAGE_KEY, raw)
  store.selectRecent(recent)
  expect(localStorage.getItem(MANUAL_RUNWAY_STORAGE_KEY)).toBe(raw)
  expect(store.notice).toContain('saved entry was preserved')
  expect(store.storageError).toBeTruthy()
})

it('is erased by the real Privacy wipe in the same Pinia instance, not only in a fresh session', async () => {
  const store = useManualRunwayStore()
  store.load()
  enter(store)
  expect(store.save()).toBe(true)
  expect(store.current).not.toBeNull()

  // No new Pinia between wipe and revisit: the live store must not keep the erased record.
  const wrapper = mount(PrivacyView, { global: { stubs: { RouterLink: { template: '<a><slot /></a>' } } } })
  await flushPromises()
  await wrapper.find('[data-testid="wipe-request-btn"]').trigger('click')
  await wrapper.find('[data-testid="wipe-confirm-input"]').setValue('DELETE ALL DATA')
  await wrapper.find('[data-testid="wipe-confirm-btn"]').trigger('click')
  await vi.waitFor(() => expect(wrapper.find('[data-testid="privacy-wipe-notice"]').exists()).toBe(true))

  expect(localStorage.getItem(MANUAL_RUNWAY_STORAGE_KEY)).toBeNull()
  expect(useManualRunwayStore()).toBe(store)
  expect(store.saved).toBeNull()
  expect(store.current).toBeNull()
  expect(store.draft.icao).toBe('')
  expect(store.storageError).toBeNull()
  wrapper.unmount()

  setActivePinia(createPinia())
  const reloaded = useManualRunwayStore()
  reloaded.load()
  expect(reloaded.saved).toBeNull()
})

it('keeps the saved runway untouched by save/clear attempts during a demo and drops scratch edits', async () => {
  const { useMassBalanceStore } = await import('@/modules/mass-balance/stores/mass-balance.store')
  const mb = useMassBalanceStore()
  mb.$patch({ aircraft: { id: 'demo-test' } as never })
  const store = useManualRunwayStore()
  store.load()
  enter(store)
  expect(store.save(new Date('2026-11-12T08:00:00.000Z'))).toBe(true)
  const stored = localStorage.getItem(MANUAL_RUNWAY_STORAGE_KEY)

  mb.enterDemo()
  store.draft.tora = '1'
  expect(store.save()).toBe(false)
  expect(store.clear()).toBe(false)
  expect(localStorage.getItem(MANUAL_RUNWAY_STORAGE_KEY)).toBe(stored)
  mb.exitDemo()

  expect(localStorage.getItem(MANUAL_RUNWAY_STORAGE_KEY)).toBe(stored)
  expect(store.draft.tora).toBe('3280')
  expect(store.saved?.savedAt).toBe('2026-11-12T08:00:00.000Z')
})

it('does not match station weather for rejected ICAO input', () => {
  const store = useManualRunwayStore()
  store.load()
  store.draft.surfaceType = 'paved'
  store.updateWeather({ station: 'SSAB', time: '2026-11-21T16:30:00Z', liquid: true })
  for (const icao of ['ßab', 'ﬁab', '\u0000SSAB']) {
    store.draft.icao = icao
    expect(store.draft.surfaceCondition).toBe('')
    expect(store.weatherSurface).toBeNull()
  }
})

it('defaults only an empty matching runway and preserves a pilot override', () => {
  const store = useManualRunwayStore()
  store.load()
  store.draft.icao = 'EDDF'
  store.draft.surfaceType = 'paved'
  const report = { station: 'EDDF', time: '2026-11-21T16:30:00Z', liquid: true }
  store.updateWeather(report)
  expect(store.draft.surfaceCondition).toBe('wet')
  expect(store.weatherSurface?.station).toBe('EDDF')
  store.draft.surfaceCondition = 'dry'
  store.updateWeather(null)
  store.updateWeather(report)
  expect(store.draft.surfaceCondition).toBe('dry')
  expect(store.weatherSurface).toBeNull()
  store.draft.surfaceCondition = ''
  store.updateWeather(null)
  store.updateWeather(report)
  expect(store.draft.surfaceCondition).toBe('')
  store.load()
  store.draft.icao = 'EDDF'
  store.draft.surfaceType = 'paved'
  store.updateWeather(null)
  store.updateWeather(report)
  store.updateWeather(null)
  expect(store.draft.surfaceCondition).toBe('')
  store.draft.icao = 'EDDM'
  store.updateWeather(report)
  expect(store.draft.surfaceCondition).toBe('')
})

it('gives a strip without an ICAO indicator no automatic weather match', () => {
  const store = useManualRunwayStore()
  store.load()
  store.draft.noIcao = true
  store.draft.airportName = 'EDDF'
  store.draft.surfaceType = 'paved'
  store.updateWeather({ station: 'EDDF', time: '2026-11-21T16:30:00Z', liquid: true })
  expect(store.draft.surfaceCondition).toBe('')
  expect(store.weatherSurface).toBeNull()
})

it('drops a weather default when the indicator changes to another aerodrome', () => {
  const store = useManualRunwayStore()
  store.load()
  store.draft.icao = 'EDDF'
  store.draft.surfaceType = 'paved'
  store.updateWeather({ station: 'EDDF', time: '2026-11-21T16:30:00Z', liquid: true })
  expect(store.draft.surfaceCondition).toBe('wet')
  store.draft.icao = 'EDDM'
  expect(store.draft.surfaceCondition).toBe('')
  expect(store.weatherSurface).toBeNull()
})

it('persists weather provenance and removes it on a pilot surface override', () => {
  const store = useManualRunwayStore()
  store.load()
  enter(store)
  store.draft.surfaceCondition = ''
  store.load()
  Object.assign(store.draft, { icao: 'EDDF', designator: '18', tora: '1000', toraUnit: 'm', lda: '1000', ldaUnit: 'm', fieldElevation: '0', fieldElevationUnit: 'm', surfaceType: 'paved' })
  store.updateWeather({ station: 'EDDF', time: '2026-11-21T16:30:00.000Z', liquid: true })
  expect(store.save()).toBe(true)
  setActivePinia(createPinia())
  const restored = useManualRunwayStore()
  restored.load()
  expect(restored.current?.record.weatherSurface).toEqual({ station: 'EDDF', time: '2026-11-21T16:30:00.000Z' })
  const recent = restored.recent[0]!
  restored.draft.icao = 'TEST'
  expect(restored.save()).toBe(true)
  restored.selectRecent(recent)
  expect(restored.current?.record.weatherSurface).toEqual({ station: 'EDDF', time: '2026-11-21T16:30:00.000Z' })
  restored.draft.surfaceCondition = 'dry'
  expect(restored.save()).toBe(true)
  expect(restored.saved?.weatherSurface).toBeUndefined()
})

it('shares TAF defaults, retains METAR priority, and saves TAF validity without replacing pilot choices', () => {
  const store = useManualRunwayStore()
  store.load()
  Object.assign(store.draft, { icao: 'EDDF', designator: '18', tora: '1000', toraUnit: 'm', lda: '1000', ldaUnit: 'm', fieldElevation: '0', fieldElevationUnit: 'm', surfaceType: 'paved' })
  const forecast = { source: 'TAF' as const, station: 'EDDF', time: '2026-11-21T11:00:00.000Z', validFrom: '2026-11-21T12:00:00.000Z', validTo: '2026-11-22T18:00:00.000Z', liquid: true }
  store.updateForecast({ ...forecast, station: 'EDDM' })
  expect(store.draft.surfaceCondition).toBe('')
  store.updateForecast(forecast)
  expect(store.draft.surfaceCondition).toBe('wet')
  expect(store.weatherSurface?.source).toBe('TAF')
  store.updateWeather({ station: 'EDDF', time: forecast.time, liquid: true })
  expect(store.weatherSurface?.source).toBeUndefined()
  store.updateWeather(null)
  expect(store.weatherSurface?.source).toBe('TAF')
  store.updateForecast(null)
  expect(store.draft.surfaceCondition).toBe('')
  store.updateForecast(forecast)
  expect(store.save()).toBe(true)
  setActivePinia(createPinia())
  const restored = useManualRunwayStore()
  restored.load()
  expect(restored.current?.record.weatherSurface).toMatchObject({ source: 'TAF', validFrom: forecast.validFrom, validTo: forecast.validTo })
  restored.updateForecast(null)
  expect(restored.draft.surfaceCondition).toBe('wet')
  restored.draft.surfaceCondition = 'dry'
  restored.updateForecast(forecast)
  expect(restored.draft.surfaceCondition).toBe('dry')
  expect(restored.save()).toBe(true)
  expect(restored.saved?.weatherSurface).toBeUndefined()
})

it('retains a pilot confirmation of the suggested wet value after forecast withdrawal', () => {
  const store = useManualRunwayStore()
  store.load()
  store.draft.icao = 'EDDF'
  store.draft.surfaceType = 'paved'
  store.updateForecast({ station: 'EDDF', time: '2026-11-21T11:00:00Z', source: 'TAF', validFrom: '2026-11-21T12:00:00Z', validTo: '2026-11-21T18:00:00Z', liquid: true })
  expect(store.draft.surfaceCondition).toBe('wet')
  store.chooseSurface()
  store.updateForecast(null)
  expect(store.draft.surfaceCondition).toBe('wet')
  expect(store.weatherSurface).toBeNull()
})


it('suggests soft ground only for explicit grass and preserves pilot choice', () => {
  const store = useManualRunwayStore()
  store.load()
  store.draft.icao = 'EDDF'
  store.draft.surfaceType = 'grass'
  const report = { station: 'EDDF', time: '2026-11-21T16:30:00.000Z', liquid: true, heavy: true }
  store.updateWeather(report)
  expect(store.draft.surfaceCondition).toBe('soft-ground')
  store.draft.surfaceCondition = 'wet-grass'
  store.updateWeather(null)
  store.updateWeather(report)
  expect(store.draft.surfaceCondition).toBe('wet-grass')
  store.clear()
  store.draft.icao = 'EDDF'
  store.draft.surfaceType = 'unpaved'
  expect(store.draft.surfaceCondition).toBe('wet-unpaved')
})

function enterSourced(store: ReturnType<typeof useManualRunwayStore>) {
  enter(store)
  Object.assign(store.draft, { source: 'Synthetic source A', effectiveDate: '2026-01-01', expiryDate: '2026-12-31' })
}

it('persists a pilot verification with UTC time, bound to the record, and restores it', () => {
  const store = useManualRunwayStore()
  store.load()
  enterSourced(store)
  expect(store.canVerify).toBe(false)
  expect(store.save(new Date('2026-06-01T08:00:00.000Z'))).toBe(true)
  expect(store.verification.state).toBe('unverified')
  expect(store.verifyCurrent(new Date('2026-06-01T09:30:00.000Z'))).toBe(true)
  expect(store.verification).toEqual({ state: 'verified', verifiedAt: '2026-06-01T09:30:00.000Z' })
  setActivePinia(createPinia())
  const reloaded = useManualRunwayStore()
  reloaded.load()
  expect(reloaded.saved?.verifiedFields?.tora).toBe('2026-06-01T09:30:00.000Z')
  expect(reloaded.verification.state).toBe('verified')
})

it('preserves other fields across a field edit, save and reload', () => {
  const store = useManualRunwayStore()
  store.load()
  enterSourced(store)
  store.save(new Date('2026-06-01T08:00:00.000Z'))
  expect(store.verifyCurrent(new Date('2026-06-01T09:30:00.000Z'), 'tora')).toBe(true)
  expect(store.isFieldVerified('tora')).toBe(true)
  expect(store.isFieldVerified('lda')).toBe(false)
  store.toggleField('tora')
  expect(store.isFieldVerified('tora')).toBe(false)
  store.toggleField('tora')
  expect(store.isFieldVerified('tora')).toBe(true)
  expect(store.verifyCurrent(new Date('2026-06-01T09:31:00.000Z'))).toBe(true)
  store.draft.tora = '1100'
  store.save(new Date('2026-06-01T10:00:00.000Z'))
  expect(store.isFieldVerified('tora')).toBe(false)
  expect(store.isFieldVerified('lda')).toBe(true)
  setActivePinia(createPinia())
  const reloaded = useManualRunwayStore()
  reloaded.load()
  expect(reloaded.isFieldVerified('tora')).toBe(false)
  expect(reloaded.isFieldVerified('lda')).toBe(true)
})

it('clears the verification on any edit, even when the form is restored, and on a new save', () => {
  const store = useManualRunwayStore()
  store.load()
  enterSourced(store)
  store.save(new Date('2026-06-01T08:00:00.000Z'))
  store.verifyCurrent()
  const original = store.draft.source
  store.draft.source = 'Synthetic source B'
  store.draft.source = original
  expect(store.current).not.toBeNull()
  expect(store.verification.state).toBe('unverified')
  expect(JSON.parse(localStorage.getItem(MANUAL_RUNWAY_STORAGE_KEY)!).verification).toBeUndefined()
  store.verifyCurrent()
  store.draft.tora = '3000'
  store.save()
  expect(store.verification.state).toBe('unverified')
  expect(store.canVerify).toBe(true)
})

it('expires with the declared expiry date and cannot be set without a source or after expiry', () => {
  const store = useManualRunwayStore()
  store.load()
  enterSourced(store)
  store.save(new Date('2026-06-01T08:00:00.000Z'))
  store.verifyCurrent()
  store.today = '2026-12-31'
  expect(store.verification.state).toBe('verified')
  store.today = '2027-01-01'
  expect(store.verification.state).toBe('expired')
  expect(store.canVerify).toBe(false)
  store.draft.source = ''
  store.save()
  store.today = '2026-06-02'
  expect(store.canVerify).toBe(false)
})

it('keeps the runway unverified and reports the error when persistence fails', () => {
  const store = useManualRunwayStore()
  store.load()
  enterSourced(store)
  store.save(new Date('2026-06-01T08:00:00.000Z'))
  const before = localStorage.getItem(MANUAL_RUNWAY_STORAGE_KEY)
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full') })
  expect(store.verifyCurrent()).toBe(false)
  vi.restoreAllMocks()
  expect(store.verifyError).toContain('stays unverified')
  expect(store.verification.state).toBe('unverified')
  expect(store.storageError).toBeNull()
  expect(localStorage.getItem(MANUAL_RUNWAY_STORAGE_KEY)).toBe(before)
})

it('does not carry a verification into the recent airports list', () => {
  const store = useManualRunwayStore()
  store.load()
  enterSourced(store)
  store.save()
  store.verifyCurrent()
  const recent = store.recent[0]!
  expect(recent.verification).toBeUndefined()
  store.selectRecent(recent)
  expect(store.verification.state).toBe('unverified')
})
