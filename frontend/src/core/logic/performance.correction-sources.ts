import type { AircraftProfile } from '../adapters/aircraft.schema'
import { isSnowCondition, type SurfaceCondition, type SurfaceType } from './manual-runway'
import { parseSourceUnit } from './unit-normalization'
import { LB_TO_KG } from './unit-conversion-constants'
import { pohCoverage, pohReferences, usablePohCorrections, type PohOperation } from './performance.poh-corrections'
import type { AircraftProfilePerformanceCorrections } from '../adapters/aircraft.schema'

/**
 * Environmental correction source selection and applicability.
 *
 * Pure assessment of WHICH source would have to supply a wind, surface or slope
 * correction and why a source is applicable or unsupported. The register carries
 * document identity and contract shape; numeric rules live in the core calculator.
 *
 * @see docs/architecture/performance-correction-sources.md
 */

export const CORRECTION_KINDS = ['wind', 'surface', 'slope'] as const
export type CorrectionKind = (typeof CORRECTION_KINDS)[number]
export const OPERATIONS = ['takeoff', 'landing'] as const
export type Operation = (typeof OPERATIONS)[number]

/** Which part of a distance a source correction acts on. */
export type CorrectionTarget = 'ground-roll' | 'distance-over-obstacle' | 'ground-roll-and-distance' | 'unspecified'
/**
 * How a source states its correction. A dimensionless multiplier fits the shared pipeline; `source-rule`
 * is an accepted source-specific rule implemented in its own module; the other two are unsupported.
 */
export type CorrectionContract = 'multiplier' | 'source-rule' | 'additive-per-knot' | 'relative-to-lift-off-speed'
/** Runway surface on which the source's base distances were established. */
export type SourceBaseline = 'grass' | 'unspecified'

export type SourceDocument = {
  id: string
  title: string
  identifier: string
  revision: string
  kind: 'aircraft-manual' | 'generic-guidance'
  /** How the inspected copy was obtained; never implies currency or authenticity. */
  origin: string
}

export type AircraftApplicability = {
  icaoTypeDesignator: string
  /** Maximum take-off mass the section is written for. */
  mtomKg: number
  /** Configuration evidence a stored profile would need before this section may be used. */
  configuration: string
  /** Accepted airframes; when present only these registrations match. */
  registrations?: readonly string[]
}

export type SourceCandidate = {
  id: string
  document: SourceDocument
  section: string
  correction: CorrectionKind
  operations: readonly Operation[]
  target: CorrectionTarget
  contract: CorrectionContract
  baseline: SourceBaseline
  /** Aircraft-specific scope; absent for generic guidance. */
  aircraft?: AircraftApplicability
  /** Runway conditions with a source cell, per operation (surface corrections only). */
  conditions?: Partial<Record<Operation, readonly SurfaceCondition[]>>
  /** Conditions whose source cell holds only up to this depth (cm); a missing or larger pilot-entered depth is not covered. */
  depthLimitsCm?: Partial<Record<SurfaceCondition, number>>
  /** Snow rows differ by the pilot-selected snow type; a missing type or depth beyond that row's limit is not covered. */
  snowDepthLimitsCm?: Record<'normal-moist' | 'powder', number>
  /** Conditions whose source cell is defined only for damp ground; without the pilot's explicit confirmation it is not covered. */
  confirmationConditions?: readonly SurfaceCondition[]
  /** Surface conditions without exactly one corresponding source row. */
  ambiguousConditions?: readonly SurfaceCondition[]
  /** Source cells limited to part of the input domain, e.g. tailwind only. */
  coverageLimits?: Partial<Record<Operation, readonly string[]>>
  /** Generic estimate adapted to the required target; an unknown POH baseline is disclosed, not a hold. */
  estimate?: true
  /** The Verified profile's own POH corrections; each rule states its target and condition, the evaluator applies them. */
  pohProfile?: true
  /** Unresolved evidence gaps recorded at source acceptance. */
  evidenceGaps: readonly EvidenceGap[]
}

export type EvidenceGap =
  | { code: 'configuration-unverified'; required: string }
  | { code: 'revision-not-current'; revision: string }
  | { code: 'authenticity-unconfirmed' }
  | { code: 'scope-not-accepted'; scope: string }
  | { code: 'target-unresolved' }
  | { code: 'range-undefined' }
  | { code: 'numeric-contract-unaccepted' }

