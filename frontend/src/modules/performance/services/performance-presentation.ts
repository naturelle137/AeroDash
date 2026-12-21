import { densityAltitudeFt, HIGH_DENSITY_ALTITUDE_FT, isHighDensityAltitude } from '@/core/logic/density-altitude'
import { FT_TO_M } from '@/core/logic/unit-conversion-constants'
import type { LengthUnit, UnitPreferences } from '@/core/logic/unit-preferences'
import { massToDisplay } from '@/core/logic/mb-display-units'
import type { MassUnit, TemperatureUnit } from '@/core/domain/units'
import { formatFuelConservative, formatMassConservative } from '@/core/logic/display-rounding'
import type { SourceAssessment } from '@/core/logic/performance.correction-sources'
import type { Notification } from '@/core/domain/notification.schema'
import { BLOCKER_MESSAGES, CORRECTION_LABELS, INPUT_GAP_MESSAGES, OPERATION_LABELS, SUMMARY_MESSAGES, reasonMessage } from './correction-source-messages'
import type { CorrectedOperationPresentation } from './corrected-distances'
import { OBSTACLE_SCOPE } from './obstacle-constraint'
import type { GroupAssessment, MassSource, PerformanceAssessment, PerformanceGroupId } from './poh-inspection'

/**
 * Current Performance presentation shared by the Flight Prep step, the standalone
 * route and the briefing pack. Every value is display-ready text built from one
 * assessment; consumers render it and never compute distances themselves.
 */
export interface PerformancePresentation {
  /** Identity of the exact inputs; a consumer holding another key holds stale data. */
  readonly inputKey: string
  /** `not-computed`: current inputs have no result yet. `blocked`: no distance for either group. */
  readonly status: 'not-computed' | 'blocked' | 'assessed'
  readonly aircraft: { readonly registration: string; readonly model: string; readonly category: string | null } | null
  /** Overall reason when status is `not-computed` or `blocked`. */
  readonly reason: string | null
  /** Current entered conditions, including blocked/uncomputed input text. */
  readonly inputs: readonly { readonly label: string; readonly value: string; readonly warnings?: readonly string[] }[]
  /** Conditions actually used; null until assessed. */
  readonly conditions: {
    readonly pressureAltitude: string; readonly temperature: string; readonly densityAltitude: string
    /** Destination conditions of the landing when it differs from the departure. */
    readonly landing?: { readonly place: string; readonly pressureAltitude: string; readonly temperature: string; readonly densityAltitude: string }
  } | null
  readonly groups: readonly PerformanceGroupPresentation[]
  readonly operational: OperationalPresentation
  /** Corrected distances per operation; empty until a result exists. Raw groups stay uncorrected. */
  readonly corrected: readonly CorrectedOperationPresentation[]
  readonly notifications: readonly Notification[]
  /** Upper-axis extrapolation awaiting or holding pilot acknowledgment; null when no group is extrapolated. */
  readonly extrapolation: ExtrapolationPresentation | null
  readonly runway: RunwayPresentation
  /** Scope statements that must accompany any displayed distance. */
  readonly scope: readonly string[]
}

export interface ExtrapolationPresentation {
  readonly acknowledged: boolean
  /** What was extrapolated, per distance; shown before and after acknowledgment. */
  readonly details: readonly string[]
  readonly warning: string
}

export const EXTRAPOLATION_WARNING = 'Performance data is extrapolated beyond the table limits: the boundary distance carries a fixed +20 % penalty. Treat the figures as estimates, not as POH/AFM values.'
export const LOWER_AXIS_ESTIMATE = 'ESTIMATED (lower-axis table boundary)'
/** Notifications whose text already stands beside the affected entry or result, so value views do not list them again. */
export const SHOWN_WITH_VALUE_IDS: readonly string[] = ['WARN-UI-001', 'WARN-PF-004']
const AXIS_LABELS = { mass: ['mass', 'kg'], pressureAltitude: ['pressure altitude', 'ft'], temperature: ['temperature', '°C'] } as const

export interface OperationalPresentation {
  readonly status: 'unavailable'
  readonly reason: string
  readonly sources: SourceAssessment | null
  readonly rows: readonly { readonly label: string; readonly value: string; readonly reasons: readonly string[] }[]
}

