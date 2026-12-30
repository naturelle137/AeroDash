import type { EnvelopePoint } from '@/core/domain/aircraft.types'
import type { MathCoreResult } from '@/core/domain/mass-balance.math-types'
import type { ManualRunwayRecord } from '@/core/logic/manual-runway'
import type { Answer, DecisionViewInput, FuelInput, MissingInput, RunwayInput, StationOverload } from '@/core/logic/decision-view'
import { envelopeLimitsAtMass } from '@/core/logic/mb.envelope'
import { obstacleClimbInputs, type ObstacleClimbContext, type TakeoffClimbConditions } from '@/modules/performance/services/obstacle-climb'
import type { CorrectedOperationPresentation } from '@/modules/performance/services/corrected-distances'
import type { MassSource } from '@/modules/performance/services/poh-inspection'

type Operation = 'takeoff' | 'landing'
type Point = { readonly massKg: number; readonly armM: number; readonly momentKgM: number }

const MB = 'prep-card-mb'
const FUEL = 'prep-card-fuel'
const PERFORMANCE = 'prep-card-performance'
const AIRCRAFT = 'prep-card-aircraft'

const input = (label: string, anchor: string): MissingInput => ({ label, anchor })
/** The aircraft editor's POH corrections, where a correction the profile lacks is entered. */
const pohCorrectionsLink = (label: string, profileId: string | null | undefined): MissingInput => ({
  ...(profileId
    ? { label: `${label} (aircraft profile)`, anchor: 'fleet', to: `/fleet/${profileId}/edit?section=poh-corrections` }
    : input(`${label} (aircraft profile)`, AIRCRAFT)),
  profileCorrection: true,
})
const gone = (label: string, anchor: string) => ({ status: 'missing' as const, input: input(label, anchor) })

export type FuelEntryStatus = 'none' | 'needs-consumption' | 'invalid' | 'ok'

export interface FuelContext {
  /** Usable fuel on board; null when the loading gives none. */
  readonly usableKg: number | null
  readonly method: '' | 'direct' | 'duration' | string
  readonly requiredKg: number | null
  /** Addends of `requiredKg`; the extra is null without an entry. */
  /** Null without an entered taxi fuel. */
  readonly taxiKg?: number | null
  readonly tripKg?: number | null
  readonly reserveKg?: number | null
  readonly reserveMinutes: number | null
  readonly extraKg?: number | null
  readonly extraMinutes?: number | null
  /** How the entered reserve and extra resolved; `needs-consumption` for a time without one. */
  readonly taxi?: FuelEntryStatus
  readonly reserve: FuelEntryStatus
  readonly extra: FuelEntryStatus
  /** Null without a planned alternate. */
  readonly alternate?: {
    readonly missingRunway?: boolean
    /** Fuel to the alternate; null while it cannot be computed. */
    readonly kg: number | null
    readonly minutes: number | null
    /** Raw entry of the one input that supplies it: time (duration method) or fuel (direct method). */
    readonly entry: string
  } | null
  /** Raw entries, to name the one that is still empty. */
  readonly entries: { readonly directTrip: string; readonly consumption: string; readonly trip: string; readonly reserve: string }
  /** The trip-fuel step reported a reason, such as a trip beyond the usable fuel. */
  readonly arrivalOk: boolean
  readonly arrivalCgReason: string | null
}

