import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import MassBalanceView from '../MassBalanceView.vue'
import MbPrintPreview from '@/modules/export/MbPrintPreview.vue'
import type { BriefingAppendix } from '@/modules/export/briefing-appendix'
import type { MbPrintSource } from '@/modules/export/mb-print'
import { useLocale } from '@/shared/i18n/locale'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import { useFlightPlanStore } from '@/modules/flight-plan/stores/flight-plan.store'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import { useAlternateWeatherStore, useDestinationWeatherStore, useWeatherInputsStore, type WeatherInputsStore } from '@/modules/weather/stores/weather-inputs.store'
import { testPohAircraft } from '../../../../../tests/fixtures/poh-aircraft'

vi.mock('@/modules/aircraft/services/fleet.repository', () => ({
  fleetRepository: { findAll: vi.fn<() => Promise<never[]>>().mockResolvedValue([]) },
}))

beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })

// Synthetic aerodromes; wiring evidence only.
function saveRunway(icao: string, slopePercent: string, slopeDirection = ''): void {
  const runway = useManualRunwayStore()
  runway.load()
  Object.assign(runway.draft, { icao, designator: '27', heading: '270', headingReference: 'true', variation: '0', variationDirection: 'E', tora: '1000', lda: '900', fieldElevation: '100', surfaceType: 'paved', surfaceCondition: 'dry', slope: slopePercent, slopeDirection })
  expect(runway.save()).toBe(true)
}

type Reference = 'true' | 'magnetic' | 'not-stated'

function enter(store: WeatherInputsStore, reference: Reference): void {
  store.temperature = '15'
  Object.assign(store.qnh, { qnh: '1013', qnhUnit: 'hPa' })
  Object.assign(store.wind, { windDirection: '270', windSpeed: '5' })
  store.windReference = reference
}

async function appendixOf(enterWeather: () => void): Promise<{ rows: (icao: string) => Record<string, string[]>; unmount: () => void }> {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: MassBalanceView }, { path: '/fleet', name: 'fleet', component: { template: '<div />' } }] })
  const wrapper = mount(MassBalanceView, { global: { plugins: [router] } })
  await flushPromises()
  enterWeather()
  await flushPromises()
  const appendix = (wrapper.findComponent(MbPrintPreview).props('source') as { appendix: BriefingAppendix }).appendix
  return {
    rows: (icao) => {
      const rows: Record<string, string[]> = {}
      for (const row of appendix.aerodromes.find(item => item.title.includes(icao))!.rows) (rows[row.id!] ??= []).push(row.value)
      return rows
    },
    unmount: () => wrapper.unmount(),
  }
}

function setup(): void {
  useMassBalanceStore().loadProfile({ ...testPohAircraft(), status: 'verified' } as never)
  saveRunway('DEST', '2', 'up')
  saveRunway('ALTN', '1.5', 'down')
  saveRunway('HOME', '0')
  const plan = useFlightPlanStore()
  const record = (icao: string) => plan.library.find(item => item.runway.aerodrome === icao)!
  plan.selectDeparture(record('HOME'))
  plan.local = false
  plan.selectDestination(record('DEST'))
  plan.selectAlternate(record('ALTN'))
}

describe('Briefing appendix inputs per aerodrome', () => {
  it.each<[Reference, Reference, Reference]>([['true', 'magnetic', 'not-stated'], ['magnetic', 'not-stated', 'true'], ['not-stated', 'true', 'magnetic']])(
    'prints the chosen wind reference (%s, %s, %s) and the declared slope used by the calculation', async (departure, destination, alternate) => {
      setup()
      const view = await appendixOf(() => {
        enter(useWeatherInputsStore(), departure)
        enter(useDestinationWeatherStore(), destination)
        enter(useAlternateWeatherStore(), alternate)
      })
      const word = { true: 'true', magnetic: 'magnetic', 'not-stated': 'reference not stated' } as const
      for (const [icao, reference, slope] of [['HOME', departure, '0'], ['DEST', destination, '2'], ['ALTN', alternate, '-1.5']] as const) {
        const rows = view.rows(icao)
        expect(rows.wind).toEqual([`270° ${word[reference]}, 5 kt`])
        expect(rows.slopeInput).toEqual([`${slope} % (pilot-entered or copied)`])
      }
      view.unmount()
    })

  it('prints true for retrieved wind at every aerodrome', async () => {
    setup()
    const view = await appendixOf(() => {
      for (const store of [useWeatherInputsStore(), useDestinationWeatherStore(), useAlternateWeatherStore()]) {
        enter(store, 'magnetic')
        store.copyRetrieved('wind', { wind: { direction: '270', speed: '5', unit: 'kt' } } as never, 'Synthetic retrieval')
      }
    })
    for (const icao of ['HOME', 'DEST', 'ALTN']) expect(view.rows(icao).wind).toEqual(['270° true, 5 kt'])
    view.unmount()
  })
})

describe('Flight Prep condition notes in German', () => {
  afterEach(() => { useLocale().setLocale('en') })
  it('keeps the decimal comma of a temperature that is already written in German', async () => {
    useLocale().setLocale('de')
    setup()
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: MassBalanceView }, { path: '/fleet', name: 'fleet', component: { template: '<div />' } }] })
    const wrapper = mount(MassBalanceView, { global: { plugins: [router] } })
    await flushPromises()
    for (const store of [useWeatherInputsStore(), useDestinationWeatherStore(), useAlternateWeatherStore()]) {
      enter(store, 'true')
      store.temperature = '12.5'
    }
    await flushPromises()
    const text = JSON.stringify((wrapper.findComponent(MbPrintPreview).props('source') as MbPrintSource).decision)
    expect(text).toContain('12,5 °C')
    expect(text).not.toContain('12.5')
    wrapper.unmount()
  })
})
