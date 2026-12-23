import type {
  AircraftProfile,
  AircraftProfileCorrectionRule,
  AircraftProfilePhaseCorrections,
  AircraftProfilePerformanceCorrections,
} from '../adapters/aircraft.schema'
import { evaluateVerificationFreshness } from './profile-verification'

/**
 * Wind, surface and slope corrections the pilot entered from the aircraft's own POH.
 * AeroDash supplies no values: a rule exists only where the pilot entered it, and an
 * absent rule is never read as "no correction".
 *
 * Each rule is a percentage of the ground roll, of the total distance or of all distances per
 * unit of its condition. Rules acting on the same distance combine multiplicatively; the POH order is
 * not modelled and the result says so.
 *
 * @see docs/architecture/performance-correction-sources.md
 */

export type PohOperation = 'takeoff' | 'landing'
export type PohCorrectionKind = 'wind' | 'surface' | 'slope'
export const POH_CORRECTION_KINDS: readonly PohCorrectionKind[] = ['wind', 'surface', 'slope']

export type PohPhaseCorrections = AircraftProfilePhaseCorrections

/** The profile's corrections for one operation with the sign-off that makes them usable. */
export type PohCorrectionsSource = {
  readonly phase: PohPhaseCorrections
  readonly verifiedBy: string | null
  readonly pohRevision: string | null
}

/** Which correction kinds the pilot entered anything for. An empty phase covers nothing. */
export function pohCoverage(phase: PohPhaseCorrections | undefined): Record<PohCorrectionKind, boolean> {
  return {
    wind: !!phase && (phase.headwind !== undefined || phase.tailwind !== undefined),
    surface: !!phase && (phase.surfaces?.length ?? 0) > 0,
    slope: !!phase && (phase.uphill !== undefined || phase.downhill !== undefined),
  }
}

export function hasPohCorrections(corrections: AircraftProfilePerformanceCorrections | undefined): boolean {
  return (['takeoff', 'landing'] as const).some((operation) => {
    const coverage = pohCoverage(corrections?.[operation])
    return coverage.wind || coverage.surface || coverage.slope
  })
}

/** Distinct page or section references of one phase, in entry order. */
export function pohReferences(phase: PohPhaseCorrections): string[] {
  const rules = [phase.headwind, phase.tailwind, ...(phase.surfaces ?? []), phase.uphill, phase.downhill]
  return [...new Set(rules.flatMap((rule) => (rule ? [rule.reference.trim()] : [])))]
}

/**
 * The profile's corrections count as an aircraft-manual source only while the profile is
 * Verified and its sign-off is still valid. A Draft, an expired or a source-changed sign-off
 * yields none.
 */
export function usablePohCorrections(profile: AircraftProfile, now: Date): AircraftProfilePerformanceCorrections | null {
  if (profile.status !== 'verified' || !profile.performanceCorrections) return null
  if (evaluateVerificationFreshness(profile, now).requiresReverification) return null
  return hasPohCorrections(profile.performanceCorrections) ? profile.performanceCorrections : null
}

export type PohConditions = {
  /** Positive headwind, negative tailwind, in knots. */
  readonly headwindKt: number
  /** Positive uphill in the direction of use, in percent. */
  readonly slopePercent: number
  readonly surfaceCondition: string
  readonly surfaceType: 'paved' | 'unpaved' | 'grass'
}

export type PohApplied = {
  readonly kind: PohCorrectionKind
  readonly label: string
  /** The rule's plain name without the entered value, for messages about it. */
  readonly name: string
  readonly factor: number
  readonly appliesTo: AircraftProfileCorrectionRule['appliesTo']
  readonly reference: string
}

/** A covered kind whose entered condition has no stated rule; the result is incomplete. */
export type PohMissing = { readonly kind: PohCorrectionKind; readonly reason: string }

export type PohEvaluation =
  | {
    readonly status: 'applied'
    readonly groundRoll: number
    readonly distanceOver50ft: number
    readonly applied: readonly PohApplied[]
    readonly missing: readonly PohMissing[]
    /** Favourable conditions without a rule; deliberately not credited. */
    readonly notCredited: readonly ('headwind' | 'favourable-slope')[]
    /** Total-distance penalties: they give no ground-roll value, so the roll is withheld, never shown uncorrected. */
    readonly rollWithheldBy: readonly PohApplied[]
    /** Total-distance benefits: the roll stays uncorrected, which is conservative, and is not withheld. */
    readonly rollBenefitIgnored: readonly PohApplied[]
  }
  | { readonly status: 'invalid'; readonly reason: string }

