import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { INFO_TERMS } from '@/shared/i18n/info-terms'
import { useWeatherInputsStore } from '@/modules/weather/stores/weather-inputs.store'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import { useUnitPreferencesStore } from '@/modules/performance/stores/unit-preferences.store'
import { useNotificationsStore } from '@/stores/notifications.store'
import { useLocale } from '@/shared/i18n/locale'
import ManualWindComponentPanel from './ManualWindComponentPanel.vue'

async function enter(view: ReturnType<typeof mount>, heading: string, direction: string, speed: string) {
  if (!useManualRunwayStore().saved) saveRunway('09', heading)
  await view.get('#wind-runway-heading').setValue(heading)
  await view.get('#wind-direction').setValue(direction)
  await view.get('#wind-speed').setValue(speed)
}
const result = (view: ReturnType<typeof mount>) => view.get('[aria-label="Wind components"]').text()

beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })

function saveRunway(designator: string, heading: string, extra: Record<string, string> = {}) {
  const store = useManualRunwayStore()
  store.load()
  Object.assign(store.draft, { icao: 'TEST', designator, heading, headingReference: 'true', variation: '0', variationDirection: 'E', tora: '800', toraUnit: 'm', lda: '800', ldaUnit: 'm', fieldElevation: '0', fieldElevationUnit: 'm', surfaceType: 'paved', surfaceCondition: 'dry', ...extra })
  if (!store.draft.heading) store.draft.headingReference = ''
  if (!store.draft.variation) store.draft.variationDirection = ''
  expect(store.save()).toBe(true)
}

describe('ManualWindComponentPanel preferred unit', () => {
  const unit = (view: ReturnType<typeof mount>) => (view.get('#wind-speed-unit').element as HTMLSelectElement).value
  it('sets the unit of an empty entry and follows a changed preference', async () => {
    const view = mount(ManualWindComponentPanel)
    expect(unit(view)).toBe('kt')
    useUnitPreferencesStore().set('windSpeed', 'km/h')
    await view.vm.$nextTick()
    expect(unit(view)).toBe('km/h')
  })
  it('never converts or relabels typed text; only the selector converts', async () => {
    const view = mount(ManualWindComponentPanel)
    await view.get('#wind-speed').setValue('10')
    useUnitPreferencesStore().set('windSpeed', 'mph')
    await view.vm.$nextTick()
    expect(unit(view)).toBe('kt')
    expect((view.get('#wind-speed').element as HTMLInputElement).value).toBe('10')
    await view.get('#wind-speed-unit').setValue('km/h')
    expect((view.get('#wind-speed').element as HTMLInputElement).value).toBe('18.52')
  })
  it('starts with the saved preference', () => {
    useUnitPreferencesStore().set('windSpeed', 'm/s')
    expect(unit(mount(ManualWindComponentPanel))).toBe('m/s')
  })
})

describe('ManualWindComponentPanel display unit', () => {
  it('shows components in the preferred unit from the unrounded value; kt keeps the entered unit', async () => {
    const view = mount(ManualWindComponentPanel)
    await enter(view, '90', '180', '10')
    expect(result(view)).toContain('Crosswind10.0 kt from the right')
    await view.get('#wind-speed-unit').setValue('mph')
    await view.get('#wind-speed').setValue('20')
    expect(result(view)).toContain('mph')
    useUnitPreferencesStore().set('windSpeed', 'km/h')
    await view.vm.$nextTick()
    // 20 mph = 17.38 kt = 32.19 km/h, rounded up from the unrounded value.
    expect(result(view)).toContain('Crosswind32.2 km/h from the right')
    expect(result(view)).not.toContain('mph')
  })
})

