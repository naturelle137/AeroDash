import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { effectScope } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import MassBalanceView from '../MassBalanceView.vue'
import MbPrintPreview from '@/modules/export/MbPrintPreview.vue'
import type { MbPrintSource } from '@/modules/export/mb-print'
import { usePressureAltitudeInput } from '@/modules/performance/composables/pressure-altitude-input'
import { useLocale } from '@/shared/i18n/locale'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import { loadRecentAirports } from '@/modules/airport/services/recent-airports.repository'
import { useFlightPlanStore } from '@/modules/flight-plan/stores/flight-plan.store'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import { useWeatherInputsStore } from '@/modules/weather/stores/weather-inputs.store'
import { testPohAircraft } from '../../../../../tests/fixtures/poh-aircraft'

vi.mock('@/modules/aircraft/services/fleet.repository', () => ({
  fleetRepository: { findAll: vi.fn<() => Promise<never[]>>().mockResolvedValue([]) },
}))

// Each case mounts the whole view; a timeout under load would leak its requests into the next case.
vi.setConfig({ testTimeout: 30_000 })

// Synthetic strips, station and report; not real aerodromes.
const NOW = new Date('2026-11-21T17:00:00Z')
const METAR = { raw: 'ZZZM 211650Z 27008KT 12/08 Q0998', station: 'ZZZM', reportTime: '2026-11-21T16:50:00Z', reportTimeKnown: true }
let requests: string[] = []

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  vi.useFakeTimers({ toFake: ['Date'] }).setSystemTime(NOW)
  requests = []
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    requests.push(url.split('/').pop()!)
    // The service answers 404 for a station it has no weather for.
    if (!url.endsWith('/ZZZM')) return { ok: false, status: 404 }
    return { ok: true, body: new Response(JSON.stringify({ metar: METAR, taf: null })).body }
  }))
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); useLocale().setLocale('en') })

function saveRunway(icao: string): void {
  const runway = useManualRunwayStore()
  runway.load()
  Object.assign(runway.draft, { icao, noIcao: !icao, airportName: icao ? '' : 'Testwiese', designator: '27', heading: '270', headingReference: 'true', variation: '0', variationDirection: 'E', tora: '1000', lda: '900', fieldElevation: '900', fieldElevationUnit: 'ft', surfaceType: 'paved', surfaceCondition: 'dry', slope: '0' })
  expect(runway.save()).toBe(true)
}

async function open(): Promise<VueWrapper> {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: MassBalanceView }, { path: '/fleet', name: 'fleet', component: { template: '<div />' } }] })
  const wrapper = mount(MassBalanceView, { global: { plugins: [router] } })
  await flushPromises()
  return wrapper
}
const tap = async (view: VueWrapper, selector: string) => { await view.get(selector).trigger(selector.includes('form') || selector.includes('station-ask') ? 'submit' : 'click'); await flushPromises(); await flushPromises() }
const ask = '[data-testid=weather-station-ask]'
const use = async (view: VueWrapper) => { await view.findAll('.proposal button')[0]!.trigger('click'); await flushPromises() }
const source = (view: VueWrapper) => view.findComponent(MbPrintPreview).props('source') as MbPrintSource

async function setup(icao: string): Promise<VueWrapper> {
  useMassBalanceStore().loadProfile({ ...testPohAircraft(), status: 'verified' } as never)
  saveRunway(icao)
  useFlightPlanStore().local = true
  return open()
}