const factorOf = (rule: AircraftProfileCorrectionRule, units: number) => 1 + (rule.percent / 100) * (units / rule.perUnits)

/**
 * Apply the entered rules of the kinds in `kinds` to the raw distances. Rules stated on the
 * ground roll change only the roll; the airborne part stays as tabulated. A rule on all distances
 * scales roll and airborne part alike. A rule on the total distance scales the total only; it says
 * nothing about the roll, so a penalty of that kind withholds the roll and a benefit leaves it as is.
 */
export function evaluatePohCorrections(
  operation: PohOperation,
  phase: PohPhaseCorrections,
  kinds: readonly PohCorrectionKind[],
  conditions: PohConditions,
  base: { readonly groundRoll: number; readonly distanceOver50ft: number },
): PohEvaluation {
  const applied: PohApplied[] = []
  const missing: PohMissing[] = []
  const notCredited: ('headwind' | 'favourable-slope')[] = []
  const take = (kind: PohCorrectionKind, label: string, name: string, rule: AircraftProfileCorrectionRule, units: number) => {
    applied.push({ kind, label, name, factor: factorOf(rule, units), appliesTo: rule.appliesTo, reference: rule.reference.trim() })
  }

  if (kinds.includes('wind') && conditions.headwindKt !== 0) {
    const headwind = conditions.headwindKt > 0
    const rule = headwind ? phase.headwind : phase.tailwind
    const magnitude = Math.abs(conditions.headwindKt)
    if (rule) take('wind', `${headwind ? 'Headwind' : 'Tailwind'} ${magnitude} kt`, headwind ? 'headwind' : 'tailwind', rule, magnitude)
    else if (headwind) notCredited.push('headwind')
    else missing.push({ kind: 'wind', reason: 'The POH corrections state no tailwind rule.' })
  }

  if (kinds.includes('surface')) {
    const rule = phase.surfaces?.find((row) => row.condition === conditions.surfaceCondition)
    if (rule) take('surface', `Surface ${conditions.surfaceCondition}`, `surface (${conditions.surfaceCondition})`, rule, 1)
    // Dry paved is the plain baseline: no rule is a conservative absence, not a gap.
    else if (!(conditions.surfaceType === 'paved' && conditions.surfaceCondition === 'dry')) {
      missing.push({ kind: 'surface', reason: `The POH corrections state no rule for the runway condition ${conditions.surfaceCondition}.` })
    }
  }

  if (kinds.includes('slope') && conditions.slopePercent !== 0) {
    const uphill = conditions.slopePercent > 0
    const rule = uphill ? phase.uphill : phase.downhill
    const magnitude = Math.abs(conditions.slopePercent)
    // Uphill shortens a landing and downhill shortens a take-off; the other direction is adverse.
    const favourable = operation === 'takeoff' ? !uphill : uphill
    if (rule) take('slope', `${uphill ? 'Uphill' : 'Downhill'} slope ${magnitude} %`, `${uphill ? 'uphill' : 'downhill'} slope`, rule, magnitude)
    else if (favourable) notCredited.push('favourable-slope')
    else missing.push({ kind: 'slope', reason: `The POH corrections state no ${uphill ? 'uphill' : 'downhill'} slope rule.` })
  }

  const product = (rows: readonly PohApplied[]) => rows.reduce((acc, row) => acc * row.factor, 1)
  const rollOnlyFactor = product(applied.filter((row) => row.appliesTo === 'ground-roll'))
  const allFactor = product(applied.filter((row) => row.appliesTo === 'all'))
  const totalRules = applied.filter((row) => row.appliesTo === 'total')
  const totalFactor = product(totalRules)
  if (applied.some((row) => !(row.factor > 0) || !Number.isFinite(row.factor))) {
    return { status: 'invalid', reason: 'A POH correction reduces the distance to zero or below for the entered condition.' }
  }
  const groundRoll = base.groundRoll * rollOnlyFactor * allFactor
  const distanceOver50ft = (groundRoll + (base.distanceOver50ft - base.groundRoll) * allFactor) * totalFactor
  if (!Number.isFinite(groundRoll) || !Number.isFinite(distanceOver50ft) || groundRoll <= 0 || distanceOver50ft <= 0) {
    return { status: 'invalid', reason: 'The POH corrections produce an invalid distance.' }
  }
  return {
    status: 'applied', groundRoll, distanceOver50ft, applied, missing, notCredited,
    rollWithheldBy: totalRules.filter((row) => row.factor > 1),
    rollBenefitIgnored: totalRules.filter((row) => row.factor < 1),
  }
}