/** Discriminated reasons why one candidate cannot supply one correction. */
export type UnsupportedReason =
  | EvidenceGap
  | { code: 'mass-configuration-mismatch'; profileMtomKg: number; sourceMtomKg: number }
  | { code: 'profile-mass-unknown' }
  | { code: 'registration-not-covered'; registration: string }
  | { code: 'operation-not-covered'; operation: Operation }
  | { code: 'condition-not-covered'; condition: string }
  | { code: 'condition-mapping-ambiguous'; condition: SurfaceCondition }
  | { code: 'depth-not-within-source'; condition: SurfaceCondition; maxCm: number }
  | { code: 'snow-not-within-source'; maxCm: Record<'normal-moist' | 'powder', number> }
  | { code: 'damp-confirmation-missing'; condition: SurfaceCondition }
  | { code: 'runway-condition-missing' }
  | { code: 'baseline-conflict'; aircraftBaseline: SourceBaseline }
  | { code: 'baseline-unknown' }
  | { code: 'target-mismatch'; sourceTarget: CorrectionTarget; requiredTarget: CorrectionTarget }
  | { code: 'additive-contract-unsupported' }
  | { code: 'relative-contract-unsupported' }
  | { code: 'aircraft-source-precedence' }

export type CandidateAssessment = { candidate: SourceCandidate; reasons: UnsupportedReason[] }

/** What the current pipeline would need from a source for one correction. */
export type CorrectionRequirement = {
  preferred: 'aircraft-manual'
  target: CorrectionTarget | 'whole-distance'
  contract: 'multiplier'
  condition?: SurfaceCondition
}

export type CorrectionAssessment = {
  correction: CorrectionKind
  operation: Operation
  required: CorrectionRequirement
  /** Pilot input this correction would need that AeroDash does not collect yet. */
  inputGap: 'wind-component' | 'runway-slope' | null
  candidates: CandidateAssessment[]
} & (
  | { status: 'unsupported'; selected: null; summary: 'no-source' | 'aircraft-candidate-not-applicable' | 'generic-candidate-not-applicable' }
  | { status: 'source-identified'; selected: SourceCandidate; summary: 'source-identified' }
)

export type ManualConfiguration = 'basic' | 's4' | 's9' | ''

export type ProfileFacts = {
  id: string
  registration: string
  icaoTypeDesignator: string
  mtomKg: number | null
  manualConfiguration?: ManualConfiguration
  verified: boolean
  baseTablesComplete: boolean
  /** Count of stored legacy surface factors; never accepted as correction provenance. */
  legacySurfaceFactors: number
  /** The profile's own POH corrections; present only for a Verified profile with a valid sign-off. */
  pohCorrections?: AircraftProfilePerformanceCorrections
  pohVerification?: { verifiedBy: string; pohRevision: string }
}

export type RunwayFacts = {
  label: string
  surface: { type: SurfaceType; condition: SurfaceCondition; depthCm?: number; snowType?: 'normal-moist' | 'powder'; dampConfirmed?: boolean }
}

export type AssessmentBlocker = 'profile-draft' | 'base-tables-missing'

export type SourceAssessment =
  | { status: 'blocked'; reason: AssessmentBlocker; profile: ProfileFacts }
  | {
    status: 'assessed'
    profile: ProfileFacts
    runway: RunwayFacts | null
    corrections: CorrectionAssessment[]
    legacyFactorsIgnored: boolean
  }

/** Surface and slope act on ground roll only; wind acts on the whole distance. */
const REQUIRED_TARGET: Record<CorrectionKind, CorrectionRequirement['target']> = {
  wind: 'whole-distance', surface: 'ground-roll', slope: 'ground-roll',
}
const INPUT_GAP: Record<CorrectionKind, CorrectionAssessment['inputGap']> = {
  wind: 'wind-component', surface: null, slope: 'runway-slope',
}

/**
 * Highest certificated mass in kg. Only kg/lb profile units are understood;
 * anything else is unknown rather than guessed.
 */
