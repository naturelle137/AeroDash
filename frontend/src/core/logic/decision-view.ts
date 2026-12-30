/**
 * Decision view for Flight Preparation. P1 Safety Core.
 *
 * Pairs each deciding value with its limit or available amount and the difference, in SI units
 * (kg, m). It forms no verdict and applies no pilot limits: a row only says whether its own
 * value lies beyond its own limit.
 */
import type { EnvelopePoint } from '../domain/aircraft.types'
import type { ManualRunwayRecord } from './manual-runway'
import { envelopeLimitsAtMass } from './mb.envelope'

/** The one input that would make a missing row computable, and where it is entered. */
export interface MissingInput {
  readonly label: string
  /** Element id of the input or its section. */
  readonly anchor: string
  /** Route that holds the input when it is not on this page, such as the aircraft profile. */
  readonly to?: string
  /** A saved runway other than the current one (such as the destination's) that holds the input; it is opened for editing first. */
  readonly runway?: ManualRunwayRecord
  /** Set when the input is a correction the aircraft profile lacks, so nothing about this flight is left to enter. */
  readonly profileCorrection?: true
}

/** An answer that is either available or missing for exactly one named input. */
export type Answer<T> = ({ readonly status: 'ok' } & T) | { readonly status: 'missing'; readonly input: MissingInput }

export interface MissingRow {
  readonly kind: 'missing'
  readonly id: string
  readonly label: string
  readonly input: MissingInput
}

/** A value that must not exceed (`max`) or must reach (`min`) a limit. */
export interface PairRow {
  readonly kind: 'pair'
  readonly id: string
  readonly label: string
  readonly limitLabel: string
  readonly direction: 'max' | 'min'
  readonly value: number
  readonly limit: number
  /** Headroom when positive; the exceedance or shortfall when negative. */
  readonly margin: number
  readonly failing: boolean
  /** The limit's addends, in order, when it is a sum the pilot should see; their sum is `limit`. */
  readonly parts?: readonly { readonly label: string; readonly value: number }[]
  /** Set when value and limit are a station's entered quantity in this unit, not SI. */
  readonly unit?: string
}

/** A CG between its forward and aft envelope limit at the mass in question. */
export interface CgRow {
  readonly kind: 'cg'
  readonly id: string
  readonly label: string
  readonly massKg: number
  readonly armM: number
  readonly forwardLimitM: number
  readonly aftLimitM: number
  /** Distance to the nearer limit when inside; negative distance beyond the violated limit when outside (0 inside a notch). */
  readonly margin: number
  readonly failing: boolean
}

export interface BurnPathRow {
  readonly kind: 'burn-path'
  readonly id: string
  readonly label: string
  readonly inside: boolean
  readonly failing: boolean
}

/** What the climb estimate says about one known obstacle. */
export type ObstacleOutcome =
  | { readonly kind: 'missing'; readonly input: MissingInput }
  | { readonly kind: 'within-tod' }
  | { readonly kind: 'estimated'; readonly aircraftHeightM: number; readonly marginM: number; readonly above: boolean }

/**
 * An obstacle with the aircraft's ESTIMATED height at it. A row whose estimate is not above the
 * obstacle fails; a row never says "clear" and forms no verdict.
 */
export interface ObstacleRow {
  readonly kind: 'obstacle'
  readonly id: string
  readonly description: string
  readonly basis: 'TODA' | 'TORA'
  /** Declared distance beyond the end of the basis. */
  readonly pastEndM: number
  /** Above the aerodrome elevation. */
  readonly obstacleHeightM: number
  readonly outcome: ObstacleOutcome
  readonly failing: boolean
}

export type DecisionRow = PairRow | CgRow | BurnPathRow | MissingRow | ObstacleRow

export interface DecisionBlock {
  readonly id: string
  readonly title: string
  /** Facts that qualify the rows, such as the reserve minutes or the runway conditions. */
  readonly caption: readonly string[]
  readonly rows: readonly DecisionRow[]
  /** Conditions of one group of rows, keyed by the id of the group's first row (`tor` for takeoff, `ld` for landing). */
  readonly groupNotes?: Readonly<Record<string, string>>
  /** Set on the takeoff of a departure direction that is not the planned one. */
  readonly alternative?: {
    /** Runway designator. */
    readonly name: string
    /** The row that speaks for the block while it is closed. */
    readonly tightestRowId: string
  }
}

