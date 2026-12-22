import { classifyOmittedCorrection, type CorrectionKind, type Operation, type RunwayFacts, type SourceAssessment } from '@/core/logic/performance.correction-sources'
import { isOsfBelowMinimum, osfThreshold, OSF_MAX, OSF_MIN, resolveOsf, safetyMargin } from '@/core/logic/performance.safety-factor'
import type { OperationalSafetyFactorInput, OsfPreset } from '@/core/domain/performance.math-types'
import { applyTecnamS9Corrections, TECNAM_S9_RULES, TECNAM_S9_SOURCE_IDS, type S9NotCredited } from '@/core/logic/performance.tecnam-s9-corrections'
import { isDampGrassCondition, isDepthCondition, isSnowCondition } from '@/core/logic/manual-runway'
import { estimateFsmTakeoff, type FsmNotCredited } from '@/core/logic/performance.fsm-estimates'
import { evaluatePohCorrections, pohReferences, type PohEvaluation } from '@/core/logic/performance.poh-corrections'
import { OPERATION_LABELS } from './correction-source-messages'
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
export const SAFETY_FACTOR_PRESETS: readonly { value: OsfPreset; label: string }[] = [
  { value: 'poh-afm', label: 'Manual (in-service factor)' },
  { value: 'easa-standard', label: 'EASA standard (1.25 take-off, 1.43 landing)' },
  { value: 'short-field', label: 'Short field (1.25 take-off, 1.15 landing)' },
  { value: 'custom', label: 'Custom (1.00–3.00)' },
]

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
  readonly summary: string
}

/** One text line of required, declared and difference; empty when no comparison is shown. */
export function comparisonLine(c: RunwayComparison): string {
  if (c.status === 'unavailable') return ''
  return `Required ${c.required} · ${c.availableLabel} ${c.available} · difference ${c.margin}${c.uncredited?.length ? `; ${c.uncredited.join(', ')}` : ''}.`
}

/** Where the pilot supplies a correction whose omission blocks the comparison. */
const BLOCKING_HINT: Record<CorrectionKind, (headwindKt: number) => string> = {
  wind: (kt) => kt < 0 ? 'tailwind correction missing — enter the POH tailwind correction as a manual wind multiplier or additive correction with its source' : 'wind correction missing — enter the POH wind correction with its source',
  slope: () => 'slope correction missing — enter the POH slope correction as a manual slope multiplier or additive correction with its source',
  surface: () => 'surface correction missing — enter the POH surface correction for the saved runway surface with its source',
}
const UNCREDITED_LABEL: Record<CorrectionKind, string> = { wind: 'headwind not credited', slope: 'favourable slope not credited', surface: 'dry paved surface not credited' }

/** Declared available distances in metres, already rounded down so a margin is never overstated. */
export type AvailableDistancesM = { readonly tora: number; readonly lda: number; readonly toda?: number }