function profileMtomKg(profile: AircraftProfile): number | null {
  const masses = profile.certificationCategories.map((category) => category.mtom)
  if (!masses.length) return null
  const max = Math.max(...masses)
  // The arm suffix does not change the mass unit.
  const massUnit = parseSourceUnit(profile.sourceUnit)?.massUnit
  if (!massUnit) return null
  return massUnit === 'kg' ? max : max * LB_TO_KG
}

export function profileFacts(profile: AircraftProfile, baseTablesComplete: boolean, now: Date = new Date()): ProfileFacts {
  const pohCorrections = usablePohCorrections(profile, now)
  return {
    id: profile.id,
    registration: profile.registration,
    icaoTypeDesignator: profile.icaoTypeDesignator.trim().toUpperCase(),
    mtomKg: profileMtomKg(profile),
    verified: profile.status === 'verified',
    baseTablesComplete,
    legacySurfaceFactors: profile.surfaceConditions?.length ?? 0,
    ...(pohCorrections ? {
      pohCorrections,
      ...(profile.verification ? { pohVerification: { verifiedBy: profile.verification.verifiedBy, pohRevision: profile.verification.pohRevision } } : {}),
    } : {}),
  }
}

/** Source-identity prefix of the profile's POH correction candidates. */
export const POH_PROFILE_SOURCE_PREFIX = 'profile-poh-'

/**
 * One aircraft-manual candidate per correction and operation the pilot entered for the Verified
 * profile. A candidate covers the whole correction; conditions without a rule surface as
 * missing corrections in the evaluator, never as zero.
 */
export function pohProfileCandidates(profile: ProfileFacts): SourceCandidate[] {
  const corrections = profile.pohCorrections
  if (!corrections) return []
  const revision = profile.pohVerification ? `POH ${profile.pohVerification.pohRevision}` : 'POH revision not recorded'
  const document: SourceDocument = {
    id: 'profile-poh-corrections',
    title: 'Aircraft profile POH corrections',
    identifier: profile.pohVerification ? `Verified by ${profile.pohVerification.verifiedBy}` : 'Verified profile',
    revision,
    kind: 'aircraft-manual',
    origin: "Entered by the pilot from the aircraft's own manual and verified in the profile; AeroDash supplies no values.",
  }
  return CORRECTION_KINDS.flatMap((correction) => {
    const operations = OPERATIONS.filter((operation) => pohCoverage(corrections[operation as PohOperation])[correction])
    if (!operations.length) return []
    const references = [...new Set(operations.flatMap((operation) => pohReferences(corrections[operation]!)))]
    return [{
      id: `${POH_PROFILE_SOURCE_PREFIX}${correction}`, document, section: references.join('; '), correction, operations,
      target: 'unspecified' as const, contract: 'source-rule' as const, baseline: 'unspecified' as const, pohProfile: true as const, evidenceGaps: [],
    }]
  })
}

// Mass equality is a configuration discriminator, not a numeric tolerance band.
const MASS_MATCH_KG = 0.5

