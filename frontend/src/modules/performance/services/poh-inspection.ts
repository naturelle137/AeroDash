import { formatFuelConservative, formatMassConservative } from '@/core/logic/display-rounding'
import { sourceUnitProblem } from '@/core/logic/unit-normalization'
import { resolveDistance } from '@/core/logic/performance.estimation'
import { ambiguousCommaMessage, parseDecimalNumber } from '@/core/logic/decimal-text'
import { AircraftProfileSchema, type AircraftProfile } from '@/core/adapters/aircraft.schema'
import {
  pivotDataPointsToCube,
  type PerformanceCube3D,
  type PohDistances,
} from '@/core/logic/performance.poh-distance'
import { lookupPhaseDistanceWithExtrapolation, type AxisExtrapolation, type ExtrapolatedLookupResult, type MassTreatment } from '@/core/logic/performance.phase-lookup'
import { normalizePerformanceTable } from '@/core/adapters/performance-source-units'
import { CURRENT_PROFILE_SCHEMA_VERSION } from '@/core/logic/profile-migrations'
import { EXTRAPOLATION_CAP_FRACTION } from '@/core/logic/performance.extrapolation'
import { evaluateVerificationFreshness } from '@/core/logic/profile-verification'
import { formatNumber as formatLocalised, translate } from '@/shared/i18n/translate'
import { localizeCoreText } from './core-text'
import { operationLower } from './correction-source-messages'

export const PHASES = [
  'TakeoffRoll', 'TakeoffDistance50ft', 'LandingRoll', 'LandingDistance50ft',
] as const
export type Phase = typeof PHASES[number]
/** The label is read on access so it follows the chosen language. */
export const PHASE_INFO = {
  TakeoffRoll: { key: 'takeoffRoll' as const, get label() { return translate('perf.phase.takeoffRoll') } },
  TakeoffDistance50ft: { key: 'takeoffDistance50ft' as const, get label() { return translate('perf.phase.takeoffDistance50ft') } },
  LandingRoll: { key: 'landingRoll' as const, get label() { return translate('perf.phase.landingRoll') } },
  LandingDistance50ft: { key: 'landingDistance50ft' as const, get label() { return translate('perf.phase.landingDistance50ft') } },
} satisfies Record<Phase, { key: keyof PohDistances; label: string }>
export const phaseLabel = (phase: Phase): string => PHASE_INFO[phase].label
export const GROUP_PHASES = {
  takeoff: ['TakeoffRoll', 'TakeoffDistance50ft'],
  landing: ['LandingRoll', 'LandingDistance50ft'],
} as const satisfies Record<string, readonly Phase[]>
export type PerformanceGroupId = keyof typeof GROUP_PHASES

const AXES = ['mass', 'pressureAltitude', 'temperature'] as const
type Range = { min: number; max: number }
export type InspectionFailure = {
  status: 'blocked'
  reason: 'profile' | 'draft' | 'tables' | 'input'
  message: string
}
export type TableInspection = {
  status: 'ready'
  profile: AircraftProfile
  /** Normalized kg/ft/°C/m grids. */
  cubes: Record<Phase, PerformanceCube3D>
  bounds: Record<Phase, Record<typeof AXES[number], Range>>
  provenance: Record<Phase, 'poh' | 'estimated'>
  extrapolationAllowed: Record<Phase, boolean>
}

/** A mass offered to one phase group; unavailable masses carry the exact reason. */
export type MassSource =
  | { status: 'ready'; massKg: number; origin: string }
  | { status: 'unavailable'; reason: string }
export type AssessmentInputs = {
  takeoff: MassSource
  landing: MassSource
  /** Raw text (direct entry) or an already validated derived number (ft). */
  pressureAltitude: string | number
  temperature: string
}
export type PhaseDistance = {
  phase: Phase
  label: string
  /** Metres; unrounded. */
  distance: number
  provenance: 'poh' | 'estimated'
  massTreatment: MassTreatment
  lookupMass: number
  massRange: Range
  lowerAxisCaps: readonly ('pressureAltitude' | 'temperature')[]
  /** Set when an upper axis was extrapolated; `distance` already carries the fixed penalty. */
  extrapolation: { penaltyFactor: number; axes: readonly AxisExtrapolation[] } | null
}
export type GroupAssessment =
  | { status: 'success'; massKg: number; origin: string; distances: PhaseDistance[]; extrapolated: boolean }
  | { status: 'blocked'; massKg: number | null; reason: 'mass' | 'envelope' | 'tables'; message: string }
export type PerformanceAssessment =
  | InspectionFailure
  | {
    status: 'assessed'
    conditions: { pressureAltitudeFt: number; temperatureC: number }
    takeoff: GroupAssessment
    landing: GroupAssessment
  }

function blocked(reason: InspectionFailure['reason'], message: string): InspectionFailure {
  return { status: 'blocked', reason, message }
}

function range(axis: readonly number[]): Range {
  return { min: axis[0]!, max: axis[axis.length - 1]! }
}

