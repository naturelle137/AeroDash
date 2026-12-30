/**
 * Runway wind components from explicit, pilot-entered values — P1.
 *
 * Direction and heading each carry a declared reference. Both are converted with the
 * variation stored for the aerodrome; an unstated reference is bounded by that variation.
 */
import { MPH_TO_KT } from './unit-conversion-constants'

export const WIND_REFERENCES = ['true', 'magnetic', 'not-stated'] as const
export type WindReference = (typeof WIND_REFERENCES)[number]
export type VariationDirection = 'E' | 'W'
export type ReferenceStatus =
  | { status: 'same'; reference: 'true' | 'magnetic' }
  | { status: 'converted'; from: 'true' | 'magnetic'; to: 'true' | 'magnetic'; variation: number; direction: VariationDirection }
  | { status: 'unreconciled' }
export const WIND_SPEED_UNITS = ['kt', 'km/h', 'mph', 'm/s'] as const
export type WindSpeedUnit = (typeof WIND_SPEED_UNITS)[number]

export type WindComponentField = 'runwayHeading' | 'windDirection' | 'windSpeed' | 'unit' | 'variation'
export interface WindComponentInput { runwayHeading: string; windDirection: string; windSpeed: string; unit: string; gustSpeed?: string
  /** Changing direction as reported: `160V250` (clockwise, same reference as the direction) or `VRB`. Absent: one direction. */
  directionRange?: string
  /** Absent means not stated. */
  runwayReference?: WindReference
  windReference?: WindReference
  /** Pilot-entered magnetic variation in degrees, unverified. */
  variation?: string
  variationDirection?: VariationDirection
  /** Further winds that apply at the same time (forecast change groups). The components are then the least favourable of all. */
  otherWinds?: readonly OtherWind[] }
/** A retrieved wind: its direction is true, and empty when it is variable. */
export interface OtherWind { windDirection: string; windSpeed: string; gustSpeed: string; unit: WindSpeedUnit }
export type WindComponentResult =
  | { status: 'incomplete' }
  | { status: 'invalid'; errors: Partial<Record<WindComponentField, string>> }
  | {
      status: 'valid'
      unit: WindSpeedUnit
      /** Positive = headwind, negative = tailwind; headwind rounds down and tailwind up to 0.1 for display only. */
      headwind: number
      /** Positive = wind from the right of the runway heading, negative = from the left; magnitude rounds up to 0.1 for display only. */
      crosswind: number
      /** Unrounded values in the entered unit, for converting to another display unit before rounding. */
      exact: { headwind: number; crosswind: number }
      reference: ReferenceStatus
    }

/** Knots per one unit of the entered wind speed. */
export function knotsPerUnit(unit: WindSpeedUnit): number {
  return unit === 'kt' ? 1 : unit === 'km/h' ? 1 / 1.852 : unit === 'mph' ? MPH_TO_KT : 3600 / 1852
}

/** Converts entered speed text to another unit; null for blank or non-numeric text, which the caller keeps for validation. */
export function convertWindSpeedText(text: string, from: string, to: string): string | null {
  const trimmed = text.trim()
  const a = WIND_SPEED_UNITS.find((u) => u === from)
  const b = WIND_SPEED_UNITS.find((u) => u === to)
  if (!a || !b || !NUMBER.test(trimmed)) return null
  if (a === b) return trimmed
  const value = Number(trimmed.replace(',', '.')) * knotsPerUnit(a) / knotsPerUnit(b)
  return String(Number(value.toFixed(2)) + 0)
}

export const VARIABLE_DIRECTION = 'VRB'
/** A reported direction range (`160V250`, clockwise from the first to the second) or `VRB`; empty means none. */
export const DIRECTION_RANGE = /^(?:VRB|(?:[0-2]\d\d|3[0-5]\d|360)V(?:[0-2]\d\d|3[0-5]\d|360))?$/

/** The two bounds of a range in degrees; null for none or `VRB`. */
export function directionBounds(range: string | undefined): { from: number; to: number } | null {
  const match = DIRECTION_RANGE.test(range ?? '') ? /^(\d{3})V(\d{3})$/.exec(range ?? '') : null
  return match ? { from: Number(match[1]), to: Number(match[2]) } : null
}

