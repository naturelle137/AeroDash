import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { beforeEach, describe, expect, it } from 'vitest'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import { MANUAL_RUNWAY_STORAGE_KEY } from '@/modules/airport/services/manual-runway.repository'
import { RECENT_AIRPORTS_KEY } from '@/modules/airport/services/recent-airports.repository'
import { useAlternateWeatherStore, useDestinationWeatherStore, useWeatherInputsStore } from '@/modules/weather/stores/weather-inputs.store'
import { FLIGHT_PLAN_KEY, settleStoredFlightPlan } from '../services/flight-plan.repository'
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
  it('updates another runway in the library without changing departure or discarding unsaved edits', () => {
    saveRunway('TEST', '27', '1000')
    saveRunway('ABCD', '09', '200')
    const plan = useFlightPlanStore()
    const runway = useManualRunwayStore()
    const other = plan.library.find(record => record.runway.aerodrome === 'TEST')!
    runway.draft.tora = '999'
    expect(runway.editLibrary(other)).toBe(false)
    expect(runway.draft.tora).toBe('999')
    runway.revert()
    expect(runway.editLibrary(other)).toBe(true)
    expect(plan.departure?.runway.aerodrome).toBe('ABCD')
    runway.draft.variation = '2'
    runway.draft.variationDirection = 'E'
    expect(runway.save()).toBe(true)
    expect(plan.departure?.runway.aerodrome).toBe('ABCD')
    expect(plan.library.find(record => record.runway.aerodrome === 'TEST')?.runway.magneticVariation).toEqual({ degrees: 2, direction: 'E' })
    setActivePinia(createPinia())
    const restored = useFlightPlanStore()
    expect(restored.departure?.runway.aerodrome).toBe('ABCD')
    expect(restored.library.find(record => record.runway.aerodrome === 'TEST')?.runway.magneticVariation).toEqual({ degrees: 2, direction: 'E' })
  })
  it('starts a fresh install as a cross-country flight with the destination open', () => {
    settleStoredFlightPlan()
    saveRunway('TEST', '27', '1000')
    const plan = useFlightPlanStore()
    expect(plan.local).toBe(false)
    expect(plan.destination).toBeNull()
    expect(plan.weatherOf('destination')).toBe(useDestinationWeatherStore())
    // A runway saved afterwards does not turn the next start into a local flight.
    settleStoredFlightPlan()
    setActivePinia(createPinia())
    expect(useFlightPlanStore().local).toBe(false)
  })

  it('keeps a preparation from before the default changed local, with the saved runway as departure', () => {
    saveRunway('TEST', '27', '1000')
    const before = { runway: localStorage.getItem(MANUAL_RUNWAY_STORAGE_KEY), recent: localStorage.getItem(RECENT_AIRPORTS_KEY) }
    settleStoredFlightPlan()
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
  })

  it.each([true, false])('keeps the stored local value %s through app start and reload', async (value) => {
    saveRunway('TEST', '27', '1000')
    const first = useFlightPlanStore()
    first.local = !value
    await nextTick()
    first.local = value
    await nextTick()
    const stored = localStorage.getItem(FLIGHT_PLAN_KEY)
    settleStoredFlightPlan()
    expect(localStorage.getItem(FLIGHT_PLAN_KEY)).toBe(stored)
    setActivePinia(createPinia())
    expect(useFlightPlanStore().local).toBe(value)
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
    destinationWeather.windReference = 'magnetic'
    useAlternateWeatherStore().copyRetrieved('wind', { wind: { direction: '070', speed: '8', unit: 'kt' } }, 'Synthetic METAR')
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
    expect(useDestinationWeatherStore().effectiveWindReference).toBe('magnetic')
    expect(useAlternateWeatherStore().effectiveWindReference).toBe('true')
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

  it('ignores an unreadable stored plan and says so', () => {
    localStorage.setItem(FLIGHT_PLAN_KEY, '{"version":2}')
    settleStoredFlightPlan()
    const plan = useFlightPlanStore()
    expect(plan.local).toBe(false)
    expect(localStorage.getItem(FLIGHT_PLAN_KEY)).toBe('{"version":2}')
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

  it('a new preparation starts cross-country without destination, alternate or their conditions', () => {
    saveRunway('TEST', '27', '1000')
    const plan = useFlightPlanStore()
    plan.local = true
    plan.selectAlternate(plan.library[0]!)
    useDestinationWeatherStore().temperature = '15'
    plan.clear()
    expect(plan.local).toBe(false)
    expect(plan.alternate).toBeNull()
    expect(useDestinationWeatherStore().temperature).toBe('')
  })
})

describe('return flight', () => {
  function outbound() {
    saveRunway('ALTN', '09', '100')
    saveRunway('DEST', '09', '200')
    saveRunway('TEST', '27', '1000')
    const plan = useFlightPlanStore()
    const find = (icao: string) => plan.library.find((record) => record.runway.aerodrome === icao)!
    plan.local = false
    plan.selectDestination(find('DEST'))
    plan.selectAlternate(find('ALTN'))
    plan.dateTime = '2026-12-24T09:30'
    plan.alternateMinutes = '15'
    useWeatherInputsStore().temperature = '10'
    useDestinationWeatherStore().temperature = '14'
    Object.assign(useDestinationWeatherStore().qnh, { qnh: '1009' })
    useAlternateWeatherStore().temperature = '8'
    return plan
  }

  it('swaps the aerodromes, carries the arrival conditions with their time and keeps the alternate', async () => {
    const plan = outbound()
    expect(plan.planReturn()).toBe(true)
    expect(plan.departure?.runway.aerodrome).toBe('DEST')
    expect(plan.destination?.runway.aerodrome).toBe('TEST')
    expect(plan.alternate?.runway.aerodrome).toBe('ALTN')
    expect(plan.alternateMinutes).toBe('15')
    expect(plan.dateTime).toBe('')
    expect(useWeatherInputsStore().temperature).toBe('14')
    expect(useWeatherInputsStore().qnh.qnh).toBe('1009')
    expect(useDestinationWeatherStore().temperature).toBe('')
    expect(useAlternateWeatherStore().temperature).toBe('8')
    expect(plan.carriedFor('departure')).toBe('2026-12-24T09:30')
    expect(plan.carriedFor('alternate')).toBe('2026-12-24T09:30')
    await nextTick()
    setActivePinia(createPinia())
    // The flight plan holds the alternate's conditions itself; the departure's come back with the draft.
    expect(useFlightPlanStore().carriedFor('alternate')).toBe('2026-12-24T09:30')
  })

  it('drops the carried note once every carried value is replaced, and on a new preparation', () => {
    const plan = outbound()
    plan.planReturn()
    useWeatherInputsStore().temperature = '3'
    expect(plan.carriedFor('departure')).not.toBeNull()
    useWeatherInputsStore().qnh.qnh = '1020'
    expect(plan.carriedFor('departure')).toBeNull()
    plan.clear()
    expect(plan.snapshot().carried).toBeUndefined()
  })

  it('does nothing for a local flight', () => {
    saveRunway('TEST', '27', '1000')
    const plan = useFlightPlanStore()
    plan.local = true
    expect(plan.planReturn()).toBe(false)
    expect(plan.local).toBe(true)
  })
})