export interface CgPointInput {
  readonly massKg: number
  readonly armM: number
  readonly momentKgM: number
}

/** A station loaded beyond its limit, in the unit it is entered in. */
export interface StationOverload {
  readonly index: number
  readonly name: string
  readonly value: number
  readonly limit: number
  readonly unit: string
}

export interface LoadInput {
  readonly takeoff: Answer<{ readonly point: CgPointInput }>
  /** Trip-arrival point; never the all-usable-fuel-burned point. */
  readonly landing: Answer<{ readonly point: CgPointInput }>
  readonly mtomKg: number
  /** The loaded mass before taxi against the ramp limit; absent when the takeoff mass check alone covers it. */
  readonly ramp?: { readonly massKg: number; readonly limitKg: number; readonly basis: 'ramp' | 'mtom' } | null
  /** Null when the profile states no landing limit. */
  readonly mlmKg: number | null
  readonly envelope: EnvelopePoint[]
  readonly graphType: 'arm' | 'moment'
  /** Only the exceeded limits that have no row of their own otherwise. */
  readonly zeroFuel?: { readonly massKg: number; readonly mzfmKg: number } | null
  readonly stations?: readonly StationOverload[]
  /** Whether the CG stays inside the envelope on the way to empty tanks; null without fuel to burn. */
  readonly burnPathInside: Answer<{ readonly inside: boolean }> | null
}

export interface FuelInput {
  readonly usable: Answer<{ readonly usableKg: number }>
  /** Entered taxi fuel plus trip plus reserve plus an entered extra, for either planning method. */
  readonly required: Answer<{
    readonly requiredKg: number
    readonly reserveMinutes: number | null
    /** The addends of `requiredKg`; the extra is null or absent without an entry. */
    readonly taxiKg?: number | null
    readonly tripKg?: number
    readonly reserveKg?: number | null
    readonly extraKg?: number | null
    readonly extraMinutes?: number | null
  }>
  /** Null without a planned alternate; otherwise its fuel, which is not a reserve and is never invented. */
  readonly alternate?: Answer<{ readonly alternateKg: number; readonly minutes: number | null }> | null
}

export interface RunwayInput {
  readonly id: string
  readonly title: string
  readonly caption: readonly string[]
  readonly takeoffRoll: Answer<{ readonly distanceM: number }>
  readonly takeoffDistance: Answer<{ readonly distanceM: number }>
  readonly landingDistance: Answer<{ readonly distanceM: number }>
  readonly landingRoll: Answer<{ readonly distanceM: number }>
  readonly tora: Answer<{ readonly distanceM: number }>
  /** Absent clearway: the takeoff distance is compared with TORA. */
  readonly toda: { readonly distanceM: number } | null
  readonly lda: Answer<{ readonly distanceM: number }>
  /** The obstacles saved with the runway, in the order saved. */
  readonly obstacles?: readonly ObstacleInput[]
  /** A group that answers only the landing pair, such as the planned alternate; takeoff rows are omitted. */
  readonly landingOnly?: boolean
  /** Set for a departure direction that is not the planned one, by its designator: only the takeoff rows are built. */
  readonly takeoffAlternative?: string
  /** The aerodrome, pressure altitude, temperature and surface each group of rows was calculated for. */
  readonly takeoffConditions?: string
  readonly landingConditions?: string
}

export interface ObstacleInput {
  readonly id: string
  readonly description: string
  readonly basis: 'TODA' | 'TORA'
  readonly pastEndM: number
  /** Above the aerodrome elevation. */
  readonly obstacleHeightM: number
  readonly estimate: Answer<{ readonly outcome: Exclude<ObstacleOutcome, { kind: 'missing' }> }>
}

export interface DecisionViewInput {
  readonly load: LoadInput
  /** Null for an aircraft without fuel tanks. */
  readonly fuel: FuelInput | null
  readonly runways: readonly RunwayInput[]
}

export interface DecisionView {
  readonly blocks: readonly DecisionBlock[]
}

function pair(
  id: string, label: string, limitLabel: string, direction: 'max' | 'min', value: number, limit: number,
): PairRow {
  const margin = direction === 'max' ? limit - value : value - limit
  return { kind: 'pair', id, label, limitLabel, direction, value, limit, margin, failing: margin < 0 }
}

const missing = (id: string, label: string, input: MissingInput): MissingRow => ({ kind: 'missing', id, label, input })