export interface RunwayContext {
  readonly id: string
  readonly title: string
  readonly caption: readonly string[]
  readonly saved: boolean
  /** Designator of a departure direction other than the planned one: its block answers the takeoff only. */
  readonly takeoffAlternative?: string
  /** The one input such a direction lacks beyond those every direction shares. */
  readonly missing?: MissingInput | null
  /** The runway value Flight Prep still needs while no runway is stored; the first one in form order. */
  readonly draftMissing?: MissingInput | null
  readonly availableM: { readonly tora: number; readonly lda: number; readonly toda?: number } | null
  /** Set when the flight lands at a destination: its LDA replaces the departure LDA; unset = not chosen yet. */
  readonly destination?: { readonly ldaM: number | null; readonly unset?: boolean }
  readonly corrected: readonly CorrectedOperationPresentation[]
  /** Raw Performance entries used to name the first empty one. */
  readonly entries: {
    readonly pressureAltitudeReady: boolean
    readonly temperature: string
    readonly headwind: Record<Operation, string>
    readonly slope: Record<Operation, string>
  }
  /** The aerodrome whose stored magnetic variation a wind component needs; null when none is missing. */
  readonly missingVariation?: Record<Operation, { readonly aerodrome: string; readonly runway?: ManualRunwayRecord } | null>
  /** The saved departure runway; a link to one of its fields opens it, whatever the form holds. */
  readonly departureRunway?: ManualRunwayRecord
  /** The destination runway a landing is planned on; absent when it is the departure's own. */
  readonly landingRunway?: ManualRunwayRecord
  /** One-line condition notes of the departure and of the landing, when they differ. */
  readonly takeoffConditions?: string
  readonly landingConditions?: string
  readonly masses: Record<Operation, MassSource>
  /** The saved runway's obstacles and what their climb estimate needs; absent when the runway has none. */
  readonly climb?: {
    readonly obstacles: ObstacleClimbContext['obstacles']
    readonly fieldElevation: ObstacleClimbContext['fieldElevation']
    readonly profile: ObstacleClimbContext['profile']
    readonly profileId?: string
    /** The takeoff conditions of the distance calculation; null while they are incomplete. */
    readonly conditions: TakeoffClimbConditions | null
  }
}

/** A landing on one runway direction of the destination or the planned alternate, with its own conditions and arrival mass. */
export interface LandingContext {
  /** Block id, unique in the view. */
  readonly id: string
  readonly role: 'destination' | 'alternate'
  /** "EDDS 25". */
  readonly place: string
  readonly ldaM: number | null
  /** Set when an alternate input is missing; the one input that would supply it. */
  readonly missing: MissingInput | null
  /** True while only the mass on arrival is missing. */
  readonly massMissing: boolean
  readonly corrected: CorrectedOperationPresentation | null
  readonly caption: readonly string[]
  /** One-line condition note: wind component, temperature and surface; the title names the runway. */
  readonly conditions?: string
}

export interface DecisionContext {
  readonly hasAircraft: boolean
  /** The active aircraft profile, whose editor holds the POH corrections. */
  readonly profileId?: string | null
  readonly electric: boolean
  readonly result: MathCoreResult | null
  /** The loaded mass before taxi against the ramp limit; null when no row is needed. */
  readonly ramp?: { readonly massKg: number; readonly limitKg: number; readonly basis: 'ramp' | 'mtom' } | null
  /** Set when the planned taxi fuel cannot be taken from the tanks, so no takeoff value exists. */
  readonly taxiBlocker?: MissingInput | null
  readonly takeoffSource: MassSource
  readonly landingSource: MassSource
  readonly tripArrival: Point | null
  readonly arrivalMissing: MissingInput
  readonly limits: { readonly mtomKg: number; readonly mlmKg: number | null; readonly mzfmKg?: number | null } | null
  /** Stations loaded beyond their limit. */
  readonly stationOverloads?: readonly StationOverload[]
  /** A station whose entry is empty or was rejected: the one input the loading lacks. */
  readonly emptyStation?: { readonly index: number; readonly name: string }
  /** False while a mandatory station is still empty. */
  readonly loadingComplete?: boolean
  readonly envelope: EnvelopePoint[]
  readonly graphType: 'arm' | 'moment'
  readonly fuel: FuelContext
  readonly runways: readonly RunwayContext[]
  /** The landing groups besides the planned runway's own: further destination directions, then the alternate's. */
  readonly landings?: readonly LandingContext[]
  /** True when the loading is complete and valid input, and only safety limits reject it. */
  readonly loadRejected?: boolean
  /** Anchor of the first incomplete station, for a loading that is not complete. */
  readonly stationAnchor: string
}

/** Name of the input that a complete loading beyond a limit still needs. */
export const WITHIN_LIMITS = 'loading within limits'