/** Validate all grids before exposing their per-phase envelopes. Drafts may be inspected. */
export function inspectTables(raw: unknown): TableInspection | InspectionFailure {
  const parsed = AircraftProfileSchema.safeParse(raw)
  const unitProblem = typeof raw === 'object' && raw !== null && typeof (raw as { sourceUnit?: unknown }).sourceUnit === 'string'
    ? sourceUnitProblem((raw as { sourceUnit: string }).sourceUnit)
    : null
  if (unitProblem) return blocked('profile', unitProblem)
  if (!parsed.success) return blocked('profile', translate('perf.insp.invalidProfile'))
  const profile = parsed.data
  if (profile.schemaVersion > CURRENT_PROFILE_SCHEMA_VERSION) return blocked('profile', translate('perf.insp.unsupportedVersion'))
  const tables = profile.performanceProfiles ?? []
  const cubes = {} as Record<Phase, PerformanceCube3D>
  const bounds = {} as TableInspection['bounds']
  const extrapolationAllowed = {} as TableInspection['extrapolationAllowed']
  for (const phase of PHASES) {
    const matches = tables.filter((table) => table.flightPhase === phase)
    if (matches.length === 0) continue
    if (matches.length !== 1) return blocked('tables', translate('perf.insp.oneTable', { phase }))
    extrapolationAllowed[phase] = matches[0]!.extrapolation !== 'prohibited'
    const normalized = normalizePerformanceTable(matches[0])
    if (normalized.status === 'failure') return blocked('tables', normalized.message)
    const points = normalized.table.dataPoints
    if (points.some((point) => point.distance <= 0)) return blocked('tables', translate('perf.insp.positive', { phase }))
    try {
      cubes[phase] = pivotDataPointsToCube(points)
    } catch {
      return blocked('tables', translate('perf.insp.grid', { phase }))
    }
    const cube = cubes[phase]
    bounds[phase] = { mass: range(cube.massAxis), pressureAltitude: range(cube.altitudeAxis), temperature: range(cube.temperatureAxis) }
  }
  const provenance = {} as TableInspection['provenance']
  for (const group of ['takeoff', 'landing'] as const) {
    const [roll, distance] = GROUP_PHASES[group]
    if (!cubes[roll] && !cubes[distance]) return blocked('tables', translate('perf.insp.noTable', { group: operationLower(group), roll, distance }))
    for (const phase of [roll, distance]) {
      provenance[phase] = cubes[phase] ? 'poh' : 'estimated'
      if (!cubes[phase]) {
        const source = cubes[phase === roll ? distance : roll]
        cubes[phase] = source
        bounds[phase] = bounds[phase === roll ? distance : roll]
        extrapolationAllowed[phase] = extrapolationAllowed[phase === roll ? distance : roll]
      }
    }
  }
  return { status: 'ready', profile, cubes, bounds, provenance, extrapolationAllowed }
}


/** UI strings are validated here: an empty field must never become numeric zero. */
export function parseLookupNumber(raw: string | number, thousandsAmbiguous = false): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null
  return parseDecimalNumber(raw, thousandsAmbiguous)
}

/** A pilot-entered mass for the standalone lookup, applied to the named group. */
export function massSourceFromText(text: string, origin: string): MassSource {
  const value = parseLookupNumber(text, true)
  if (value === null) return { status: 'unavailable', reason: localizeCoreText(ambiguousCommaMessage(text, 'mass')) ?? translate('perf.insp.enterMass') }
  if (value <= 0) return { status: 'unavailable', reason: translate('perf.insp.massPositive') }
  return { status: 'ready', massKg: value, origin }
}

/** Locale-aware number text; shows the value as JS would, so no digit is added or lost. */
const plain = (value: number) => formatLocalised(value, { maximumFractionDigits: 20 })
const fmt = (value: number) => formatLocalised(Number(value.toFixed(3)), { maximumFractionDigits: 20 })
const localisedMass = (text: string) => formatLocalised(Number(text), { minimumFractionDigits: (text.split('.')[1] ?? '').length, maximumFractionDigits: (text.split('.')[1] ?? '').length })

const AXIS_TEXT = {
  mass: { name: () => translate('perf.axis.mass'), unit: 'kg' },
  pressureAltitude: { name: () => translate('perf.axis.pressureAltitude'), unit: 'ft' },
  temperature: { name: () => translate('perf.axis.temperature'), unit: '°C' },
} as const

