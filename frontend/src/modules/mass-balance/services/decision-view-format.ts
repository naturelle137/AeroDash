import { LB_TO_KG } from '@/core/logic/unit-conversion-constants'
import type { ArmUnit, MassUnit } from '@/core/domain/units'
import type { CorrectedOperationPresentation } from '@/modules/performance/services/corrected-distances'
import type { DecisionBlock, DecisionRow, MissingInput } from '@/core/logic/decision-view'
import { formatFuelConservative, formatMassConservative } from '@/core/logic/display-rounding'
import { ARM_DISPLAY_DECIMALS, armToDisplay, massToDisplay } from '@/core/logic/mb-display-units'
import { formatFuelVolume, type FuelVolumeUnit, type LengthUnit } from '@/core/logic/unit-preferences'
import { formatFeetSuffix, formatNumber } from '@/modules/performance/services/performance-presentation'
import type { MessageKey } from '@/shared/i18n/catalogue'
import { useLocale } from '@/shared/i18n/locale'
import { localizeNumberText } from '@/shared/i18n/number-text'
import { translate } from '@/shared/i18n/translate'

/** Unit of the fuel row: the one the pilot entered. Kilograms when no volume density applies. */
export type FuelDisplay = { readonly unit: 'kg' } | { readonly unit: 'lb' } | { readonly unit: FuelVolumeUnit; readonly densityKgPerL: number }

export interface DecisionUnits {
  readonly mass: MassUnit
  readonly arm: ArmUnit
  readonly runwayDistance: LengthUnit
  readonly fuel: FuelDisplay
}

export type DisplayRow =
  | {
    readonly id: string
    readonly label: string
    readonly state: 'ok' | 'failing'
    readonly value: string
    /** e.g. "MTOM 1 000.0 kg" or "fwd 0.940 m – aft 1.200 m". */
    readonly limit: string
    /** e.g. "100.0 kg spare" or "exceeds by 58 kg". */
    readonly difference: string
  }
  | { readonly id: string; readonly label: string; readonly state: 'statement-ok' | 'statement-failing'; readonly text: string }
  | { readonly id: string; readonly label: string; readonly state: 'missing'; readonly input: MissingInput; readonly text: string }

export interface DisplayBlock {
  readonly id: string
  readonly title: string
  readonly caption: readonly string[]
  readonly rows: readonly DisplayRow[]
  readonly groupNotes?: Readonly<Record<string, string>>
  readonly alternative?: { readonly name: string; readonly tightestRowId: string }
}

type Direction = 'up' | 'down'
const snap = (n: number) => Number(n.toPrecision(12))
const round = (n: number, decimals: number, direction: Direction) => (direction === 'up' ? formatMassConservative(n, decimals) : formatFuelConservative(n, decimals))
const grouped = (text: string) => formatNumber(Number(text), text.includes('.') ? text.split('.')[1]!.length : 0)

function massText(kg: number, unit: MassUnit, direction: Direction): string {
  return `${grouped(round(massToDisplay(kg, unit), 1, direction))} ${unit}`
}

function distanceText(m: number, unit: LengthUnit, direction: Direction): string {
  return `${grouped(round(m, 0, direction))} m${formatFeetSuffix(m, direction === 'up' ? 'up' : 'down', unit)}`
}

function fuelText(kg: number, display: FuelDisplay, direction: Direction): string {
  if (display.unit === 'kg' || display.unit === 'lb') return `${grouped(round(display.unit === 'lb' ? kg / LB_TO_KG : kg, 1, direction))} ${display.unit}`
  return localizeNumberText(formatFuelVolume(kg, display.densityKgPerL, display.unit, direction))
}

function armText(m: number, unit: ArmUnit, direction: Direction | 'nearest'): string {
  const decimals = ARM_DISPLAY_DECIMALS[unit]
  const shown = armToDisplay(m, unit)
  return `${formatNumber(direction === 'nearest' ? Number(shown.toFixed(decimals)) : Number(round(shown, decimals, direction)), decimals)} ${unit}`
}