/** An arc of wind angles relative to the runway heading in degrees, clockwise from `low` to `high`. */
type Arc = { low: number; high: number }
/** The angles at which a component can be extreme on an arc: both ends and every quarter turn inside. */
function extremeAngles({ low, high }: Arc): number[] {
  const angles = [low, high]
  for (let angle = Math.ceil(low / 90) * 90; angle <= high; angle += 90) angles.push(angle)
  return angles.map((angle) => angle * Math.PI / 180)
}
/** The reported range as an arc relative to the heading, shifted like the direction into the runway's reference. */
function rangeArc(input: WindComponentInput, heading: number): Arc | null {
  const bounds = directionBounds(input.directionRange)
  if (!bounds) return null
  const low = reconcileReferences(input, bounds.from).direction! - heading
  return { low, high: low + (bounds.to - bounds.from + 360) % 360 }
}

const NUMBER = /^[+-]?(\d+([.,]\d*)?|[.,]\d+)$/
const MAX_SPEED = 200

function parse(text: string): number | undefined {
  const trimmed = text.trim()
  if (!NUMBER.test(trimmed)) return undefined
  const value = Number(trimmed.replace(',', '.'))
  return Number.isFinite(value) ? value : undefined
}
function bearing(text: string, label: string): { value?: number; error?: string } {
  const value = parse(text)
  if (value === undefined) return { error: `${label} must be a number from 1 to 360 degrees; variable direction is not supported.` }
  if (value < 1 || value > 360) return { error: `${label} must be from 1 to 360 degrees.` }
  return { value }
}
function speedEntry(text: string, label: string): { value?: number; error?: string } {
  const value = parse(text)
  return value === undefined || value < 0 || value > MAX_SPEED ? { error: `${label} must be a number from 0 to ${MAX_SPEED}.` } : { value }
}
/** Tolerance in tenths that keeps floating-point noise from moving exact values. */
const NOISE = 1e-9
/** Displayed headwind rounds down (signed, so a tailwind grows in magnitude). */
function floorTenth(value: number): number {
  const rounded = Math.floor(value * 10 + NOISE) / 10
  return rounded === 0 ? 0 : rounded
}
/** Displayed crosswind rounds its magnitude up. */
function ceilTenth(value: number): number {
  const rounded = Math.sign(value) * Math.ceil(Math.abs(value) * 10 - NOISE) / 10
  return rounded === 0 ? 0 : rounded
}

/** Wind direction relative to the runway heading's reference; undefined when the references cannot be reconciled. */
export function reconcileReferences(input: WindComponentInput, windDirection: number): { direction?: number; reference: ReferenceStatus } {
  const runway = input.runwayReference ?? 'not-stated'
  const wind = input.windReference ?? 'not-stated'
  if (runway === 'not-stated' || wind === 'not-stated') return { direction: windDirection, reference: { status: 'unreconciled' } }
  if (runway === wind) return { direction: windDirection, reference: { status: 'same', reference: runway } }
  const variation = typeof input.variation === 'string' && input.variation.trim() ? parse(input.variation) : undefined
  if (variation === undefined || variation < 0 || variation > 180 || !input.variationDirection) return { direction: windDirection, reference: { status: 'unreconciled' } }
  const direction = input.variationDirection
  // true = magnetic + easterly variation
  const signed = direction === 'E' ? variation : -variation
  const shift = wind === 'true' ? -signed : signed
  return { direction: windDirection + shift, reference: { status: 'converted', from: wind, to: runway, variation, direction } }
}

/** Errors for a wind entered without a runway, under the component rules; blank entries are not judged. */
export function windEntryErrors(entry: { windDirection: string; windSpeed: string; gustSpeed: string }): Partial<Record<'windDirection' | 'windSpeed' | 'gustSpeed', string>> {
  const direction = entry.windDirection.trim() ? bearing(entry.windDirection, 'Wind direction').error : undefined
  const speed = entry.windSpeed.trim() ? speedEntry(entry.windSpeed, 'Wind speed') : {}
  const gust = entry.gustSpeed.trim() ? speedEntry(entry.gustSpeed, 'Gust speed') : {}
  const gustError = gust.error ?? (gust.value !== undefined && speed.value !== undefined && gust.value < speed.value ? 'Gust speed is below the wind speed.' : undefined)
  return { ...(direction && { windDirection: direction }), ...(speed.error && { windSpeed: speed.error }), ...(gustError && { gustSpeed: gustError }) }
}

