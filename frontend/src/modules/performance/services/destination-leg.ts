import { derivePressureAltitude } from '@/core/logic/pressure-altitude'
import { normalizeManualRunway, type ManualRunwayRecord } from '@/core/logic/manual-runway'
import { temperatureC } from '@/core/logic/temperature'
import type { TemperatureUnit } from '@/core/domain/units'
import { correctionWindComponents, type WindReference } from '@/core/logic/wind-components'
import { parseLookupNumber } from './poh-inspection'
import type { AvailableDistancesM } from './corrected-distances'

export type LegWeather = {
  qnh: { qnh: string; qnhUnit: string }
  temperature: string
  temperatureUnit: TemperatureUnit
  wind: { windDirection: string; windSpeed: string; unit: string; gustSpeed: string }
  /** True when the wind was retrieved (METAR/TAF/model wind is true, not magnetic). */
  windRetrieved: boolean
}

export type DestinationLeg = {
  record: ManualRunwayRecord
  /** "EDDS 25": names the aerodrome and runway on every result line of the leg. */
  place: string
  pressureAltitude: { status: 'ready'; ft: number; basis: string } | { status: 'missing'; message: string }
  temperature: { status: 'ready'; c: number; text: string } | { status: 'missing'; message: string }
  wind: ReturnType<typeof correctionWindComponents>
}

export const legPlace = (record: ManualRunwayRecord): string => `${record.runway.aerodrome} ${record.runway.designator}`

/** Same 0.1 m round-down as the runway display, so margins match what the pilot sees. */
export function availableDistancesM(record: ManualRunwayRecord): AvailableDistancesM | null {
  const normalized = normalizeManualRunway(record.runway)
  if (!normalized) return null
  const down = (value: number) => Math.floor(value * 10 + 1e-9) / 10
  return { tora: down(normalized.toraM), lda: down(normalized.ldaM), ...(normalized.todaM !== undefined ? { toda: down(normalized.todaM) } : {}) }
}

/**
 * Landing inputs of a flight to another aerodrome (or of its planned alternate): the destination's own saved runway, QNH,
 * temperature and wind. A missing input is named, never taken from the departure.
 */
export function resolveDestinationLeg(record: ManualRunwayRecord, weather: LegWeather, runwayReference: WindReference = 'not-stated', name: 'destination' | 'alternate' = 'destination'): DestinationLeg {
  const place = legPlace(record)
  const section = name === 'destination' ? 'Flight section' : 'Conditions section'
  const { runway } = record
  const elevation = `${runway.fieldElevation.value} ${runway.fieldElevation.unit}`
  const derivation = derivePressureAltitude({ qnh: weather.qnh.qnh, qnhUnit: weather.qnh.qnhUnit, elevation: String(runway.fieldElevation.value), elevationUnit: runway.fieldElevation.unit })
  const pressureAltitude: DestinationLeg['pressureAltitude'] = derivation.status === 'valid'
    ? { status: 'ready', ft: derivation.pressureAltitudeFt, basis: `${derivation.displayPressureAltitudeFt} ft, derived from ${place} QNH ${weather.qnh.qnh.trim()} ${weather.qnh.qnhUnit} and elevation ${elevation} (unrounded value used)` }
    : { status: 'missing', message: weather.qnh.qnh.trim() ? `${place}: QNH is not usable (${Object.values(derivation.errors)[0] ?? 'invalid'}).` : `${place}: enter QNH for the ${name} in the ${section}.` }
  const entered = parseLookupNumber(weather.temperature)
  const temperature: DestinationLeg['temperature'] = entered === null
    ? { status: 'missing', message: weather.temperature.trim() ? `${place}: temperature is not a usable number.` : `${place}: enter the ${name} temperature in the ${section}.` }
    : { status: 'ready', c: temperatureC(entered, weather.temperatureUnit), text: `${weather.temperature.trim()} ${weather.temperatureUnit}` }
  const wind = correctionWindComponents({ ...weather.wind, runwayHeading: runway.heading === undefined ? '' : String(runway.heading), runwayReference, windReference: weather.windRetrieved ? 'true' : 'not-stated' })
  return { record, place, pressureAltitude, temperature, wind }
}