const NOT_CREDITED: Record<S9NotCredited, string> = {
  headwind: 'Headwind is not credited: the manual states no range for it.',
  'favourable-slope': 'Favourable slope is not credited: the manual states no range for it.',
}
const FSM_NOT_CREDITED: Record<FsmNotCredited, string> = {
  headwind: 'Headwind is not credited: FSM 3/75 gives no take-off headwind credit.',
  'favourable-slope': 'Favourable slope is not credited: FSM 3/75 states no slope range.',
}
const FSM_ESTIMATE_MARKER = ' ESTIMATED (FSM 3/75)'
const FSM_DISCLOSURE = 'Estimate from LBA FSM 3/75, not from the aircraft manual and not validated by it. The POH surface baseline is unknown; dry paved adds nothing. FSM does not credit downhill slope or headwind and supplies no wind correction. The source applies its percentages to total distance; this ground-roll adaptation can understate that surcharge and is not conservative against it.'
export const SLOPE_LIMIT_PERCENT = 100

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
      ['Wind component', inputs.headwind, 'kt'], ['Runway slope', inputs.slope, '%'],
    ].flatMap(([label, value, unit]) => {
      return value!.trim() ? [`${label} ${value} ${unit} was not applied.`] : []
    })
    return { operation, title, status: 'unavailable', reason: [reason, ...omissions, ...(runway ? ['The saved runway surface was not applied.'] : []), 'The selected safety factor was not applied. Do not use the uncorrected base distances for runway assessment; determine the applicable corrections and safety factor independently from the aircraft manual.'].join(' '), ...(rejected ? { rejected } : {}) }
  }
  if (group?.status !== 'success') return unavailable('No base distance for this operation, so nothing can be corrected.')
  if (sources?.status !== 'assessed') return unavailable('Correction sources cannot be assessed for this profile. Distances stay uncorrected.')
  for (const [text, label] of [[inputs.windAddend, 'the additive wind correction'], [inputs.surfaceAddend, 'the additive surface correction'], [inputs.slopeAddend, `the additive ${operation} slope correction`]] as const) {
    const ambiguous = ambiguousCommaMessage(text?.trim() ?? '', label)
    if (ambiguous) return unavailable(`${ambiguous} Nothing was applied.`)
  }
  const windFactorText = inputs.windFactor?.trim() ?? ''
  const windAddendText = inputs.windAddend?.trim() ?? ''
  const windAddend = windAddendText ? parseLookupNumber(windAddendText, true) : null
  const windSource = inputs.windSource?.trim() ?? ''
  const windFactor = windFactorText ? parseLookupNumber(windFactorText) : null
  if (windFactorText && windAddendText) return unavailable('Enter either a manual wind multiplier or an additive wind correction, not both.')
  if ((windFactorText || windAddendText || windSource) && (!windSource || (windFactorText ? windFactor === null || windFactor <= 0 : windAddend === null))) return unavailable('Enter a positive manual wind multiplier and its source, or an additive wind correction and its source, or clear all fields.')
  const pilotWind = windFactor !== null || windAddend !== null
  const surfaceFactorText = inputs.surfaceFactor?.trim() ?? ''
  const surfaceAddendText = inputs.surfaceAddend?.trim() ?? ''
  const surfaceAddend = surfaceAddendText ? parseLookupNumber(surfaceAddendText, true) : null
  const surfaceSource = inputs.surfaceSource?.trim() ?? ''
  const surfaceFactor = surfaceFactorText ? parseLookupNumber(surfaceFactorText) : null
  if (surfaceFactorText && surfaceAddendText) return unavailable('Enter either a surface multiplier or an additive correction, not both.')
  if ((surfaceFactorText || surfaceAddendText || surfaceSource) && (!surfaceSource || (surfaceFactorText ? surfaceFactor === null || surfaceFactor <= 0 : surfaceAddend === null))) return unavailable('Enter a positive manual surface multiplier or an additive correction and its source and section, or clear all fields.')
  const pilotSurface = surfaceFactor !== null || surfaceAddend !== null
  const slopeFactorText = inputs.slopeFactor?.trim() ?? ''
  const slopeAddendText = inputs.slopeAddend?.trim() ?? ''
  const slopeAddend = slopeAddendText ? parseLookupNumber(slopeAddendText, true) : null
  const slopeSource = inputs.slopeSource?.trim() ?? ''
  const slopeFactor = slopeFactorText ? parseLookupNumber(slopeFactorText) : null
  if (slopeFactorText && slopeAddendText) return unavailable(`Enter either a ${operation} slope multiplier or an additive correction, not both.`)
  if ((slopeFactorText || slopeAddendText || slopeSource) && (!slopeSource || (slopeFactorText ? slopeFactor === null || slopeFactor <= 0 : slopeAddend === null))) return unavailable(`Enter a positive manual ${operation} slope multiplier or an additive correction and its source, or clear all fields.`)
  const pilotSlope = slopeFactor !== null || slopeAddend !== null
  if (inputs.windOrder && !['after-ground', 'before-ground'].includes(inputs.windOrder)) return unavailable('Select a valid wind correction order.')
  if (inputs.groundOrder && !['surface-first', 'slope-first'].includes(inputs.groundOrder)) return unavailable('Select a valid ground correction order.')
  const rows = sources.corrections.filter((row) => row.operation === operation)
  const manual = rows.filter((row) => row.selected && TECNAM_S9_SOURCE_IDS.includes(row.selected.id) && !(pilotWind && row.correction === 'wind') && !(pilotSurface && row.correction === 'surface') && !(pilotSlope && row.correction === 'slope'))
  const fsm = operation === 'takeoff' ? rows.filter((row) => row.selected?.estimate && !(pilotSurface && row.correction === 'surface') && !(pilotSlope && row.correction === 'slope')) : []
  const estimating = fsm.length > 0
  const pohRows = rows.filter((row) => row.selected?.pohProfile && !(pilotWind && row.correction === 'wind') && !(pilotSurface && row.correction === 'surface') && !(pilotSlope && row.correction === 'slope'))
  if (!runway) return unavailable('Save the manual runway to select its surface correction.')

  const headwindKt = parseLookupNumber(inputs.headwind)
  const slopePercent = parseLookupNumber(inputs.slope)
  const inputErrors = [
    ...(headwindKt === null ? ['Enter the headwind component in knots (negative for tailwind; 0 for calm).'] : []),
    ...(slopePercent === null || Math.abs(slopePercent) >= SLOPE_LIMIT_PERCENT ? ['Enter the runway slope in percent (positive uphill in the direction of use; 0 for level), between -100 and 100.'] : []),
  ]
  if (headwindKt === null || slopePercent === null || inputErrors.length) return unavailable(inputErrors.join(' '))

  const [roll, over50] = group.distances
  if (!roll || !over50) return unavailable('Raw distance rows are incomplete.')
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
    if (estimate.status === 'unsupported') return unavailable(estimate.reason === 'depth' ? (isSnowCondition(runway.surface.type, runway.surface.condition) ? 'FSM 3/75 covers snow only for an explicitly selected type and a depth above 0 and at most 5 cm (normal / moist) or 8 cm (powder).' : 'FSM 3/75 covers standing water and slush only for an explicit depth above 0 and at most 1 cm.') : estimate.reason === 'damp-confirmation' ? 'FSM 3/75 covers wet grass only after you confirm damp grass without standing water.' : 'FSM 3/75 has no unambiguous row for this runway surface condition.')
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
    if (evaluated.status === 'invalid') return unavailable(evaluated.reason)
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
      if (!Number.isFinite(result.groundRoll) || !Number.isFinite(result.distanceOver50ft) || result.groundRoll <= 0 || result.distanceOver50ft <= 0) return 'Manual wind multiplier produces an invalid distance.'
    }
    if (windAddend !== null) {
      result = { ...result, groundRoll: result.groundRoll + windAddend, distanceOver50ft: result.distanceOver50ft + windAddend }
      if (!Number.isFinite(result.groundRoll) || !Number.isFinite(result.distanceOver50ft) || result.groundRoll <= 0 || result.distanceOver50ft <= 0) return 'Manual additive wind correction produces an invalid distance.'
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
    if (!applyGroundCorrection(kind)) return unavailable(`Manual ${kind} correction produces an invalid distance.`, `${kind}${(kind === 'surface' ? surfaceFactor : slopeFactor) !== null ? 'Factor' : 'Addend'}`)
  }
  if (!windFirst) {
    const failure = applyWind()
    if (failure) return unavailable(failure, windField)
  }
  const manualFactor = rows.some((row) => row.selected && TECNAM_S9_SOURCE_IDS.includes(row.selected.id)) ? TECNAM_S9_RULES[operation].inServiceFactor : null
  const osf: OperationalSafetyFactorInput = { preset: safetyFactor.preset, pohMandatedFactor: manualFactor === null ? {} : { [operation]: manualFactor } }
  if (safetyFactor.preset === 'custom') {
    const custom = parseLookupNumber(safetyFactor.custom)
    if (custom === null || custom < OSF_MIN || custom > OSF_MAX) return unavailable(`Enter the custom safety factor between ${OSF_MIN.toFixed(2)} and ${OSF_MAX.toFixed(2)}.`)
    osf.customMultiplier = custom
  }
  const factor = resolveOsf(osf, operation)
  if (!Number.isFinite(result.groundRoll * factor) || !Number.isFinite(result.distanceOver50ft * factor)) return unavailable('Corrected distances exceed the supported numeric range.')
  const threshold = osfThreshold(osf, operation)
  const up = (value: number) => `${formatNumber(Math.ceil(value), 0)} m${formatFeetSuffix(value, 'up', lengthUnit)}`
  const selected = estimating ? fsm[0]!.selected! : manual[0]?.selected ?? pohRows[0]?.selected
  const sourceId = estimating ? 'fsm' : selected?.id ?? ''
  const comparison = compareWithRunway(operation, Math.ceil(result.distanceOver50ft * factor), Math.ceil(result.groundRoll * factor), available, lengthUnit)
  const missingOther = rows.filter((row) => !manual.includes(row) && !fsm.includes(row) && !pohRows.includes(row) && !(row.correction === 'wind' && pilotWind) && !(row.correction === 'surface' && pilotSurface) && !(row.correction === 'slope' && pilotSlope) && (row.correction !== 'wind' || headwindKt < 0 || !estimating)).map((row) => row.correction)
  const pohMissing = poh ? [...new Set(poh.missing.map((item) => item.kind))] : []
  const missing = [...missingOther, ...pohMissing.filter((kind) => !missingOther.includes(kind))]
  // A total-distance rule leaves the ground roll uncorrected, which matters only where the roll is compared (TORA with a TODA).
  const rollWithheldBy = poh?.rollWithheldBy ?? []
  const rollBenefitIgnored = poh?.rollBenefitIgnored ?? []
  const pohRollGap = rollWithheldBy.length > 0 && operation === 'takeoff' && available?.toda !== undefined
  const ruleNames = (rows: readonly { readonly name: string }[]) => [...new Set(rows.map((row) => row.name))]
  const omissionContext = { operation, headwindKt, slopePercent, surface: runway.surface }
  const notCreditedKinds = new Set<CorrectionKind>(result.notCredited.map((item) => item === 'headwind' ? 'wind' : 'slope'))
  const outcomes = [...missing.filter((kind) => !notCreditedKinds.has(kind)).map((kind) => [kind, classifyOmittedCorrection(kind, omissionContext)] as const), ...[...notCreditedKinds].map((kind) => [kind, 'conservative-omission' as const] as const)]
  const omissions = outcomes.filter(([, outcome]) => outcome !== 'applied')
  const blocking = omissions.find(([, outcome]) => outcome === 'blocking-omission')?.[0] ?? null
  const uncredited = [
    ...outcomes.filter(([, outcome]) => outcome === 'conservative-omission').map(([kind]) => UNCREDITED_LABEL[kind]),
    ...ruleNames(rollBenefitIgnored).map((name) => `${name} not credited to the ground roll`),
  ]
  const withheld = blocking !== null ? BLOCKING_HINT[blocking](headwindKt) : pohRollGap ? 'ground roll is not corrected by a total-distance POH rule, so the TORA check is unavailable' : null
  const withheldDetail = blocking !== null
    ? { rollOnly: false, correction: blocking, label: blocking === 'wind' ? (headwindKt < 0 ? 'tailwind correction' : 'wind correction') : `${blocking} correction` }
    : rollWithheldBy.length ? { rollOnly: true, correction: null, label: `${ruleNames(rollWithheldBy).join(' and ')} correction for the ground roll (aircraft profile)` } : null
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
  const pohRollMarker = poh ? cite(unique(poh.applied.filter((row) => row.appliesTo !== 'total').map((row) => row.reference))) + (rollWithheldBy.length || rollBenefitIgnored.length ? ` [not corrected for the total-distance rule ${unique([...rollWithheldBy, ...rollBenefitIgnored].map((row) => row.reference)).join('; ')}]` : '') : ''
  const pohOver50Marker = poh ? cite(unique(poh.applied.map((row) => row.reference))) : ''
  const rollMarker = baseRollMarker + (estimating ? FSM_ESTIMATE_MARKER : '') + windMarker + surfaceMarker + slopeMarker + pohRollMarker
  const correctedOver50Marker = markers([roll, over50]) + (estimating ? FSM_ESTIMATE_MARKER : '') + windMarker + surfaceMarker + slopeMarker + pohOver50Marker
  return {
    operation, title, status: 'applied', partial, pilotEntered: pilotSurface || pilotSlope || pilotWind, withheld: withheldDetail,
    finalM: { groundRoll: Math.ceil(result.groundRoll * factor), distanceOver50ft: Math.ceil(result.distanceOver50ft * factor) },
    source: selected?.pohProfile ? `${selected.document.title}, ${selected.document.identifier}, ${selected.document.revision}; ${pohReferences(pohPhase!).join('; ')}` : selected ? `${selected.document.title}, ${selected.document.identifier}, ${selected.document.revision}; ${selected.section}${estimating && manual.length ? `; ${manual[0]!.selected!.document.title}, ${manual[0]!.selected!.document.revision}; ${manual[0]!.selected!.section}` : ''}` : pilotSurface ? 'Pilot-entered surface correction; source and applicability unverified' : pilotSlope ? `Pilot-entered ${operation} slope correction; source and applicability unverified` : pilotWind ? 'Pilot-entered wind correction; source and applicability unverified' : 'No applicable wind, surface or slope correction source',
    rows: [
      { label: roll.label, raw: `${formatNumberUp(roll.distance)} m${formatFeetSuffix(roll.distance, 'up', lengthUnit)}${baseRollMarker}`, corrected: up(result.groundRoll) + rollMarker, factored: up(result.groundRoll * factor) + rollMarker },
      { label: over50.label, raw: `${formatNumberUp(over50.distance)} m${formatFeetSuffix(over50.distance, 'up', lengthUnit)}${over50Marker}`, corrected: up(result.distanceOver50ft) + correctedOver50Marker, factored: up(result.distanceOver50ft * factor) + correctedOver50Marker },
    ],
    comparison: withheld ? { ...comparison, status: comparison.status === 'insufficient' ? 'insufficient' : 'unavailable', required: comparison.required + correctedOver50Marker, margin: 'Not available', difference: 'Not available', uncredited,
      summary: comparison.status === 'insufficient' ? comparison.summary.replace(/(final ground roll of [\d,]+ m)/, `$1${rollMarker}`) + ` Not every correction was applied: ${withheld}.` : `Comparison withheld: ${withheld}.` }
      : { ...comparison, required: comparison.required + correctedOver50Marker, margin: comparison.margin === 'Not available' ? comparison.margin : comparison.margin + correctedOver50Marker, difference: comparison.difference === 'Not available' ? comparison.difference : comparison.difference + correctedOver50Marker, uncredited,
        summary: rollMarker ? comparison.summary.replace(/(final ground roll of [\d,]+ m)/, `$1${rollMarker}`) : comparison.summary },
    safetyFactor: `${formatFactorDown(factor)} (${manualFactor === null && safetyFactor.preset === 'poh-afm' ? 'Regulatory baseline; no manual factor' : SAFETY_FACTOR_PRESETS.find((p) => p.value === safetyFactor.preset)!.label})`,
    safetyFactorWarning: isOsfBelowMinimum(osf, operation)
      ? `WARN-PF-002: safety factor ${formatFactorDown(factor)} is below the recommended minimum ${formatFactorDown(threshold)} (${manualFactor === null ? 'regulatory baseline' : `greater of the manual factor ${manualFactor} and the regulatory baseline`}). Advisory; the result is not blocked.`
      : null,
    notes: [
      `Final value = corrected distance × safety factor ${formatFactorDown(factor)}, rounded up to whole metres.${manualFactor === null ? '' : ` The manual states ${manualFactor} as its in-service factor.`}`,
      ...(poh ? [`Aircraft POH corrections from the verified profile (${sources.profile.pohVerification ? `verified by ${sources.profile.pohVerification.verifiedBy}, POH ${sources.profile.pohVerification.pohRevision}` : 'verified'}): ${poh.applied.length ? poh.applied.map((row) => `${row.label} ×${formatFactorDown(row.factor)} on ${row.appliesTo === 'total' ? 'the total distance' : row.appliesTo === 'all' ? 'all distances' : 'the ground roll'} (${row.reference})`).join('; ') : 'no entered rule applies to the current conditions'}. Rules on the same distance combine multiplicatively; the POH order is not modelled. The pilot entered these values from the manual; AeroDash does not validate them. Check the applicable aircraft manual.`] : []),
      ...(poh ? poh.notCredited.map((item) => `${item === 'headwind' ? 'Headwind' : 'Favourable slope'} is not credited: the POH corrections state no ${item === 'headwind' ? 'headwind' : `${Number(inputs.slope) > 0 ? 'uphill' : 'downhill'} slope`} rule. ${item === 'headwind' ? `Wind component ${inputs.headwind} kt` : `Runway slope ${inputs.slope} %`} was not applied.`) : []),
      ...(poh ? poh.missing.map((item) => `${item.reason} It was not applied.`) : []),
      ...(rollWithheldBy.length ? [`The ground roll is not corrected by ${unique(rollWithheldBy.map((row) => row.reference)).join('; ')}: the POH states that ${ruleNames(rollWithheldBy).join(' and ')} rule on the total distance only. The ground roll is withheld; enter the rule for all distances in the aircraft profile if the POH applies it to the roll.${pohRollGap ? ' The TORA check of the ground roll is therefore unavailable.' : ''}`] : []),
      ...(rollBenefitIgnored.length ? [`The ground roll is not credited with ${ruleNames(rollBenefitIgnored).join(' and ')} (${unique(rollBenefitIgnored.map((row) => row.reference)).join('; ')}): the POH states that rule on the total distance only, and a benefit is not assumed for the roll.`] : []),
      ...(estimating ? [FSM_DISCLOSURE] : []),
      ...(estimating && runway.surface.depthCm !== undefined && runway.surface.snowType !== undefined && fsm.some((row) => row.correction === 'surface') && isSnowCondition(runway.surface.type, runway.surface.condition)
        ? [`FSM 3/75 ${runway.surface.type === 'grass' ? 'rows 5a (grass): +20 % then' : 'row'} ${runway.surface.snowType === 'powder' ? '6c (powder snow, maximum 8 cm): +25 %' : '6b (normal / moist snow, maximum 5 cm): +50 %'} on the ground roll for the pilot-selected ${runway.surface.snowType === 'powder' ? 'powder' : 'normal / moist'} snow of ${runway.surface.depthCm} cm. Type and depth are not measured or validated by AeroDash.`] : []),
      ...(estimating && runway.surface.depthCm !== undefined && !isSnowCondition(runway.surface.type, runway.surface.condition) && fsm.some((row) => row.correction === 'surface') && isDepthCondition(runway.surface.type, runway.surface.condition)
        ? [`FSM 3/75 row 6a (standing water or slush, maximum 1 cm): +30 % on the ground roll for the pilot-entered depth of ${runway.surface.depthCm} cm. The depth is not measured or validated by AeroDash.`] : []),
      ...(estimating && runway.surface.dampConfirmed && fsm.some((row) => row.correction === 'surface') && isDampGrassCondition(runway.surface.type, runway.surface.condition)
        ? ['FSM 3/75 rows 5a and 5b (damp grass): +20 % then +10 % on the ground roll, applied because you confirmed damp grass without standing water (thumb test). AeroDash cannot verify the confirmation; percentages for the distance to 15 m are applied to the ground roll, so the result is a lower bound.'] : []),
      ...(pilotSurface && pilotSlope ? [`Pilot-entered ground correction order: ${inputs.groundOrder === 'slope-first' ? 'slope then surface' : 'surface then slope'}, after built-in corrections and ${windFirst ? 'after pilot-entered wind and before' : 'before pilot-entered wind and'} safety factors. Verify this order against the aircraft manual.`] : []),
      ...(surfaceFactor !== null ? [`Pilot-entered surface multiplier ${surfaceFactor}, source and section: ${surfaceSource}. Applied to ground roll only, after built-in corrections and ${windFirst ? 'after pilot-entered wind and before' : 'before pilot-entered wind and'} safety factors. Source, applicability and correction ordering are unverified; independently check the aircraft manual.`] : []),
      ...(surfaceAddend !== null ? [`Pilot-entered additive surface correction ${surfaceAddend} m, source and section: ${surfaceSource}. Applied to ground roll after built-in corrections and ${windFirst ? 'after pilot-entered wind and before' : 'before pilot-entered wind and'} safety factors; the airborne segment is unchanged. Source, applicability and ordering are unverified; independently check the aircraft manual.`] : []),
      ...(slopeFactor !== null ? [`Pilot-entered ${operation} slope multiplier ${slopeFactor} for ${inputs.slope} %, source: ${slopeSource}. Applied to ground roll only; the airborne segment is unchanged. Source, applicability and correction order are not verified; independently check the manual and combined corrections.`] : []),
      ...(slopeAddend !== null ? [`Pilot-entered additive ${operation} slope correction ${slopeAddend} m for ${inputs.slope} %, source and section: ${slopeSource}. Applied to ground roll after built-in corrections and ${windFirst ? 'after pilot-entered wind and before' : 'before pilot-entered wind and'} safety factors; the airborne segment is unchanged. Source, applicability and ordering are unverified; independently check the aircraft manual.`] : []),
      ...(windFirst ? ['Pilot-entered wind correction is applied before the pilot-entered ground corrections and the safety factor, as selected; verify this order against the aircraft manual.'] : []),
      ...(windAddend !== null ? [`Pilot-entered additive wind correction ${windAddend} m for ${inputs.headwind} kt, source and section: ${windSource}. Applied to both distances ${windFirst ? 'before' : 'after'} ground corrections and before the safety factor. Source, applicability and ordering are unverified; independently check the aircraft manual.`] : []),
      ...(windFactor !== null ? [`Pilot-entered wind multiplier ${windFactor} for ${inputs.headwind} kt, source: ${windSource}. Applied to both distances. Source and applicability are not verified; independently check the manual and combined corrections.`] : []),
      ...(missing.length ? [`Incomplete: no applicable correction applied for ${missing.join(', ')}.${missing.includes('wind') ? ` Wind component ${inputs.headwind} kt was not applied.` : ''}${missingOther.includes('surface') && operation === 'takeoff' && isSnowCondition(runway.surface.type, runway.surface.condition) ? ` The ${runway.surface.type} snow correction was not applied: FSM 3/75 covers it only for an explicitly selected snow type and depth above 0 and at most 5 cm (normal / moist) or 8 cm (powder); ${runway.surface.snowType === undefined ? 'no type' : `${runway.surface.snowType === 'powder' ? 'powder' : 'normal / moist'}`} and ${runway.surface.depthCm === undefined ? 'no depth' : `${runway.surface.depthCm} cm`} were entered.` : ''}${missingOther.includes('surface') && operation === 'takeoff' && !isSnowCondition(runway.surface.type, runway.surface.condition) && isDepthCondition(runway.surface.type, runway.surface.condition) ? ` The paved ${runway.surface.condition === 'slush' ? 'slush' : 'standing water'} correction was not applied: FSM 3/75 covers it only for an explicit depth above 0 and at most 1 cm${runway.surface.depthCm === undefined ? ', and none was entered' : `, and ${runway.surface.depthCm} cm was entered`}.` : ''}${missingOther.includes('surface') && operation === 'takeoff' && isDampGrassCondition(runway.surface.type, runway.surface.condition) ? ' The wet grass correction was not applied: FSM 3/75 covers it only after you confirm damp grass without standing water.' : ''}${missing.includes('slope') ? ` Runway slope ${inputs.slope} % was not applied.` : ''} Determine missing corrections independently from the aircraft manual.`] : []),
      ...result.notCredited.map((item) => `${fsm.some((row) => row.correction === (item === 'headwind' ? 'wind' : 'slope')) || (item === 'headwind' && estimating && !manual.some((row) => row.correction === 'wind')) ? FSM_NOT_CREDITED[item as FsmNotCredited] : NOT_CREDITED[item as S9NotCredited]} ${item === 'headwind' ? `Wind component ${inputs.headwind} kt` : `Runway slope ${inputs.slope} %`} was not applied.`),
      ...(operation === 'landing' && sourceId.startsWith('tecnam-s9-') ? ['The manual landing table exists for 650 kg only; lower masses use it unchanged.'] : []),
      'Check the applicable aircraft manual. This is not an operational approval or go/no-go decision.',
    ],
  }
}

