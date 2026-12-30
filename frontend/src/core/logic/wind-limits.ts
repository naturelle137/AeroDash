import type { AircraftProfileWindLimit } from '../adapters/aircraft.schema'
import { windLimitToDisplay } from './unit-preferences'
import { VARIABLE_DIRECTION, applicableWindInputs, computeWindComponents, correctionWindComponents, gustWindInput, knotsPerUnit, reconcileReferences, type WindComponentInput, type WindSpeedUnit } from './wind-components'

/** Stored unit of a wind limit; profiles saved without one are in kt. */
export const windLimitUnit = (limit: Pick<AircraftProfileWindLimit, 'unit'>): WindSpeedUnit => limit.unit ?? 'kt'

/** Limit in knots, for comparison only. */
export const windLimitKnots = (limit: Pick<AircraftProfileWindLimit, 'value' | 'unit'>): number => limit.value * knotsPerUnit(windLimitUnit(limit))

/** Selector conversion of a stored limit; rounds down to 0.01 so a converted limit is never higher than the entered one. */
export function convertWindLimitValue(value: number, from: WindSpeedUnit, to: WindSpeedUnit): number {
  if (!Number.isFinite(value) || from === to) return value
  return Math.floor(value * knotsPerUnit(from) / knotsPerUnit(to) * 100 + 1e-9) / 100
}

const COMPARABLE = ['MaxTotalWind', 'MaxTailwind', 'MaxCrosswind', 'MaxGust']
const NOT_CHECKED_FIELDS = [['runwayHeading', 'runway heading'], ['windDirection', 'wind direction'], ['windSpeed', 'wind speed'], ['unit', 'wind speed unit'], ['variation', 'magnetic variation']] as const

/**
 * Names of the missing or invalid inputs when the profile carries a Limit or Demonstrated wind limit but the steady-wind comparison cannot run;
 * null when there is nothing to check or the comparison is valid.
 */
export const WIND_LIMITS_NOT_CHECKED_NOTE = 'No limit warning does not mean the wind is within limits.'
export const WIND_LIMITS_UNCERTAIN = 'Wind limits are not checked while the reference is uncertain.'
const isComparable = (limit: AircraftProfileWindLimit): boolean => COMPARABLE.includes(limit.component) && Number.isFinite(limit.value) && limit.value >= 0 && ['Limit', 'Demonstrated'].includes(limit.classification)
export function windLimitsNotChecked(input: WindComponentInput, limits?: AircraftProfileWindLimit[]): string | null {
  if (!limits?.some(isComparable)) return null
  const result = computeWindComponents(input)
  if (result.status === 'valid') return null
  const errors = result.status === 'invalid' ? result.errors : {}
  const text = (field: string): unknown => (input as unknown as Record<string, unknown>)?.[field]
  const named = result.status === 'incomplete'
    ? ['runway heading missing', 'wind direction missing', 'wind speed missing']
    : NOT_CHECKED_FIELDS.filter(([field]) => field in errors).map(([field, label]) => `${label} ${typeof text(field) === 'string' && !(text(field) as string).trim() ? 'missing' : 'invalid'}`)
  return named.join(', ')
}

/** A landing leg other than the departure whose wind is compared too. `input` is null while no runway is selected for it. */
export interface LegWind { role: 'destination' | 'alternate'; place: string; input: WindComponentInput | null; gustSource: 'pilot' | 'retrieved' }

/**
 * Limit comparison of one destination or alternate wind: the same rules as for the departure, with every warning naming the
 * leg. `notChecked` names why nothing, or not everything, could be compared.
 */
