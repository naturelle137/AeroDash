/**
 * Flight Preparation — card order and visible units across every numeric
 * input and result (REQ-UI-042, REQ-UI-043, REQ-UQ-005). Synthetic aircraft.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import { effectScope } from 'vue'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import WeatherPanel from '@/modules/weather/WeatherPanel.vue'
import { testPohAircraft } from '../../../../../tests/fixtures/poh-aircraft'
import PerformanceStepPanel from '@/modules/performance/components/PerformanceStepPanel.vue'
import { usePerformanceStep } from '@/modules/performance/composables/performance-step'
import MassBalanceView from '../MassBalanceView.vue'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import type { AircraftContext } from '@/modules/mass-balance/stores/mass-balance.types'
import type { AircraftProfile } from '@/core/adapters/aircraft.schema'

vi.mock('@/modules/aircraft/services/fleet.repository', () => ({
  fleetRepository: {
    findAll: vi.fn<() => Promise<AircraftProfile[]>>().mockResolvedValue([]),
    create: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
    update: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
    deleteById: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
    findById: vi.fn<() => Promise<AircraftProfile | undefined>>().mockResolvedValue(undefined),
    openDB: vi.fn<() => Promise<IDBDatabase>>().mockResolvedValue({} as IDBDatabase),
  },
}))

const envelope = [
  { armOrMoment: 1.7, mass: 400 }, { armOrMoment: 1.7, mass: 700 },
  { armOrMoment: 2.0, mass: 700 }, { armOrMoment: 2.0, mass: 400 },
]
const profile: AircraftContext = {
  id: 'units-order',
  registration: 'D-TEST',
  manufacturer: 'TestCo',
  model: 'Synthetic',
  sourceUnit: 'kg-m',
  weighingReports: [{ basicEmptyMass: 433, emptyCg: 1.877, weighingDate: '2025-01-01', validFrom: '2025-01-01' }],
  loadPoints: [
    { name: 'Pilot', arm: 1.8, armLookup: [], operationalLimit: 200, defaultQuantity: 80, unit: 'kg', allowableCategories: ['Normal'], fuelTank: null },
    { name: 'Fuel', arm: 2, armLookup: [], operationalLimit: 100, defaultQuantity: 50, unit: 'L', allowableCategories: ['Normal'],
      fuelTank: { unusableFuel: 1, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] } },
  ],
  certificationCategories: [{ category: 'Normal', maxTakeoffMass: 630, maxZeroFuelMass: 600, graphType: 'arm', envelope }],
}

const UNIT = /(?:^|[\s(/,])(?:kg|lb|nm|km|mi|lbs|L|USG|kWh|kW|min|kt|km\/h|mph|m\/s|hPa|inHg|mmHg|ft|m)(?=$|[\s),/;.:])|°|%|multiplier|factor/i

// Fields that hold text, dates or identifiers, not quantities.
const NON_NUMERIC = /^(?:performance-takeoff-\w+-source|performance-landing-\w+-source|manual-runway-(?:aerodrome|designator|surface-\w+)|runway-source|weather-icao|taf-icao)$/

function textOf(element: Element): string {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
  const parts: string[] = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) parts.push(node.textContent ?? '')
  return parts.join(' ').replace(/\s+/g, ' ')
}
function quantityFields(root: Element): HTMLInputElement[] {
  return [...root.querySelectorAll<HTMLInputElement>('input')].filter(input =>
    (input.type === 'text' || input.type === 'range') && !NON_NUMERIC.test(input.id) &&
    (input.getAttribute('inputmode') !== null || input.type === 'range'))
}
/** The smallest ancestor holding this quantity field and no other, so a
 *  neighbour's unit cannot satisfy it. */
function fieldContainer(input: HTMLInputElement, all: HTMLInputElement[]): Element {
  // A loading station's slider shares the station's unit with its field.
  const station = input.closest('.mass-station-input')
  if (station) return station
  let node: Element = input
  while (node.parentElement && !all.some(other => other !== input && node.parentElement!.contains(other))) node = node.parentElement
  return node
}

function mountView(electric = false) {
  const store = useMassBalanceStore()
  store.loadProfile(electric ? { ...profile, id: 'units-electric', powertrain: 'electric', loadPoints: [profile.loadPoints[0]!], batteryPack: { usableEnergyKwh: 30, reserveFloorKwh: 5 } } as AircraftContext : profile)
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<div />' } }, { path: '/fleet', name: 'fleet', component: { template: '<div />' } }] })
  return mount(MassBalanceView, { global: { plugins: [router] }, attachTo: document.body })
}

beforeEach(() => { setActivePinia(createPinia()); localStorage.clear() })