/** Violations a Load row shows as failing whatever else the context supplies. */
const LOAD_ROW_VIOLATIONS: ReadonlySet<string> = new Set(['MTOM_EXCEEDED', 'RAMP_MASS_EXCEEDED', 'CG_OUT_OF_ENVELOPE', 'CG_MIGRATION_EXCEEDED'])

const zeroFuelOverload = (ctx: DecisionContext): { massKg: number; mzfmKg: number } | null => {
  const mzfmKg = ctx.limits?.mzfmKg ?? null
  return mzfmKg !== null && ctx.result?.violations.some((v) => v.type === 'MZFM_EXCEEDED')
    ? { massKg: ctx.result.zeroFuelCenterOfGravityPoint.mass, mzfmKg } : null
}

/** A loading beyond a limit is unfit for performance, but its failing values must still be shown. */
const failsLoadRow = (ctx: DecisionContext): boolean =>
  (ctx.loadingComplete !== false && !!ctx.stationOverloads?.length)
  || (!!ctx.loadRejected && (!!zeroFuelOverload(ctx) || !!ctx.result?.violations.some((v) => LOAD_ROW_VIOLATIONS.has(v.type))))

/** Where to correct a complete loading that is beyond a limit; null when none is. */
function withinLimits(ctx: DecisionContext): MissingInput | null {
  const station = ctx.loadingComplete === false ? undefined : ctx.stationOverloads?.[0]
  if (station) return input(WITHIN_LIMITS, `station-${station.index}`)
  const rejected = !!ctx.loadRejected && !!ctx.result?.violations.some((v) => v.type !== 'INVALID_INPUT')
  return rejected ? input(WITHIN_LIMITS, MB) : null
}

/** The empty or rejected station by name; null when every station holds a quantity. */
const emptyStationEntry = ({ emptyStation }: DecisionContext): MissingInput | null =>
  emptyStation ? input(`load of ${emptyStation.name}`, `station-${emptyStation.index}`) : null

const loadingEntry = (ctx: DecisionContext): MissingInput => emptyStationEntry(ctx) ?? input('loading', ctx.stationAnchor)

/** True while the pilot has not entered the trip the arrival mass comes from. */
function tripEmpty({ fuel }: DecisionContext): boolean {
  const { directTrip, consumption, trip } = fuel.entries
  if (!fuel.method) return true
  return fuel.method === 'direct' ? !directTrip.trim() : !consumption.trim() || !trip.trim()
}

/** Why a mass is withheld although its own entry is filled; null leaves the runway to name that entry. */
function withheldMass(ctx: DecisionContext, operation: Operation): MissingInput | null {
  if (operation === 'landing' && !ctx.electric && tripEmpty(ctx)) return null
  return emptyStationEntry(ctx) ?? withinLimits(ctx) ?? ctx.taxiBlocker ?? (operation === 'landing' && ctx.takeoffSource.status !== 'ready' ? loadingEntry(ctx) : null)
}

function takeoffAnswer(ctx: DecisionContext): Answer<{ point: Point }> {
  if (!ctx.hasAircraft) return gone('aircraft', 'prep-card-aircraft')
  if (!ctx.limits) return gone('certification category', 'category-select')
  if ((ctx.takeoffSource.status !== 'ready' && !failsLoadRow(ctx)) || !ctx.result) {
    return { status: 'missing', input: emptyStationEntry(ctx) ?? withinLimits(ctx) ?? ctx.taxiBlocker ?? loadingEntry(ctx) }
  }
  const point = ctx.result.takeoffCenterOfGravityPoint
  return { status: 'ok', point: { massKg: point.mass, armM: point.arm, momentKgM: point.moment } }
}

function landingAnswer(ctx: DecisionContext, takeoff: Answer<{ point: Point }>): Answer<{ point: Point }> {
  if (takeoff.status !== 'ok') return takeoff
  // Battery use does not change the mass or the CG.
  if (ctx.electric) return takeoff
  // A station limit withholds the trip arrival, so the trip entries are not what is missing.
  if (!ctx.tripArrival && ctx.result?.violations.some((v) => v.type === 'STATION_LIMIT_EXCEEDED') && !tripEmpty(ctx)) {
    return { status: 'missing', input: withinLimits(ctx) ?? loadingEntry(ctx) }
  }
  return ctx.tripArrival ? { status: 'ok', point: ctx.tripArrival } : { status: 'missing', input: ctx.arrivalMissing }
}