describe('an aerodrome without its own report', () => {
  it.each([['', 'Testwiese', []], ['ZZZA', 'ZZZA', ['ZZZA']]] as const)(
    'asks for a station once, stores it and names it everywhere (indicator "%s")', async (icao, name, first) => {
      const view = await setup(icao)
      expect(view.find(ask).exists()).toBe(false)
      await tap(view, '.weather-all')
      expect(requests).toEqual(first)
      // Nothing is filled in or suggested.
      expect((view.get('#weather-picked-station').element as HTMLInputElement).value).toBe('')
      await view.get('#weather-picked-station').setValue('zzzm')
      await tap(view, ask)
      expect(view.find(ask).exists()).toBe(false)
      expect(requests).toEqual([...first, 'ZZZM'])
      expect(loadRecentAirports()![0]!.runway.weatherStation).toBe('ZZZM')
      expect(view.get('[data-testid=weather-station-note]').text()).toBe(`Weather station ZZZM, not ${name} itself.`)
      // The report is offered, never applied, and another station's rain or wind never changes the runway.
      expect(useWeatherInputsStore().qnh.qnh).toBe('')
      await use(view)
      expect(useWeatherInputsStore().qnh.qnh).toBe('998')
      const note = `from weather station ZZZM, not ${name} itself`
      expect(view.get('[data-testid=weather-station-source]').text()).toContain(note)
      expect(JSON.stringify(source(view).decision)).toContain(note)
      const departure = source(view).appendix!.aerodromes[0]!
      expect(departure.source).toContain(note)
      // QNH as reported, elevation of the aerodrome of the flight: 900 ft + (1013.25 − 998) hPa.
      const altitude = effectScope().run(() => usePressureAltitudeInput())!
      expect(altitude.resolution.value).toMatchObject({ status: 'ready', method: 'qnh-elevation' })
      // 900 ft field elevation plus the 15.25 hPa below standard; a sea-level or station elevation would not land here.
      const resolved = altitude.resolution.value
      const feet = resolved.status === 'ready' ? resolved.displayFt : null
      expect(feet !== null && feet > 1300 && feet < 1340).toBe(true)
      useLocale().setLocale('de')
      await flushPromises()
      expect(view.get('[data-testid=weather-station-note]').text()).toBe(`Wetterstation ZZZM, nicht ${name} selbst.`)
      expect(source(view).appendix!.aerodromes[0]!.source).toContain(`von der Wetterstation ZZZM, nicht von ${name} selbst`)
      view.unmount()

      // The next preparation: one tap, no question.
      setActivePinia(createPinia())
      useMassBalanceStore().loadProfile({ ...testPohAircraft(), status: 'verified' } as never)
      requests = []
      const again = await open()
      await tap(again, '.weather-all')
      expect(requests).toEqual(['ZZZM'])
      expect(again.find(ask).exists()).toBe(false)
      again.unmount()
    })

  it('drops the values of a station the pilot removes and keeps typed ones', async () => {
    const view = await setup('')
    await tap(view, '.weather-all')
    await view.get('#weather-picked-station').setValue('ZZZM')
    await tap(view, ask)
    await use(view)
    const inputs = useWeatherInputsStore()
    inputs.temperature = '20'
    expect(useManualRunwayStore().setWeatherStation(useFlightPlanStore().departure!.runway, null)).toBe(true)
    await flushPromises()
    expect([inputs.qnh.qnh, inputs.wind.windSpeed, inputs.temperature]).toEqual(['', '', '20'])
    expect(view.find('[data-testid=weather-station-note]').exists()).toBe(false)
    expect(view.find('[data-testid=weather-station-source]').exists()).toBe(false)
    expect(loadRecentAirports()![0]!.runway.weatherStation).toBeUndefined()
    view.unmount()
  })

  it('says for a stored station without report where to change it', async () => {
    const view = await setup('')
    await tap(view, '.weather-all')
    await view.get('#weather-picked-station').setValue('ZZZN')
    await tap(view, ask)
    expect(requests).toEqual(['ZZZN'])
    expect(view.text()).toContain('No METAR available for this station.')
    expect(view.text()).toContain('The weather station can be changed or removed in the aerodrome library.')
    expect(view.find(ask).exists()).toBe(false)
    view.unmount()
  })

  it.each([
    ['a server error', async () => ({ ok: false, status: 503 })],
    ['a network failure', async () => { throw new TypeError('offline') }],
  ])('does not ask for a station after %s', async (_name, answer) => {
    vi.stubGlobal('fetch', vi.fn(answer))
    const view = await setup('ZZZA')
    await tap(view, '.weather-all')
    expect(view.text()).toContain('METAR retrieval failed or is unavailable.')
    expect(view.find(ask).exists()).toBe(false)
    view.unmount()
  })

  it('names no weather station for a model forecast of the aerodrome\'s own place', async () => {
    const view = await setup('')
    useWeatherInputsStore().copyRetrieved('temperature', { temperature: '12' }, 'Open-Meteo model forecast for Testwiese (requested 48.0, 8.0; model grid 48.0, 8.0), valid 2026-11-21T18:00:00Z, retrieved 2026-11-21T17:00:00Z; model issue time unavailable')
    await flushPromises()
    expect(useWeatherInputsStore().temperature).toBe('12')
    expect(view.find('[data-testid=weather-station-source]').exists()).toBe(false)
    expect(JSON.stringify(source(view).decision)).not.toContain('weather station TESTWIESE')
    view.unmount()
  })

  it.each(['ZZ', 'ZZZA'])('refuses "%s" as the station of ZZZA', async (value) => {
    const view = await setup('ZZZA')
    await tap(view, '.weather-all')
    await view.get('#weather-picked-station').setValue(value)
    await tap(view, ask)
    expect(view.get(ask).text()).toContain('another station')
    expect(requests).toEqual(['ZZZA'])
    expect(loadRecentAirports()![0]!.runway.weatherStation).toBeUndefined()
    view.unmount()
  })

  it('keeps the station and the verification when the departure is saved again', async () => {
    const view = await setup('')
    const runway = useManualRunwayStore()
    runway.draft.source = 'Synthetic chart'
    expect(runway.save()).toBe(true)
    expect(runway.verifyCurrent()).toBe(true)
    const verified = runway.saved!.verifiedFields
    expect(runway.setWeatherStation(runway.saved!.runway, 'ZZZM')).toBe(true)
    expect(runway.saved!.verifiedFields).toEqual(verified)
    expect(runway.hasUnsavedChanges).toBe(false)
    runway.draft.tora = '1100'
    expect(runway.save()).toBe(true)
    expect(runway.saved!.runway.weatherStation).toBe('ZZZM')
    // A runway from a plan file names no station: the stored one stays.
    const { weatherStation: _station, ...plain } = runway.saved!.runway
    runway.selectRecent({ ...runway.saved!, runway: plain })
    expect(runway.saved!.runway.weatherStation).toBe('ZZZM')
    // A runway typed for another strip never inherits it.
    runway.draft.airportName = 'Andere Wiese'
    expect(runway.save()).toBe(true)
    expect(runway.saved!.runway.weatherStation).toBeUndefined()
    view.unmount()
  })
})
