import { formatMassLimitConservative } from '@/core/logic/display-rounding'
import { SURFACE_CONDITIONS, type SurfaceCondition } from '@/core/logic/manual-runway'
import type {
  AssessmentBlocker,
  CorrectionAssessment,
  CorrectionKind,
  CorrectionRequirement,
  Operation,
  UnsupportedReason,
  SourceCandidate,
} from '@/core/logic/performance.correction-sources'
import type { MessageKey } from '@/shared/i18n/catalogue'
import { translate } from '@/shared/i18n/translate'

export function candidateProvenance(candidate: SourceCandidate) {
  const value = (text: string | undefined) => text?.trim() || translate('perf.common.notRecorded')
  return {
    title: value(candidate.document?.title),
    identifier: value(candidate.document?.identifier),
    revision: value(candidate.document?.revision),
    section: value(candidate.section),
    origin: value(candidate.document?.origin),
  }
}

/**
 * A record whose values are looked up in the current language on every read, so shared
 * lookups such as `OPERATION_LABELS[operation]` follow a language switch without changing callers.
 */
export function localisedRecord<K extends string>(keys: Record<K, MessageKey>): Readonly<Record<K, string>> {
  const out = {} as Record<K, string>
  for (const name of Object.keys(keys) as K[]) Object.defineProperty(out, name, { enumerable: true, get: () => translate(keys[name]) })
  return out
}

/** Pilot-facing wording for the pure source assessment; no decision logic lives here. */

export const CORRECTION_LABELS: Readonly<Record<CorrectionKind, string>> = localisedRecord({
  wind: 'perf.corr.wind', surface: 'perf.corr.surface', slope: 'perf.corr.slope',
})
/** Operation name in running text: lower case in English, capitalised noun in German. */
export const operationLower = (operation: Operation): string => translate(operation === 'takeoff' ? 'perf.op.takeoffLower' : 'perf.op.landingLower')
export const OPERATION_LABELS: Readonly<Record<Operation, string>> = localisedRecord({ takeoff: 'perf.op.takeoff', landing: 'perf.op.landing' })

/** The surface condition options as pilot-facing text; keys cover every condition of every surface type. */
const CONDITION_KEYS: Record<SurfaceCondition, MessageKey> = {
  dry: 'perf.cond.dry',
  wet: 'perf.cond.wet',
  'standing-water': 'perf.cond.standingWater',
  slush: 'perf.cond.slush',
  snow: 'perf.cond.snow',
  ice: 'perf.cond.ice',
  'dry-short-grass': 'perf.cond.dryShortGrass',
  'long-grass': 'perf.cond.longGrass',
  'wet-grass': 'perf.cond.wet',
  'soft-ground': 'perf.cond.softGround',
  'damaged-turf': 'perf.cond.damagedTurf',
  'snow-ice': 'perf.cond.snowIce',
  'wet-unpaved': 'perf.cond.wet',
  'wet-soft-ground': 'perf.cond.wetSoftGround',
}
// Every option of the runway form has a key here; a new condition fails type-check until it is added.
void (SURFACE_CONDITIONS satisfies Record<string, readonly { value: SurfaceCondition }[]>)

export function conditionLabel(condition: string): string {
  const key = CONDITION_KEYS[condition as SurfaceCondition]
  return key ? translate(key) : condition
}

/** Paved, grass or other surface type as pilot-facing text. */
export function surfaceTypeLabel(type: string): string {
  return translate(type === 'paved' ? 'perf.surface.paved' : type === 'grass' ? 'perf.surface.grass' : 'perf.surface.other')
}

export const BLOCKER_MESSAGES: Readonly<Record<AssessmentBlocker, string>> = localisedRecord({
  'base-tables-missing': 'perf.blocker.tablesMissing',
  'profile-draft': 'perf.blocker.draft',
})