type Measure = (n: number, direction: Direction) => string

/** The value that must stay beneath its limit rounds up and the limit down, so a rounded pair never reads better than the exact one. */
function pairTexts(
  value: number, limit: number, margin: number, direction: 'max' | 'min', measure: Measure,
): { value: string; limit: string; difference: string } {
  const failing = margin < 0
  const [valueRound, limitRound]: [Direction, Direction] = direction === 'max' ? ['up', 'down'] : ['down', 'up']
  const size = measure(Math.abs(margin), failing ? 'up' : 'down')
  return {
    value: measure(value, valueRound),
    limit: measure(limit, limitRound),
    difference: translate(failing ? (direction === 'max' ? 'mbp.decision.exceeds' : 'mbp.decision.short') : 'mbp.decision.spare', { size }),
  }
}

// The pure core names rows, blocks and missing inputs in English. Rows and blocks are keyed by their
// stable ids and missing inputs by their label, so the display layer chooses the language.
const ROW_LABELS: Readonly<Record<string, MessageKey>> = {
  tom: 'mbp.decision.row.tom', 'landing-mass': 'mbp.decision.row.landingMass', 'cg-takeoff': 'mbp.decision.row.cgTakeoff',
  'cg-landing': 'mbp.decision.row.cgLanding', 'burn-path': 'mbp.decision.row.burnPath', fuel: 'mbp.decision.row.fuel',
  'ramp-mass': 'mbp.decision.row.rampMass', mzfm: 'mbp.decision.row.zeroFuel', tod: 'mbp.decision.row.tod', ld: 'mbp.decision.row.ld', tor: 'mbp.decision.row.tor', lr: 'mbp.decision.row.lr',
}

const LIMIT_LABELS: Readonly<Record<string, MessageKey>> = {
  trip: 'mbp.decision.limit.trip', 'trip + reserve': 'mbp.decision.limit.tripReserve',
  alternate: 'mbp.decision.limit.alternate', reserve: 'mbp.decision.limit.reserve', extra: 'mbp.decision.limit.extra', 'station limit': 'mbp.decision.limit.station',
  taxi: 'mbp.decision.limit.taxi', 'maximum ramp mass': 'mbp.decision.limit.ramp',
}