/**
 * Compares the final distance over 50 ft with TORA (take-off) or LDA (landing). Equal distances are sufficient with zero margin.
 */
export function compareWithRunway(operation: Operation, requiredM: number, rollM: number, available: AvailableDistancesM | null, lengthUnit?: LengthUnit): RunwayComparison {
  const takeoff = operation === 'takeoff'
  const useToda = takeoff && available?.toda !== undefined
  const availableLabel = takeoff ? (useToda ? 'TODA' : 'TORA') : 'LDA'
  const availableM = available ? (takeoff ? (available.toda ?? available.tora) : available.lda) : null
  const required = `${formatNumber(requiredM, 0)} m${formatFeetSuffix(requiredM, 'up', lengthUnit)}`
  if (availableM === null || !Number.isFinite(availableM) || availableM <= 0) {
    return { status: 'unavailable', availableLabel, required, available: 'Not available', margin: 'Not available', difference: 'Not available', uncredited: [],
      summary: `Runway ${availableLabel} is not available, so the distance cannot be compared.` }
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
      ? `Final distance over 50 ft against the declared ${availableLabel}.`
      : !rollFits ? `Runway insufficient: the final ground roll of ${formatNumber(rollM, 0)} m exceeds the declared TORA of ${formatNumberDown(available!.tora)} m.`
      : `Runway insufficient: the final distance over 50 ft exceeds the declared ${availableLabel}.`,
  }
}