/** One of the further winds as an input of the same runway, in the unit of the entry. */
function otherInput(input: WindComponentInput, other: OtherWind, speed: string): WindComponentInput {
  const factor = knotsPerUnit(other.unit) / knotsPerUnit(input.unit as WindSpeedUnit)
  const convert = (text: string) => text ? String(Number(text) * factor) : ''
  return { ...input, windDirection: other.windDirection, windSpeed: convert(speed), gustSpeed: convert(other.gustSpeed), unit: input.unit, windReference: 'true', otherWinds: undefined, directionRange: undefined }
}

/** The gust as a wind of its own: every applicable wind then counts with its gust. */
export function gustWindInput(input: WindComponentInput): WindComponentInput | null {
  const gust = input.gustSpeed?.trim()
  if (!gust && !input.otherWinds?.some((other) => other.gustSpeed)) return null
  return { ...input, windSpeed: gust || input.windSpeed, otherWinds: input.otherWinds?.map((other) => ({ ...other, windSpeed: other.gustSpeed || other.windSpeed })) }
}

/** The entered wind and every further one that applies, each as an input of its own; a variable one keeps an empty direction. */
export function applicableWindInputs(input: WindComponentInput): WindComponentInput[] {
  return [{ ...input, otherWinds: undefined }, ...(input.otherWinds ?? []).map((other) => otherInput(input, other, other.windSpeed))]
}

/** A variable wind may come from behind and from abeam at its full speed. */
const isVariable = (input: WindComponentInput): boolean => !input.windDirection.trim() && Number(input.windSpeed.replace(',', '.')) > 0

/**
 * Steady components of the entered wind. Where further winds apply: the lowest headwind (or highest
 * tailwind) and the largest crosswind of all of them, which may come from different winds.
 */
export function computeWindComponents(input: WindComponentInput): WindComponentResult {
  const entered = singleWindComponents(input)
  if (entered.status !== 'valid' || !input.otherWinds?.length) return entered
  let { headwind, crosswind } = entered.exact
  for (const other of applicableWindInputs(input).slice(1)) {
    let exact: { headwind: number; crosswind: number }
    if (isVariable(other)) exact = { headwind: -Number(other.windSpeed), crosswind: Number(other.windSpeed) }
    else {
      const result = singleWindComponents(other)
      if (result.status !== 'valid') return result
      exact = result.exact
    }
    headwind = Math.min(headwind, exact.headwind)
    if (Math.abs(exact.crosswind) > Math.abs(crosswind)) crosswind = exact.crosswind
  }
  return { ...entered, headwind: floorTenth(headwind), crosswind: ceilTenth(crosswind), exact: { headwind, crosswind } }
}