function cgRow(id: string, label: string, point: CgPointInput, load: LoadInput): CgRow | MissingRow {
  const limits = envelopeLimitsAtMass(load.envelope, load.graphType, point.massKg, { arm: point.armM, moment: point.momentKgM })
  if (!limits) return missing(id, label, { label: 'mass within the envelope range', anchor: 'prep-card-mb' })
  const { forwardArm: forward, aftArm: aft, inside } = limits
  // Between the two limits but outside the envelope (a notch of a non-convex shape): no distance applies.
  const margin = inside
    ? Math.min(point.armM - forward, aft - point.armM)
    : point.armM < forward ? point.armM - forward : point.armM > aft ? aft - point.armM : 0
  return { kind: 'cg', id, label, massKg: point.massKg, armM: point.armM, forwardLimitM: forward, aftLimitM: aft, margin, failing: !inside }
}

function loadBlock(load: LoadInput): DecisionBlock {
  const rows: DecisionRow[] = []
  const { takeoff, landing } = load
  if (load.ramp) rows.push(pair('ramp-mass', 'Mass before taxi', load.ramp.basis === 'ramp' ? 'maximum ramp mass' : 'MTOM', 'max', load.ramp.massKg, load.ramp.limitKg))
  rows.push(takeoff.status === 'ok'
    ? pair('tom', 'Takeoff mass (TOM)', 'MTOM', 'max', takeoff.point.massKg, load.mtomKg)
    : missing('tom', 'Takeoff mass (TOM)', takeoff.input))
  const landingLimit = load.mlmKg ?? load.mtomKg
  rows.push(landing.status === 'ok'
    ? pair('landing-mass', 'Landing mass (trip arrival)', load.mlmKg === null ? 'MTOM' : 'MLM', 'max', landing.point.massKg, landingLimit)
    : missing('landing-mass', 'Landing mass (trip arrival)', landing.input))
  rows.push(takeoff.status === 'ok' ? cgRow('cg-takeoff', 'CG at takeoff', takeoff.point, load) : missing('cg-takeoff', 'CG at takeoff', takeoff.input))
  rows.push(landing.status === 'ok' ? cgRow('cg-landing', 'CG at landing (trip arrival)', landing.point, load) : missing('cg-landing', 'CG at landing (trip arrival)', landing.input))
  const burn = load.burnPathInside
  if (burn) {
    rows.push(burn.status === 'ok'
      ? { kind: 'burn-path', id: 'burn-path', label: 'Burn path to empty tanks', inside: burn.inside, failing: !burn.inside }
      : missing('burn-path', 'Burn path to empty tanks', burn.input))
  }
  if (load.zeroFuel) rows.push(pair('mzfm', 'Zero fuel mass', 'MZFM', 'max', load.zeroFuel.massKg, load.zeroFuel.mzfmKg))
  for (const s of load.stations ?? []) {
    rows.push({ ...pair(`station-limit-${s.index}`, s.name, 'station limit', 'max', s.value, s.limit), unit: s.unit })
  }
  return { id: 'load', title: 'Load', caption: [], rows }
}

function fuelBlock(fuel: FuelInput): DecisionBlock {
  const label = 'Usable fuel on board'
  const caption: string[] = []
  let row: DecisionRow
  if (fuel.usable.status !== 'ok') row = missing('fuel', label, fuel.usable.input)
  else if (fuel.required.status !== 'ok') row = missing('fuel', label, fuel.required.input)
  else {
    const { requiredKg, reserveMinutes } = fuel.required
    const reserveKg = fuel.required.reserveKg ?? null
    const extraKg = fuel.required.extraKg ?? null
    const extraMinutes = fuel.required.extraMinutes ?? null
    const taxiKg = fuel.required.taxiKg ?? null
    const tripKg = fuel.required.tripKg ?? requiredKg - (taxiKg ?? 0) - (reserveKg ?? 0) - (extraKg ?? 0)
    const alternate = fuel.alternate ?? null
    if (alternate && alternate.status !== 'ok') {
      row = missing('fuel', label, alternate.input)
    } else if (!alternate && extraKg === null && taxiKg === null) {
      row = pair('fuel', label, reserveKg === null && reserveMinutes === null ? 'trip' : 'trip + reserve', 'min', fuel.usable.usableKg, requiredKg)
    } else {
      const parts = [
        ...(taxiKg === null ? [] : [{ label: 'taxi', value: taxiKg }]),
        { label: 'trip', value: tripKg },
        ...(alternate ? [{ label: 'alternate', value: alternate.alternateKg }] : []),
        ...(reserveKg === null ? [] : [{ label: 'reserve', value: reserveKg }]),
        ...(extraKg === null ? [] : [{ label: 'extra', value: extraKg }]),
      ]
      row = { ...pair('fuel', label, parts.map((p) => p.label).join(' + '), 'min', fuel.usable.usableKg, requiredKg + (alternate?.alternateKg ?? 0)), parts }
      if (alternate && alternate.minutes !== null) caption.push(`Time to alternate: ${alternate.minutes} min`)
    }
    if (reserveMinutes !== null) caption.push(`Reserve: ${reserveMinutes} min`)
    if (extraMinutes !== null) caption.push(`Extra: ${extraMinutes} min`)
  }
  return { id: 'fuel', title: 'Fuel', caption, rows: [row] }
}