function assessCandidate(
  candidate: SourceCandidate,
  correction: CorrectionKind,
  operation: Operation,
  profile: ProfileFacts,
  runway: RunwayFacts | null,
  context: { aircraftCandidateExists: boolean; aircraftBaseline: SourceBaseline | null },
): UnsupportedReason[] {
  const reasons: UnsupportedReason[] = []
  if (candidate.aircraft) {
    const variant = candidate.id.match(/^tecnam-(basic|s4|s9)-/)?.[1]
    if (variant && profile.manualConfiguration !== variant) {
      reasons.push({ code: 'configuration-unverified', required: candidate.aircraft.configuration })
    }
    const registrations = candidate.aircraft.registrations
    if (registrations && !registrations.includes(profile.registration.trim().toUpperCase())) {
      reasons.push({ code: 'registration-not-covered', registration: profile.registration })
    }
    if (profile.mtomKg === null) reasons.push({ code: 'profile-mass-unknown' })
    else if (Math.abs(profile.mtomKg - candidate.aircraft.mtomKg) > MASS_MATCH_KG) {
      reasons.push({ code: 'mass-configuration-mismatch', profileMtomKg: profile.mtomKg, sourceMtomKg: candidate.aircraft.mtomKg })
    }
  } else if (candidate.document.kind !== 'aircraft-manual' && context.aircraftCandidateExists) {
    reasons.push({ code: 'aircraft-source-precedence' })
  }
  if (!candidate.operations.includes(operation)) reasons.push({ code: 'operation-not-covered', operation })
  for (const limit of candidate.coverageLimits?.[operation] ?? []) reasons.push({ code: 'condition-not-covered', condition: limit })

  if (correction === 'surface') {
    if (!runway) reasons.push({ code: 'runway-condition-missing' })
    else if (!candidate.pohProfile) {
      const { condition } = runway.surface
      if (candidate.ambiguousConditions?.includes(condition)) reasons.push({ code: 'condition-mapping-ambiguous', condition })
      // `snow-ice` also exists on other unpaved surfaces, for which an estimate source states no snow row.
      else if (!(candidate.conditions?.[operation] ?? []).includes(condition) || (candidate.estimate && condition === 'snow-ice' && runway.surface.type !== 'grass')) reasons.push({ code: 'condition-not-covered', condition })
      else if (candidate.confirmationConditions?.includes(condition) && runway.surface.dampConfirmed !== true) {
        reasons.push({ code: 'damp-confirmation-missing', condition })
      } else {
        const maxCm = candidate.depthLimitsCm?.[condition]
        const depthCm = runway.surface.depthCm
        const { snowType } = runway.surface
        const snowCm = candidate.snowDepthLimitsCm && isSnowCondition(runway.surface.type, condition) ? (snowType === undefined ? undefined : candidate.snowDepthLimitsCm[snowType]) : null
        if (snowCm !== null) {
          if (snowCm === undefined || !(depthCm !== undefined && Number.isFinite(depthCm) && depthCm > 0 && depthCm <= snowCm)) {
            reasons.push({ code: 'snow-not-within-source', maxCm: candidate.snowDepthLimitsCm! })
          }
        } else if (maxCm !== undefined && !(depthCm !== undefined && Number.isFinite(depthCm) && depthCm > 0 && depthCm <= maxCm)) {
          reasons.push({ code: 'depth-not-within-source', condition, maxCm })
        }
      }
    }
    // A generic uplift assumes a paved-dry baseline; adding it onto a grass baseline counts grass twice.
    if (!candidate.aircraft && !candidate.estimate && !candidate.pohProfile) {
      if (context.aircraftBaseline === 'grass') reasons.push({ code: 'baseline-conflict', aircraftBaseline: 'grass' })
      else reasons.push({ code: 'baseline-unknown' })
    }
  }

  const required = REQUIRED_TARGET[correction]
  if (candidate.contract === 'additive-per-knot') reasons.push({ code: 'additive-contract-unsupported' })
  else if (candidate.contract === 'relative-to-lift-off-speed') reasons.push({ code: 'relative-contract-unsupported' })
  if (required === 'ground-roll' && candidate.target !== 'ground-roll' && candidate.target !== 'unspecified') {
    reasons.push({ code: 'target-mismatch', sourceTarget: candidate.target, requiredTarget: 'ground-roll' })
  }
  reasons.push(...candidate.evidenceGaps)
  return reasons
}

/**
 * Assess every wind/surface/slope correction for takeoff and landing.
 * The register is injectable so resolver behaviour can be proven with
 * synthetic entries; the default register includes the supplied Tecnam manuals.
 */