const MISSING_INPUTS: Readonly<Record<string, MessageKey>> = {
  'mass within the envelope range': 'mbp.decision.in.envelopeRange', aircraft: 'mbp.decision.in.aircraft',
  'certification category': 'mbp.decision.in.category', loading: 'mbp.decision.in.loading', 'loading within limits': 'mbp.decision.in.withinLimits',
  'takeoff inside the envelope': 'mbp.decision.in.takeoffInside', 'fuel planning method': 'mbp.decision.in.fuelMethod',
  'trip fuel': 'mbp.decision.in.tripFuel', 'average consumption': 'mbp.decision.in.consumption',
  'trip duration': 'mbp.decision.in.tripDuration', reserve: 'mbp.decision.in.reserve', 'extra fuel': 'mbp.decision.in.extraFuel', 'taxi fuel': 'mbp.decision.in.taxiFuel',
  'saved runway': 'mbp.decision.in.savedRunway', 'destination aerodrome': 'mbp.decision.in.destination',
  'pressure altitude': 'mbp.decision.in.pressureAltitude', temperature: 'mbp.decision.in.temperature',
  'takeoff wind component': 'mbp.decision.in.takeoffWind', 'landing wind component': 'mbp.decision.in.landingWind',
  'takeoff runway slope': 'mbp.decision.in.takeoffSlope', 'landing runway slope': 'mbp.decision.in.landingSlope',
  'aircraft performance data': 'mbp.decision.in.performanceData',
  'applicable aircraft-manual corrections': 'mbp.decision.in.corrections',
  'TORA of the saved runway': 'mbp.decision.in.tora', 'LDA of the saved runway': 'mbp.decision.in.lda',
  'LDA of the destination runway': 'mbp.decision.in.destinationLda', 'fuel on board': 'mbp.decision.in.fuelOnBoard',
  'burn sequence': 'mbp.decision.in.burnSequence', 'alternate runway': 'mbp.decision.in.alternateRunway',
  'alternate fuel': 'mbp.decision.in.alternateFuel', 'time to alternate': 'mbp.decision.in.alternateTime',
  runway: 'mbp.decision.in.rwy.runway', 'ICAO indicator': 'mbp.decision.in.rwy.icao', 'airport name': 'mbp.decision.in.rwy.airportName',
  'runway designator': 'mbp.decision.in.rwy.designator', 'runway heading': 'mbp.decision.in.rwy.heading', TORA: 'mbp.decision.in.rwy.tora',
  'TORA unit': 'mbp.decision.in.rwy.toraUnit', LDA: 'mbp.decision.in.rwy.lda', 'LDA unit': 'mbp.decision.in.rwy.ldaUnit',
  TODA: 'mbp.decision.in.rwy.toda', ASDA: 'mbp.decision.in.rwy.asda', 'runway slope': 'mbp.decision.in.rwy.slope',
  'field elevation': 'mbp.decision.in.rwy.elevation', 'field elevation unit': 'mbp.decision.in.rwy.elevationUnit',
  'surface type': 'mbp.decision.in.rwy.surfaceType', 'surface condition': 'mbp.decision.in.rwy.surfaceCondition',
  'tailwind correction': 'mbp.decision.in.tailwindCorrection', 'wind correction': 'mbp.decision.in.windCorrection',
  'slope correction': 'mbp.decision.in.slopeCorrection', 'surface correction': 'mbp.decision.in.surfaceCorrection',
  'departure wind and runway heading': 'mbp.decision.in.departureWind',
  'takeoff conditions inside the POH table range': 'mbp.decision.in.takeoffRange',
  'alternate QNH': 'mbp.decision.in.alternateQnh',
  'alternate temperature': 'mbp.decision.in.alternateTemperature',
  'alternate wind and runway heading': 'mbp.decision.in.alternateWind',
  'declared slope of the alternate runway': 'mbp.decision.in.alternateSlope',
  'alternate conditions inside the POH table range': 'mbp.decision.in.alternateRange',
  'takeoff conditions': 'mbp.decision.in.takeoffConditions',
  'LDA of the alternate runway': 'mbp.decision.in.alternateLda',
  'destination QNH': 'mbp.decision.in.destinationQnh',
  'destination temperature': 'mbp.decision.in.destinationTemperature',
  'destination wind and runway heading': 'mbp.decision.in.destinationWind',
  'declared slope of the destination runway': 'mbp.decision.in.destinationSlope',
  'destination conditions inside the POH table range': 'mbp.decision.in.destinationRange',
  'aircraft performance data at the destination': 'mbp.decision.in.destinationData',
  'aircraft performance data at the alternate': 'mbp.decision.in.alternateData',
  'verified aircraft profile': 'mbp.decision.in.verifiedProfile',
  'POH climb table': 'mbp.decision.in.climbTable',
  'POH climb speed': 'mbp.decision.in.climbSpeed',
  'POH climb table covering these conditions': 'mbp.decision.in.climbTableRange',
  'obstacle height above the aerodrome elevation (saved runway)': 'mbp.decision.in.obstacleElevation',
}

const lookup = (table: Readonly<Record<string, MessageKey>>, text: string): string => (table[text] ? translate(table[text]) : text)

/** A missing input's label: a known name, the withheld ground-roll rule, or the core's own words. */
function missingInput(label: string): string {
  const rule = /^(.+) correction for the ground roll \(aircraft profile\)$/.exec(label)
  if (rule) return translate('perf.withheld.rollLabel', { names: rule[1]! })
  const station = /^load of (.+)$/s.exec(label)
  if (station) return translate('mbp.decision.in.stationLoad', { name: station[1]! })
  const variation = /^magnetic variation of (.+)$/s.exec(label)
  if (variation) return translate('mbp.decision.in.variation', { aerodrome: variation[1]! })
  const profile = /^(.+) \(aircraft profile\)$/s.exec(label)
  return profile ? translate('mbp.decision.in.profile', { name: lookup(MISSING_INPUTS, profile[1]!) }) : lookup(MISSING_INPUTS, label)
}