describe('Flight Preparation card order', () => {
  it('follows the pilot order in the DOM, the link row and the sticky strip', async () => {
    const order = ['flight', 'aircraft', 'mb', 'fuel', 'weather', 'performance'].map(id => `prep-card-${id}`)
    const view = mountView()
    await flushPromises()
    const cards = [...view.element.querySelectorAll('section[id^="prep-card-"]')].map(card => card.id)
    expect(cards.filter(id => order.includes(id))).toEqual(order)
    const links = [...view.element.querySelectorAll('nav.prep-nav a')].map(link => link.getAttribute('href'))
    expect(links.slice(0, order.length)).toEqual(order.map(id => `#${id}`))
    expect([...view.element.querySelectorAll('nav.prep-nav a')].slice(0, order.length).map(link => link.textContent)).toEqual(['Flight', 'Aircraft', 'Load', 'Fuel & Endurance', 'Conditions', 'Takeoff & landing'])
    const titles = [...view.element.querySelectorAll('.prep-card__title')].map(title => title.textContent?.trim())
    expect(titles.slice(0, 6)).toEqual(['Flight', 'Aircraft', 'Load', 'Fuel & Endurance', 'Conditions', 'Takeoff & landing'])
    view.unmount()
  })
})

async function chooseMethod(view: VueWrapper, method: 'duration' | 'direct') {
  await view.get('#fe-method').setValue(method)
}