export function assessCorrectionSources(
  profile: ProfileFacts,
  runway: RunwayFacts | null,
  register: readonly SourceCandidate[] = CORRECTION_SOURCE_REGISTER,
): SourceAssessment {
  if (!profile.baseTablesComplete) return { status: 'blocked', reason: 'base-tables-missing', profile }
  if (!profile.verified) return { status: 'blocked', reason: 'profile-draft', profile }

  const designator = profile.icaoTypeDesignator.trim().toUpperCase()
  // A designator match surfaces candidates; mass and any registration scope still apply.
  const forAircraft = (candidate: SourceCandidate) =>
    !candidate.aircraft || candidate.aircraft.icaoTypeDesignator === designator
  // The profile's own corrections come first so they win over any built-in aircraft rule.
  const relevant = [...pohProfileCandidates(profile), ...register].filter(forAircraft)
  const aircraftSurface = relevant.find((candidate) => candidate.aircraft && candidate.correction === 'surface')

  const corrections = CORRECTION_KINDS.flatMap((correction) => OPERATIONS.map((operation): CorrectionAssessment => {
    const pool = relevant.filter((candidate) => candidate.correction === correction)
    const aircraftCandidateExists = pool.some((candidate) => candidate.document.kind === 'aircraft-manual' && candidate.operations.includes(operation))
    const candidates = pool.map((candidate) => ({
      candidate,
      reasons: assessCandidate(candidate, correction, operation, profile, runway, {
        aircraftCandidateExists,
        aircraftBaseline: aircraftSurface?.baseline ?? null,
      }),
    }))
    const required: CorrectionRequirement = {
      preferred: 'aircraft-manual',
      target: REQUIRED_TARGET[correction],
      contract: 'multiplier',
      ...(correction === 'surface' && runway ? { condition: runway.surface.condition } : {}),
    }
    const base = { correction, operation, required, inputGap: INPUT_GAP[correction], candidates }
    const usable = candidates.filter((item) => item.reasons.length === 0)
    const selected = usable.find((item) => item.candidate.document.kind === 'aircraft-manual') ?? usable[0]
    if (selected) return { ...base, status: 'source-identified', selected: selected.candidate, summary: 'source-identified' }
    const summary = !candidates.length
      ? 'no-source'
      : candidates.some((item) => item.candidate.document.kind === 'aircraft-manual') ? 'aircraft-candidate-not-applicable' : 'generic-candidate-not-applicable'
    return { ...base, status: 'unsupported', selected: null, summary }
  }))

  return { status: 'assessed', profile, runway, corrections, legacyFactorsIgnored: profile.legacySurfaceFactors > 0 }
}

/** Stable identity of an assessment's inputs; any difference makes a displayed assessment stale. */
export function assessmentBasisKey(profile: AircraftProfile | undefined, runway: RunwayFacts | null, extra: unknown = null): string {
  return JSON.stringify([profile ?? null, runway, extra])
}

// ---------------------------------------------------------------------------
// Inspected source register. Identity, section and contract shape only; it holds
// no correction values; accepted numeric rules live in the Tecnam calculator.
// ---------------------------------------------------------------------------

const TECNAM_AFM: SourceDocument = {
  id: 'tecnam-p2008jc-afm-2008-100',
  title: 'Tecnam P2008 JC Aircraft Flight Manual',
  identifier: 'Doc. 2008/100',
  revision: 'Edition 2, Revision 7 (30 July 2020)',
  kind: 'aircraft-manual',
  origin: 'Manufacturer-authored manual obtained from a third-party mirror; no manufacturer-controlled current copy.',
}
const TECNAM_AFM_S9: SourceDocument = {
  id: 'tecnam-p2008jc-afm-2008-100-s9',
  title: 'Tecnam P2008 JC Aircraft Flight Manual, Supplement S9 (MTV-34 propeller, 650 kg)',
  identifier: 'Doc. 2008/100',
  revision: 'Edition 2, Revision 18 (19 May 2026); S9 pages MT5-7 to MT5-15',
  kind: 'aircraft-manual',
  origin: 'Excerpt supplied by the aircraft operator for D-EBPN; manufacturer-controlled copy not independently confirmed.',
}
const FSM_3_75: SourceDocument = {
  id: 'lba-fsm-3-75',
  title: 'LBA Flugsicherheitsmitteilung FSM 3/75 (take-off distance)',
  identifier: 'FSM 3/75',
  revision: '1 July 1975 (1995 reprint)',
  kind: 'generic-guidance',
  origin: 'Historical German advisory publication obtained from a third-party mirror; no official archive copy located.',
}
const CAA_SSL_09: SourceDocument = {
  id: 'uk-caa-ssl-09',
  title: 'UK CAA Safety Sense Leaflet 09: Weight, Balance and Performance',
  identifier: 'Safety Sense 09',
  revision: 'August 2024',
  kind: 'generic-guidance',
  origin: 'Regulator-hosted UK general-aviation guidance.',
}