function lookupMessage(label: string, massKg: number, origin: string, result: Extract<ExtrapolatedLookupResult, { status: 'blocked' }>, conditions: { pressureAltitudeFt: number; temperatureC: number }): { reason: 'envelope' | 'tables' | 'mass'; message: string } {
  const r = result.range
  switch (result.reason) {
    case 'pressure-altitude-outside':
      return { reason: 'envelope', message: translate('perf.insp.paOutside', { label, value: fmt(conditions.pressureAltitudeFt), min: plain(r!.min), max: plain(r!.max) }) }
    case 'temperature-outside':
      return { reason: 'envelope', message: translate('perf.insp.tempOutside', { label, value: fmt(conditions.temperatureC), min: plain(r!.min), max: plain(r!.max) }) }
    case 'mass-above-table':
      return { reason: 'envelope', message: translate('perf.insp.massAbove', { label, origin, mass: localisedMass(formatMassConservative(massKg)), max: localisedMass(formatFuelConservative(r!.max)) }) }
    case 'extrapolation-beyond-cap': {
      const axis = AXIS_TEXT[result.axis!]
      const isMass = result.axis === 'mass'
      const value = isMass ? massKg : result.axis === 'pressureAltitude' ? conditions.pressureAltitudeFt : conditions.temperatureC
      // Mass shows rounded up and its table limit rounded down, so neither understates the excess.
      const shown = isMass ? localisedMass(formatMassConservative(value)) : fmt(value)
      const shownMax = isMass ? localisedMass(formatFuelConservative(r!.max)) : fmt(r!.max)
      return { reason: 'envelope', message: translate('perf.insp.beyondCap', { label, axis: axis.name(), value: shown, unit: axis.unit, max: shownMax, percent: plain(EXTRAPOLATION_CAP_FRACTION * 100) }) }
    }
    case 'extrapolation-unsupported-table':
      return { reason: 'tables', message: translate('perf.insp.unsupportedTable', { label }) }
    case 'mass-below-table-unsupported':
      return { reason: 'tables', message: translate('perf.insp.massBelow', { label, origin, mass: localisedMass(formatFuelConservative(massKg)), min: localisedMass(formatMassConservative(r!.min)) }) }
    case 'invalid-input':
      return { reason: 'mass', message: translate('perf.insp.invalidMass', { label, origin }) }
    case 'invalid-distance':
      return { reason: 'tables', message: translate('perf.insp.invalidDistance', { label }) }
  }
}

function assessGroup(tables: TableInspection, group: PerformanceGroupId, mass: MassSource, conditions: { pressureAltitudeFt: number; temperatureC: number }): GroupAssessment {
  if (mass.status === 'unavailable') return { status: 'blocked', massKg: null, reason: 'mass', message: mass.reason }
  const distances: PhaseDistance[] = []
  for (const phase of GROUP_PHASES[group]) {
    const { label } = PHASE_INFO[phase]
    const result = lookupPhaseDistanceWithExtrapolation(tables.cubes[phase], { mass: mass.massKg, pressureAltitude: conditions.pressureAltitudeFt, temperature: conditions.temperatureC }, tables.extrapolationAllowed[phase])
    if (result.status === 'blocked') return { status: 'blocked', massKg: mass.massKg, ...lookupMessage(label, mass.massKg, mass.origin, result, conditions) }
    const { distance, provenance } = resolveDistance(tables.provenance[phase] === 'poh' ? result.distance : null, result.distance, group, phase === GROUP_PHASES[group][0] ? 'roll' : 'distance')
    if (!Number.isFinite(distance) || distance <= 0) return { status: 'blocked', massKg: mass.massKg, reason: 'tables', message: translate('perf.insp.estimatedInvalid', { label }) }
    distances.push({ phase, label, distance, provenance, massTreatment: result.massTreatment, lookupMass: result.lookupMass, massRange: result.massRange, lowerAxisCaps: result.lowerAxisCaps, extrapolation: result.extrapolation ?? null })
  }
  return { status: 'success', massKg: mass.massKg, origin: mass.origin, distances, extrapolated: distances.some((row) => row.extrapolation) }
}

/**
 * Base performance distances for takeoff and landing, each with its own mass. One group's
 * missing mass or envelope failure never removes the other group's valid result.
 */
export function assessPerformance(raw: unknown, inputs: AssessmentInputs, now: Date): PerformanceAssessment {
  const tables = inspectTables(raw)
  if (tables.status === 'blocked') return tables
  const { profile } = tables
  if (profile.status !== 'verified') return blocked('draft', translate('perf.insp.draft'))
  if (evaluateVerificationFreshness(profile, now).requiresReverification) return blocked('draft', translate('perf.insp.expired'))
  const pressureAltitudeFt = parseLookupNumber(inputs.pressureAltitude, true)
  if (pressureAltitudeFt === null) return blocked('input', localizeCoreText(ambiguousCommaMessage(String(inputs.pressureAltitude), 'pressure altitude')) ?? translate('perf.insp.enterPa'))
  const temperatureC = parseLookupNumber(inputs.temperature)
  if (temperatureC === null) return blocked('input', translate('perf.insp.enterTemp'))
  const conditions = { pressureAltitudeFt, temperatureC }
  return {
    status: 'assessed',
    conditions,
    takeoff: assessGroup(tables, 'takeoff', inputs.takeoff, conditions),
    landing: assessGroup(tables, 'landing', inputs.landing, conditions),
  }
}