export const SUMMARY_MESSAGES: Readonly<Record<CorrectionAssessment['summary'], string>> = localisedRecord({
  'no-source': 'perf.summary.noSource',
  'aircraft-candidate-not-applicable': 'perf.summary.aircraftCandidate',
  'generic-candidate-not-applicable': 'perf.summary.genericCandidate',
  'source-identified': 'perf.summary.identified',
})

export function requirementMessage(required: CorrectionRequirement, correction: CorrectionKind): string {
  const target = translate(required.target === 'ground-roll' ? 'perf.req.targetRoll' : 'perf.req.targetWhole')
  const condition = correction === 'surface'
    ? required.condition ? translate('perf.req.forCondition', { condition: conditionLabel(required.condition) }) : translate('perf.req.forSavedCondition')
    : ''
  const kind = translate(correction === 'wind' ? 'perf.corr.windLower' : correction === 'surface' ? 'perf.corr.surfaceLower' : 'perf.corr.slopeLower')
  return translate('perf.req.message', { kind, condition, target })
}

export const INPUT_GAP_MESSAGES: Readonly<Record<NonNullable<CorrectionAssessment['inputGap']>, string>> = localisedRecord({
  'wind-component': 'perf.gap.wind',
  'runway-slope': 'perf.gap.slope',
})

const TARGET_KEYS = { 'ground-roll': 'perf.target.roll', 'distance-over-obstacle': 'perf.target.obstacle', 'ground-roll-and-distance': 'perf.target.both', unspecified: 'perf.target.unspecified' } as const satisfies Record<string, MessageKey>
const target = (name: keyof typeof TARGET_KEYS) => translate(TARGET_KEYS[name])

export function reasonMessage(reason: UnsupportedReason): string {
  switch (reason.code) {
    case 'configuration-unverified': return translate('perf.reason.configurationUnverified', { required: reason.required })
    case 'revision-not-current': return translate('perf.reason.revisionNotCurrent', { revision: reason.revision })
    case 'authenticity-unconfirmed': return translate('perf.reason.authenticity')
    case 'scope-not-accepted': return translate('perf.reason.scope', { scope: reason.scope })
    case 'target-unresolved': return translate('perf.reason.targetUnresolved')
    case 'range-undefined': return translate('perf.reason.rangeUndefined')
    case 'numeric-contract-unaccepted': return translate('perf.reason.numericContract')
    case 'mass-configuration-mismatch': return translate('perf.reason.massMismatch', { source: reason.sourceMtomKg, profile: formatMassLimitConservative(reason.profileMtomKg) })
    case 'profile-mass-unknown': return translate('perf.reason.massUnknown')
    case 'registration-not-covered': return translate('perf.reason.registration', { registration: reason.registration || translate('perf.reason.thisProfile') })
    case 'operation-not-covered': return translate('perf.reason.operation', { operation: operationLower(reason.operation) })
    case 'condition-not-covered': return translate('perf.reason.conditionNotCovered', { condition: conditionLabel(reason.condition) })
    case 'condition-mapping-ambiguous': return translate('perf.reason.conditionAmbiguous', { condition: conditionLabel(reason.condition) })
    case 'damp-confirmation-missing': return translate('perf.reason.dampMissing')
    case 'depth-not-within-source': return translate('perf.reason.depth', { condition: conditionLabel(reason.condition), max: reason.maxCm })
    case 'snow-not-within-source': return translate('perf.reason.snow', { normal: reason.maxCm['normal-moist'], powder: reason.maxCm.powder })
    case 'runway-condition-missing': return translate('perf.reason.runwayConditionMissing')
    case 'baseline-conflict': return translate('perf.reason.baselineConflict')
    case 'baseline-unknown': return translate('perf.reason.baselineUnknown')
    case 'target-mismatch': return translate('perf.reason.targetMismatch', { source: target(reason.sourceTarget), required: target(reason.requiredTarget) })
    case 'additive-contract-unsupported': return translate('perf.reason.additive')
    case 'relative-contract-unsupported': return translate('perf.reason.relative')
    case 'aircraft-source-precedence': return translate('perf.reason.precedence')
  }
}