/** Preserve source-specific limitations for the pack without applying a correction. */
export function presentOperationalAssessment(sources: SourceAssessment | null, unavailableReason: string): OperationalPresentation {
  return {
    status: 'unavailable',
    reason: !sources ? unavailableReason : sources.status === 'blocked' ? BLOCKER_MESSAGES[sources.reason]
      : 'Corrected distances and runway comparisons appear only where an accepted aircraft-manual source covers wind, surface and slope.',
    sources,
    rows: sources?.status === 'assessed' ? sources.corrections.map((row) => ({
      label: `${OPERATION_LABELS[row.operation]} — ${CORRECTION_LABELS[row.correction]}`,
      value: SUMMARY_MESSAGES[row.summary],
      reasons: [
        ...(row.inputGap ? [INPUT_GAP_MESSAGES[row.inputGap]] : []),
        ...row.candidates.flatMap(({ candidate, reasons }) => [
          `${candidate.document.title}, ${candidate.document.identifier}, ${candidate.document.revision}, ${candidate.section}`,
          ...reasons.map(reasonMessage),
        ]),
      ],
    })) : [],
  }
}

export interface PerformanceGroupPresentation {
  readonly id: PerformanceGroupId
  readonly title: string
  /** e.g. "1 012.5 kg — current Mass & Balance takeoff mass"; null when unavailable. */
  readonly mass: string | null
  readonly status: 'success' | 'blocked' | 'not-computed'
  /** Exact reason for a blocked or unavailable group. */
  readonly reason: string | null
  /** True when the group is blocked only because its mass source is unavailable. */
  readonly massUnavailable?: boolean
  readonly rows: readonly { readonly label: string; readonly value: string; readonly note: string | null; readonly warnings?: readonly string[] }[]
}

export type RunwayPresentation =
  | { readonly status: 'declared'; readonly label: string; readonly verifiedAt?: string; readonly rows: readonly { readonly label: string; readonly value: string; readonly verified?: boolean }[]; readonly note: string }
  | { readonly status: 'unavailable'; readonly reason: string }

const TITLES: Record<PerformanceGroupId, string> = { takeoff: 'Takeoff', landing: 'Landing' }

export const PERFORMANCE_SCOPE = [
  'Base distances from POH/AFM tables or marked estimates are uncorrected: no wind, surface, slope or density-altitude correction is applied to them. Corrected distances are shown separately with their source and any missing or unverified corrections.',
  'Runway comparisons use declared distances and do not constitute a Go/No-Go decision or operational approval.',
] as const

/** Displays a safety factor rounded down to two decimals, never up; the tolerance keeps exact values like 1.15 exact despite floating point. */
export function formatFactorDown(value: number): string {
  return (Math.floor(value * 100 + 1e-9) / 100).toFixed(2)
}