function describeRow(row: DecisionRow, units: DecisionUnits): DisplayRow {
  if (row.kind === 'obstacle') {
    const { outcome } = row
    const unit = units.runwayDistance
    const label = translate('mbp.decision.obstacle.label', {
      description: row.description, height: distanceText(row.obstacleHeightM, unit, 'up'), past: distanceText(row.pastEndM, unit, 'down'), basis: row.basis,
    })
    if (outcome.kind === 'missing') return { id: row.id, label, state: 'missing', input: outcome.input, text: translate('mbp.decision.missing', { input: missingInput(outcome.input.label) }) }
    if (outcome.kind === 'within-tod') return { id: row.id, label, state: 'statement-failing', text: translate('mbp.decision.obstacle.withinTod') }
    // The aircraft's height rounds down and the obstacle's up, so a rounded row never reads better than the exact one.
    const margin = snap(outcome.marginM)
    const shown = outcome.above ? `+${distanceText(margin, unit, 'down')}` : `−${distanceText(-margin, unit, 'up')}`
    const text = translate('mbp.decision.obstacle.estimate', { aircraft: distanceText(outcome.aircraftHeightM, unit, 'down'), margin: shown })
    return { id: row.id, label, state: outcome.above ? 'statement-ok' : 'statement-failing', text: outcome.above ? text : translate('mbp.decision.obstacle.notAbove', { text }) }
  }
  const labelKey = ROW_LABELS[row.id]
  const label = labelKey ? translate(labelKey) : row.label
  switch (row.kind) {
    case 'missing':
      return { id: row.id, label, state: 'missing', input: row.input, text: translate('mbp.decision.missing', { input: missingInput(row.input.label) }) }
    case 'burn-path':
      return {
        id: row.id, label, state: row.inside ? 'statement-ok' : 'statement-failing',
        text: translate(row.inside ? 'mbp.decision.burnInside' : 'mbp.decision.burnOutside'),
      }
    case 'cg': {
      const { arm } = units
      const text = {
        value: armText(row.armM, arm, 'nearest'),
        limit: translate('mbp.decision.cgLimits', { fwd: armText(row.forwardLimitM, arm, 'up'), aft: armText(row.aftLimitM, arm, 'down') }),
      }
      const margin = row.failing
        ? row.armM < row.forwardLimitM ? translate('mbp.decision.cgForward', { size: armText(-row.margin, arm, 'up') })
          : row.armM > row.aftLimitM ? translate('mbp.decision.cgAft', { size: armText(-row.margin, arm, 'up') }) : translate('mbp.decision.cgOutside')
        : translate('mbp.decision.cgNearer', { size: armText(row.margin, arm, 'down') })
      // The CG limits apply at the mass stated in the mass row above, which is not repeated here.
      return { id: row.id, label, state: row.failing ? 'failing' : 'ok', ...text, difference: margin }
    }
    case 'pair': {
      const quantity = row.unit ? 'station' : row.id === 'fuel' ? 'fuel' : row.id === 'tom' || row.id === 'ramp-mass' || row.id === 'landing-mass' || row.id === 'mzfm' ? 'mass' : 'distance'
      const measure: Measure = quantity === 'station' ? (n, d) => `${grouped(round(n, 1, d))} ${row.unit}`
        : quantity === 'fuel' ? (n, d) => fuelText(n, units.fuel, d)
        : quantity === 'mass' ? (n, d) => massText(n, units.mass, d) : (n, d) => distanceText(n, units.runwayDistance, d)
      const text = pairTexts(row.value, row.limit, snap(row.margin), row.direction, measure)
      const nothingToSpare = !row.failing && row.margin === 0
      // A real mass margin below one display step must not read as none.
      const margin = quantity === 'mass' ? massToDisplay(snap(row.margin), units.mass) : null
      if (margin !== null && margin > 0 && margin < 0.1) text.difference = translate('mbp.decision.spare', { size: `${localizeNumberText('<0.1')} ${units.mass}` })
      // Every addend rounds up like the total, so a rounded sum never reads lighter than the exact one.
      const parts = row.parts?.map((part) => ({ label: part.label, text: measure(part.value, 'up') }))
      // Independently rounded addends do not always add up to the rounded total.
      const displayedNumber = (value: string) => {
        const [number = ''] = value.split(' ')
        return number.startsWith('<') ? NaN : Number(useLocale().locale.value === 'de' ? number.replace(/\./g, '').replace(',', '.') : number.replace(/,/g, ''))
      }
      const displayedSum = parts?.reduce((sum, part) => sum + displayedNumber(part.text), 0)
      const equals = displayedSum !== undefined && Number.isFinite(displayedSum) && Math.abs(displayedSum - displayedNumber(text.limit)) < 1e-8
      const limit = parts
        ? `${parts.map((part) => `${lookup(LIMIT_LABELS, part.label)} ${part.text}`).join(' + ')} ${equals ? '=' : '≈'} ${text.limit}`
        : `${lookup(LIMIT_LABELS, row.limitLabel)} ${text.limit}`
      return {
        id: row.id, label, state: row.failing ? 'failing' : 'ok', value: text.value,
        limit, difference: nothingToSpare ? translate('mbp.decision.atLimit') : text.difference,
      }
    }
  }
}

