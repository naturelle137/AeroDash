import { runwayFreshness, runwayVerification, SURFACE_CONDITIONS, type ManualRunwayRecord } from '@/core/logic/manual-runway'
import { rangeText } from '@/modules/weather/range-text'
import { formatWhen } from '@/shared/i18n/date-text'
import type { FuelEntryUnit } from '@/core/logic/fuel-mass'
import { formatFuelVolume } from '@/core/logic/unit-preferences'
import { formatFuelConservativeNonZero, formatMassConservativeNonZero } from '@/core/logic/display-rounding'
import { LB_TO_KG } from '@/core/logic/unit-conversion-constants'
import { translate as t, formatNumber } from '@/shared/i18n/translate'
import { localizeNumberText as ln } from '@/shared/i18n/number-text'
import type { MessageKey } from '@/shared/i18n/catalogue'
import { localDecimal as td } from '@/modules/weather/weather-text'
import { describeRunwayObstacle, obstacleDistanceBasis } from '@/modules/performance/services/obstacle-constraint'

/** `id` names the row for logic that must not depend on the language of its label. */
export type AppendixRow = { id?: string; label: string; value: string }
export type AerodromeAppendix = { title: string; rows: AppendixRow[]; source: string; unverified?: boolean; unverifiedWeather?: string[] }
/** Rows of the declared runway that print as unverified until the runway is verified. */
export const RUNWAY_ROW_IDS = ['runway', 'elevation', 'surface', 'slope', 'obstacles'] as const
export type BriefingAppendix = { aerodromes: AerodromeAppendix[]; fuel: AppendixRow[]; fuelNote: string; fuelMethod: string; aircraftSource: string; obstacleMethod: string; pressureBasis: string }
type Weather = { temperature: string; temperatureUnit: string; qnh: { qnh: string; qnhUnit: string }; wind: { windDirection: string; windSpeed: string; unit: string; gustSpeed: string; directionRange?: string }; windReference: string; source?: string; verified?: { temperature?: boolean; qnh?: boolean; windDirection?: boolean; windSpeed?: boolean; gustSpeed?: boolean } }

const ROLE_KEYS: Readonly<Record<string, MessageKey>> = { Departure: 'bp.role.departure', Destination: 'bp.role.destination', Alternate: 'bp.role.alternate' }
const SURFACE_TYPE_KEYS = { paved: 'bp.ap.paved', grass: 'bp.ap.grass', unpaved: 'bp.ap.unpaved' } as const
const num = (value: number) => formatNumber(value, { maximumFractionDigits: 20 })

/** A snapshot of the runway and the exact operation inputs used by the decision calculation. */
export function aerodromeAppendix(role: string, record: ManualRunwayRecord, weather: Weather, operations: { label: string; wind: string; slope: string }[], dates?: { selected: string; device: string }, pressureAltitude?: string): AerodromeAppendix {
  const r = record.runway
  const notEntered = t('bp.notEntered')
  const quantity = (v: { value: number; unit: string } | undefined) => v ? `${num(v.value)} ${v.unit}` : notEntered
  const surface = r.surface
  const condition = SURFACE_CONDITIONS[surface.type].some(option => option.value === surface.condition) ? t(`apt.cond.${surface.condition}` as MessageKey) : surface.condition
  const surfaceText = [t(SURFACE_TYPE_KEYS[surface.type]), condition,
    ...(surface.snowType === undefined ? [] : [t(surface.snowType === 'powder' ? 'bp.ap.snowPowder' : 'bp.ap.snowNormal')]),
    ...(surface.depthCm === undefined ? [] : [t('bp.ap.depth', { depth: num(surface.depthCm) })]),
    ...(surface.dampConfirmed ? [t('bp.ap.damp')] : [])].join(' · ')
  const windText = weather.wind.windSpeed.trim()
    ? `${weather.wind.windDirection.trim() ? `${weather.wind.windDirection}°${weather.wind.directionRange ? ` (${rangeText(weather.wind.directionRange)})` : ''}` : Number(weather.wind.windSpeed.replace(',', '.')) === 0 ? t('bp.ap.calm') : rangeText(weather.wind.directionRange) || t('bp.ap.directionNotEntered')} ${t(weather.windReference === 'true' ? 'bp.ref.true' : weather.windReference === 'magnetic' ? 'bp.ref.magnetic' : 'bp.ref.notStated')}, ${td(weather.wind.windSpeed)} ${weather.wind.unit}${weather.wind.gustSpeed.trim() ? `, ${t('bp.ap.gust')} ${td(weather.wind.gustSpeed)} ${weather.wind.unit}` : ''}`
    : notEntered
  const rows: AppendixRow[] = [
    { id: 'runway', label: t('bp.ap.row.runway'), value: `${quantity(r.tora)} / ${quantity(r.toda)} / ${quantity(r.lda)}` },
    { id: 'elevation', label: t('bp.ap.row.elevation'), value: `${quantity(r.fieldElevation)} / ${r.heading === undefined ? notEntered : `${num(r.heading)}°`}` },
    { id: 'surface', label: t('bp.ap.row.surface'), value: surfaceText },
    { id: 'slope', label: t('bp.ap.row.slope'), value: r.slope ? `${num(r.slope.percent)} % ${t(r.slope.direction === 'up' ? 'bp.ap.up' : 'bp.ap.down')}` : notEntered },
    { id: 'obstacles', label: t('bp.ap.row.obstacles'), value: r.obstacles?.length ? r.obstacles.map(o => describeRunwayObstacle(o, obstacleDistanceBasis(r))).join('; ') : t('bp.ap.noObstacles') },
    { id: 'tempQnh', label: t('bp.ap.row.tempQnh'), value: `${weather.temperature.trim() ? `${td(weather.temperature)} ${weather.temperatureUnit}` : notEntered} / ${weather.qnh.qnh.trim() ? `${td(weather.qnh.qnh)} ${weather.qnh.qnhUnit}` : notEntered}` },
    // The full text: how the pressure altitude was derived appears only here.
    ...(pressureAltitude ? [{ id: 'pressureAltitude', label: t('bp.ap.row.pressureAltitude'), value: pressureAltitude }] : []),
    { id: 'wind', label: t('bp.ap.row.wind'), value: windText },
    ...operations.flatMap(op => [
      { id: 'component', label: t('bp.ap.row.component', { op: op.label }), value: op.wind },
      { id: 'slopeInput', label: t('bp.ap.row.slopeInput', { op: op.label }), value: op.slope.trim() ? t('bp.ap.slopeInput', { slope: td(op.slope) }) : notEntered },
    ]),
  ]
  const unverifiedWeather = [
    ...((weather.temperature.trim() && !weather.verified?.temperature) || (weather.qnh.qnh.trim() && !weather.verified?.qnh) ? ['tempQnh'] : []),
    ...((weather.wind.windDirection.trim() && !weather.verified?.windDirection) || (weather.wind.windSpeed.trim() && !weather.verified?.windSpeed) || (weather.wind.gustSpeed.trim() && !weather.verified?.gustSpeed) ? ['wind'] : []),
  ]
  const dateLabel = (day: string) => t(({ 'within-declared-dates': 'bp.ap.date.within', 'not-yet-effective': 'bp.ap.date.notYet', expired: 'bp.ap.date.expired', unknown: 'bp.ap.date.unknown' } as const)[runwayFreshness(r, day)])
  const dateCheck = dates ? t('bp.ap.dateCheck', { selected: dates.selected ? formatWhen(dates.selected) : t('bp.ap.invalid'), selectedState: dateLabel(dates.selected), device: formatWhen(dates.device), deviceState: dateLabel(dates.device) }) : ''
  const verification = runwayVerification(record, dates?.device ?? record.savedAt.slice(0, 10))
  const roleKey = ROLE_KEYS[role]
  return { title: t('bp.ap.title', { role: roleKey ? t(roleKey) : role, aerodrome: r.aerodrome, designator: r.designator }), rows, unverified: verification.state !== 'verified', unverifiedWeather,
    source: [t('bp.ap.userEntered'), r.source || t('bp.ap.noSource'), r.effectiveDate ? t('bp.ap.effective', { date: formatWhen(r.effectiveDate) }) : '', r.expiryDate ? t('bp.ap.expires', { date: formatWhen(r.expiryDate) }) : '', dateCheck, verification.state === 'verified' ? t('bp.ap.verifiedAt', { date: formatWhen(verification.verifiedAt) }) : t('bp.ap.unverified'), weather.source ?? ''].filter(Boolean).join(' · ') }
}

