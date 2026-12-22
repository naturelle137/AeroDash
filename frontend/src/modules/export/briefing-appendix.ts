import type { ManualRunwayRecord } from '@/core/logic/manual-runway'
import type { FuelEntryUnit } from '@/core/logic/fuel-mass'
import { formatFuelVolume } from '@/core/logic/unit-preferences'
import { formatFuelConservativeNonZero, formatMassConservativeNonZero } from '@/core/logic/display-rounding'
import { LB_TO_KG } from '@/core/logic/unit-conversion-constants'

export type AppendixRow = { label: string; value: string }
export type AerodromeAppendix = { title: string; rows: AppendixRow[]; source: string }
export type BriefingAppendix = { aerodromes: AerodromeAppendix[]; fuel: AppendixRow[]; fuelNote: string; fuelMethod: string; aircraftSource: string; correctionNotes: string[] }
type Weather = { temperature: string; temperatureUnit: string; qnh: { qnh: string; qnhUnit: string }; wind: { windDirection: string; windSpeed: string; unit: string; gustSpeed: string }; windReference: string; source?: string }

/** A snapshot of the runway and the exact operation inputs used by the decision calculation. */
export function aerodromeAppendix(role: string, record: ManualRunwayRecord, weather: Weather, operations: { label: string; wind: string; slope: string }[]): AerodromeAppendix {
  const r = record.runway
  const quantity = (v: { value: number; unit: string } | undefined) => v ? `${v.value} ${v.unit}` : 'Not entered'
  const rows: AppendixRow[] = [
    { label: 'TORA / TODA / LDA', value: `${quantity(r.tora)} / ${quantity(r.toda)} / ${quantity(r.lda)}` },
    { label: 'Elevation / heading', value: `${quantity(r.fieldElevation)} / ${r.heading === undefined ? 'Not entered' : `${r.heading}°`}` },
    { label: 'Surface and condition', value: `${r.surface.type}, ${r.surface.condition}${r.surface.depthCm ? `, ${r.surface.depthCm} cm` : ''}${r.surface.snowType ? `, ${r.surface.snowType}` : ''}` },
    { label: 'Declared slope', value: r.slope ? `${r.slope.percent} % ${r.slope.direction}` : 'Not entered' },
    { label: 'Obstacles', value: r.obstacles?.length ? r.obstacles.map(o => `${o.description}: ${quantity(o.height)} ${o.height.reference}, ${quantity(o.distance)} past runway end${o.source ? ` (${o.source})` : ''}`).join('; ') : 'None declared' },
    { label: 'Temperature / QNH', value: `${weather.temperature.trim() ? `${weather.temperature} ${weather.temperatureUnit}` : 'Not entered'} / ${weather.qnh.qnh.trim() ? `${weather.qnh.qnh} ${weather.qnh.qnhUnit}` : 'Not entered'}` },
    { label: 'Wind', value: weather.wind.windSpeed.trim() ? `${weather.wind.windDirection.trim() ? `${weather.wind.windDirection}°` : 'Direction not entered'} ${weather.windReference}, ${weather.wind.windSpeed} ${weather.wind.unit}${weather.wind.gustSpeed.trim() ? `, gust ${weather.wind.gustSpeed} ${weather.wind.unit}` : ''}` : 'Not entered' },
    ...operations.flatMap(op => [{ label: `${op.label} component`, value: op.wind }, { label: `${op.label} slope used`, value: op.slope.trim() ? `${op.slope} %` : 'Not entered' }]),
  ]
  return { title: `${role}: ${r.aerodrome} runway ${r.designator}`, rows, source: [r.source || 'Pilot declaration; source not entered', r.effectiveDate ? `effective ${r.effectiveDate}` : '', r.expiryDate ? `expires ${r.expiryDate}` : '', record.verification ? `verified ${record.verification.verifiedAt}` : 'unverified', weather.source ?? ''].filter(Boolean).join(' · ') }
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