function burnPathAnswer(ctx: DecisionContext, takeoff: Answer<{ point: Point }>): Answer<{ inside: boolean }> | null {
  if (ctx.electric) return null
  if (takeoff.status !== 'ok' || !ctx.result) return takeoff.status === 'ok' ? gone('loading', ctx.stationAnchor) : takeoff
  const { point } = takeoff
  const limits = envelopeLimitsAtMass(ctx.envelope, ctx.graphType, point.massKg, { arm: point.armM, moment: point.momentKgM })
  // A path that starts outside the envelope is not assessed by the calculation.
  if (!limits?.inside) return gone('takeoff inside the envelope', MB)
  return { status: 'ok', inside: !ctx.result.violations.some((v) => v.type === 'CG_MIGRATION_EXCEEDED') }
}

/** The single entry that still blocks the fuel comparison, in entry order. */
function requiredFuelAnswer(fuel: FuelContext): FuelInput['required'] {
  if (fuel.requiredKg !== null) return {
    status: 'ok', requiredKg: fuel.requiredKg, reserveMinutes: fuel.reserveMinutes, taxiKg: fuel.taxiKg ?? null, tripKg: fuel.tripKg ?? fuel.requiredKg, reserveKg: fuel.reserveKg ?? null,
    extraKg: fuel.extraKg ?? null, extraMinutes: fuel.extraMinutes ?? null,
  }
  if (!fuel.method) return gone('fuel planning method', 'fe-method')
  const direct = fuel.method === 'direct'
  const { entries } = fuel
  const consumption = () => gone('average consumption', 'fe-consumption')
  const empty = direct
    ? [[entries.directTrip, 'trip fuel', 'fe-direct-trip'], [entries.reserve, 'reserve', 'fe-reserve']]
    : [[entries.consumption, 'average consumption', 'fe-consumption'], [entries.trip, 'trip duration', 'fe-trip'], [entries.reserve, 'reserve', 'fe-reserve']]
  const first = empty.find(([raw]) => !raw!.trim())
  if (first) return gone(first[1]!, first[2]!)
  // Entered but rejected, for example a trip beyond the usable fuel.
  if (fuel.taxi === 'invalid') return gone('taxi fuel', 'fe-taxi')
  if (direct && fuel.reserve === 'needs-consumption') return consumption()
  if (direct && fuel.reserve === 'invalid') return gone('reserve', 'fe-reserve')
  if (fuel.extra === 'needs-consumption') return consumption()
  if (fuel.extra === 'invalid') return gone('extra fuel', 'fe-extra')
  return gone(direct ? 'trip fuel' : 'trip duration', direct ? 'fe-direct-trip' : 'fe-trip')
}

/** The alternate's fuel; its one input is named at the input when it is empty or rejected. */
function alternateFuelAnswer(fuel: FuelContext): FuelInput['alternate'] {
  const alternate = fuel.alternate
  if (!alternate) return null
  if (alternate.missingRunway) return gone('alternate runway', 'flight-alternate')
  if (alternate.kg !== null) return { status: 'ok', alternateKg: alternate.kg, minutes: alternate.minutes }
  return fuel.method === 'direct' ? gone('alternate fuel', 'fe-alternate-fuel') : gone('time to alternate', 'fe-alternate-time')
}

