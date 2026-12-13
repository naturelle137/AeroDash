import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { testPohAircraft } from '../../../../tests/fixtures/poh-aircraft'
import { useFleetStore } from '@/modules/aircraft/stores/fleet.store'
import { useWeatherInputsStore } from '@/modules/weather/stores/weather-inputs.store'
import WeatherVerify from '@/modules/weather/components/WeatherVerify.vue'
import { INFO_TERMS, infoTerm } from '@/shared/i18n/info-terms'
import PerformanceView from './PerformanceView.vue'

// REQ-UI-012
beforeEach(() => { setActivePinia(createPinia()); localStorage.clear() })

const TERMS = ['performanceProfile', 'lookupMass', 'tableRanges', 'weatherVerify', 'baseDistances', 'windComponentResult', 'windGustResult', 'verdictNoSource', 'verdictAircraftCandidate', 'verdictGenericCandidate', 'verdictSourceIdentified'] as const

describe('performance and weather verification help', () => {
  it.each([...TERMS, 'windCorrectionInput', 'surfaceCorrectionInput', 'slopeCorrectionInput', 'groundCorrectionOrder', 'windCorrectionOrder'] as const)('%s has distinct English and German text without numbers', (id) => {
    expect(INFO_TERMS[id].de.explanation).not.toBe(INFO_TERMS[id].en.explanation)
    expect(INFO_TERMS[id].en.explanation).not.toMatch(/\d/)
    expect(INFO_TERMS[id].de.explanation).not.toMatch(/\d/)
  })

  it.each(['baseDistances', 'windComponentResult', 'windGustResult', 'overallStatus'] as const)('%s never reads as an approval', (id) => {
    for (const lang of ['en', 'de'] as const) expect(INFO_TERMS[id][lang].explanation).not.toMatch(/\b(approved|safe to fly|freigegeben)\b/i)
  })

  it('does not claim that no wind limit is checked while the panel shows limit warnings', () => {
    expect(INFO_TERMS.windComponentResult.en.explanation).not.toMatch(/no limit is checked here/i)
    expect(INFO_TERMS.windComponentResult.en.explanation).toMatch(/compared separately in the wind warnings/i)
    expect(INFO_TERMS.windComponentResult.de.explanation).not.toMatch(/hier wird kein Grenzwert geprüft/i)
    expect(INFO_TERMS.windComponentResult.de.explanation).toMatch(/Windwarnungen verglichen/)
  })

  it('does not claim that table ranges are never extrapolated', () => {
    expect(INFO_TERMS.tableRanges.en.explanation).not.toMatch(/not extrapolated/i)
    expect(INFO_TERMS.tableRanges.en.explanation).toMatch(/extrapolate.*acknowledgement/i)
    expect(INFO_TERMS.tableRanges.de.explanation).not.toMatch(/nicht extrapoliert/i)
    expect(INFO_TERMS.tableRanges.de.explanation).toMatch(/extrapoliert werden.*bestätigt/i)
  })

  it('places help beside the Performance controls without changing their labels', async () => {
    const profile = testPohAircraft()
    const fleet = useFleetStore()
    fleet.profiles = [profile]
    fleet.fleetLoadState = 'READY'
    vi.spyOn(fleet, 'loadAll').mockResolvedValue()
    const view = mount(PerformanceView, { global: { stubs: { RouterLink: true } } })
    await flushPromises()
    await view.get('select').setValue(profile.id)
    const names = view.findAll('.info-popover__button').map((button) => button.attributes('aria-label'))
    expect(names).toEqual(expect.arrayContaining(['Aircraft profile info', 'Supported table ranges info', 'Lookup mass info']))
    expect(view.get('label[for="performance-aircraft"]').text()).toBe('Aircraft profile')
    expect(view.get('#performance-mass').element.closest('label')!.textContent).toBe('Mass (kg)')
    view.unmount()
  })

  it('names the verified value on each weather checkbox help and keeps the checkbox label', () => {
    const weather = useWeatherInputsStore()
    weather.temperature = '15'
    weather.sources.temperature = { source: 'METAR', value: JSON.stringify(['15', weather.temperatureUnit]) } as never
    const view = mount(WeatherVerify, { props: { field: 'temperature', label: 'temperature' } })
    expect(view.get('label').text()).toBe('Verify temperature')
    expect(view.get('.info-popover__button').attributes('aria-label')).toBe('Verify temperature: Weather verification info')
    expect(view.get('label').find('button').exists()).toBe(false)
  })

  it('serves the terms in German', () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('de-DE')
    expect(infoTerm('weatherVerify').label).toBe('Wetterprüfung')
  })
})

describe('correction source verdict help', () => {
  it('shows a help button for every verdict row without changing the verdict text', async () => {
    const tecnamLike = { ...testPohAircraft(), icaoTypeDesignator: 'P208' }
    const fleet = useFleetStore()
    fleet.profiles = [tecnamLike]
    fleet.fleetLoadState = 'READY'
    vi.spyOn(fleet, 'loadAll').mockResolvedValue()
    const view = mount(PerformanceView, { global: { stubs: { RouterLink: true } } })
    await flushPromises()
    await view.get('#performance-aircraft').setValue(tecnamLike.id)
    await view.findAll('button').find((b) => b.text() === 'Assess correction sources')!.trigger('click')
    const panel = view.get('[aria-label="Correction source assessment"]')
    const rows = panel.findAll('dl > div')
    expect(rows.length).toBe(6)
    for (const row of rows) {
      expect(row.get('dd').text()).toMatch(/^(No source available\.|Not available:|Source identified;)/)
      expect(row.get('.info-popover__button').attributes('aria-label')).toMatch(/^(Wind|Runway surface|Runway slope) (takeoff|landing): .+ info$/)
    }
    view.unmount()
  })
})