/**
 * The takeoff row nearest to or furthest beyond its limit: a failing distance first, then a failing obstacle,
 * then an input still to be entered, then the smallest spare share of the runway.
 */
function tightestRow(rows: readonly DecisionRow[]): string {
  const share = (row: PairRow) => row.margin / row.limit
  const pairs = rows.filter((row): row is PairRow => row.kind === 'pair').sort((a, b) => share(a) - share(b))
  const chosen = pairs.find((row) => row.failing)
    ?? rows.find((row) => row.kind === 'obstacle' && row.failing)
    // A correction the aircraft profile lacks withholds one value; the pair that can be computed still says more.
    ?? rows.find((row) => row.kind === 'missing' && !row.input.profileCorrection)
    ?? pairs[0]
    ?? rows[0]
  return chosen!.id
}

function runwayBlock(runway: RunwayInput): DecisionBlock {
  const against = (id: string, label: string, required: RunwayInput['takeoffRoll'], availableLabel: string, available: RunwayInput['tora']): DecisionRow => {
    if (required.status !== 'ok') return missing(id, label, required.input)
    if (available.status !== 'ok') return missing(id, label, available.input)
    return pair(id, label, availableLabel, 'max', required.distanceM, available.distanceM)
  }
  const takeoffDistance = runway.toda
    ? against('tod', 'Takeoff distance to 50 ft (TOD)', runway.takeoffDistance, 'TODA', { status: 'ok', ...runway.toda })
    : against('tod', 'Takeoff distance to 50 ft (TOD)', runway.takeoffDistance, 'TORA', runway.tora)
  const obstacles = (runway.obstacles ?? []).map((o): DecisionRow => {
    const outcome: ObstacleOutcome = o.estimate.status === 'ok' ? o.estimate.outcome : { kind: 'missing', input: o.estimate.input }
    const failing = outcome.kind === 'within-tod' || (outcome.kind === 'estimated' && !outcome.above)
    return { kind: 'obstacle', id: `obstacle-${o.id}`, description: o.description, basis: o.basis, pastEndM: o.pastEndM, obstacleHeightM: o.obstacleHeightM, outcome, failing }
  })
  const rows: DecisionRow[] = [
    ...(runway.landingOnly ? [] : [
      against('tor', 'Takeoff roll (TOR)', runway.takeoffRoll, 'TORA', runway.tora),
      takeoffDistance,
      ...obstacles,
    ]),
    ...(runway.takeoffAlternative !== undefined ? [] : [
      against('ld', 'Landing distance from 50 ft (LD)', runway.landingDistance, 'LDA', runway.lda),
      against('lr', 'Landing roll (LR)', runway.landingRoll, 'LDA', runway.lda),
    ]),
  ]
  return {
    id: runway.id,
    title: runway.title,
    ...(runway.takeoffAlternative !== undefined ? { alternative: { name: runway.takeoffAlternative, tightestRowId: tightestRow(rows) } } : {}),
    caption: runway.caption,
    ...(runway.takeoffConditions || runway.landingConditions ? { groupNotes: {
      ...(runway.takeoffConditions && !runway.landingOnly ? { tor: runway.takeoffConditions } : {}),
      ...(runway.landingConditions ? { ld: runway.landingConditions } : {}),
    } } : {}),
    rows,
  }
}

/** Builds the Load, Fuel and per-runway blocks from already computed results. */
export function decisionView(input: DecisionViewInput): DecisionView {
  return { blocks: [loadBlock(input.load), ...(input.fuel ? [fuelBlock(input.fuel)] : []), ...input.runways.map(runwayBlock)] }
}