export function assessLegWindLimits(leg: LegWind, limits?: AircraftProfileWindLimit[], displayUnit?: WindSpeedUnit) {
  const none = { notifications: [] as ReturnType<typeof compareWindLimits>, notChecked: null as string | null }
  if (!limits?.some(isComparable)) return none
  if (!leg.input) return { ...none, notChecked: 'runway not selected' }
  const correction = correctionWindComponents(leg.input)
  if (correction.status === 'missing-variation' || (correction.status === 'valid' && correction.bounded)) return { ...none, notChecked: WIND_LIMITS_UNCERTAIN }
  const gust = gustWindInput(leg.input)
  const at = ` at ${leg.role} ${leg.place}.`
  return {
    notifications: compareWindLimits(leg.input, limits, leg.gustSource, displayUnit).map(note => ({ ...note, message: note.message.replace(/\.$/, at) })),
    notChecked: windLimitsNotChecked(leg.input, limits) ?? (gust && computeWindComponents(gust).status === 'invalid' ? 'gust speed invalid' : null),
  }
}

export function compareWindLimits(input: WindComponentInput, limits?: AircraftProfileWindLimit[], gustSource: 'pilot' | 'retrieved' = 'pilot', displayUnit?: WindSpeedUnit) {
  const steady = compare(input, limits, 'manual wind', displayUnit)
  const gust = computeWindComponents(input).status === 'valid' ? gustWindInput(input) : null
  return gust ? [...steady, ...compare(gust, limits, gustSource === 'retrieved' ? 'retrieved gust' : 'manual gust', displayUnit)] : steady
}

/** Speed, tailwind and crosswind of one wind in knots; a variable one counts in full for each. */
function windValues(input: WindComponentInput, knots: number) {
  const speed = Number(input.windSpeed.replace(',', '.'))
  if (speed > 0 && (!input.windDirection.trim() || input.directionRange === VARIABLE_DIRECTION)) return { total: speed * knots, tail: speed * knots, cross: speed * knots }
  if (input.directionRange) {
    const result = computeWindComponents({ ...input, otherWinds: undefined })
    if (result.status === 'valid') return { total: speed * knots, tail: Math.max(0, -result.exact.headwind * knots), cross: Math.abs(result.exact.crosswind * knots) }
  }
  const angle = speed === 0 ? 0 : (reconcileReferences(input, Number(input.windDirection.replace(',', '.'))).direction! - Number(input.runwayHeading.replace(',', '.'))) * Math.PI / 180
  return { total: speed * knots, tail: Math.max(0, -speed * Math.cos(angle) * knots), cross: Math.abs(speed * Math.sin(angle) * knots) }
}

function compare(input: WindComponentInput, limits: AircraftProfileWindLimit[] | undefined, provenance: string, displayUnit?: WindSpeedUnit) {
  const result = computeWindComponents(input)
  if (result.status !== 'valid' || !limits) return []
  const winds = applicableWindInputs(input).map((wind) => windValues(wind, knotsPerUnit(result.unit)))
  const worst = (key: 'total' | 'tail' | 'cross') => Math.max(...winds.map((wind) => wind[key]))
  const values = { MaxTotalWind: worst('total'), MaxTailwind: worst('tail'), MaxCrosswind: worst('cross'), ...(provenance.endsWith(' gust') ? { MaxGust: worst('total') } : {}) }
  const labels = { MaxTotalWind: 'Total wind', MaxTailwind: 'Tailwind', MaxCrosswind: 'Crosswind', MaxGust: 'Gust' }
  return limits.flatMap(limit => {
    if (!(limit.component in values) || !Number.isFinite(limit.value) || limit.value < 0 || !['Limit', 'Demonstrated'].includes(limit.classification)) return []
    const component = limit.component as keyof typeof values
    const value = values[component]
    if (value === undefined || value <= windLimitKnots(limit) + 1e-10) return []
    const severity = limit.classification === 'Limit' ? 'CRITICAL' : 'WARNING'
    const unit = windLimitUnit(limit)
    const converted = displayUnit && displayUnit !== 'kt' && displayUnit !== unit ? ` (${windLimitToDisplay(windLimitKnots(limit), displayUnit).toFixed(1)} ${displayUnit})` : ''
    return [{ id: severity === 'CRITICAL' ? 'CRIT-WX-001' : 'WARN-WX-001', severity, component, provenance, message: `${labels[component]} exceeds ${limit.classification} ${limit.value} ${unit}${converted} (${provenance}).` }]
  })
}