const TECNAM_BASIC_CONFIGURATION = 'P2008 JC (not NG) basic 630 kg aircraft: Rotax 912 S2 engine, GT-2/173/VRR-FW101 SRTC propeller, no Section 5 supplement in force, and the airframe serial number'
const TECNAM_S4_CONFIGURATION = 'P2008 JC (not NG) with the 650 kg modification and Supplement S4 in force, its engine/propeller supplements, and the airframe serial number'

function tecnamEntries(variant: 'basic' | 's4'): SourceCandidate[] {
  const aircraft: AircraftApplicability = variant === 'basic'
    ? { icaoTypeDesignator: 'P208', mtomKg: 630, configuration: TECNAM_BASIC_CONFIGURATION }
    : { icaoTypeDesignator: 'P208', mtomKg: 650, configuration: TECNAM_S4_CONFIGURATION }
  const section = variant === 'basic'
    ? 'Section 5 (basic 630 kg), performance pages 5-7 to 5-14'
    : 'Supplement S4 (650 kg), take-off p. 5W-7 and landing p. 5W-15'
  const common = { document: TECNAM_AFM, section, operations: OPERATIONS, baseline: 'grass' as const, aircraft }
  return [
    { ...common, id: `tecnam-${variant}-wind`, correction: 'wind', target: 'unspecified', contract: 'source-rule', evidenceGaps: [] },
    // Base tables are for grass; the paved correction acts on ground roll.
    { ...common, id: `tecnam-${variant}-surface`, correction: 'surface', target: 'ground-roll', contract: 'source-rule', conditions: { takeoff: ['dry', 'dry-short-grass'], landing: ['dry', 'dry-short-grass'] }, evidenceGaps: [] },
    { ...common, id: `tecnam-${variant}-slope`, correction: 'slope', target: 'ground-roll', contract: 'source-rule', evidenceGaps: [] },
  ]
}

/**
 * Accepted for D-EBPN only: operator-supplied S9 excerpt (650 kg, MTV-34, Rotax 912 S2) whose mass and CG
 * limits match the stored profile. Rules are implemented in `performance.tecnam-s9-corrections.ts`.
 */
const TECNAM_S9_AIRCRAFT: AircraftApplicability = {
  icaoTypeDesignator: 'P208', mtomKg: 650, registrations: ['D-EBPN'],
  configuration: 'P2008 JC with Supplement S9 (MTV-34 propeller, 650 kg) in force',
}
function tecnamS9Entries(): SourceCandidate[] {
  const common = {
    document: TECNAM_AFM_S9, operations: OPERATIONS, baseline: 'grass' as const,
    aircraft: TECNAM_S9_AIRCRAFT, contract: 'source-rule' as const, evidenceGaps: [] as EvidenceGap[],
  }
  return [
    { ...common, id: 'tecnam-s9-wind', section: 'Take-off p. MT5-7 to MT5-9, landing p. MT5-14 (wind)', correction: 'wind', target: 'ground-roll-and-distance' },
    {
      ...common, id: 'tecnam-s9-surface', section: 'Take-off p. MT5-7 to MT5-9, landing p. MT5-14 (paved runway)', correction: 'surface', target: 'ground-roll',
      conditions: { takeoff: ['dry-short-grass', 'dry'], landing: ['dry-short-grass', 'dry'] },
    },
    { ...common, id: 'tecnam-s9-slope', section: 'Take-off p. MT5-7 to MT5-9, landing p. MT5-14 (runway slope)', correction: 'slope', target: 'ground-roll' },
  ]
}

const CAA_GAPS: EvidenceGap[] = [{ code: 'scope-not-accepted', scope: 'UK general-aviation guidance' }, { code: 'numeric-contract-unaccepted' }]

