import { runwayFreshness, type ManualRunwayRecord } from '@/core/logic/manual-runway'
import type { FuelEntryUnit } from '@/core/logic/fuel-mass'
import { formatFuelVolume } from '@/core/logic/unit-preferences'
import { formatFuelConservativeNonZero, formatMassConservativeNonZero } from '@/core/logic/display-rounding'
import { LB_TO_KG } from '@/core/logic/unit-conversion-constants'
import { describeRunwayObstacle, obstacleDistanceBasis } from '@/modules/performance/services/obstacle-constraint'

export type AppendixRow = { label: string; value: string }
export type AerodromeAppendix = { title: string; rows: AppendixRow[]; source: string; unverified?: boolean; unverifiedWeather?: string[] }
export type BriefingAppendix = { aerodromes: AerodromeAppendix[]; fuel: AppendixRow[]; fuelNote: string; fuelMethod: string; aircraftSource: string; correctionNotes: string[]; obstacleMethod: string; pressureBasis: string }
type Weather = { temperature: string; temperatureUnit: string; qnh: { qnh: string; qnhUnit: string }; wind: { windDirection: string; windSpeed: string; unit: string; gustSpeed: string }; windReference: string; source?: string; verified?: { temperature?: boolean; qnh?: boolean; windDirection?: boolean; windSpeed?: boolean; gustSpeed?: boolean } }

/** A snapshot of the runway and the exact operation inputs used by the decision calculation. */
export function aerodromeAppendix(role: string, record: ManualRunwayRecord, weather: Weather, operations: { label: string; wind: string; slope: string }[], dates?: { selected: string; device: string }): AerodromeAppendix {
  const r = record.runway
  const quantity = (v: { value: number; unit: string } | undefined) => v ? `${v.value} ${v.unit}` : 'Not entered'
  const rows: AppendixRow[] = [
    { label: 'TORA / TODA / LDA', value: `${quantity(r.tora)} / ${quantity(r.toda)} / ${quantity(r.lda)}` },
    { label: 'Elevation / heading', value: `${quantity(r.fieldElevation)} / ${r.heading === undefined ? 'Not entered' : `${r.heading}°`}` },
    { label: 'Surface and condition', value: `${r.surface.type}, ${r.surface.condition}${r.surface.depthCm ? `, ${r.surface.depthCm} cm` : ''}${r.surface.snowType ? `, ${r.surface.snowType}` : ''}` },
    { label: 'Declared slope', value: r.slope ? `${r.slope.percent} % ${r.slope.direction}` : 'Not entered' },
    { label: 'Obstacles', value: r.obstacles?.length ? r.obstacles.map(o => describeRunwayObstacle(o, obstacleDistanceBasis(r))).join('; ') : 'None declared' },
    { label: 'Temperature / QNH', value: `${weather.temperature.trim() ? `${weather.temperature} ${weather.temperatureUnit}` : 'Not entered'} / ${weather.qnh.qnh.trim() ? `${weather.qnh.qnh} ${weather.qnh.qnhUnit}` : 'Not entered'}` },
    { label: 'Wind', value: weather.wind.windSpeed.trim() ? `${weather.wind.windDirection.trim() ? `${weather.wind.windDirection}°` : Number(weather.wind.windSpeed.replace(',', '.')) === 0 ? 'Calm' : 'Direction not entered'} ${weather.windReference}, ${weather.wind.windSpeed} ${weather.wind.unit}${weather.wind.gustSpeed.trim() ? `, gust ${weather.wind.gustSpeed} ${weather.wind.unit}` : ''}` : 'Not entered' },
    ...operations.flatMap(op => [{ label: `${op.label} component`, value: op.wind }, { label: `${op.label} slope input`, value: op.slope.trim() ? `${op.slope} % (pilot-entered or copied)` : 'Not entered' }]),
  ]
  const unverifiedWeather = [
    ...((weather.temperature.trim() && !weather.verified?.temperature) || (weather.qnh.qnh.trim() && !weather.verified?.qnh) ? ['Temperature / QNH'] : []),
    ...((weather.wind.windDirection.trim() && !weather.verified?.windDirection) || (weather.wind.windSpeed.trim() && !weather.verified?.windSpeed) || (weather.wind.gustSpeed.trim() && !weather.verified?.gustSpeed) ? ['Wind'] : []),
  ]
  const dateLabel = (day: string) => ({ 'within-declared-dates': 'within declared dates', 'not-yet-effective': 'not yet effective', expired: 'expired', unknown: 'unknown' })[runwayFreshness(r, day)]
  const dateCheck = dates ? `declared date check ${dates.selected || 'invalid'}: ${dateLabel(dates.selected)}; device date ${dates.device}: ${dateLabel(dates.device)}; source currency and NOTAM/SUP coverage unverified` : ''
  return { title: `${role}: ${r.aerodrome} runway ${r.designator}`, rows, unverified: !record.verification || record.verification.savedAt !== record.savedAt, unverifiedWeather, source: [r.source || 'Pilot declaration; source not entered', r.effectiveDate ? `effective ${r.effectiveDate}` : '', r.expiryDate ? `expires ${r.expiryDate}` : '', dateCheck, record.verification ? `verified ${record.verification.verifiedAt}` : 'unverified', weather.source ?? ''].filter(Boolean).join(' · ') }
}

export function fuelAppendix(input: { unit: FuelEntryUnit; density: number | null; fuelType?: string; onBoard: number | null; consumption: string; trip: number | null; reserve: number | null; alternate: number | null | undefined; arrival: number | null }): { rows: AppendixRow[]; note: string } {
  const format = (kg: number | null, direction: 'up' | 'down') => {
    if (kg === null || !Number.isFinite(kg)) return 'Unavailable'
    if (input.unit === 'L' || input.unit === 'USG') return input.density ? formatFuelVolume(kg, input.density, input.unit, direction) : 'Unavailable: fuel density required'
    const value = input.unit === 'lb' ? kg / LB_TO_KG : kg
    return `${direction === 'up' ? formatMassConservativeNonZero(value) : formatFuelConservativeNonZero(value)} ${input.unit}`
  }
  const rows = [
    { label: 'Usable on board', value: format(input.onBoard, 'down') },
    ...(input.consumption.trim() ? [{ label: 'Consumption', value: `${input.consumption} ${input.unit === 'USG' ? 'US gal' : input.unit}/h` }] : []),
    { label: 'Trip', value: format(input.trip, 'up') },
    { label: 'Reserve', value: format(input.reserve, 'up') },
    ...(input.alternate !== undefined ? [{ label: 'Alternate', value: format(input.alternate, 'up') }] : []),
    { label: 'Arrival', value: format(input.arrival, 'down') },
  ]
  const note = input.density && (input.unit === 'L' || input.unit === 'USG') ? `Conversion uses ${input.density} kg/L${input.fuelType ? ` (${input.fuelType})` : ''}.` : input.unit === 'lb' ? `Conversion uses ${LB_TO_KG} kg/lb.` : ''
  return { rows, note }
}