/** Runway block title as the view builds it: "Runway", "Runway: EDDF 07L", optionally " · landing: EDDM". */
function blockTitle(block: DecisionBlock): string {
  if (block.id === 'load') return translate('mbp.decision.block.load')
  if (block.id === 'fuel') return translate('mbp.decision.block.fuel')
  const { title } = block
  const other = /^(Alternate|Destination) · landing: (.+)$/s.exec(title)
  if (other) return translate(other[1] === 'Alternate' ? 'mbp.decision.block.alternate' : 'mbp.decision.block.destination', { place: other[2]! })
  const match = /^Runway(?:: (.+?))?(?: · landing: (.+))?$/s.exec(title)
  // The view words the planned runway's title itself.
  if (!match) return title
  const named = match[1] === undefined ? translate('mbp.decision.runway') : translate('mbp.decision.runwayNamed', { name: match[1] })
  return match[2] === undefined ? named : `${named}${translate('mbp.decision.landingAt', { place: match[2] })}`
}

const CAPTION_NOTES: Readonly<Record<string, MessageKey>> = {
  'includes pilot-entered corrections (unverified)': 'mbp.decision.cap.pilotCorrections',
  'headwind not credited': 'mbp.decision.cap.headwindNotCredited',
  'favourable slope not credited': 'mbp.decision.cap.slopeNotCredited',
}

const CAPTION_SEGMENTS: readonly (readonly [RegExp, MessageKey, readonly string[]])[] = [
  [/^Takeoff mass (.+)$/s, 'mbp.decision.cap.takeoffMass', ['value']],
  [/^landing mass (.+)$/s, 'mbp.decision.cap.landingMass', ['value']],
  [/^PA (.+)$/s, 'mbp.decision.cap.pa', ['value']],
  [/^temperature (.+)$/s, 'mbp.decision.cap.temperature', ['value']],
  [/^takeoff headwind component (.+) kt$/s, 'mbp.decision.cap.takeoffHeadwind', ['value']],
  [/^landing headwind component (.+) kt$/s, 'mbp.decision.cap.landingHeadwind', ['value']],
  [/^surface (.+)$/s, 'mbp.decision.cap.surface', ['value']],
  [/^safety factor takeoff (.+), landing (.+)$/s, 'mbp.decision.cap.safety', ['takeoff', 'landing']],
]