function singleWindComponents(input: WindComponentInput): WindComponentResult {
  const errors: Partial<Record<WindComponentField, string>> = {}
  // Entered text only: a missing or non-text field is rejected, never read as a number.
  const untyped: unknown = input
  const raw: Partial<Record<string, unknown>> = typeof untyped === 'object' && untyped !== null ? (untyped as Record<string, unknown>) : {}
  for (const field of ['runwayHeading', 'windDirection', 'windSpeed'] as const) {
    if (typeof raw[field] !== 'string') errors[field] = 'Enter a number as text.'
  }
  if (typeof raw.unit !== 'string') errors.unit = 'Select a wind speed unit.'
  if (raw.variation !== undefined && typeof raw.variation !== 'string') errors.variation = 'Variation must be a number from 0 to 180 degrees.'
  if (Object.keys(errors).length) return { status: 'invalid', errors }

  const heading = input.runwayHeading.trim()
  const direction = input.windDirection.trim()
  const speedText = input.windSpeed.trim()
  if (!heading && !direction && !speedText) return { status: 'incomplete' }

  const unit = WIND_SPEED_UNITS.find((u) => u === input.unit)
  if (!unit) errors.unit = 'Select a wind speed unit.'

  const { value: speed, error: speedError } = speedEntry(speedText, 'Wind speed')
  if (!speedText) errors.windSpeed = 'Enter the wind speed (0 for calm).'
  else if (speedError) errors.windSpeed = speedError

  const runway = heading ? bearing(heading, 'Runway heading') : { error: 'Enter the runway heading.' }
  if (runway.error) errors.runwayHeading = runway.error

  // Calm wind has no meaningful direction, so it may be left blank.
  const calm = speed === 0
  const variable = input.directionRange === VARIABLE_DIRECTION
  const wind = direction ? bearing(direction, 'Wind direction') : calm || variable ? {} : { error: 'Enter the wind direction.' }
  if (wind.error) errors.windDirection = wind.error
  else if (!DIRECTION_RANGE.test(input.directionRange ?? '')) errors.windDirection = 'Wind direction must be from 1 to 360 degrees.'

  const needsVariation = (input.runwayReference ?? 'not-stated') !== 'not-stated' && (input.windReference ?? 'not-stated') !== 'not-stated' && input.runwayReference !== input.windReference
  if (needsVariation && input.variation?.trim()) {
    const variation = parse(input.variation)
    if (variation === undefined || variation < 0 || variation > 180) errors.variation = 'Variation must be a number from 0 to 180 degrees.'
  }
  if (Object.keys(errors).length || !unit || speed === undefined || runway.value === undefined) return { status: 'invalid', errors }
  const reconciled = reconcileReferences(input, wind.value ?? 0)
  if (calm) return { status: 'valid', unit, headwind: 0, crosswind: 0, exact: { headwind: 0, crosswind: 0 }, reference: reconciled.reference }
  const angle = ((reconciled.direction! - runway.value) * Math.PI) / 180
  const exact = { headwind: speed * Math.cos(angle), crosswind: speed * Math.sin(angle) }
  if (variable) Object.assign(exact, { headwind: -speed, crosswind: speed })
  else {
    const arc = rangeArc(input, runway.value)
    // The reported mean direction counts too, should it lie outside the range.
    for (const at of arc ? extremeAngles(arc) : []) {
      const crosswind = speed * Math.sin(at)
      exact.headwind = Math.min(exact.headwind, speed * Math.cos(at))
      // Equal magnitudes from both sides keep the earlier one.
      if (Math.abs(crosswind) > Math.abs(exact.crosswind) + NOISE) exact.crosswind = crosswind
    }
  }
  return { status: 'valid', unit, headwind: floorTenth(exact.headwind), crosswind: ceilTenth(exact.crosswind), exact, reference: reconciled.reference }
}

/**
 * Components in another unit, rounded from the unrounded value so a conversion never hides an
 * exceedance: headwind down, tailwind and crosswind magnitude up, to 0.1.
 */
export function windComponentsInUnit(result: Extract<WindComponentResult, { status: 'valid' }>, unit: WindSpeedUnit): { unit: WindSpeedUnit; headwind: number; crosswind: number } {
  if (unit === result.unit) return { unit, headwind: result.headwind, crosswind: result.crosswind }
  const factor = knotsPerUnit(result.unit) / knotsPerUnit(unit)
  return { unit, headwind: floorTenth(result.exact.headwind * factor), crosswind: ceilTenth(result.exact.crosswind * factor) }
}

/** Components for corrections, in knots. Exact when both references are stated; an unstated one is bounded by the stored variation, and without a variation nothing is derived. */
export type CorrectionWind =
  | { status: 'unavailable' }
  | { status: 'missing-variation' }
  | { status: 'valid'; headwind: number; crosswind: number; bounded: boolean; bound: number; /** The direction range or `VRB` the components cover. */ range?: string; converted?: { from: 'true' | 'magnetic'; to: 'true' | 'magnetic'; variation: number; direction: VariationDirection } }

export function correctionWindComponents(input: WindComponentInput): CorrectionWind {
  let worst = singleCorrectionWind(input)
  if (worst.status !== 'valid' || !input.otherWinds?.length) return worst
  for (const other of applicableWindInputs(input).slice(1)) {
    let next: CorrectionWind
    if (isVariable(other)) {
      const strongest = Number(other.gustSpeed || other.windSpeed) * knotsPerUnit(other.unit as WindSpeedUnit)
      next = { status: 'valid', headwind: floorTenth(-strongest), crosswind: ceilTenth(strongest), bounded: false, bound: 0 }
    } else next = singleCorrectionWind(other)
    if (next.status !== 'valid') return next
    worst = { ...worst, headwind: Math.min(worst.headwind, next.headwind), crosswind: Math.max(worst.crosswind, next.crosswind), bounded: worst.bounded || next.bounded, bound: Math.max(worst.bound, next.bound) }
  }
  return worst
}

