import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { correctionWindComponents, computeWindComponents } from '@/core/logic/wind-components'
import { compareWindLimits } from '@/core/logic/wind-limits'
import type { AircraftProfileWindLimit } from '@/core/adapters/aircraft.schema'
import type { ManualRunwayRecord } from '@/core/logic/manual-runway'
import { resolveDestinationLeg } from '@/modules/performance/services/destination-leg'
import { forecastWind } from './taf-forecast'
import { useWeatherInputsStore } from './stores/weather-inputs.store'

// Runway 26: 257° magnetic with 3° E variation, as in the review walk.
const RUNWAY = { runwayHeading: '257', runwayReference: 'magnetic', variation: '3', variationDirection: 'E', windReference: 'true' } as const
const SOURCE = 'TAF EDXX via wxdecoder.com, issued 2026-06-01T11:00:00Z, valid 2026-06-01T12:00:00Z to 2026-06-02T12:00:00Z, forecast for 2026-06-01T15:00:00.000Z, group TEMPO; applicable winds '
const LIMITS: AircraftProfileWindLimit[] = [{ component: 'MaxCrosswind', value: 10, classification: 'Demonstrated' }, { component: 'MaxTailwind', value: 5, classification: 'Limit' }]

/** The store after "Use": the stronger wind in the fields, every applicable one in the source. */
function used(direction: string, speed: string, winds: string) {
  const store = useWeatherInputsStore()
  store.copyRetrieved('wind', { wind: { direction, speed, unit: 'kt' } }, SOURCE + winds)
  return store
}
const input = (store: ReturnType<typeof useWeatherInputsStore>) => ({ ...RUNWAY, ...store.wind, otherWinds: store.otherWinds })

describe('forecast wind of the runway calculation', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it.each([
    ['a stronger temporary headwind', '260', '25', '26005KT 26025KT', 5, 0],
    ['a weaker temporary tailwind', '260', '18', '26018KT 08012KT', -12, 0],
    ['a stronger temporary headwind over a crosswind', '260', '18', '17014KT 26018KT', 0, 14],
    ['a weaker variable wind', '260', '18', '26018KT VRB10KT', -10, 10],
  ])('takes the least favourable of %s', (_name, direction, speed, winds, headwind, crosswind) => {
    const result = correctionWindComponents(input(used(direction, speed, winds)))
    expect(result).toMatchObject({ status: 'valid' })
    if (result.status !== 'valid') return
    expect(result.headwind).toBeCloseTo(headwind, 0)
    expect(result.crosswind).toBeCloseTo(crosswind, 0)
    const shown = computeWindComponents(input(used(direction, speed, winds)))
    expect(shown.status === 'valid' && shown.headwind).toBeCloseTo(headwind, 0)
  })

  it('judges wind limits on every applicable wind, gusts included', () => {
    const tail = compareWindLimits(input(used('260', '18', '26018KT 08012KT')), LIMITS)
    expect(tail.map((note) => note.component)).toEqual(['MaxTailwind'])
    const cross = compareWindLimits(input(used('260', '18', '17004G14KT 26018KT')), LIMITS)
    expect(cross.map((note) => [note.component, note.provenance])).toEqual([['MaxCrosswind', 'manual gust']])
  })

  it('keeps the forecast winds through a unit change and drops them for a typed wind', () => {
    const store = used('260', '25', '26005KT 26025KT')
    store.setWindUnit('m/s')
    expect(correctionWindComponents(input(store))).toMatchObject({ status: 'valid', headwind: 5 })
    store.wind.windDirection = '250'
    expect(store.otherWinds).toEqual([])
  })

  it('reads the units and directions of a forecast group', () => {
    expect(forecastWind('VRB10G20KT')).toEqual({ windDirection: '', windSpeed: '10', gustSpeed: '20', unit: 'kt' })
    expect(forecastWind('26036KMH')).toEqual({ windDirection: '260', windSpeed: '36', gustSpeed: '', unit: 'km/h' })
    expect(forecastWind('260//KT')).toBeNull()
  })
})

describe('destination and alternate landing', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it.each(['destination', 'alternate'] as const)('takes the forecast tailwind for every runway direction of the %s', (leg) => {
    const store = used('260', '18', '26018KT 08012KT')
    const heading = (value: number) => ({ runway: { aerodrome: 'EDXX', designator: String(value), heading: value, headingReference: 'true', fieldElevation: { value: 100, unit: 'ft' } } }) as unknown as ManualRunwayRecord
    const weather = { qnh: { qnh: '1013', qnhUnit: 'hPa' }, temperature: '12', temperatureUnit: '°C' as const, wind: store.wind, windReference: store.effectiveWindReference, otherWinds: store.otherWinds }
    expect(resolveDestinationLeg(heading(260), weather, leg).wind).toMatchObject({ status: 'valid', headwind: -12 })
    expect(resolveDestinationLeg(heading(80), weather, leg).wind).toMatchObject({ status: 'valid', headwind: -18 })
  })
})