export const CORRECTION_SOURCE_REGISTER: readonly SourceCandidate[] = Object.freeze([
  ...tecnamS9Entries(),
  ...tecnamEntries('basic'),
  ...tecnamEntries('s4'),
  {
    id: 'fsm-surface', document: FSM_3_75, section: 'Table C.5 (surface), definitions A.4', correction: 'surface',
    operations: ['takeoff'], target: 'ground-roll', contract: 'multiplier', baseline: 'unspecified', estimate: true,
    conditions: { takeoff: ['dry', 'dry-short-grass', 'long-grass', 'damaged-turf', 'standing-water', 'slush', 'wet-grass', 'snow', 'snow-ice'] },
    confirmationConditions: ['wet-grass'],
    depthLimitsCm: { 'standing-water': 1, slush: 1 }, snowDepthLimitsCm: { 'normal-moist': 5, powder: 8 }, evidenceGaps: [],
  },
  {
    id: 'fsm-slope', document: FSM_3_75, section: 'Table C.4 (slope)', correction: 'slope',
    operations: ['takeoff'], target: 'ground-roll', contract: 'multiplier', baseline: 'unspecified', estimate: true,
    evidenceGaps: [],
  },
  {
    id: 'caa-wind', document: CAA_SSL_09, section: 'Page 13, take-off and landing distance factors (tailwind row)', correction: 'wind',
    operations: OPERATIONS, target: 'distance-over-obstacle', contract: 'relative-to-lift-off-speed', baseline: 'unspecified',
    coverageLimits: { takeoff: ['headwind'], landing: ['headwind'] }, evidenceGaps: CAA_GAPS,
  },
  {
    id: 'caa-surface', document: CAA_SSL_09, section: 'Page 15, surface factors', correction: 'surface',
    operations: OPERATIONS, target: 'distance-over-obstacle', contract: 'multiplier', baseline: 'unspecified',
    conditions: { takeoff: ['dry-short-grass', 'long-grass'], landing: ['dry-short-grass', 'long-grass', 'wet'] },
    // Separate wet-grass and soft-ground rows; one AeroDash category cannot pick between them.
    ambiguousConditions: ['wet-soft-ground'],
    evidenceGaps: CAA_GAPS,
  },
  {
    id: 'caa-slope', document: CAA_SSL_09, section: 'Page 13, take-off and landing distance factors (slope rows)', correction: 'slope',
    operations: OPERATIONS, target: 'distance-over-obstacle', contract: 'multiplier', baseline: 'unspecified',
    coverageLimits: { takeoff: ['downhill slope'], landing: ['uphill slope'] }, evidenceGaps: [...CAA_GAPS, { code: 'range-undefined' }],
  },
] satisfies SourceCandidate[])

// ---------------------------------------------------------------------------
// Outcome of a correction that no source supplied.
// ---------------------------------------------------------------------------

/**
 * `applied`: nothing to correct or a source corrected it. `conservative-omission`: the missing
 * correction could only have shortened the distance, so omitting it never understates it.
 * `blocking-omission`: it could lengthen the distance (or its direction is unknown), so a comparison
 * built without it could overstate the margin.
 */
export type CorrectionOutcome = 'applied' | 'conservative-omission' | 'blocking-omission'

export type OmissionContext = { operation: Operation; headwindKt: number; slopePercent: number; surface: RunwayFacts['surface'] }

/** Only a dry paved surface can be left out without risk; a wet, contaminated or grass surface adds distance. */
const isDryPaved = (surface: RunwayFacts['surface']) => surface.type === 'paved' && surface.condition === 'dry'

/**
 * Classify one correction that was not credited. The table is the single place deciding whether an
 * omitted correction blocks the runway comparison: a benefit (headwind, downhill, dry paved) is
 * conservative, a penalty (tailwind, uphill, wet/contaminated or unpaved surface) is blocking.
 */
export function classifyOmittedCorrection(kind: CorrectionKind, context: OmissionContext): CorrectionOutcome {
  switch (kind) {
    case 'wind': return context.headwindKt === 0 ? 'applied' : context.headwindKt > 0 ? 'conservative-omission' : 'blocking-omission'
    case 'slope': {
      if (context.slopePercent === 0) return 'applied'
      // Slope is positive uphill in the direction of use: uphill lengthens a take-off but shortens a landing.
      const lengthens = context.operation === 'takeoff' ? context.slopePercent > 0 : context.slopePercent < 0
      return lengthens ? 'blocking-omission' : 'conservative-omission'
    }
    case 'surface': return isDryPaved(context.surface) ? 'conservative-omission' : 'blocking-omission'
  }
}
