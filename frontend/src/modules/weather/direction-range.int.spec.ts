import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import WeatherPanel from './WeatherPanel.vue'
import { useWeatherInputsStore } from './stores/weather-inputs.store'
import { FlightPrepDraftSchema } from '@/core/domain/flightprep-draft.schema'
import { FlightPlanSchema, emptyFlightPlan } from '@/modules/flight-plan/services/flight-plan.repository'
import { useLocale } from '@/shared/i18n/locale'

beforeEach(() => { setActivePinia(createPinia()); useLocale().setLocale('en') })

const ranged = { wind: { direction: '210', speed: '4', unit: 'kt' as const, gust: '14', range: '160V250' } }
const variable = { wind: { direction: '', speed: '2', unit: 'kt' as const, range: 'VRB' } }
const source = 'METAR EDDF via wxdecoder.com, observed 2026-11-21T16:20:00.000Z'

describe('a wind with changing direction', () => {
  it('is taken over with its range, which typing a direction removes and typing a speed keeps', () => {
    const store = useWeatherInputsStore()
    store.copyRetrieved('wind', ranged, source)
    expect(store.wind).toEqual({ windDirection: '210', windSpeed: '4', unit: 'kt', gustSpeed: '14', directionRange: '160V250' })
    store.wind.windSpeed = '6'
    expect(store.wind.directionRange).toBe('160V250')
    store.wind.windDirection = '200'
    expect(store.wind).not.toHaveProperty('directionRange')
    store.copyRetrieved('wind', variable, source)
    expect(store.wind).toMatchObject({ windDirection: '', directionRange: 'VRB' })
    store.wind.windDirection = '2'
    expect(store.wind).not.toHaveProperty('directionRange')
  })

  it('never outlives the wind it came with', () => {
    const store = useWeatherInputsStore()
    store.copyRetrieved('wind', variable, source)
    store.copyRetrieved('wind', { wind: { direction: '', speed: '0', unit: 'kt' } }, source)
    expect(store.wind).not.toHaveProperty('directionRange')
    store.copyRetrieved('wind', variable, source)
    store.clear()
    expect(store.wind).not.toHaveProperty('directionRange')
    store.copyRetrieved('wind', variable, source)
    store.setWind({ windDirection: '', windSpeed: '3', unit: 'kt', gustSpeed: '' })
    expect(store.wind).not.toHaveProperty('directionRange')
  })

  it('leaves with the aerodrome it was reported for, even when every other value was retyped', () => {
    const store = useWeatherInputsStore()
    store.copyRetrieved('wind', variable, source)
    store.wind.windSpeed = '7'
    store.dropForeignValues('EDDS')
    expect(store.wind).toMatchObject({ windSpeed: '7' })
    expect(store.wind).not.toHaveProperty('directionRange')
  })

  it('is shown at the wind entry and can be removed there', async () => {
    const store = useWeatherInputsStore()
    store.copyRetrieved('wind', ranged, source)
    const view = mount(WeatherPanel, { attachTo: document.body })
    const range = view.get('[data-testid="weather-wind-range"]')
    expect(range.text()).toContain('direction 160°–250°')
    await range.get('button').trigger('click')
    await flushPromises()
    expect(view.find('[data-testid="weather-wind-range"]').exists()).toBe(false)
    expect(store.wind).toMatchObject({ windDirection: '210', windSpeed: '4', gustSpeed: '14' })
    expect(document.activeElement?.id).toBe('weather-wind-direction')
    view.unmount()
  })

  it('is stored in drafts and the flight plan; entries without it read unchanged', () => {
    const wind = { windDirection: '210', windSpeed: '4', unit: 'kt', gustSpeed: '', directionRange: '160V250' }
    const conditions = { ...emptyFlightPlan().destinationConditions, wind }
    expect(FlightPlanSchema.parse({ ...emptyFlightPlan(), destinationConditions: conditions }).destinationConditions.wind).toEqual(wind)
    expect(FlightPlanSchema.parse(emptyFlightPlan())).toEqual(emptyFlightPlan())
    const shape = FlightPrepDraftSchema.shape.weatherDetails.unwrap().shape.wind
    expect(shape.parse(wind)).toEqual(wind)
    expect(shape.parse({ windDirection: '1', windSpeed: '2', unit: 'kt', gustSpeed: '' })).not.toHaveProperty('directionRange')
    expect(shape.safeParse({ ...wind, directionRange: 'north' }).success).toBe(false)
  })
})