describe('Flight Preparation units', () => {
  it('places the QNH and pressure-altitude elevation unit selectors directly right of their fields', async () => {
    const view = mountView()
    await view.vm.$nextTick()
    await view.get('input[name="pa-method"][value="qnh-elevation"]').setValue(true)
    for (const id of ['pa-qnh', 'pa-elevation']) {
      const row = view.get(`#${id}`).element.closest('.value-unit')!
      const [field, unit] = [...row.children]
      expect(field!.querySelector(`#${id}`)).not.toBeNull()
      expect(unit!.querySelector(`select#${id}-unit`)).not.toBeNull()
      expect(unit!.querySelector('label')?.classList.contains('sr-only')).toBe(true)
    }
    view.unmount()
  })

  it('shows a unit or dimensionless description at every numeric input', async () => {
    const view = mountView()
    await view.vm.$nextTick()
    const missing: string[] = []
    for (const method of ['duration', 'direct'] as const) {
      await chooseMethod(view, method)
      const all = quantityFields(view.element)
      expect(all.length).toBeGreaterThan(30)
      for (const input of all) {
        if (!UNIT.test(textOf(fieldContainer(input, all)))) missing.push(`${input.id || input.getAttribute("aria-label") || input.outerHTML.slice(0, 200)} :: ${textOf(fieldContainer(input, all)).slice(0, 120)}`)
      }
    }
    expect(missing).toEqual([])
    view.unmount()
  })

  it('covers loading, fuel, runway, wind, performance and weather inputs', async () => {
    const view = mountView()
    await view.vm.$nextTick()
    await chooseMethod(view, 'duration')
    const ids = quantityFields(view.element).map(input => input.id)
    for (const id of ['station-0', 'station-1', 'fe-consumption', 'fe-trip', 'fe-reserve', 'manual-runway-tora', 'manual-runway-elevation', 'wind-speed', 'performance-temperature', 'weather-qnh']) {
      expect(ids).toContain(id)
    }
    view.unmount()
  })

  it('shows a unit at every electric planning input and result', async () => {
    const view = mountView(true)
    await view.vm.$nextTick()
    const all = quantityFields(view.element)
    for (const id of ['energy-available', 'energy-power', 'energy-trip', 'energy-reserve']) {
      const input = all.find(field => field.id === id)
      expect(input).toBeDefined()
      expect(UNIT.test(textOf(fieldContainer(input!, all)))).toBe(true)
    }
    await view.get('#energy-available').setValue('20')
    await view.get('#energy-power').setValue('10')
    await view.get('#energy-trip').setValue('30')
    await view.get('#energy-reserve').setValue('10')
    const rows = [...view.element.querySelectorAll('[aria-label="Estimated energy budget"] dd')]
    expect(rows.length).toBeGreaterThan(0)
    for (const row of rows) expect(row.textContent).toMatch(/ (?:min|kWh|kW)$/)
    view.unmount()
  })

  it('shows a unit at every loading and fuel result', async () => {
    const view = mountView()
    await view.vm.$nextTick()
    await chooseMethod(view, 'duration')
    await view.get('#fe-consumption').setValue('20')
    await view.get('#fe-trip').setValue('60')
    await view.get('#fe-reserve').setValue('30')
    const loading = [...view.element.querySelectorAll('[data-testid="answer-load"] :is(.decision-row__value, .decision-row__limit)')]
    expect(loading.length).toBeGreaterThan(0)
    for (const dd of loading) expect(textOf(dd)).toMatch(/(?:kg|m)(?:\s|$)/)
    const fuel = [...view.element.querySelectorAll('[data-testid="arrival-fuel"] > span:first-child > strong, [data-testid="answer-fuel"] :is(.decision-row__value, .decision-row__limit)')]
    expect(fuel.length).toBeGreaterThan(0)
    for (const dd of fuel) expect(textOf(dd)).toMatch(/ (?:kg|min|m|h)(?:\s|$)/)
    view.unmount()
  })

  it('shows a unit at every Performance distance, mass and condition result', async () => {
    const aircraft = testPohAircraft()
    const step = effectScope()
    const panel = step.run(() => {
      const lookup = usePerformanceStep(() => ({ ready: true, notReadyReason: '', profile: aircraft, category: 'Normal', takeoff: { status: 'ready', massKg: 900, origin: 'M&B' }, landing: { status: 'ready', massKg: 900, origin: 'M&B' } }))
      lookup.pa.method.value = 'direct'
      lookup.pa.direct.value = '1000'
      lookup.temperature.value = '15'
      return mount(PerformanceStepPanel, { props: { step: lookup, canCompute: true }, attachTo: document.body })
    })!
    await panel.vm.$nextTick()
    const results = panel.get('.results')
    expect(results.attributes('data-status')).toBe('assessed')
    const distances = results.findAll('.distances dd')
    expect(distances.length).toBe(4)
    for (const dd of distances) expect(textOf(dd.element)).toMatch(/\d (?:m|ft)(?:\s|$)/)
    const masses = results.findAll('p').filter(p => p.text().startsWith('Mass:'))
    expect(masses.length).toBe(2)
    for (const mass of masses) expect(mass.text()).toMatch(/\d kg/)
    const conditions = results.findAll('p').find(p => p.text().startsWith('Pressure altitude used'))!
    expect(conditions.text()).toMatch(/\d ft/)
    expect(conditions.text()).toMatch(/\d °C/)
    panel.unmount()
    step.stop()
  })

  it('shows a unit at every Wind and Runway result', async () => {
    const view = mountView()
    await view.vm.$nextTick()
    const runway = useManualRunwayStore()
    Object.assign(runway.draft, { icao: 'TEST', designator: '18', heading: '270', headingReference: 'true', variation: '0', variationDirection: 'E', tora: '1000', lda: '900', fieldElevation: '0', surfaceType: 'paved', surfaceCondition: 'dry' })
    expect(runway.save()).toBe(true)
    await view.get('#wind-speed').setValue('12')
    await view.get('#wind-direction').setValue('250')
    await view.get('#wind-runway-heading').setValue('270')
    const wind = [...view.element.querySelectorAll('.manual-wind dl dd, [aria-label="Wind components"] dd')]
    expect(wind.length).toBeGreaterThan(1)
    for (const dd of wind) expect(textOf(dd)).toMatch(/\d (?:kt|km\/h|mph|m\/s)(?:\s|$)/)
    Object.assign(runway.draft, { icao: 'TEST', designator: '18', tora: '1000', toraUnit: 'm', lda: '900', ldaUnit: 'm', toda: '1100', todaUnit: 'm', asda: '950', asdaUnit: 'm', slope: '1', slopeDirection: 'up', fieldElevation: '0', fieldElevationUnit: 'm', surfaceType: 'paved', surfaceCondition: 'dry' })
    expect(runway.save()).toBe(true)
    await view.vm.$nextTick()
    const rows = [...view.element.querySelectorAll('[aria-label="Saved manual runway"] dl > div')]
    for (const name of ['TORA', 'LDA', 'TODA', 'ASDA (as declared)', 'Declared slope', 'Field elevation']) {
      const row = rows.find(item => item.querySelector('dt')?.textContent?.startsWith(name))
      expect([name, textOf(row!.querySelector('dd')!)]).toEqual([name, expect.stringMatching(/\d (?:m|ft|%)(?:\s|$)/)])
    }
    view.unmount()
  })

  it('shows a unit at every Weather result offered for Flight Prep', async () => {
    const time = new Date().toISOString()
    const day = time.slice(8, 10) + time.slice(11, 13) + time.slice(14, 16)
    vi.stubGlobal('fetch', vi.fn<() => Promise<unknown>>().mockResolvedValue({ ok: true, body: new Response(JSON.stringify({ metar: { raw: `EDDF ${day}Z 17004KT 12/08 Q1013`, station: 'EDDF', reportTime: time, reportTimeKnown: true } })).body }))
    const panel = mount(WeatherPanel)
    await panel.get('#weather-icao').setValue('EDDF')
    await panel.get('form').trigger('submit')
    await flushPromises()
    const offered = panel.findAll('button').map(button => button.text()).filter(text => text.startsWith('Replace '))
    expect(offered).toHaveLength(3)
    for (const text of offered) expect(text).toMatch(/\d (?:kt|m\/s|°C|hPa)$/)
    panel.unmount()
    vi.unstubAllGlobals()
  })
})
