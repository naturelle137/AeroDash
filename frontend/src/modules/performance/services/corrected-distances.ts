import { classifyOmittedCorrection, type CorrectionKind, type Operation, type RunwayFacts, type SourceAssessment } from '@/core/logic/performance.correction-sources'
import type { MessageKey } from '@/shared/i18n/catalogue'
import { useLocale } from '@/shared/i18n/locale'
import { isOsfBelowMinimum, osfThreshold, OSF_MAX, OSF_MIN, resolveOsf, safetyMargin } from '@/core/logic/performance.safety-factor'
import type { OperationalSafetyFactorInput, OsfPreset } from '@/core/domain/performance.math-types'
import { applyTecnamS9Corrections, TECNAM_S9_RULES, TECNAM_S9_SOURCE_IDS, type S9NotCredited } from '@/core/logic/performance.tecnam-s9-corrections'
import { isDampGrassCondition, isDepthCondition, isSnowCondition } from '@/core/logic/manual-runway'
import { estimateFsmTakeoff, type FsmNotCredited } from '@/core/logic/performance.fsm-estimates'
import { evaluatePohCorrections, pohReferences, type PohEvaluation } from '@/core/logic/performance.poh-corrections'
import { OPERATION_LABELS, operationLower } from './correction-source-messages'
import { formatNumber as formatLocalised, translate } from '@/shared/i18n/translate'
import { localiseDecimal, localizeCoreText } from './core-text'
import { phaseLabel } from './poh-inspection'
import { formatFactorDown, formatNumber, formatNumberDown, formatFeetSuffix, formatNumberUp, formatSignedMargin, LOWER_AXIS_ESTIMATE } from './performance-presentation'
import { ambiguousCommaMessage } from '@/core/logic/decimal-text'
import type { LengthUnit } from '@/core/logic/unit-preferences'
import { parseLookupNumber, type GroupAssessment } from './poh-inspection'

/** Pilot-entered conditions for one operation; raw text so an empty field is never zero. */
export type CorrectionConditions = { headwind: string; slope: string; windFactor?: string; windAddend?: string; windSource?: string; surfaceFactor?: string; surfaceAddend?: string; surfaceSource?: string; slopeFactor?: string; slopeAddend?: string; slopeSource?: string; groundOrder?: 'surface-first' | 'slope-first'; windOrder?: 'after-ground' | 'before-ground' }
export type CorrectionInputs = Record<Operation, CorrectionConditions>
export const emptyCorrectionInputs = (): CorrectionInputs => ({
  takeoff: { headwind: '', slope: '', windFactor: '', windSource: '', groundOrder: 'surface-first', windOrder: 'after-ground' }, landing: { headwind: '', slope: '', windFactor: '', windSource: '', groundOrder: 'surface-first', windOrder: 'after-ground' },
})

