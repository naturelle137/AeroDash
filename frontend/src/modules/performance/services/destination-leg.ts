import { derivePressureAltitude } from '@/core/logic/pressure-altitude'
import { normalizeManualRunway, type ManualRunwayRecord } from '@/core/logic/manual-runway'
import { temperatureC } from '@/core/logic/temperature'
import type { TemperatureUnit } from '@/core/domain/units'
import { correctionWindComponents, runwayWindReferences, type OtherWind, type WindComponentInput, type WindReference } from '@/core/logic/wind-components'
import { parseLookupNumber } from './poh-inspection'
import type { AvailableDistancesM } from './corrected-distances'
import { formatNumber as formatLocalised, translate } from '@/shared/i18n/translate'
import { localizeCoreText } from './core-text'

export type LegWeather = {
  qnh: { qnh: string; qnhUnit: string }
  temperature: string
  temperatureUnit: TemperatureUnit
  wind: { windDirection: string; windSpeed: string; unit: string; gustSpeed: string; directionRange?: string }
  /** Set while the gust is the retrieved one. */
  gustRetrieved?: boolean
  /** Reference of the wind direction: true for retrieved wind, else the pilot's choice for this aerodrome. */
  windReference: WindReference
  otherWinds?: readonly OtherWind[]
}

export type DestinationLeg = {
  record: ManualRunwayRecord
  /** "EDDS 25": names the aerodrome and runway on every result line of the leg. */
  place: string
  pressureAltitude: { status: 'ready'; ft: number; basis: string } | { status: 'missing'; message: string }
  temperature: { status: 'ready'; c: number; text: string } | { status: 'missing'; message: string }
  wind: ReturnType<typeof correctionWindComponents>
  /** The entry the components come from, compared with the aircraft's wind limits. */
  windInput: WindComponentInput
  gustSource: 'pilot' | 'retrieved'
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
export function resolveDestinationLeg(record: ManualRunwayRecord, weather: LegWeather, name: 'destination' | 'alternate' = 'destination'): DestinationLeg {
  const place = legPlace(record)
  const { runway } = record
  const elevation = `${formatLocalised(runway.fieldElevation.value, { maximumFractionDigits: 20 })} ${runway.fieldElevation.unit}`
  const derivation = derivePressureAltitude({ qnh: weather.qnh.qnh, qnhUnit: weather.qnh.qnhUnit, elevation: String(runway.fieldElevation.value), elevationUnit: runway.fieldElevation.unit })
  const pressureAltitude: DestinationLeg['pressureAltitude'] = derivation.status === 'valid'
    ? { status: 'ready', ft: derivation.pressureAltitudeFt, basis: translate('perf.leg.paBasis', { pa: formatLocalised(derivation.displayPressureAltitudeFt), place, qnh: weather.qnh.qnh.trim(), qnhUnit: weather.qnh.qnhUnit, elevation }) }
    : { status: 'missing', message: weather.qnh.qnh.trim() ? translate('perf.leg.qnhNotUsable', { place, error: localizeCoreText(Object.values(derivation.errors)[0] ?? translate('perf.leg.invalid')) }) : translate(name === 'destination' ? 'perf.leg.enterQnh' : 'perf.leg.enterQnhAlternate', { place }) }
  const entered = parseLookupNumber(weather.temperature)
  const temperature: DestinationLeg['temperature'] = entered === null
    ? { status: 'missing', message: weather.temperature.trim() ? translate('perf.leg.tempNotUsable', { place }) : translate(name === 'destination' ? 'perf.leg.enterTemp' : 'perf.leg.enterTempAlternate', { place }) }
    : { status: 'ready', c: temperatureC(entered, weather.temperatureUnit), text: `${weather.temperature.trim()} ${weather.temperatureUnit}` }
  const windInput: WindComponentInput = { ...weather.wind, runwayHeading: runway.heading === undefined ? '' : String(runway.heading), ...runwayWindReferences(runway), windReference: weather.windReference, otherWinds: weather.otherWinds }
  return { record, place, pressureAltitude, temperature, wind: correctionWindComponents(windInput), windInput, gustSource: weather.gustRetrieved ? 'retrieved' : 'pilot' }
}