/** Runway form fields that block storing a runway, in form order, with the word the pilot sees and the field's id. */
const RUNWAY_FIELDS: ReadonlyArray<readonly [field: string, label: string, anchor: string]> = [
  ['icao', 'ICAO indicator', 'manual-runway-icao'], ['airportName', 'airport name', 'manual-runway-airport-name'],
  ['designator', 'runway designator', 'manual-runway-designator'], ['heading', 'runway heading', 'manual-runway-bearing'],
  ['tora', 'TORA', 'manual-runway-tora'], ['toraUnit', 'TORA unit', 'manual-runway-tora-unit'],
  ['lda', 'LDA', 'manual-runway-lda'], ['ldaUnit', 'LDA unit', 'manual-runway-lda-unit'],
  ['toda', 'TODA', 'manual-runway-toda'], ['asda', 'ASDA', 'manual-runway-asda'], ['slope', 'runway slope', 'manual-runway-slope'],
  ['fieldElevation', 'field elevation', 'manual-runway-elevation'], ['fieldElevationUnit', 'field elevation unit', 'manual-runway-elevation-unit'],
  ['surfaceType', 'surface type', 'manual-runway-surface-type'], ['surfaceCondition', 'surface condition', 'manual-runway-surface-condition'],
]

/** The first runway value that keeps the typed runway from being stored, as the decision view names it; null when none is known. */
export function runwayDraftMissing(errors: Readonly<Record<string, string | undefined>>): MissingInput | null {
  const hit = RUNWAY_FIELDS.find(([field]) => errors[field])
  return hit ? input(hit[1], hit[2]) : null
}

/** Where a runway that is not stored is entered: its missing value if known, else the first field. */
const runwayEntry = (run: RunwayContext): MissingInput => run.draftMissing ?? input('runway', 'manual-runway-icao')

function operationMissing(run: RunwayContext, operation: Operation, withheld: MissingInput | null): MissingInput {
  const name = operation === 'takeoff' ? 'takeoff' : 'landing'
  if (!run.saved) return runwayEntry(run)
  if (operation === 'landing' && run.destination?.unset) return input('destination aerodrome', 'flight-destination')
  const mass = run.masses[operation]
  if (mass.status !== 'ready') return withheld ?? input(operation === 'takeoff' ? 'loading' : 'trip fuel', operation === 'takeoff' ? MB : FUEL)
  if (!run.entries.pressureAltitudeReady) return input('pressure altitude', PERFORMANCE)
  if (!run.entries.temperature.trim()) return input('temperature', PERFORMANCE)
  if (run.missing) return run.missing
  const variation = run.missingVariation?.[operation]
  if (variation && !run.entries.headwind[operation].trim()) return { label: `magnetic variation of ${variation.aerodrome}`, anchor: 'manual-runway-variation', ...(variation.runway ? { runway: variation.runway } : {}) }
  if (!run.entries.headwind[operation].trim()) return input(`${name} wind component`, `performance-${operation}-headwind`)
  // The slope belongs to the saved runway, so it is entered there.
  if (!run.entries.slope[operation].trim()) {
    const runway = (operation === 'landing' ? run.landingRunway : undefined) ?? run.departureRunway
    return { ...input(`${name} runway slope`, 'manual-runway-slope'), ...(runway ? { runway } : {}) }
  }
  return input('aircraft performance data', PERFORMANCE)
}

type Distance = Answer<{ distanceM: number }>

function distances(run: RunwayContext, operation: Operation, ctx: DecisionContext): { roll: Distance; over50: Distance } {
  const { profileId } = ctx
  const item = run.corrected.find((c) => c.operation === operation)
  if (item?.status !== 'applied') {
    const missing = { status: 'missing' as const, input: operationMissing(run, operation, withheldMass(ctx, operation)) }
    return { roll: missing, over50: missing }
  }
  const roll: Distance = { status: 'ok', distanceM: item.finalM.groundRoll }
  const over50: Distance = { status: 'ok', distanceM: item.finalM.distanceOver50ft }
  const held = item.withheld
  if (held?.rollOnly) return { roll: { status: 'missing', input: pohCorrectionsLink(held.label.replace(/ \((?:aircraft profile|Flugzeugprofil)\)$/, ''), profileId) }, over50 }
  if (!held) return { roll, over50 }
  // The aircraft's POH corrections supply a correction; the pilot override fields are the only source without a profile.
  const link = profileId ? pohCorrectionsLink(held.label, profileId)
    : input(held.label, held.correction === 'wind' ? `performance-${operation}-headwind` : held.correction === 'slope' ? `performance-${operation}-slope` : PERFORMANCE)
  if (operation === 'landing') {
    const ldaM = run.destination ? run.destination.ldaM : run.availableM?.lda
    return { roll: unlessShort(item.finalM.groundRoll, ldaM, link), over50: unlessShort(item.finalM.distanceOver50ft, ldaM, link) }
  }
  // An insufficient takeoff pair stays visible.
  if (item.comparison.status === 'insufficient') return { roll, over50 }
  return { roll: { status: 'missing', input: link }, over50: { status: 'missing', input: link } }
}