describe('ManualWindComponentPanel', () => {
  it('uses the pilot-entered heading of the saved runway and follows runway changes', async () => {
    saveRunway('09', '92')
    const view = mount(ManualWindComponentPanel)
    await view.get('#wind-direction').setValue('92')
    await view.get('#wind-speed').setValue('10')
    expect(result(view)).toContain('Headwind10.0 kt')
    expect(view.text()).toContain('(saved runway TEST 09, pilot-entered)')
    await view.get('#wind-runway-heading').setValue('272')
    expect(result(view)).toContain('Tailwind10.0 kt')
    saveRunway('27', '92')
    await view.vm.$nextTick()
    expect((view.get('#wind-runway-heading').element as HTMLInputElement).value).toBe('')
    expect(result(view)).toContain('Headwind10.0 kt')
  })
  it('does not derive a heading from the designator when none was entered', async () => {
    saveRunway('09', '')
    const view = mount(ManualWindComponentPanel)
    await view.get('#wind-direction').setValue('90')
    await view.get('#wind-speed').setValue('10')
    expect(result(view)).toContain('No wind components')
    expect(view.get('#wind-runwayHeading-error').text()).toContain('Enter the runway heading')
  })

  it('uses the shared Weather wind until a wind is entered here', async () => {
    saveRunway('27', '270')
    const weather = useWeatherInputsStore()
    weather.copyRetrieved('wind', { wind: { direction: '330', speed: '20', unit: 'kt' } }, 'METAR EDDF')
    const view = mount(ManualWindComponentPanel)
    await view.get('#wind-runway-heading').setValue('270')
    expect(result(view)).toContain('Headwind10.0 kt')
    expect(view.text()).toContain('retrieved, unverified')
    await view.get('#wind-speed').setValue('10')
    await view.get('#wind-direction').setValue('270')
    expect(result(view)).toContain('Headwind10.0 kt')
    expect(view.text()).toContain('overrides the Weather wind')
    await view.get('#wind-speed').setValue('0')
    expect(result(view)).toContain('Calm wind')
  })

  it('uses current matching METAR only as a fallback and clears it when unavailable', async () => {
    saveRunway('09', '92')
    const weather = useWeatherInputsStore()
    weather.currentMetarWind = { station: 'TEST', time: '2026-11-21T17:00:00Z', wind: { direction: '92', speed: '10', unit: 'kt' } }
    const view = mount(ManualWindComponentPanel)
    expect(result(view)).toContain('Headwind10.0 kt')
    expect(view.text()).toContain('retrieved, unverified')
    await view.get('#wind-speed').setValue('5')
    await view.get('#wind-direction').setValue('92')
    expect(result(view)).toContain('Headwind5.0 kt')
    await view.get('#wind-speed').setValue('')
    await view.get('#wind-direction').setValue('')
    weather.currentMetarWind = null
    await view.vm.$nextTick()
    expect(result(view)).toContain('No wind components')
    weather.currentMetarWind = { station: 'EDDF', time: '2026-11-21T17:00:00Z', wind: { direction: '92', speed: '10', unit: 'kt' } }
    await view.vm.$nextTick()
    expect(result(view)).toContain('No wind components')
  })

  it.each([['de', '21.11.2026, 17:00 UTC'], ['en', '2026-11-21 17:00 UTC']] as const)('words the METAR wind source in %s before and after it replaces the wind', async (language, when) => {
    useLocale().setLocale(language)
    saveRunway('09', '92')
    const weather = useWeatherInputsStore()
    const view = mount(ManualWindComponentPanel)
    weather.currentMetarWind = { station: 'TEST', time: '2026-11-21T17:00:00.000Z', wind: { direction: '92', speed: '10', unit: 'kt' } }
    await view.vm.$nextTick()
    const note = () => view.get('.source-note').text()
    expect(note()).toContain(when)
    expect(note()).not.toContain('2026-11-21T')
    weather.copyRetrieved('wind', { wind: { direction: '92', speed: '10', unit: 'kt' } }, 'METAR TEST via wxdecoder.com, observed 2026-11-21T17:00:00.000Z')
    weather.currentMetarWind = null
    await view.vm.$nextTick()
    expect(note()).toContain(when)
    expect(note()).not.toContain('2026-11-21T')
    expect(note().includes('observed')).toBe(language === 'en')
    useLocale().setLocale('en')
  })

  it('shows a non-dismissible advisory while the limits cannot be compared and clears it when they can', async () => {
    const view = mount(ManualWindComponentPanel, { props: { windLimits: [{ component: 'MaxCrosswind', value: 10, classification: 'Limit' }] } })
    const advisory = () => view.find('[data-advisory="wind-limits-not-checked"]')
    expect(advisory().text()).toContain('Wind limits not checked: runway heading missing, wind direction missing, wind speed missing')
    await view.get('#wind-direction').setValue('150')
    await view.get('#wind-speed').setValue('20')
    expect(advisory().text()).toContain('Wind limits not checked: runway heading missing.')
    expect(advisory().find('button').exists()).toBe(false)
    await view.get('#wind-direction').setValue('VRB')
    expect(advisory().text()).toContain('wind direction invalid')
    await enter(view, '270', '150', '20')
    expect(advisory().exists()).toBe(false)
  })

  it('shows no advisory without wind limits', async () => {
    expect(mount(ManualWindComponentPanel).find('[data-advisory]').exists()).toBe(false)
    expect(mount(ManualWindComponentPanel, { props: { windLimits: [] } }).find('[data-advisory]').exists()).toBe(false)
  })

  it('renders a CRITICAL wind note as a flashing alert without dismiss control', async () => {
    const view = mount(ManualWindComponentPanel, { props: { windLimits: [
      { component: 'MaxGust', value: 20, classification: 'Limit' },
      { component: 'MaxCrosswind', value: 1, classification: 'Demonstrated' },
    ] } })
    await enter(view, '90', '180', '10')
    expect(view.findAll('.banner--flashing')).toHaveLength(0)
    await view.get('#wind-gust').setValue('25')
    await view.get('#wind-reference').setValue('true')
    const alert = view.get('.banner--flashing')
    expect(alert.classes()).toContain('banner--critical')
    expect(alert.attributes('role')).toBe('alert')
    expect(alert.text()).toMatch(/^CRITICAL CRIT-WX-001: /)
    expect(alert.find('button').exists()).toBe(false)
    const hint = view.get('.result .warning')
    expect(alert.element.compareDocumentPosition(hint.element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(view.get('details.input-help').text()).toContain('The advisory comparison below rounds headwind down')
    expect(view.findAll('.hint').every(h => !h.text().includes('Computed from your entries'))).toBe(true)
    expect(view.findAll('[data-warning="WARN-WX-001"]').every(p => !p.classes().includes('banner--flashing'))).toBe(true)
  })

  it('renders WARN-WX-001 as a dismissible alert that returns when changed or recurring and stays listed', async () => {
    const view = mount(ManualWindComponentPanel, { props: { aircraftId: 'a', windLimits: [{ component: 'MaxCrosswind', value: 1, classification: 'Demonstrated' }] } })
    const alert = () => view.find('[data-warning="WARN-WX-001"]')
    const dismiss = () => alert().get('button').trigger('click')
    await enter(view, '90', '180', '10')
    expect(alert().attributes('role')).toBe('alert')
    expect(alert().text()).toMatch(/^WARNING\s*WARN-WX-001: Crosswind exceeds Demonstrated 1 kt/)
    expect(alert().get('button').text()).toBe('Dismiss crosswind limit warning (manual wind)')
    await dismiss()
    expect(alert().exists()).toBe(false)
    expect(useNotificationsStore().forModules(['wind']).map(n => n.id)).toEqual(['WARN-WX-001'])
    // A changed exceedance with the same message text
    await view.get('#wind-speed').setValue('12')
    expect(alert().exists()).toBe(true)
    await dismiss()
    // Resolved and recurring
    await view.get('#wind-speed').setValue('0')
    await view.get('#wind-speed').setValue('12')
    expect(alert().exists()).toBe(true)
    // Invalidated and recurring
    await dismiss()
    await view.get('#wind-direction').setValue('VRB')
    await view.get('#wind-direction').setValue('180')
    expect(alert().exists()).toBe(true)
    // Another aircraft with the same limit
    await dismiss()
    await view.setProps({ aircraftId: 'b' })
    expect(alert().exists()).toBe(true)
  })

  it('assesses a pilot-entered gust with matching METAR wind', async () => {
    saveRunway('09', '92')
    useWeatherInputsStore().currentMetarWind = { station: 'TEST', time: '2026-11-21T17:00:00Z', wind: { direction: '92', speed: '10', unit: 'kt' } }
    const view = mount(ManualWindComponentPanel, { props: { windLimits: [{ component: 'MaxGust', value: 20, classification: 'Limit' }] } })
    await view.get('#wind-gust').setValue('25')
    expect(result(view)).toContain('Gust headwind25.0 kt')
    expect(result(view)).toContain('CRITICAL CRIT-WX-001')
    expect(view.text()).toContain('METAR TEST via wxdecoder.com')
  })

  it('compares a METAR gust, labels it retrieved and lets a typed gust take precedence', async () => {
    saveRunway('09', '92')
    const weather = useWeatherInputsStore()
    weather.currentMetarWind = { station: 'TEST', time: '2026-11-21T17:00:00Z', wind: { direction: '92', speed: '10', unit: 'kt', gust: '25' } }
    const view = mount(ManualWindComponentPanel, { props: { windLimits: [{ component: 'MaxGust', value: 20, classification: 'Limit' }] } })
    expect(result(view)).toContain('retrieved gust')
    expect(view.text()).toContain('METAR gust (retrieved, unverified)')
    await view.get('#wind-gust').setValue('15')
    expect(result(view)).not.toContain('CRITICAL')
    expect(view.text()).toContain('Pilot-entered gust')
    await view.get('#wind-gust').setValue('')
    weather.currentMetarWind = null
    await view.vm.$nextTick()
    expect(view.text()).not.toContain('retrieved gust')
    expect(view.find('[aria-label="Gust components"]').exists()).toBe(false)
  })
  it('uses the copied Weather METAR gust and clears it when the Weather wind changes', async () => {
    saveRunway('09', '92')
    const weather = useWeatherInputsStore()
    weather.copyRetrieved('wind', { wind: { direction: '92', speed: '10', unit: 'kt', gust: '25' } }, 'METAR TEST')
    const view = mount(ManualWindComponentPanel, { props: { windLimits: [{ component: 'MaxGust', value: 20, classification: 'Limit' }] } })
    expect(result(view)).toContain('retrieved gust')
    weather.wind.windSpeed = '11'
    await view.vm.$nextTick()
    expect(result(view)).not.toContain('CRITICAL')
  })
  it('clears gust synchronously when matching METAR wind changes or expires', async () => {
    saveRunway('09', '92')
    const weather = useWeatherInputsStore()
    const metar = { station: 'TEST', time: '2026-11-21T17:00:00Z', wind: { direction: '92', speed: '10', unit: 'kt' as const } }
    weather.currentMetarWind = metar
    const view = mount(ManualWindComponentPanel, { props: { windLimits: [{ component: 'MaxGust', value: 20, classification: 'Limit' }] } })
    const gust = () => (view.get('#wind-gust').element as HTMLInputElement).value
    await view.get('#wind-gust').setValue('25')
    weather.currentMetarWind = { ...metar, time: '2026-11-21T18:00:00Z' }
    expect(gust()).toBe('25')
    weather.currentMetarWind = { ...metar, wind: { ...metar.wind, speed: '11' } }
    await view.vm.$nextTick()
    expect(gust()).toBe('')
    await view.vm.$nextTick()
    expect(result(view)).not.toContain('CRITICAL')
    expect(view.find('[aria-label="Gust components"]').exists()).toBe(false)
    await view.get('#wind-gust').setValue('25')
    weather.currentMetarWind = null
    await view.vm.$nextTick()
    expect(gust()).toBe('')
    await view.vm.$nextTick()
    expect(result(view)).not.toContain('Gust')
  })

  it('clears gust on source transitions and retains it for unrelated changes', async () => {
    saveRunway('09', '92')
    const weather = useWeatherInputsStore()
    weather.currentMetarWind = { station: 'TEST', time: '2026-11-21T17:00:00Z', wind: { direction: '92', speed: '10', unit: 'kt' } }
    const view = mount(ManualWindComponentPanel)
    const gust = () => (view.get('#wind-gust').element as HTMLInputElement).value
    await view.get('#wind-gust').setValue('25')
    weather.temperature = '12'
    expect(gust()).toBe('25')
    weather.wind.windDirection = '92'
    await view.vm.$nextTick()
    expect(gust()).toBe('')
    weather.wind.windSpeed = '10'
    await view.get('#wind-gust').setValue('25')
    weather.currentMetarWind = null
    expect(gust()).toBe('25')
    weather.wind.unit = 'km/h'
    await view.vm.$nextTick()
    expect(gust()).toBe('')
    await view.get('#wind-gust').setValue('25')
    await view.get('#wind-direction').setValue('92')
    await view.vm.$nextTick()
    expect(gust()).toBe('')
    await view.get('#wind-gust').setValue('25')
    await view.get('#wind-speed').setValue('10')
    await view.vm.$nextTick()
    expect(gust()).toBe('')
  })

  it('clears gust when the METAR station stops matching the runway', async () => {
    saveRunway('09', '92')
    const weather = useWeatherInputsStore()
    weather.currentMetarWind = { station: 'TEST', time: '2026-11-21T17:00:00Z', wind: { direction: '92', speed: '10', unit: 'kt' } }
    const view = mount(ManualWindComponentPanel)
    await view.get('#wind-gust').setValue('25')
    weather.currentMetarWind = { ...weather.currentMetarWind, station: 'EDDF' }
    await view.vm.$nextTick()
    expect((view.get('#wind-gust').element as HTMLInputElement).value).toBe('')
  })

  it('shows headwind and crosswind side with units', async () => {
    const view = mount(ManualWindComponentPanel)
    await enter(view, '270', '330', '20')
    expect(result(view)).toContain('Headwind10.0 kt')
    expect(result(view)).toContain('Crosswind17.4 kt from the right')
  })
  it('labels a tailwind and left crosswind', async () => {
    const view = mount(ManualWindComponentPanel)
    await view.get('#wind-speed-unit').setValue('km/h')
    await enter(view, '270', '150', '20')
    expect(result(view)).toContain('Tailwind10.0 km/h')
    expect(result(view)).toContain('17.4 km/h from the left')
  })
  it('clears the result synchronously when an input becomes invalid', async () => {
    const view = mount(ManualWindComponentPanel)
    await enter(view, '90', '90', '10')
    expect(result(view)).toContain('Headwind10.0 kt')
    await view.get('#wind-direction').setValue('VRB')
    expect(result(view)).not.toContain('Headwind')
    expect(view.get('#wind-direction').attributes('aria-invalid')).toBe('true')
    expect(view.get('#wind-windDirection-error').text()).toContain('variable direction')
  })
  it('shows gust components and clears them when the gust is invalid', async () => {
    const view = mount(ManualWindComponentPanel)
    await enter(view, '270', '330', '20')
    await view.get('#wind-gust').setValue('30')
    expect(view.get('[aria-label="Gust components"]').text()).toContain('Gust headwind15.0 kt')
    expect(view.get('[aria-label="Gust components"]').text()).toContain('Gust crosswind26.0 kt from the right')
    await view.get('#wind-gust').setValue('-1')
    expect(view.find('[aria-label="Gust components"]').exists()).toBe(false)
  })
  it('states provenance and makes no verdict', () => {
    const view = mount(ManualWindComponentPanel)
    expect(view.text()).toContain('User-entered')
    expect(view.text()).toContain('advisory')
    expect(result(view)).toContain('Enter wind direction and speed')
    expect(view.text()).toContain('runway heading')
  })

  it('marks unreconciled references, converts with the variation saved with the runway and labels retrieved wind true', async () => {
    saveRunway('27', '270', { headingReference: 'magnetic', variation: '' })
    const view = mount(ManualWindComponentPanel)
    await view.get('#wind-direction').setValue('300')
    await view.get('#wind-speed').setValue('10')
    expect(result(view)).toContain('missing: magnetic variation of TEST')
    expect(view.get('#wind-variation-missing').text()).toBe('missing: magnetic variation of TEST')
    await view.get('#wind-reference').setValue('true')
    expect(useWeatherInputsStore().windReference).toBe('true')
    expect(result(view)).toContain('missing: magnetic variation of TEST')
    expect(view.find('#wind-variation').exists()).toBe(false)
    saveRunway('27', '270', { headingReference: 'magnetic', variation: '30', variationDirection: 'E' })
    await view.vm.$nextTick()
    expect(view.find('#wind-variation-missing').exists()).toBe(false)
    expect(result(view)).toContain('Headwind10.0 kt')
    expect(result(view)).toContain('variation saved with the runway, 30°E (unverified)')
    const weather = useWeatherInputsStore()
    weather.copyRetrieved('wind', { wind: { direction: '330', speed: '20', unit: 'kt' } }, 'METAR EDDF')
    await view.get('#wind-direction').setValue('')
    await view.get('#wind-speed').setValue('')
    await view.vm.$nextTick()
    expect((view.get('#wind-reference').element as HTMLSelectElement).value).toBe('true')
    expect((view.get('#wind-reference').element as HTMLSelectElement).disabled).toBe(true)
  })
})

describe('ManualWindComponentPanel Flight Prep fold', () => {
  const details = (view: ReturnType<typeof mount>) => view.findAll('details.advanced-section').map(item => ({ summary: item.get('summary').text(), open: (item.element as HTMLDetailsElement).open }))
  const limits = [{ component: 'MaxCrosswind', value: 10, unit: 'kt', classification: 'Limit' }] as never

  it('keeps every input closed and unflagged for a Weather wind, derived values stay text', () => {
    saveRunway('36', '360')
    Object.assign(useWeatherInputsStore().wind, { windDirection: '270', windSpeed: '8' })
    const view = mount(ManualWindComponentPanel, { props: { weatherOnPage: true } })
    expect(details(view).every(item => !item.open && !item.summary.includes('active'))).toBe(true)
    expect(view.find('details').exists()).toBe(true)
    expect(view.get('#wind-used').text()).toContain('from 270°, 8 kt')
    expect(view.get('#wind-runway-used').text()).toContain('360°')
    expect(view.get('[aria-label="Wind components"]').text()).toContain('Crosswind')
  })
  it('opens and flags the wind override once a wind is typed', async () => {
    const view = mount(ManualWindComponentPanel, { props: { weatherOnPage: true } })
    const override = view.findAll('details').find(item => item.get('summary').text().startsWith('Wind override'))!
    expect(override.get('summary').text()).not.toContain('active')
    ;(override.element as HTMLDetailsElement).open = true
    await override.get('#wind-direction').setValue('180')
    await view.vm.$nextTick()
    expect(override.get('summary').text()).toContain('active')
    expect((override.element as HTMLDetailsElement).open).toBe(true)
    expect(view.text()).toContain('User-entered — advisory only.')
  })
  it('flags the runway heading only when one is typed here', async () => {
    saveRunway('36', '360')
    const view = mount(ManualWindComponentPanel, { props: { weatherOnPage: true } })
    const references = () => view.findAll('details').find(item => item.get('summary').text().startsWith('Runway heading and references'))!
    expect(references().get('summary').text()).not.toContain('active')
    ;(references().element as HTMLDetailsElement).open = true
    await view.get('#wind-runway-heading').setValue('300')
    expect(references().get('summary').text()).toContain('active')
  })
  it('keeps the CRITICAL wind-limit notice outside the closed inputs', () => {
    saveRunway('36', '360')
    Object.assign(useWeatherInputsStore().wind, { windDirection: '270', windSpeed: '30' })
    const view = mount(ManualWindComponentPanel, { props: { weatherOnPage: true, windLimits: [{ component: 'MaxTotalWind', value: 10, unit: 'kt', classification: 'Limit' }] as never } })
    const alert = view.get('[role="alert"].critical')
    expect(alert.text()).toContain('CRIT-WX')
    expect(alert.element.closest('details')).toBeNull()
  })
  it('keeps the not-checked advisory outside any fold', () => {
    const view = mount(ManualWindComponentPanel, { props: { weatherOnPage: true, windLimits: limits } })
    expect(view.get('[data-advisory="wind-limits-not-checked"]').element.closest('details')).toBeNull()
  })
  it('keeps the standalone page unfolded', () => {
    const view = mount(ManualWindComponentPanel)
    expect(view.find('h3').text()).toBe('Manual wind components')
    expect(details(view).filter(item => item.summary).every(item => item.open)).toBe(true)
  })
})

describe('ManualWindComponentPanel result help', () => {
  it('offers help on the result and the gust result, outside the result rows', async () => {
    const view = mount(ManualWindComponentPanel)
    await enter(view, '90', '90', '10')
    expect(view.findAll('[aria-label="Wind components"] .info-popover__button')).toHaveLength(1)
    await view.get('#wind-gust').setValue('20')
    const names = view.findAll('[aria-label="Wind components"] .info-popover__button').map(b => b.attributes('aria-label'))
    expect(names).toEqual(['Headwind, tailwind and crosswind info', 'Gust results info'])
    expect(view.get('[aria-label="Wind components"] dl').find('.info-popover').exists()).toBe(false)
    await view.get('[aria-label="Wind components"] .info-popover__button').trigger('click')
    expect(view.get('[aria-label="Wind components"] [role="note"]').text()).toContain('not a measured or forecast value')
  })
})

describe('ManualWindComponentPanel input help', () => {
  const FIELDS = [
    ['wind-reference', 'Wind direction reference', 'windReference'],
    ['wind-gust', 'Gust speed (optional, same unit)', 'windGust'],
  ] as const

  async function open() {
    const view = mount(ManualWindComponentPanel, { attachTo: document.body })
    await view.get('#wind-reference').setValue('true')
    return view
  }

  it.each(FIELDS)('%s keeps its label and offers help beside it', async (id, label, term) => {
    const view = await open()
    const head = view.get(`label[for="${id}"]`).element.parentElement!
    expect(view.get(`label[for="${id}"]`).text()).toBe(label)
    expect(head.querySelector('label')!.querySelector('button')).toBeNull()
    const button = head.querySelector<HTMLButtonElement>('.info-popover__button')!
    expect(button.getAttribute('aria-label')).toBe(`${INFO_TERMS[term].en.label} info`)
    button.click()
    await view.vm.$nextTick()
    expect(head.querySelector('[role="note"]')!.textContent).toContain(INFO_TERMS[term].en.explanation)
    view.unmount()
  })

  it('reaches every help toggle with the keyboard and shows the German text', async () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('de-DE')
    const view = await open()
    for (const [id, , term] of FIELDS) {
      const button = view.get(`label[for="${id}"]`).element.parentElement!.querySelector<HTMLButtonElement>('.info-popover__button')!
      expect(button.tabIndex).toBeGreaterThanOrEqual(0)
      expect(button.getAttribute('aria-label')).toBe(`${INFO_TERMS[term].de.label} info`)
    }
    view.unmount()
    vi.restoreAllMocks()
  })

  it.each(['windReference', 'magneticVariation', 'variationDirection', 'windGust'] as const)('%s has distinct English and German text', (id) => {
    expect(INFO_TERMS[id].de.explanation).not.toBe(INFO_TERMS[id].en.explanation)
    expect(INFO_TERMS[id].de.label).toBeTruthy()
  })
})
