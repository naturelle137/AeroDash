import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { beforeEach, describe, expect, it } from 'vitest'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import { MANUAL_RUNWAY_STORAGE_KEY } from '@/modules/airport/services/manual-runway.repository'
import { RECENT_AIRPORTS_KEY } from '@/modules/airport/services/recent-airports.repository'
import { useDestinationWeatherStore, useWeatherInputsStore } from '@/modules/weather/stores/weather-inputs.store'
import { FLIGHT_PLAN_KEY } from '../services/flight-plan.repository'
import { useFlightPlanStore } from './flight-plan.store'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

// Synthetic runways; not published declarations.
function saveRunway(icao: string, designator: string, elevation: string): void {
  const runway = useManualRunwayStore()
  runway.load()
  Object.assign(runway.draft, { icao, designator, heading: designator === '27' ? '270' : '90', tora: '800', toraUnit: 'm', lda: '700', ldaUnit: 'm', fieldElevationUnit: 'ft', fieldElevation: elevation, surfaceType: 'paved', surfaceCondition: 'dry' })
  expect(runway.save(new Date('2026-11-12T08:00:00.000Z'))).toBe(true)
}

describe('flight plan store', () => {
  it('migrates a preparation without a flight plan: the saved runway is the departure and the flight is local', () => {
    saveRunway('TEST', '27', '1000')
    const before = { runway: localStorage.getItem(MANUAL_RUNWAY_STORAGE_KEY), recent: localStorage.getItem(RECENT_AIRPORTS_KEY) }
    setActivePinia(createPinia())
    const plan = useFlightPlanStore()
    expect(plan.local).toBe(true)
    expect(plan.departure?.runway.designator).toBe('27')
    expect(plan.destination).toBe(plan.departure)
    expect(plan.alternate).toBeNull()
    expect(plan.library.map(record => record.runway.aerodrome)).toEqual(['TEST'])
    expect(plan.weatherOf('destination')).toBe(useWeatherInputsStore())
    // Nothing of the earlier data was rewritten or lost.
    expect({ runway: localStorage.getItem(MANUAL_RUNWAY_STORAGE_KEY), recent: localStorage.getItem(RECENT_AIRPORTS_KEY) }).toEqual(before)
    expect(localStorage.getItem(FLIGHT_PLAN_KEY)).toBeNull()
  })

  it('keeps destination, alternate and their conditions apart from the departure and restores them', async () => {
    saveRunway('TEST', '27', '1000')
    saveRunway('ABCD', '09', '200')
    const plan = useFlightPlanStore()
    const library = plan.library
    expect(library.map(record => record.runway.aerodrome)).toEqual(['ABCD', 'TEST'])
    plan.local = false
    plan.selectDestination(library[1]!)
    plan.selectAlternate(library[0]!)
    plan.dateTime = '2026-12-24T09:30'
    plan.alternateMinutes = '30'
    plan.alternateFuel = '10'
    plan.alternateFuelUnit = 'lb'
    const departureWeather = useWeatherInputsStore()
    const destinationWeather = useDestinationWeatherStore()
    departureWeather.qnh.qnh = '1013'
    destinationWeather.qnh.qnh = '1003'
    destinationWeather.wind.windDirection = '270'
    destinationWeather.wind.windSpeed = '12'
    await nextTick()
    expect(departureWeather.qnh.qnh).toBe('1013')
    expect(plan.weatherOf('destination')).toBe(destinationWeather)
    expect(plan.destination?.runway.aerodrome).toBe('TEST')

    setActivePinia(createPinia())
    const restored = useFlightPlanStore()
    expect(restored.local).toBe(false)
    expect(restored.dateTime).toBe('2026-12-24T09:30')
    expect(restored.destination?.runway.aerodrome).toBe('TEST')
    expect(restored.alternate?.runway.aerodrome).toBe('ABCD')
    expect([restored.alternateMinutes, restored.alternateFuel, restored.alternateFuelUnit]).toEqual(['30', '10', 'lb'])
    expect(useDestinationWeatherStore().qnh.qnh).toBe('1003')
    expect(useDestinationWeatherStore().wind).toMatchObject({ windDirection: '270', windSpeed: '12', gustSpeed: '' })
    expect(useWeatherInputsStore().qnh.qnh).toBe('')
  })

  it('reports a destination whose runway is no longer saved instead of using another', () => {
    saveRunway('TEST', '27', '1000')
    localStorage.setItem(FLIGHT_PLAN_KEY, JSON.stringify({ version: 1, dateTime: '', local: false, destination: { aerodrome: 'GONE', designator: '01' }, alternate: null,
      destinationConditions: { temperature: '', temperatureUnit: '°C', wind: { windDirection: '', windSpeed: '', unit: 'kt', gustSpeed: '' }, qnh: { qnh: '', qnhUnit: 'hPa' } },
      alternateConditions: { temperature: '', temperatureUnit: '°C', wind: { windDirection: '', windSpeed: '', unit: 'kt', gustSpeed: '' }, qnh: { qnh: '', qnhUnit: 'hPa' } } }))
    const plan = useFlightPlanStore()
    expect(plan.destination).toBeNull()
    expect(plan.destinationMissing).toBe(true)
  })

  it('ignores an unreadable stored plan, treats the flight as local and says so', () => {
    localStorage.setItem(FLIGHT_PLAN_KEY, '{"version":2}')
    const plan = useFlightPlanStore()
    expect(plan.local).toBe(true)
    expect(plan.storageNotice).toContain('ignored')
  })

  it('selecting a departure makes it the saved runway the performance step reads', () => {
    saveRunway('TEST', '27', '1000')
    saveRunway('ABCD', '09', '200')
    const plan = useFlightPlanStore()
    expect(plan.departure?.runway.aerodrome).toBe('ABCD')
    plan.selectDeparture(plan.library.find(record => record.runway.aerodrome === 'TEST')!)
    expect(plan.departure?.runway.aerodrome).toBe('TEST')
    expect(useManualRunwayStore().current?.record.runway.designator).toBe('27')
  })

  it('a new preparation starts local without destination, alternate or their conditions', () => {
    saveRunway('TEST', '27', '1000')
    const plan = useFlightPlanStore()
    plan.local = false
    plan.selectAlternate(plan.library[0]!)
    useDestinationWeatherStore().temperature = '15'
    plan.clear()
    expect(plan.local).toBe(true)
    expect(plan.alternate).toBeNull()
    expect(useDestinationWeatherStore().temperature).toBe('')
  })
})