/**
 * A landing correction that is withheld leaves a passing distance unknown. A distance that already
 * exceeds the runway without it stays visible: the omitted correction cannot make the shortfall disappear.
 */
function unlessShort(distance: number, ldaM: number | null | undefined, missing: MissingInput): Distance {
  return ldaM !== null && ldaM !== undefined && distance > ldaM ? { status: 'ok', distanceM: distance } : { status: 'missing', input: missing }
}

/** One note for benefits left uncredited and one for pilot-entered corrections, never per value. */
function runwayNotes(run: RunwayContext): string[] {
  const applied = run.corrected.flatMap((c) => (c.status === 'applied' && !(c.withheld && !c.withheld.rollOnly) ? [c] : []))
  const uncredited = [...new Set(applied.flatMap((c) => c.comparison.uncredited))]
  return [
    ...(uncredited.length ? [uncredited.join(', ')] : []),
    ...(applied.some((c) => c.pilotEntered) ? ['includes pilot-entered corrections (unverified)'] : []),
  ]
}

function runwayInput(run: RunwayContext, ctx: DecisionContext): RunwayInput {
  const takeoff = distances(run, 'takeoff', ctx)
  const landing = distances(run, 'landing', ctx)
  const available = (key: 'tora' | 'lda'): Answer<{ distanceM: number }> =>
    run.availableM ? { status: 'ok', distanceM: run.availableM[key] } : { status: 'missing', input: run.saved ? input(key === 'tora' ? 'TORA of the saved runway' : 'LDA of the saved runway', PERFORMANCE) : runwayEntry(run) }
  const lda = (): Answer<{ distanceM: number }> => !run.destination ? available('lda')
    : run.destination.unset ? gone('destination aerodrome', 'flight-destination')
    : run.destination.ldaM === null ? gone('LDA of the destination runway', 'flight-destination') : { status: 'ok', distanceM: run.destination.ldaM }
  const climb = run.climb
  const basisLength = (): Answer<{ distanceM: number }> => available('tora').status === 'ok'
    ? { status: 'ok', distanceM: run.availableM!.toda ?? run.availableM!.tora } : available('tora')
  return {
    id: run.id,
    title: run.title,
    ...(run.takeoffAlternative !== undefined ? { takeoffAlternative: run.takeoffAlternative } : {}),
    caption: [...run.caption, ...runwayNotes(run)],
    ...(run.takeoffConditions ? { takeoffConditions: run.takeoffConditions } : {}),
    ...(run.landingConditions ? { landingConditions: run.landingConditions } : {}),
    obstacles: climb?.obstacles.length ? obstacleClimbInputs({
      obstacles: climb.obstacles, fieldElevation: climb.fieldElevation, basis: run.availableM?.toda === undefined ? 'TORA' : 'TODA',
      basisLengthM: basisLength(), takeoffDistance: takeoff.over50, profile: climb.profile,
      conditions: climb.conditions ? { status: 'ok', conditions: climb.conditions } : gone('takeoff conditions', PERFORMANCE),
    }, climb.profileId) : [],
    takeoffRoll: takeoff.roll,
    takeoffDistance: takeoff.over50,
    landingDistance: landing.over50,
    landingRoll: landing.roll,
    tora: available('tora'),
    toda: run.availableM?.toda === undefined ? null : { distanceM: run.availableM.toda },
    lda: lda(),
  }
}