const SURFACES: Readonly<Record<string, MessageKey>> = {
  Paved: 'mbp.decision.surface.paved', Grass: 'mbp.decision.surface.grass', Other: 'mbp.decision.surface.other',
}

function captionSegment(segment: string): string {
  for (const [pattern, key, names] of CAPTION_SEGMENTS) {
    const match = pattern.exec(segment)
    if (!match) continue
    const params = Object.fromEntries(names.map((name, i) => [name, localizeNumberText(match[i + 1]!)]))
    if (key === 'mbp.decision.cap.surface') {
      const [kind, ...rest] = (match[1] ?? '').split(', ')
      params.value = [lookup(SURFACES, kind ?? ''), ...rest].join(', ')
    }
    return translate(key, params)
  }
  return segment.split(', ').map((note) => lookup(CAPTION_NOTES, note)).join(', ')
}

export function captionLine(line: string): string {
  const reserve = /^Reserve: (\d+(?:\.\d+)?) min$/.exec(line)
  if (reserve) return translate('mbp.decision.reserve', { minutes: localizeNumberText(reserve[1]!) })
  const extra = /^Extra: (\d+(?:\.\d+)?) min$/.exec(line)
  if (extra) return translate('mbp.decision.extra', { minutes: localizeNumberText(extra[1]!) })
  const alternate = /^Time to alternate: (\d+(?:\.\d+)?) min$/.exec(line)
  if (alternate) return translate('mbp.decision.alternateTime', { minutes: localizeNumberText(alternate[1]!) })
  return line.split(' · ').map(captionSegment).join(' · ')
}

/** Display-ready blocks; the visible text and the accessible text come from this one result. */
export function describeDecisionBlocks(blocks: readonly DecisionBlock[], units: DecisionUnits): DisplayBlock[] {
  return blocks.map((block) => ({
    id: block.id, title: blockTitle(block), ...(block.alternative ? { alternative: block.alternative } : {}), caption: block.caption.map(captionLine), ...(block.groupNotes ? { groupNotes: block.groupNotes } : {}),
    rows: block.rows.map((row) => describeRow(row, units)),
  }))
}

/** Carry estimate markings from each calculated distance to the paired answer using it. */
/** Load and fuel pairs computed from a fuel load that is only an estimate say so at the pair. */
export function markEstimatedFuelRows(blocks: readonly DisplayBlock[]): DisplayBlock[] {
  const mark = translate('mbp.estimate.mark')
  return blocks.map((block) => block.id !== 'load' && block.id !== 'fuel' ? block : {
    ...block,
    rows: block.rows.map((row) => 'value' in row && row.value ? { ...row, value: `${row.value} ${mark}` } : row),
  })
}

export function markEstimatedRunwayRows(
  blocks: DisplayBlock[], corrected: readonly CorrectedOperationPresentation[],
  landings: Readonly<Record<string, CorrectedOperationPresentation | null>> = {},
): DisplayBlock[] {
  const collect = (operations: readonly CorrectedOperationPresentation[]) => {
    const markers = new Map<string, string>()
    for (const operation of operations) {
      if (operation.status !== 'applied') continue
      for (const [index, row] of operation.rows.entries()) {
        const id = operation.operation === 'takeoff' ? (index === 0 ? 'tor' : 'tod') : (index === 0 ? 'lr' : 'ld')
        const estimates = row.factored.match(/ESTIMATED(?: \([^)]*\)| — EXTRAPOLATED \([^)]*\))?/g)
        if (estimates?.length) markers.set(id, [...new Set(estimates)].join(' · '))
      }
    }
    return markers
  }
  const byBlock = new Map([['runway', collect(corrected)], ...Object.entries(landings).map(([id, item]) => [id, collect(item ? [item] : [])] as const)])
  return blocks.map(block => ({ ...block, rows: block.rows.map(row => {
    const marker = byBlock.get(block.id)?.get(row.id)
    return marker && (row.state === 'ok' || row.state === 'failing') ? { ...row, value: `${row.value} ${marker}` } : row
  }) }))
}