/** Pilot-selected safety factor for one operation; `poh-afm` is the factor stated by the accepted manual. */
export type SafetyFactorSelection = { preset: OsfPreset; custom: string }
export type SafetyFactorSelections = Record<Operation, SafetyFactorSelection>
export const defaultSafetyFactors = (): SafetyFactorSelections => ({
  takeoff: { preset: 'poh-afm', custom: '' }, landing: { preset: 'poh-afm', custom: '' },
})
/** Labels are read on access so they follow the chosen language. */
export const SAFETY_FACTOR_PRESETS: readonly { value: OsfPreset; readonly label: string }[] = [
  { value: 'poh-afm', get label() { return translate('perf.osf.manual') } },
  { value: 'easa-standard', get label() { return translate('perf.osf.easa') } },
  { value: 'short-field', get label() { return translate('perf.osf.shortField') } },
  { value: 'custom', get label() { return translate('perf.osf.custom') } },
]
/** A pilot-entered or computed number in the chosen language, with every digit the value has. */
const localisedFixed = (value: number) => formatLocalised(value, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const num = (value: number) => formatLocalised(value, { maximumFractionDigits: 20 })

export type CorrectedOperationPresentation =
  | {
    readonly operation: Operation
    readonly title: string
    readonly status: 'applied'
    /** Document, revision and section of the rule set that supplied every correction. */
    readonly source: string
    readonly partial: boolean
    /** Pilot-entered wind, surface or slope corrections are part of the result; they are unverified. */
    readonly pilotEntered: boolean
    /** Set when the comparison is withheld: the correction to supply, or only the ground roll for a total-distance rule. */
    readonly withheld: { readonly rollOnly: boolean; readonly correction: CorrectionKind | null; readonly label: string } | null
    /** Final distances as compared with the runway: corrected, times the safety factor, rounded up to whole metres. */
    readonly finalM: { readonly groundRoll: number; readonly distanceOver50ft: number }
    readonly rows: readonly { readonly label: string; readonly raw: string; readonly corrected: string; readonly factored: string }[]
    readonly notes: readonly string[]
    /** Applied safety factor with its origin, shown beside the final values. */
    readonly safetyFactor: string
    /** WARN-PF-002 text when the selected factor is below the recommended minimum; advisory only. */
    readonly safetyFactorWarning: string | null
    /** Final distance over 50 ft against the declared runway length; never a go/no-go decision. */
    readonly comparison: RunwayComparison
  }
  | { readonly operation: Operation; readonly title: string; readonly status: 'unavailable'; readonly reason: string; /** Correction entry whose application left no valid distance. */ readonly rejected?: string }

export type RunwayComparison = {
  readonly status: 'sufficient' | 'insufficient' | 'unavailable'
  readonly availableLabel: string
  readonly required: string
  readonly available: string
  readonly margin: string
  /** Signed required-versus-declared difference in metres, without a percentage. */
  readonly difference: string
  /** Benefits left uncredited that only make the required distance conservative. */
  readonly uncredited: readonly string[]
  /** The entries of `uncredited` that an operation note explains in full. */
  readonly explained?: readonly string[]
  readonly summary: string
}

/** One text line of required, declared and difference; empty when no comparison is shown. */
export function comparisonLine(c: RunwayComparison): string {
  if (c.status === 'unavailable') return ''
  return translate('perf.cmp.line', { required: c.required, label: c.availableLabel, available: c.available, margin: c.margin, uncredited: c.uncredited?.length ? `; ${c.uncredited.join(', ')}` : '' })
}

/** Where the pilot supplies a correction whose omission blocks the comparison. */
const BLOCKING_HINT: Record<CorrectionKind, (headwindKt: number) => string> = {
  wind: (kt) => translate(kt < 0 ? 'perf.hint.tailwind' : 'perf.hint.wind'),
  slope: () => translate('perf.hint.slope'),
  surface: () => translate('perf.hint.surface'),
}
const UNCREDITED_LABEL: Record<CorrectionKind, () => string> = {
  wind: () => translate('perf.uncredited.wind'), slope: () => translate('perf.uncredited.slope'), surface: () => translate('perf.uncredited.surface'),
}

/** Declared available distances in metres, already rounded down so a margin is never overstated. */
export type AvailableDistancesM = { readonly tora: number; readonly lda: number; readonly toda?: number }

const NOT_CREDITED: Record<S9NotCredited, () => string> = {
  headwind: () => translate('perf.notCredited.headwind'),
  'favourable-slope': () => translate('perf.notCredited.slope'),
}
const FSM_NOT_CREDITED: Record<FsmNotCredited, () => string> = {
  headwind: () => translate('perf.fsmNotCredited.headwind'),
  'favourable-slope': () => translate('perf.fsmNotCredited.slope'),
}
const FSM_ESTIMATE_MARKER = ' ESTIMATED (FSM 3/75)'
const fsmDisclosure = () => translate('perf.fsm.disclosure')
export const SLOPE_LIMIT_PERCENT = 100

const RULE_NAMES: Readonly<Record<string, MessageKey>> = {
  headwind: 'perf.rule.headwind', tailwind: 'perf.rule.tailwind', 'uphill slope': 'perf.rule.uphill', 'downhill slope': 'perf.rule.downhill',
}

/** The core's English name of an entered rule in the chosen language. */
function ruleName(name: string): string {
  const condition = /^surface \((.+)\)$/.exec(name)?.[1]
  if (condition) return translate('perf.rule.surface', { condition: useLocale().locale.value === 'de' ? translate(`apt.cond.${condition}` as MessageKey) : condition })
  const key = RULE_NAMES[name]
  return key ? translate(key) : name
}

/** An applied rule with its entered value ("Headwind 10 kt"), in the chosen language. */
function ruleLabel(row: { readonly name: string; readonly label: string }): string {
  if (useLocale().locale.value === 'en') return row.label
  return row.name.startsWith('surface') ? ruleName(row.name) : `${ruleName(row.name)}${localiseDecimal(row.label.slice(row.name.length))}`
}

/** The profile's POH correction source, worded like the core's source document. */
function pohDocument(verification: { readonly verifiedBy: string; readonly pohRevision: string } | undefined): string {
  return [translate('perf.source.pohTitle'),
    verification ? translate('perf.source.verifiedBy', { name: verification.verifiedBy }) : translate('perf.source.verifiedProfile'),
    verification ? `POH ${verification.pohRevision}` : translate('perf.source.noRevision')].join(', ')
}

/**
 * Corrected distances for one operation from the accepted aircraft-manual rules.
 * Returns an explicit unavailable reason whenever the source, a pilot input or the raw
 * distance is missing; raw distances are never silently substituted.
 */
export function presentCorrectedOperation(
  operation: Operation,
  group: GroupAssessment | null,
  sources: SourceAssessment | null,
  runway: RunwayFacts | null,
  inputs: CorrectionConditions,
  available: AvailableDistancesM | null,
  safetyFactor: SafetyFactorSelection = { preset: 'poh-afm', custom: '' },
  lengthUnit?: LengthUnit,
  /** Aerodrome and runway of this operation, such as "EDDS 25"; named in the title of every result. */
  place?: string,
): CorrectedOperationPresentation {
  const title = place ? `${OPERATION_LABELS[operation]} ${place}` : OPERATION_LABELS[operation]
  const unavailable = (reason: string, rejected?: string): CorrectedOperationPresentation => {
    const omissions = [
      inputs.headwind.trim() ? [translate('perf.unavail.windNotApplied', { value: localiseDecimal(inputs.headwind) })] : [],
      inputs.slope.trim() && parseLookupNumber(inputs.slope) !== 0 ? [translate('perf.unavail.slopeNotApplied', { value: localiseDecimal(inputs.slope) })] : [],
    ].flat()
    return { operation, title, status: 'unavailable', reason: [reason, ...omissions, ...(runway ? [translate('perf.unavail.surfaceNotApplied')] : []), translate('perf.unavail.safetyNotApplied')].join(' '), ...(rejected ? { rejected } : {}) }
  }
  if (group?.status !== 'success') return unavailable(translate('perf.unavail.noBase'))
  if (sources?.status !== 'assessed') return unavailable(translate('perf.unavail.noSources'))
  for (const [text, label] of [[inputs.windAddend, 'the additive wind correction'], [inputs.surfaceAddend, 'the additive surface correction'], [inputs.slopeAddend, `the additive ${operation} slope correction`]] as const) {
    const ambiguous = ambiguousCommaMessage(text?.trim() ?? '', label)
    if (ambiguous) return unavailable(`${localizeCoreText(ambiguous)} ${translate('perf.unavail.nothingApplied')}`)
  }
  const windFactorText = inputs.windFactor?.trim() ?? ''
  const windAddendText = inputs.windAddend?.trim() ?? ''
  const windAddend = windAddendText ? parseLookupNumber(windAddendText, true) : null
  const windSource = inputs.windSource?.trim() ?? ''
  const windFactor = windFactorText ? parseLookupNumber(windFactorText) : null
  if (windFactorText && windAddendText) return unavailable(translate('perf.unavail.windBoth'))
  if ((windFactorText || windAddendText || windSource) && (!windSource || (windFactorText ? windFactor === null || windFactor <= 0 : windAddend === null))) return unavailable(translate('perf.unavail.windIncomplete'))
  const pilotWind = windFactor !== null || windAddend !== null
  const surfaceFactorText = inputs.surfaceFactor?.trim() ?? ''
  const surfaceAddendText = inputs.surfaceAddend?.trim() ?? ''
  const surfaceAddend = surfaceAddendText ? parseLookupNumber(surfaceAddendText, true) : null
  const surfaceSource = inputs.surfaceSource?.trim() ?? ''
  const surfaceFactor = surfaceFactorText ? parseLookupNumber(surfaceFactorText) : null
  if (surfaceFactorText && surfaceAddendText) return unavailable(translate('perf.unavail.surfaceBoth'))
  if ((surfaceFactorText || surfaceAddendText || surfaceSource) && (!surfaceSource || (surfaceFactorText ? surfaceFactor === null || surfaceFactor <= 0 : surfaceAddend === null))) return unavailable(translate('perf.unavail.surfaceIncomplete'))
  const pilotSurface = surfaceFactor !== null || surfaceAddend !== null
  const slopeFactorText = inputs.slopeFactor?.trim() ?? ''
  const slopeAddendText = inputs.slopeAddend?.trim() ?? ''
  const slopeAddend = slopeAddendText ? parseLookupNumber(slopeAddendText, true) : null
  const slopeSource = inputs.slopeSource?.trim() ?? ''
  const slopeFactor = slopeFactorText ? parseLookupNumber(slopeFactorText) : null
  if (slopeFactorText && slopeAddendText) return unavailable(translate('perf.unavail.slopeBoth', { operation: operationLower(operation) }))
  if ((slopeFactorText || slopeAddendText || slopeSource) && (!slopeSource || (slopeFactorText ? slopeFactor === null || slopeFactor <= 0 : slopeAddend === null))) return unavailable(translate('perf.unavail.slopeIncomplete', { operation: operationLower(operation) }))
  const pilotSlope = slopeFactor !== null || slopeAddend !== null
  if (inputs.windOrder && !['after-ground', 'before-ground'].includes(inputs.windOrder)) return unavailable(translate('perf.unavail.windOrder'))
  if (inputs.groundOrder && !['surface-first', 'slope-first'].includes(inputs.groundOrder)) return unavailable(translate('perf.unavail.groundOrder'))
  const rows = sources.corrections.filter((row) => row.operation === operation)
  const manual = rows.filter((row) => row.selected && TECNAM_S9_SOURCE_IDS.includes(row.selected.id) && !(pilotWind && row.correction === 'wind') && !(pilotSurface && row.correction === 'surface') && !(pilotSlope && row.correction === 'slope'))
  const fsm = operation === 'takeoff' ? rows.filter((row) => row.selected?.estimate && !(pilotSurface && row.correction === 'surface') && !(pilotSlope && row.correction === 'slope')) : []
  const estimating = fsm.length > 0
  const pohRows = rows.filter((row) => row.selected?.pohProfile && !(pilotWind && row.correction === 'wind') && !(pilotSurface && row.correction === 'surface') && !(pilotSlope && row.correction === 'slope'))
  if (!runway) return unavailable(translate('perf.unavail.saveRunway'))

  const headwindKt = parseLookupNumber(inputs.headwind)
  const slopePercent = parseLookupNumber(inputs.slope)
  const inputErrors = [
    ...(headwindKt === null ? [translate('perf.unavail.enterHeadwind')] : []),
    ...(slopePercent === null || Math.abs(slopePercent) >= SLOPE_LIMIT_PERCENT ? [translate('perf.unavail.enterSlope')] : []),
  ]
  if (headwindKt === null || slopePercent === null || inputErrors.length) return unavailable(inputErrors.join(' '))

  const [roll, over50] = group.distances
  if (!roll || !over50) return unavailable(translate('perf.unavail.incompleteRows'))
  let result: { groundRoll: number; distanceOver50ft: number; notCredited: readonly string[] }
  if (estimating) {
    const estimate = estimateFsmTakeoff({
      groundRoll: roll.distance, distanceOver50ft: over50.distance,
      surface: fsm.some((row) => row.correction === 'surface') ? `${runway.surface.type}:${runway.surface.condition}` : 'paved:dry',
      ...(runway.surface.depthCm !== undefined ? { depthCm: runway.surface.depthCm } : {}),
      ...(runway.surface.snowType !== undefined ? { snowType: runway.surface.snowType } : {}),
      ...(runway.surface.dampConfirmed ? { dampConfirmed: true } : {}),
      headwindKt: 0,
      slopePercent: fsm.some((row) => row.correction === 'slope') ? slopePercent : 0,
    })
    if (estimate.status === 'unsupported') return unavailable(estimate.reason === 'depth' ? translate(isSnowCondition(runway.surface.type, runway.surface.condition) ? 'perf.unavail.fsmSnow' : 'perf.unavail.fsmWater') : translate(estimate.reason === 'damp-confirmation' ? 'perf.unavail.fsmDamp' : 'perf.unavail.fsmNoRow'))
    result = estimate
  } else {
    result = { groundRoll: roll.distance, distanceOver50ft: over50.distance, notCredited: [] }
  }
  if (manual.length) {
    const corrected = applyTecnamS9Corrections({
      operation, groundRoll: result.groundRoll, distanceOver50ft: result.distanceOver50ft,
      surface: manual.some((row) => row.correction === 'surface') && runway.surface.type === 'paved' ? 'paved' : 'grass',
      headwindKt: manual.some((row) => row.correction === 'wind') ? headwindKt : 0,
      slopePercent: manual.some((row) => row.correction === 'slope') ? slopePercent : 0,
    })
    result = { ...corrected, notCredited: [...result.notCredited, ...corrected.notCredited] }
  }
  let poh: Extract<PohEvaluation, { status: 'applied' }> | null = null
  const pohPhase = sources.profile.pohCorrections?.[operation]
  if (pohRows.length && pohPhase) {
    const evaluated = evaluatePohCorrections(operation, pohPhase, pohRows.map((row) => row.correction), {
      headwindKt, slopePercent, surfaceCondition: runway.surface.condition, surfaceType: runway.surface.type,
    }, result)
    if (evaluated.status === 'invalid') return unavailable(localizeCoreText(evaluated.reason))
    poh = evaluated
    result = { ...result, groundRoll: evaluated.groundRoll, distanceOver50ft: evaluated.distanceOver50ft }
  }
  if (estimating && !pilotWind && !manual.some((row) => row.correction === 'wind') && !pohRows.some((row) => row.correction === 'wind') && headwindKt > 0) {
    result = { ...result, notCredited: [...result.notCredited, 'headwind'] }
  }
  const applyGroundCorrection = (kind: 'surface' | 'slope'): boolean => {
    const factor = kind === 'surface' ? surfaceFactor : slopeFactor
    const addend = kind === 'surface' ? surfaceAddend : slopeAddend
    if (factor === null && addend === null) return true
    const groundRoll = factor !== null ? result.groundRoll * factor : result.groundRoll + addend!
    const distanceOver50ft = result.distanceOver50ft - result.groundRoll + groundRoll
    if (!Number.isFinite(groundRoll) || !Number.isFinite(distanceOver50ft) || groundRoll <= 0 || distanceOver50ft <= 0) return false
    result = { ...result, groundRoll, distanceOver50ft }
    return true
  }
  const applyWind = (): string | null => {
    if (windFactor !== null) {
      result = { ...result, groundRoll: result.groundRoll * windFactor, distanceOver50ft: result.distanceOver50ft * windFactor }
      if (!Number.isFinite(result.groundRoll) || !Number.isFinite(result.distanceOver50ft) || result.groundRoll <= 0 || result.distanceOver50ft <= 0) return translate('perf.unavail.windFactorInvalid')
    }
    if (windAddend !== null) {
      result = { ...result, groundRoll: result.groundRoll + windAddend, distanceOver50ft: result.distanceOver50ft + windAddend }
      if (!Number.isFinite(result.groundRoll) || !Number.isFinite(result.distanceOver50ft) || result.groundRoll <= 0 || result.distanceOver50ft <= 0) return translate('perf.unavail.windAddendInvalid')
    }
    return null
  }
  const windField = windFactor !== null ? 'windFactor' : 'windAddend'
  const windFirst = pilotWind && inputs.windOrder === 'before-ground'
  if (windFirst) {
    const failure = applyWind()
    if (failure) return unavailable(failure, windField)
  }
  const groundOrder = inputs.groundOrder === 'slope-first' ? ['slope', 'surface'] as const : ['surface', 'slope'] as const
  for (const kind of groundOrder) {
    if (!applyGroundCorrection(kind)) return unavailable(translate(kind === 'surface' ? 'perf.unavail.surfaceInvalid' : 'perf.unavail.slopeInvalid'), `${kind}${(kind === 'surface' ? surfaceFactor : slopeFactor) !== null ? 'Factor' : 'Addend'}`)
  }
  if (!windFirst) {
    const failure = applyWind()
    if (failure) return unavailable(failure, windField)
  }
  const manualFactor = rows.some((row) => row.selected && TECNAM_S9_SOURCE_IDS.includes(row.selected.id)) ? TECNAM_S9_RULES[operation].inServiceFactor : null
  const osf: OperationalSafetyFactorInput = { preset: safetyFactor.preset, pohMandatedFactor: manualFactor === null ? {} : { [operation]: manualFactor } }
  if (safetyFactor.preset === 'custom') {
    const custom = parseLookupNumber(safetyFactor.custom)
    if (custom === null || custom < OSF_MIN || custom > OSF_MAX) return unavailable(translate('perf.unavail.customFactor', { min: localisedFixed(OSF_MIN), max: localisedFixed(OSF_MAX) }))
    osf.customMultiplier = custom
  }
  const factor = resolveOsf(osf, operation)
  if (!Number.isFinite(result.groundRoll * factor) || !Number.isFinite(result.distanceOver50ft * factor)) return unavailable(translate('perf.unavail.range'))
  const threshold = osfThreshold(osf, operation)
  const up = (value: number) => `${formatNumber(Math.ceil(value), 0)} m${formatFeetSuffix(value, 'up', lengthUnit)}`
  const selected = estimating ? fsm[0]!.selected! : manual[0]?.selected ?? pohRows[0]?.selected
  const sourceId = estimating ? 'fsm' : selected?.id ?? ''
  const missingOther = rows.filter((row) => !manual.includes(row) && !fsm.includes(row) && !pohRows.includes(row) && !(row.correction === 'wind' && pilotWind) && !(row.correction === 'surface' && pilotSurface) && !(row.correction === 'slope' && pilotSlope) && (row.correction !== 'wind' || headwindKt < 0 || !estimating)).map((row) => row.correction)
  const pohMissing = poh ? [...new Set(poh.missing.map((item) => item.kind))] : []
  // A level runway needs no slope correction, so none can be missing for it.
  const missing = [...missingOther, ...pohMissing.filter((kind) => !missingOther.includes(kind))].filter((kind) => !(kind === 'slope' && slopePercent === 0))
  // A total-distance rule leaves the ground roll uncorrected, which matters only where the roll is compared (TORA with a TODA).
  const rollWithheldBy = poh?.rollWithheldBy ?? []
  const rollBenefitIgnored = poh?.rollBenefitIgnored ?? []
  const pohRollGap = rollWithheldBy.length > 0 && operation === 'takeoff' && available?.toda !== undefined
  const ruleNames = (rows: readonly { readonly name: string }[]) => [...new Set(rows.map((row) => ruleName(row.name)))]
  const omissionContext = { operation, headwindKt, slopePercent, surface: runway.surface }
  const notCreditedKinds = new Set<CorrectionKind>(result.notCredited.map((item) => item === 'headwind' ? 'wind' : 'slope'))
  const outcomes = [...missing.filter((kind) => !notCreditedKinds.has(kind)).map((kind) => [kind, classifyOmittedCorrection(kind, omissionContext)] as const), ...[...notCreditedKinds].map((kind) => [kind, 'conservative-omission' as const] as const)]
  const omissions = outcomes.filter(([, outcome]) => outcome !== 'applied')
  const blocking = omissions.find(([, outcome]) => outcome === 'blocking-omission')?.[0] ?? null
  const explained = ruleNames(rollBenefitIgnored).map((name) => translate('perf.uncredited.rollBenefit', { name }))
  const uncredited = [
    ...outcomes.filter(([, outcome]) => outcome === 'conservative-omission').map(([kind]) => UNCREDITED_LABEL[kind]()),
    ...explained,
  ]
  const withheld = blocking !== null ? BLOCKING_HINT[blocking](headwindKt) : pohRollGap ? translate('perf.hint.rollGap') : null
  const withheldDetail = blocking !== null
    ? { rollOnly: false, correction: blocking, label: blocking === 'wind' ? (headwindKt < 0 ? 'tailwind correction' : 'wind correction') : `${blocking} correction` }
    : rollWithheldBy.length ? { rollOnly: true, correction: null, label: translate('perf.withheld.rollLabel', { names: ruleNames(rollWithheldBy).join(` ${translate('mbp.result.and')} `) }) } : null
  const partial = pilotSurface || pilotSlope || pilotWind || omissions.length > 0 || rollWithheldBy.length > 0 || rollBenefitIgnored.length > 0
  const marker = ' ESTIMATED (CAA SSL 07)'
  const extrapolated = ' ESTIMATED — EXTRAPOLATED (+20 % penalty)'
  const markers = (rows: typeof group.distances) =>
    (rows.some(row => row.lowerAxisCaps.length) ? ` ${LOWER_AXIS_ESTIMATE}` : '') + (rows.some(row => row.extrapolation) ? extrapolated : '') + (rows.some(row => row.provenance === 'estimated') ? marker : '')
  const baseRollMarker = markers([roll])
  const over50Marker = markers([over50])
  const windMarker = windFactor !== null ? ' [UNVERIFIED PILOT-ENTERED WIND FACTOR]' : windAddend !== null ? ' [UNVERIFIED PILOT-ENTERED WIND ADDEND]' : ''
  const surfaceMarker = surfaceFactor !== null ? ' [UNVERIFIED PILOT-ENTERED SURFACE FACTOR]' : surfaceAddend !== null ? ' [UNVERIFIED PILOT-ENTERED SURFACE ADDEND]' : ''
  const slopeMarker = slopeFactor !== null ? ' [UNVERIFIED PILOT-ENTERED SLOPE FACTOR]' : slopeAddend !== null ? ' [UNVERIFIED PILOT-ENTERED SLOPE ADDEND]' : ''
  const cite = (refs: readonly string[]) => (refs.length ? ` [POH: ${refs.join('; ')}]` : '')
  const unique = (refs: readonly string[]) => [...new Set(refs)]
  const pohRollMarker = poh ? cite(unique(poh.applied.filter((row) => row.appliesTo !== 'total').map((row) => row.reference))) + (rollWithheldBy.length || rollBenefitIgnored.length ? ` ${translate('perf.marker.rollNotCorrected', { rules: unique([...rollWithheldBy, ...rollBenefitIgnored].map((row) => row.reference)).join('; ') })}` : '') : ''
  const pohOver50Marker = poh ? cite(unique(poh.applied.map((row) => row.reference))) : ''
  const rollMarker = baseRollMarker + (estimating ? FSM_ESTIMATE_MARKER : '') + windMarker + surfaceMarker + slopeMarker + pohRollMarker
  const correctedOver50Marker = markers([roll, over50]) + (estimating ? FSM_ESTIMATE_MARKER : '') + windMarker + surfaceMarker + slopeMarker + pohOver50Marker
  const na = translate('perf.common.notAvailable')
  const rel = translate(windFirst ? 'perf.note.relAfterWind' : 'perf.note.relBeforeWind')
  const comparison = compareWithRunway(operation, Math.ceil(result.distanceOver50ft * factor), Math.ceil(result.groundRoll * factor), available, lengthUnit, rollMarker)
  return {
    operation, title, status: 'applied', partial, pilotEntered: pilotSurface || pilotSlope || pilotWind, withheld: withheldDetail,
    finalM: { groundRoll: Math.ceil(result.groundRoll * factor), distanceOver50ft: Math.ceil(result.distanceOver50ft * factor) },
    source: selected?.pohProfile ? `${pohDocument(sources.profile.pohVerification)}; ${pohReferences(pohPhase!).join('; ')}` : selected ? `${selected.document.title}, ${selected.document.identifier}, ${selected.document.revision}; ${selected.section}${estimating && manual.length ? `; ${manual[0]!.selected!.document.title}, ${manual[0]!.selected!.document.revision}; ${manual[0]!.selected!.section}` : ''}` : translate(pilotSurface ? 'perf.source.pilotSurface' : pilotSlope ? 'perf.source.pilotSlope' : pilotWind ? 'perf.source.pilotWind' : 'perf.source.none', { operation: operationLower(operation) }),
    rows: [
      { label: phaseLabel(roll.phase), raw: `${formatNumberUp(roll.distance)} m${formatFeetSuffix(roll.distance, 'up', lengthUnit)}${baseRollMarker}`, corrected: up(result.groundRoll) + rollMarker, factored: up(result.groundRoll * factor) + rollMarker },
      { label: phaseLabel(over50.phase), raw: `${formatNumberUp(over50.distance)} m${formatFeetSuffix(over50.distance, 'up', lengthUnit)}${over50Marker}`, corrected: up(result.distanceOver50ft) + correctedOver50Marker, factored: up(result.distanceOver50ft * factor) + correctedOver50Marker },
    ],
    comparison: withheld ? { ...comparison, status: comparison.status === 'insufficient' ? 'insufficient' : 'unavailable', required: comparison.required + correctedOver50Marker, margin: na, difference: na, uncredited, explained,
      summary: comparison.status === 'insufficient' ? `${comparison.summary} ${translate('perf.cmp.notEvery', { withheld })}` : translate('perf.cmp.withheld', { withheld }) }
      : { ...comparison, required: comparison.required + correctedOver50Marker, margin: comparison.margin === na ? comparison.margin : comparison.margin + correctedOver50Marker, difference: comparison.difference === na ? comparison.difference : comparison.difference + correctedOver50Marker, uncredited, explained },
    safetyFactor: `${formatFactorDown(factor)} (${manualFactor === null && safetyFactor.preset === 'poh-afm' ? translate('perf.osf.baseline') : SAFETY_FACTOR_PRESETS.find((p) => p.value === safetyFactor.preset)!.label})`,
    safetyFactorWarning: isOsfBelowMinimum(osf, operation)
      ? translate('perf.osf.warning', { factor: formatFactorDown(factor), threshold: formatFactorDown(threshold), basis: manualFactor === null ? translate('perf.osf.basisRegulatory') : translate('perf.osf.basisGreater', { manual: num(manualFactor) }) })
      : null,
    notes: [
      translate('perf.note.final', { factor: formatFactorDown(factor), manual: manualFactor === null ? '' : translate('perf.note.inService', { value: num(manualFactor) }) }),
      ...(poh ? [translate('perf.note.poh', {
        who: sources.profile.pohVerification ? translate('perf.note.pohVerifiedBy', { by: sources.profile.pohVerification.verifiedBy, revision: sources.profile.pohVerification.pohRevision }) : translate('perf.note.pohVerified'),
        rules: poh.applied.length ? poh.applied.map((row) => translate('perf.note.pohRule', { label: ruleLabel(row), factor: formatFactorDown(row.factor), target: translate(row.appliesTo === 'total' ? 'perf.note.targetTotal' : row.appliesTo === 'all' ? 'perf.note.targetAll' : 'perf.note.targetRoll'), reference: row.reference })).join('; ') : translate('perf.note.pohNoRule'),
      })] : []),
      ...(poh ? poh.notCredited.map((item) => `${translate(item === 'headwind' ? 'perf.note.pohNoHeadwind' : Number(inputs.slope) > 0 ? 'perf.note.pohNoUphill' : 'perf.note.pohNoDownhill')} ${item === 'headwind' ? translate('perf.unavail.windNotApplied', { value: localiseDecimal(inputs.headwind) }) : translate('perf.unavail.slopeNotApplied', { value: localiseDecimal(inputs.slope) })}`) : []),
      ...(poh ? poh.missing.map((item) => translate('perf.note.reasonNotApplied', { reason: localizeCoreText(item.reason) })) : []),
      ...(rollWithheldBy.length ? [translate('perf.note.rollWithheld', { references: unique(rollWithheldBy.map((row) => row.reference)).join('; '), names: ruleNames(rollWithheldBy).join(` ${translate('mbp.result.and')} `), gap: pohRollGap ? ` ${translate('perf.note.rollGap')}` : '' })] : []),
      ...(rollBenefitIgnored.length ? [translate('perf.note.rollBenefitIgnored', { names: ruleNames(rollBenefitIgnored).join(` ${translate('mbp.result.and')} `), references: unique(rollBenefitIgnored.map((row) => row.reference)).join('; ') })] : []),
      ...(estimating ? [fsmDisclosure()] : []),
      ...(estimating && runway.surface.depthCm !== undefined && runway.surface.snowType !== undefined && fsm.some((row) => row.correction === 'surface') && isSnowCondition(runway.surface.type, runway.surface.condition)
        ? [translate(runway.surface.type === 'grass' ? (runway.surface.snowType === 'powder' ? 'perf.note.fsmSnowGrassPowder' : 'perf.note.fsmSnowGrassNormal') : (runway.surface.snowType === 'powder' ? 'perf.note.fsmSnowPavedPowder' : 'perf.note.fsmSnowPavedNormal'), { depth: num(runway.surface.depthCm) })] : []),
      ...(estimating && runway.surface.depthCm !== undefined && !isSnowCondition(runway.surface.type, runway.surface.condition) && fsm.some((row) => row.correction === 'surface') && isDepthCondition(runway.surface.type, runway.surface.condition)
        ? [translate('perf.note.fsmWater', { depth: num(runway.surface.depthCm) })] : []),
      ...(estimating && runway.surface.dampConfirmed && fsm.some((row) => row.correction === 'surface') && isDampGrassCondition(runway.surface.type, runway.surface.condition)
        ? [translate('perf.note.fsmDamp')] : []),
      ...(pilotSurface && pilotSlope ? [translate('perf.note.groundOrder', { order: translate(inputs.groundOrder === 'slope-first' ? 'perf.note.orderSlopeFirst' : 'perf.note.orderSurfaceFirst'), rel }) ] : []),
      ...(surfaceFactor !== null ? [translate('perf.note.surfaceFactor', { factor: num(surfaceFactor), source: surfaceSource, rel })] : []),
      ...(surfaceAddend !== null ? [translate('perf.note.surfaceAddend', { addend: num(surfaceAddend), source: surfaceSource, rel })] : []),
      ...(slopeFactor !== null ? [translate('perf.note.slopeFactor', { operation: operationLower(operation), factor: num(slopeFactor), slope: localiseDecimal(inputs.slope), source: slopeSource })] : []),
      ...(slopeAddend !== null ? [translate('perf.note.slopeAddend', { operation: operationLower(operation), addend: num(slopeAddend), slope: localiseDecimal(inputs.slope), source: slopeSource, rel })] : []),
      ...(windFirst ? [translate('perf.note.windFirst')] : []),
      ...(windAddend !== null ? [translate('perf.note.windAddend', { addend: num(windAddend), headwind: localiseDecimal(inputs.headwind), source: windSource, when: translate(windFirst ? 'perf.note.before' : 'perf.note.after') })] : []),
      ...(windFactor !== null ? [translate('perf.note.windFactor', { factor: num(windFactor), headwind: localiseDecimal(inputs.headwind), source: windSource })] : []),
      ...(missing.length ? [[
        translate('perf.note.incomplete', { list: missing.map((kind) => translate(`perf.missing.${kind}`)).join(', ') }),
        ...(missing.includes('wind') ? [translate('perf.unavail.windNotApplied', { value: localiseDecimal(inputs.headwind) })] : []),
        ...(missingOther.includes('surface') && operation === 'takeoff' && isSnowCondition(runway.surface.type, runway.surface.condition) ? [translate('perf.note.missingSnow', {
          type: translate(runway.surface.type === 'grass' ? 'perf.surfaceLower.grass' : runway.surface.type === 'paved' ? 'perf.surfaceLower.paved' : 'perf.surfaceLower.unpaved'),
          entered: translate('perf.note.snowEntered', {
            type: translate(runway.surface.snowType === undefined ? 'perf.snow.noType' : runway.surface.snowType === 'powder' ? 'perf.snow.powder' : 'perf.snow.normal'),
            depth: runway.surface.depthCm === undefined ? translate('perf.snow.noDepth') : translate('perf.snow.depthCm', { depth: num(runway.surface.depthCm) }),
          }),
        })] : []),
        ...(missingOther.includes('surface') && operation === 'takeoff' && !isSnowCondition(runway.surface.type, runway.surface.condition) && isDepthCondition(runway.surface.type, runway.surface.condition) ? [translate('perf.note.missingWater', {
          what: translate(runway.surface.condition === 'slush' ? 'perf.water.slush' : 'perf.water.standing'),
          entered: runway.surface.depthCm === undefined ? translate('perf.water.noneEntered') : translate('perf.water.enteredCm', { depth: num(runway.surface.depthCm) }),
        })] : []),
        ...(missingOther.includes('surface') && operation === 'takeoff' && isDampGrassCondition(runway.surface.type, runway.surface.condition) ? [translate('perf.note.missingDamp')] : []),
        ...(missing.includes('slope') ? [translate('perf.unavail.slopeNotApplied', { value: localiseDecimal(inputs.slope) })] : []),
        translate('perf.note.determine'),
      ].join(' ')] : []),
      ...result.notCredited.map((item) => `${(fsm.some((row) => row.correction === (item === 'headwind' ? 'wind' : 'slope')) || (item === 'headwind' && estimating && !manual.some((row) => row.correction === 'wind')) ? FSM_NOT_CREDITED[item as FsmNotCredited] : NOT_CREDITED[item as S9NotCredited])()} ${item === 'headwind' ? translate('perf.unavail.windNotApplied', { value: localiseDecimal(inputs.headwind) }) : translate('perf.unavail.slopeNotApplied', { value: localiseDecimal(inputs.slope) })}`),
      ...(operation === 'landing' && sourceId.startsWith('tecnam-s9-') ? [translate('perf.note.s9Landing')] : []),
      translate('perf.note.check'),
    ],
  }
}

/**
 * Compares the final distance over 50 ft with TORA (take-off) or LDA (landing). Equal distances are sufficient with zero margin.
 */
export function compareWithRunway(operation: Operation, requiredM: number, rollM: number, available: AvailableDistancesM | null, lengthUnit?: LengthUnit, rollMarker = ''): RunwayComparison {
  const takeoff = operation === 'takeoff'
  const useToda = takeoff && available?.toda !== undefined
  const availableLabel = takeoff ? (useToda ? 'TODA' : 'TORA') : 'LDA'
  const availableM = available ? (takeoff ? (available.toda ?? available.tora) : available.lda) : null
  const required = `${formatNumber(requiredM, 0)} m${formatFeetSuffix(requiredM, 'up', lengthUnit)}`
  const na = translate('perf.common.notAvailable')
  if (availableM === null || !Number.isFinite(availableM) || availableM <= 0) {
    return { status: 'unavailable', availableLabel, required, available: na, margin: na, difference: na, uncredited: [],
      summary: translate('perf.cmp.laNotAvailable', { label: availableLabel }) }
  }
  const { absolute, percent } = safetyMargin(availableM, requiredM)
  // With a clearway the 50 ft distance may use TODA, but the ground roll must still fit TORA.
  const rollFits = !useToda || rollM <= available!.tora
  const sufficient = absolute >= 0 && rollFits
  const signed = `${formatSignedMargin(absolute)} m${formatFeetSuffix(absolute, 'margin', lengthUnit)}`
  const pct = percent === null ? '' : ` (${formatSignedMargin(percent)} %)`
  return {
    status: sufficient ? 'sufficient' : 'insufficient', availableLabel, required,
    available: `${formatNumberDown(availableM)} m${formatFeetSuffix(availableM, 'down', lengthUnit)}`, margin: `${signed}${pct}`, difference: signed, uncredited: [],
    summary: sufficient
      ? translate('perf.cmp.sufficient', { label: availableLabel })
      : !rollFits ? translate('perf.cmp.rollExceeds', { roll: formatNumber(rollM, 0), marker: rollMarker, tora: formatNumberDown(available!.tora) })
      : translate('perf.cmp.insufficient', { label: availableLabel }),
  }
}