/** Landing pair on one direction of the destination or alternate; every missing input is named where it is entered. */
function landingInput(leg: LandingContext, ctx: DecisionContext, takeoff: Answer<{ point: Point }>): RunwayInput {
  const lda: Distance = leg.ldaM === null ? gone(`LDA of the ${leg.role} runway`, `flight-${leg.role}`) : { status: 'ok', distanceM: leg.ldaM }
  const both = (m: MissingInput): { roll: Distance; over50: Distance } => ({ roll: { status: 'missing', input: m }, over50: { status: 'missing', input: m } })
  const massInput = (): MissingInput => {
    if (takeoff.status !== 'ok') return takeoff.input
    if (ctx.takeoffSource.status !== 'ready') return withheldMass(ctx, 'landing') ?? ctx.arrivalMissing
    if (!ctx.electric && ctx.landingSource.status !== 'ready') return ctx.arrivalMissing
    if (leg.role === 'destination') return input('aircraft performance data at the destination', PERFORMANCE)
    const fuel = alternateFuelAnswer(ctx.fuel)
    return fuel && fuel.status !== 'ok' ? fuel.input : input('alternate fuel', 'flight-alternate')
  }
  const answers = (): { roll: Distance; over50: Distance } => {
    if (leg.missing) return both(leg.missing)
    if (leg.massMissing) return both(massInput())
    const item = leg.corrected
    if (item?.status !== 'applied') return both(input(`aircraft performance data at the ${leg.role}`, PERFORMANCE))
    const held = item.withheld
    const { groundRoll, distanceOver50ft } = item.finalM
    if (held?.rollOnly) return {
      roll: { status: 'missing', input: pohCorrectionsLink(held.label.replace(/ \((?:aircraft profile|Flugzeugprofil)\)$/, ''), ctx.profileId) },
      over50: { status: 'ok', distanceM: distanceOver50ft },
    }
    if (held) {
      const link = pohCorrectionsLink(held.label, ctx.profileId)
      return { roll: unlessShort(groundRoll, leg.ldaM, link), over50: unlessShort(distanceOver50ft, leg.ldaM, link) }
    }
    return { roll: { status: 'ok', distanceM: groundRoll }, over50: { status: 'ok', distanceM: distanceOver50ft } }
  }
  const { roll, over50 } = answers()
  const unavailable = { status: 'missing' as const, input: input('takeoff', PERFORMANCE) }
  return {
    id: leg.id,
    title: `${leg.role === 'destination' ? 'Destination' : 'Alternate'} · landing: ${leg.place}`,
    caption: leg.caption,
    ...(leg.conditions ? { landingConditions: leg.conditions } : {}),
    landingOnly: true,
    takeoffRoll: unavailable, takeoffDistance: unavailable, tora: unavailable, toda: null,
    landingDistance: over50, landingRoll: roll, lda,
  }
}

/** Maps the current Flight Prep results onto the pure decision-view input; no value is invented here. */
export function buildDecisionViewInput(ctx: DecisionContext): DecisionViewInput {
  const takeoff = takeoffAnswer(ctx)
  const burn = burnPathAnswer(ctx, takeoff)
  return {
    load: {
      takeoff,
      landing: landingAnswer(ctx, takeoff),
      mtomKg: ctx.limits?.mtomKg ?? Number.NaN,
      ramp: ctx.ramp ?? null,
      mlmKg: ctx.limits?.mlmKg ?? null,
      envelope: ctx.envelope,
      graphType: ctx.graphType,
      zeroFuel: zeroFuelOverload(ctx),
      stations: ctx.stationOverloads ?? [],
      burnPathInside: burn,
    },
    fuel: ctx.electric ? null : {
      usable: ctx.fuel.usableKg === null ? { status: 'missing', input: emptyStationEntry(ctx) ?? withinLimits(ctx) ?? input('fuel on board', ctx.stationAnchor) } : { status: 'ok', usableKg: ctx.fuel.usableKg },
      required: requiredFuelAnswer(ctx.fuel),
      alternate: alternateFuelAnswer(ctx.fuel),
    },
    runways: [...ctx.runways.map((run) => runwayInput(run, ctx)), ...(ctx.landings ?? []).map((leg) => landingInput(leg, ctx, takeoff))],
  }
}
