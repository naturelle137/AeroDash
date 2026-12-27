import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h, nextTick } from 'vue'
import { beforeEach, describe, expect, it } from 'vitest'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import { useWeatherInputsStore } from '@/modules/weather/stores/weather-inputs.store'
import { usePerformanceStep, type PerformanceStep } from '../composables/performance-step'
import ManualWindComponentPanel from './ManualWindComponentPanel.vue'
import PerformanceStepPanel from './PerformanceStepPanel.vue'

beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })

const stubs = { RouterLink: true }
function render(weatherOnPage = true) {
  let step!: PerformanceStep
  const view = mount(defineComponent({
    setup() {
      step = usePerformanceStep(() => ({ ready: true, notReadyReason: '', profile: null, category: null, takeoff: { status: 'unavailable', reason: '' }, landing: { status: 'unavailable', reason: '' } }))
      return () => h(PerformanceStepPanel, { step, canCompute: false, weatherOnPage })
    },
  }), { global: { stubs } })
  const section = (summary: string) => view.findAll('details.advanced-section').filter((d) => d.get('summary').text().startsWith(summary))
  return { view, step, section }
}
const isOpen = (d: { element: Element }) => (d.element as HTMLDetailsElement).open

describe('temperature entered once in Weather', () => {
  it('reports a missing temperature once, with the Weather link on the same line', () => {
    const { view } = render()
    expect(view.get('#performance-temperature-used').text()).toBe('Temperature used: Not entered · Edit temperature in Weather')
    expect(view.find('#performance-temperature-source').exists()).toBe(false)
    expect(view.findAll('a[href="#weather-temperature"]')).toHaveLength(1)
    expect(view.text()).not.toContain('Enter temperature here or in Weather')
    // Without a ready profile the pressure-altitude alert is not shown, so the line stays.
    expect(view.text()).toContain('No method selected')
  })

  it('keeps the hint where Weather is not on the page', () => {
    const { view } = render(false)
    expect(view.get('#performance-temperature-source').text()).toContain('Enter temperature here or in Weather')
    expect(view.text()).toContain('No method selected')
  })

  it('shows the Weather value and its source read-only, with the override collapsed', async () => {
    const weather = useWeatherInputsStore()
    weather.temperature = '15'
    const { view, step, section } = render()
    // The value and its source are not repeated here: the runway pairs name the conditions and Weather holds the entry.
    expect(view.find('#performance-temperature-used').exists()).toBe(false)
    expect(view.find('#performance-temperature-source').exists()).toBe(false)
    const [override] = section('Temperature override')
    expect(isOpen(override!)).toBe(false)
    expect(override!.text()).not.toContain('active')
    expect(step.temperatureResolved.value).toMatchObject({ value: '15', source: 'weather' })
  })

  it('lets the override win, keeps it visible and leaves Weather untouched', async () => {
    const weather = useWeatherInputsStore()
    weather.temperature = '15'
    const { view, step, section } = render()
    await view.get('#performance-temperature').setValue('30')
    expect(section('Temperature override')[0]!.get('summary').text()).toContain('· active')
    expect(step.temperatureResolved.value).toMatchObject({ value: '30', source: 'manual' })
    expect(weather.temperature).toBe('15')
    await view.get('#performance-temperature').setValue('')
    expect(step.temperatureResolved.value).toMatchObject({ value: '15', source: 'weather' })
  })

  it('opens the override for a restored Performance-typed temperature and headwind', async () => {
    const { view, step, section } = render()
    step.temperature.value = '21'
    step.corrections.landing.headwind = '-3'
    await nextTick()
    expect(isOpen(section('Temperature override')[0]!)).toBe(true)
    expect(isOpen(section('Advanced override')[0]!)).toBe(true)
    // An active entry opens the parent section too, so it is never hidden.
    expect(isOpen(section('Overrides and units')[0]!)).toBe(true)
    expect(view.find('[data-headwind-used]').exists()).toBe(false)
  })

  it('shows one wind and slope group and opens for each correction', async () => {
    const { view, step, section } = render()
    const group = view.findAll('fieldset').filter(field => field.get('legend').text().startsWith('Wind and slope'))
    expect(group).toHaveLength(1)
    const fold = section('Advanced override')[0]!
    expect(isOpen(fold)).toBe(false)
    for (const operation of ['takeoff', 'landing'] as const) {
      for (const field of ['headwind', 'slope'] as const) {
        await view.get(`#performance-${operation}-${field}`).setValue('2')
        expect(step.corrections[operation][field]).toBe('2')
        expect(fold.get('summary').text()).toContain('active')
        expect(isOpen(fold)).toBe(true)
        await view.get(`#performance-${operation}-${field}`).setValue('')
      }
    }
  })

  it('states identical takeoff and landing wind and slope once and splits them when they differ (standalone page)', async () => {
    const { view, step } = render(false)
    const lines = () => view.findAll('.used-headwind').map((line) => line.text().replace(/\s+/g, ' '))
    const none = 'Headwind used: Not entered; slope: Not entered'
    expect(lines()).toEqual([`Takeoff and landing: ${none}`])
    for (const field of ['headwind', 'slope'] as const) {
      step.corrections.takeoff[field] = '2'
      await nextTick()
      expect(lines()).toHaveLength(2)
      expect(lines()[1]).toBe(`Landing: ${none}`)
      step.corrections.landing[field] = '2'
      await nextTick()
      expect(lines()).toHaveLength(1)
      expect(lines()[0]).toMatch(/^Takeoff and landing: .*2 (kt \(pilot-entered override\)|% \(override\))/)
      step.corrections.takeoff[field] = ''
      step.corrections.landing[field] = ''
      await nextTick()
    }
  })

  it('never feeds the Weather wind into the headwind correction', () => {
    Object.assign(useWeatherInputsStore().wind, { windDirection: '270', windSpeed: '20' })
    const { step } = render()
    expect([step.corrections.takeoff.headwind, step.corrections.landing.headwind]).toEqual(['', ''])
  })

  it('keeps the range warning and its confirmation outside the collapsed override', () => {
    useWeatherInputsStore().temperature = '60'
    const { view } = render()
    const warning = view.get('[data-warning="WARN-UI-001"]')
    expect(warning.text()).toContain('Confirm temperature 60 °C entry')
    expect(warning.element.closest('details')).toBeNull()
  })

  it('states no wind or slope line in Flight Prep, where the runway pairs name what they assume', () => {
    const { view } = render()
    expect(view.find('.used-headwind').exists()).toBe(false)
  })

  it('states a declared runway slope as text and leaves the override closed and unflagged', () => {
    const runway = useManualRunwayStore(); runway.load()
    Object.assign(runway.draft, { icao: 'TEST', designator: '18', tora: '1000', toraUnit: 'm', lda: '900', ldaUnit: 'm', fieldElevation: '0', fieldElevationUnit: 'm', surfaceType: 'paved', surfaceCondition: 'dry', slope: '1.5', slopeDirection: 'down' })
    expect(runway.save()).toBe(true)
    const { section } = render()
    const fold = section('Advanced override')[0]!
    expect(isOpen(fold)).toBe(false)
    expect(fold.get('summary').text()).not.toContain('active')
  })

  it('keeps the advanced override folded without a Weather link when no Weather card is on the page', () => {
    const { view, section } = render(false)
    expect(isOpen(section('Temperature override')[0]!)).toBe(true)
    expect(isOpen(section('Advanced override')[0]!)).toBe(false)
    expect(view.find('.weather-link').exists()).toBe(false)
  })
})