function singleCorrectionWind(input: WindComponentInput): CorrectionWind {
  if (!input || (input.gustSpeed !== undefined && typeof input.gustSpeed !== 'string')) return { status: 'unavailable' }
  const mean = singleWindComponents(input)
  if (mean.status !== 'valid') return { status: 'unavailable' }
  const entries = windEntryErrors({ windDirection: input.windDirection, windSpeed: input.windSpeed, gustSpeed: input.gustSpeed ?? '' })
  if (Object.keys(entries).length) return { status: 'unavailable' }
  const speed = parse(input.windSpeed)!
  const gust = input.gustSpeed?.trim() ? parse(input.gustSpeed)! : speed
  const variable = input.directionRange === VARIABLE_DIRECTION
  if (gust > 0 && !input.windDirection.trim() && !variable) return { status: 'unavailable' }
  const range = input.directionRange ? { range: input.directionRange } : {}
  const factor = knotsPerUnit(mean.unit)
  if (gust === 0) return { status: 'valid', headwind: 0, crosswind: 0, bounded: false, bound: 0 }
  // Every direction counts, so no reference or variation is needed.
  if (variable) return { status: 'valid', headwind: floorTenth(-gust * factor), crosswind: ceilTenth(gust * factor), bounded: false, bound: 0, ...range }
  const runway = input.runwayReference ?? 'not-stated'
  const wind = input.windReference ?? 'not-stated'
  const known = runway !== 'not-stated' && wind !== 'not-stated'
  const variationText = input.variation?.trim()
  const variation = variationText ? parse(variationText) : undefined
  if (variationText && (variation === undefined || variation < 0 || variation > 180)) return { status: 'unavailable' }
  let direction = parse(input.windDirection) ?? 0
  let bound = 0
  let converted: Extract<ReferenceStatus, { status: 'converted' }> | undefined
  if (!known || runway !== wind) {
    if (variation === undefined) return { status: 'missing-variation' }
    if (known) {
      const reconciled = reconcileReferences(input, direction)
      if (reconciled.reference.status !== 'converted') return { status: 'missing-variation' }
      direction = reconciled.direction!
      converted = reconciled.reference
    } else bound = variation
  }
  const heading = parse(input.runwayHeading)!
  const center = direction - heading
  const bounds = directionBounds(input.directionRange)
  const low = bounds ? bounds.from + (direction - parse(input.windDirection)!) - heading : center
  const arcs: Arc[] = [{ low: center - bound, high: center + bound }]
  if (bounds) arcs.push({ low: low - bound, high: low + (bounds.to - bounds.from + 360) % 360 + bound })
  const radians = arcs.flatMap(extremeAngles)
  const head = Math.min(...radians.map(angle => { const c = Math.cos(angle); return (c < 0 ? gust : speed) * c }))
  const cross = Math.max(...radians.map(angle => gust * Math.abs(Math.sin(angle))))
  return { status: 'valid', headwind: floorTenth(head * factor), crosswind: ceilTenth(cross * factor), bounded: bound > 0, bound, ...range, ...(converted ? { converted: { from: converted.from, to: converted.to, variation: converted.variation, direction: converted.direction } } : {}) }
}

/** Reference and variation fields of a wind input, taken from the values stored with the saved runway. */
export function runwayWindReferences(runway: { headingReference?: 'true' | 'magnetic'; magneticVariation?: { degrees: number; direction: VariationDirection } }):
  Pick<WindComponentInput, 'runwayReference' | 'variation' | 'variationDirection'> {
  return {
    runwayReference: runway.headingReference ?? 'not-stated',
    variation: runway.magneticVariation ? String(runway.magneticVariation.degrees) : '',
    ...(runway.magneticVariation ? { variationDirection: runway.magneticVariation.direction } : {}),
  }
}

/** Names the stored value a wind component is missing; shown wherever the component would be. */
export function missingVariationText(aerodrome: string): string {
  return `missing: magnetic variation of ${aerodrome}`
}