export function fuelAppendix(input: { unit: FuelEntryUnit; density: number | null; fuelType?: string; onBoard: number | null; consumption: string; trip: number | null; reserve: number | null; taxi?: number | null; extra?: number | null; alternate: number | null | undefined; arrival: number | null; unusable?: number | null; endurance?: number | null }): { rows: AppendixRow[]; note: string } {
  const format = (kg: number | null, direction: 'up' | 'down') => {
    if (kg === null || !Number.isFinite(kg)) return t('bp.unavailable')
    if (input.unit === 'L' || input.unit === 'USG') return input.density ? ln(formatFuelVolume(kg, input.density, input.unit, direction)) : t('bp.fuel.densityRequired')
    const value = input.unit === 'lb' ? kg / LB_TO_KG : kg
    return ln(`${direction === 'up' ? formatMassConservativeNonZero(value) : formatFuelConservativeNonZero(value)} ${input.unit}`)
  }
  const rows = [
    { id: 'onBoard', label: t('bp.fuel.row.onBoard'), value: format(input.onBoard, 'down') },
    // Zero rows carry nothing.
    ...(input.unusable ? [{ id: 'unusable', label: t('bp.fuel.row.unusable'), value: format(input.unusable, 'up') }] : []),
    ...(input.consumption.trim() ? [{ id: 'consumption', label: t('bp.fuel.row.consumption'), value: `${td(input.consumption)} ${input.unit === 'USG' ? 'US gal' : input.unit}/h` }] : []),
    ...(input.taxi !== undefined ? [{ id: 'taxi', label: t('bp.fuel.row.taxi'), value: format(input.taxi, 'up') }] : []),
    { id: 'trip', label: t('bp.fuel.row.trip'), value: format(input.trip, 'up') },
    { id: 'reserve', label: t('bp.fuel.row.reserve'), value: format(input.reserve, 'up') },
    ...(input.alternate !== undefined ? [{ id: 'alternate', label: t('bp.fuel.row.alternate'), value: format(input.alternate, 'up') }] : []),
    ...(input.extra !== undefined ? [{ id: 'extra', label: t('bp.fuel.row.extra'), value: format(input.extra, 'up') }] : []),
    { id: 'arrival', label: t('bp.fuel.row.arrival'), value: format(input.arrival, 'down') },
    ...(input.endurance != null ? [{ id: 'endurance', label: t('bp.fuel.row.endurance'), value: ln(`${formatFuelConservativeNonZero(input.endurance)} min`) }] : []),
  ]
  const note = input.density && (input.unit === 'L' || input.unit === 'USG') ? t('bp.fuel.convDensity', { density: num(input.density), type: input.fuelType ? ` (${input.fuelType})` : '' }) : input.unit === 'lb' ? t('bp.fuel.convLb', { factor: num(LB_TO_KG) }) : ''
  return { rows, note }
}
