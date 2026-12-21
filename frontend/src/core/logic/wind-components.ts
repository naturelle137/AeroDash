/**
 * Runway wind components from explicit, pilot-entered values — P1.
 *
 * Direction and heading each carry a declared reference. The advisory display
 * converts only with a pilot-entered variation; correction bounds are separate.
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
  /** Absent means not stated. */
  runwayReference?: WindReference
  windReference?: WindReference
  /** Pilot-entered magnetic variation in degrees, unverified. */
  variation?: string
  variationDirection?: VariationDirection }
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

export function computeWindComponents(input: WindComponentInput): WindComponentResult {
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
  const wind = direction || !calm ? (direction ? bearing(direction, 'Wind direction') : { error: 'Enter the wind direction.' }) : {}
  if (wind.error) errors.windDirection = wind.error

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

/** Conservative components for corrections, in knots. An unknown reference has a
 * full-circle bound; it is a bound, not an assumed local magnetic variation. */
export function correctionWindComponents(input: WindComponentInput):
  | { status: 'unavailable' }
  | { status: 'valid'; headwind: number; crosswind: number; worstCase: boolean; bound: number } {
  if (!input || (input.gustSpeed !== undefined && typeof input.gustSpeed !== 'string')) return { status: 'unavailable' }
  const mean = computeWindComponents(input)
  if (mean.status !== 'valid') return { status: 'unavailable' }
  const entries = windEntryErrors({ windDirection: input.windDirection, windSpeed: input.windSpeed, gustSpeed: input.gustSpeed ?? '' })
  if (Object.keys(entries).length) return { status: 'unavailable' }
  const speed = parse(input.windSpeed)!
  const gust = input.gustSpeed?.trim() ? parse(input.gustSpeed)! : speed
  if (gust > 0 && !input.windDirection.trim()) return { status: 'unavailable' }
  const factor = knotsPerUnit(mean.unit)
  const different = input.runwayReference !== input.windReference || !input.runwayReference || input.runwayReference === 'not-stated'
  const variation = input.variation?.trim() ? parse(input.variation) : undefined
  if (different && input.variation?.trim() && (variation === undefined || variation < 0 || variation > 180)) return { status: 'unavailable' }
  const bound = different ? variation ?? 180 : 0
  const center = (parse(input.windDirection) ?? 0) - parse(input.runwayHeading)!
  const low = center - bound
  const high = center + bound
  const angles = [low, high]
  for (let angle = Math.ceil(low / 90) * 90; angle <= high; angle += 90) angles.push(angle)
  const radians = angles.map(angle => angle * Math.PI / 180)
  const head = Math.min(...radians.map(angle => { const c = Math.cos(angle); return (c < 0 ? gust : speed) * c }))
  const cross = Math.max(...radians.map(angle => gust * Math.abs(Math.sin(angle))))
  return { status: 'valid', headwind: floorTenth(head * factor), crosswind: ceilTenth(cross * factor), worstCase: different, bound }
}