export function formatNumber(value: number, digits = 1): string {
  return value.toLocaleString('en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

/** Masses and raw distances: rounded up (REQ-UQ-004, REQ-UQ-007), grouped like {@link formatNumber}. */
export function formatNumberUp(value: number, digits = 1): string {
  return formatNumber(Number(formatMassConservative(value, digits)), digits)
}

/** Available distances: rounded down, grouped like {@link formatNumber}. */
export function formatNumberDown(value: number, digits = 1): string {
  return formatNumber(Number(formatFuelConservative(value, digits)), digits)
}

/** Signed margin: positive rounds down, negative away from zero, so a shortfall never shows 0.0. */
export function formatSignedMargin(value: number, digits = 1): string {
  return value >= 0
    ? `+${formatNumberDown(value, digits)}`
    : `−${formatNumberUp(-value, digits)}`
}

/** Feet shown next to a metre value when the runway distance preference is ft; empty for m. Conversion uses the unrounded metres, conservative like the metre value: required distances up, available distances down, a margin down when positive and away from zero when negative so a shortfall never reads 0 ft. The tolerance keeps exact conversions such as 121.92 m = 400 ft exact despite floating point. */
export function formatFeetSuffix(valueM: number, rounding: 'up' | 'down' | 'margin', unit: LengthUnit | undefined): string {
  if (unit !== 'ft' || !Number.isFinite(valueM)) return ''
  const ft = valueM / FT_TO_M
  const shortfall = rounding === 'margin' && ft < 0
  const whole = rounding === 'up' || shortfall ? Math.max(Math.ceil(Math.abs(ft) - 1e-9), shortfall ? 1 : 0) : Math.floor(ft + 1e-9)
  return ` (${rounding === 'margin' ? (shortfall ? '−' : '+') : ''}${formatNumber(whole, 0)} ft)`
}

/** kg stays first; another selected unit follows in brackets, rounded up from the unrounded kg. */
function massLabel(source: MassSource, unit: MassUnit = 'kg'): string | null {
  if (source.status !== 'ready') return null
  const also = unit === 'kg' ? '' : ` (${formatNumberUp(massToDisplay(source.massKg, unit))} ${unit})`
  return `${formatNumberUp(source.massKg)} kg${also} — ${source.origin}`
}

function temperatureText(temperatureC: number, unit: TemperatureUnit = '°C'): string {
  return `${formatNumber(unit === '°F' ? temperatureC * 1.8 + 32 : temperatureC)} ${unit}`
}

/** Whole altitude in the selected unit from the unrounded feet; the caller picks the rounding direction. */
function altitudeText(altitudeFt: number, unit: LengthUnit = 'ft', round = Math.ceil): string {
  // Adding 0 turns -0 into 0.
  return `${formatNumber(round(unit === 'm' ? altitudeFt * FT_TO_M : altitudeFt) + 0, 0)} ${unit}`
}

function extrapolationDetails(group: Extract<GroupAssessment, { status: 'success' }>, title: string): string[] {
  return group.distances.flatMap((row) => row.extrapolation ? [`${title} ${row.label}: ${row.extrapolation.axes.map(({ axis, value, max, fraction }) => `${AXIS_LABELS[axis][0]} ${formatNumber(value)} ${AXIS_LABELS[axis][1]} is ${formatNumber(fraction * 100)} % above the table maximum ${formatNumber(max)} ${AXIS_LABELS[axis][1]}`).join(', ')}`] : [])
}

function groupPresentation(id: PerformanceGroupId, source: MassSource, group: GroupAssessment | null, acknowledged = true, units: PresentationInput['units'] = {}, place?: string): PerformanceGroupPresentation {
  const base = { id, title: place ? `${TITLES[id]} ${place}` : TITLES[id], mass: massLabel(source, units.resultMass) }
  if (!group) {
    return { ...base, status: source.status === 'ready' ? 'not-computed' : 'blocked', reason: source.status === 'ready' ? null : source.reason, ...(source.status === 'ready' ? {} : { massUnavailable: true }), rows: [] }
  }
  if (group.status === 'blocked') return { ...base, status: 'blocked', reason: group.message, rows: [] }
  if (group.extrapolated && !acknowledged) {
    return { ...base, status: 'blocked', reason: 'Extrapolated result withheld until the pilot in command acknowledges the extrapolated data below.', rows: [] }
  }
  return {
    ...base,
    status: 'success',
    reason: null,
    rows: group.distances.map((row) => ({
      label: row.label,
      value: `${formatNumberUp(row.distance)} m${formatFeetSuffix(row.distance, 'up', units.runwayDistance)}`,
      note: [row.lowerAxisCaps.length ? LOWER_AXIS_ESTIMATE : '', row.extrapolation ? 'ESTIMATED — EXTRAPOLATED (+20 % penalty)' : '', row.provenance === 'estimated' ? 'ESTIMATED (CAA SSL 07)' : ''].filter(Boolean).join(' · ') || null,
    })),
  }
}

export type PresentationInput = {
  inputKey: string
  warnings?: readonly string[]
  inputs: PerformancePresentation['inputs']
  aircraft: PerformancePresentation['aircraft']
  takeoff: MassSource
  landing: MassSource
  /** Assessment computed for exactly `inputKey`, or null. */
  assessment: PerformanceAssessment | null
  pressureAltitudeBasis: string
  /** Why no result exists when `assessment` is null. */
  pendingReason: string
  runway: RunwayPresentation
  operational: OperationalPresentation
  corrected?: readonly CorrectedOperationPresentation[]
  /** Aerodrome and runway per operation when the flight has a destination; every result line names them. */
  places?: Partial<Record<PerformanceGroupId, string>>
  /** Conditions of a landing at another aerodrome than the departure. */
  landingBasis?: { place: string; conditions: { pressureAltitudeFt: number; temperatureC: number }; pressureAltitude: string; temperature: string }
  /** Extra notifications, such as the unverified-obstacle warning; an active obstacle also adds its scope limit. */
  notifications?: readonly Notification[]
  obstacleActive?: boolean
  /** Pilot acknowledgment of exactly `inputKey`'s extrapolated data. */
  extrapolationAcknowledged?: boolean
  /**
   * Display preferences; lookups and thresholds never use them. Runway ft adds feet beside metre distances,
   * a non-kg mass is added in brackets, temperature and the pressure-altitude unit apply to the calculation basis.
   */
  units?: Partial<Pick<UnitPreferences, 'runwayDistance' | 'resultMass' | 'temperature' | 'pressureAltitude'>>
}

export function presentPerformance(input: PresentationInput): PerformancePresentation {
  const { assessment } = input
  const corrected = input.corrected ?? []
  const perOperation: Notification[] = corrected.flatMap((item) => {
    if (item.status !== 'applied') return []
    return [
      ...(item.comparison.status === 'insufficient' ? [{ id: 'CRIT-PF-002', severity: 'CRITICAL' as const, message: `${item.title}: ${item.comparison.summary}`, context: 'Performance.RunwayLength', persistent: true, dismissible: false }] : []),
      ...(item.safetyFactorWarning ? [{ id: 'WARN-PF-002', severity: 'WARNING' as const, message: `${item.title}: ${item.safetyFactorWarning}`, context: 'Performance.SafetyFactor', persistent: true, dismissible: true }] : []),
    ]
  })
  const outOfRange: Notification[] = (input.warnings ?? []).map(warning => ({
    id: 'WARN-UI-001', severity: 'WARNING', message: warning.replace(/^WARNING WARN-UI-001: /, ''), context: 'UI.Input', persistent: true, dismissible: false,
  }))
  const notifications = [...(input.notifications ?? []), ...outOfRange, ...perOperation].reduce<Notification[]>((all, item) => {
    const existing = all.find(n => n.id === item.id)
    if (existing) existing.message += ` ${item.message}`
    else all.push({ ...item })
    return all
  }, [])
  const common = { inputKey: input.inputKey, inputs: input.inputs, aircraft: input.aircraft, runway: input.runway, operational: input.operational, corrected, notifications, scope: input.obstacleActive ? [...PERFORMANCE_SCOPE, OBSTACLE_SCOPE] : PERFORMANCE_SCOPE }
  const acknowledged = input.extrapolationAcknowledged ?? false
  if (!assessment || assessment.status === 'blocked') {
    return {
      ...common,
      status: assessment ? 'blocked' : 'not-computed',
      reason: assessment ? assessment.message : input.pendingReason,
      conditions: null,
      extrapolation: null,
      groups: [groupPresentation('takeoff', input.takeoff, null, acknowledged, input.units, input.places?.takeoff), groupPresentation('landing', input.landing, null, acknowledged, input.units, input.places?.landing)]
        .map((group) => assessment && group.status === 'not-computed' ? { ...group, status: 'blocked' as const, reason: assessment.message } : group),
    }
  }
  const groups = [
    groupPresentation('takeoff', input.takeoff, assessment.takeoff, acknowledged, input.units, input.places?.takeoff),
    groupPresentation('landing', input.landing, assessment.landing, acknowledged, input.units, input.places?.landing),
  ]
  const details = (['takeoff', 'landing'] as const).flatMap((id) => {
    const group = assessment[id]
    return group.status === 'success' ? extrapolationDetails(group, TITLES[id]) : []
  })
  const densityAlt = densityAltitudeFt(assessment.conditions.pressureAltitudeFt, assessment.conditions.temperatureC)
  const altitudeUnit = input.units?.pressureAltitude
  const densityAltitude = altitudeText(densityAlt, altitudeUnit)
  const highDa: Notification[] = isHighDensityAltitude(densityAlt) ? [{
    id: 'WARN-PF-003', severity: 'WARNING', context: 'Performance.DensityAltitude', persistent: true, dismissible: false,
    message: `High density altitude: about ${densityAltitude} (advisory from ${altitudeText(HIGH_DENSITY_ALTITUDE_FT, altitudeUnit, Math.floor)}). Aircraft performance, climb and engine power are reduced; check the POH/AFM for hot-and-high conditions.`,
  }] : []
  const anySuccess = groups.some((group) => group.status === 'success')
  return {
    ...common,
    notifications: [...common.notifications, ...highDa, ...(details.length
      ? [{ id: 'WARN-PF-004', severity: 'WARNING' as const, message: EXTRAPOLATION_WARNING, context: 'Performance.Extrapolation', persistent: true, dismissible: false }] : [])],
    status: anySuccess ? 'assessed' : 'blocked',
    reason: anySuccess ? null : 'No takeoff or landing distance is available; see each reason.',
    extrapolation: details.length ? { acknowledged, details, warning: EXTRAPOLATION_WARNING } : null,
    conditions: {
      pressureAltitude: input.pressureAltitudeBasis,
      temperature: temperatureText(assessment.conditions.temperatureC, input.units?.temperature),
      densityAltitude: `${densityAltitude} (approximation, not a POH value)`,
      ...(input.landingBasis ? { landing: (() => {
        const landingDa = altitudeText(densityAltitudeFt(input.landingBasis.conditions.pressureAltitudeFt, input.landingBasis.conditions.temperatureC), altitudeUnit)
        return { place: input.landingBasis.place, pressureAltitude: input.landingBasis.pressureAltitude, temperature: temperatureText(input.landingBasis.conditions.temperatureC, input.units?.temperature), densityAltitude: `${landingDa} (approximation, not a POH value)` }
      })() } : {}),
    },
    groups: groups.map(group => ({ ...group, rows: group.rows.map(row => ({ ...row, warnings: [...(input.warnings ?? [])] })) })),
  }
}