describe('wind entered once in Weather', () => {
  const panel = () => mount(ManualWindComponentPanel, { props: { weatherOnPage: true }, global: { stubs } })

  it('reports a missing wind once, with the Weather link on the same line', () => {
    const view = panel()
    expect(view.get('#wind-used').text()).toBe('Wind used: Not entered · Edit wind in Weather')
    expect(view.text()).not.toContain('No wind entered')
    expect(view.findAll('a[href="#weather-wind-direction"]')).toHaveLength(1)
  })

  it('shows the Weather wind and its source read-only with the override collapsed', () => {
    Object.assign(useWeatherInputsStore().wind, { windDirection: '330', windSpeed: '20' })
    const view = panel()
    expect(view.find('#wind-used').exists()).toBe(false)
    expect(view.text()).not.toContain('Wind from Weather (manual entry)')
    expect((view.findAll('details.advanced-section').find(d => d.get('summary').text().startsWith('Wind override'))!.element as HTMLDetailsElement).open).toBe(false)
  })

  it('lets a typed wind override Weather and stay open', async () => {
    Object.assign(useWeatherInputsStore().wind, { windDirection: '330', windSpeed: '20' })
    const view = panel()
    await view.get('#wind-speed').setValue('8')
    expect(view.findAll('details.advanced-section summary').find(s => s.text().startsWith('Wind override'))!.text()).toContain('· active')
  })

  it('shows errors in the Weather wind outside the collapsed override', () => {
    Object.assign(useWeatherInputsStore().wind, { windDirection: '999', windSpeed: '20' })
    const view = mount(ManualWindComponentPanel, { props: { weatherOnPage: true }, global: { stubs } })
    const error = view.find('#wind-windDirection-error')
    expect(error.exists()).toBe(true)
    expect(error.element.closest('details')).toBeNull()
  })
})
