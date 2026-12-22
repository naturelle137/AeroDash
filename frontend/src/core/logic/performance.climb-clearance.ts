/**
 * Estimated aircraft height at known obstacles from the POH climb table.
 * P1 Safety Core — pure TypeScript, no framework dependencies.
 *
 * The aircraft is 50 ft above the runway at the factored takeoff-distance (TOD) point and then
 * climbs at the gradient rate of climb ÷ ground speed. The rate of climb comes from the aircraft's
 * own POH table at the flight's mass, pressure altitude and temperature; the ground speed is the
 * true airspeed at the POH climb speed and the density altitude, with a tailwind added in full and
 * no headwind credit. The result is an ESTIMATE: turns, acceleration, an engine failure and
 * anything the POH table does not state are not modelled, and it is never a clearance verdict.
 *
 * Table limits follow the distance guard: more than 10% past the worse end of an axis blocks the
 * estimate, up to 10% reduces the rate of climb by the same 20% the guard adds to a distance, and
 * the better side is never credited. Rate of climb falls with mass, altitude and temperature, so
 * "worse" is the same direction as for the distance tables.
 *
 * @see ./performance.extrapolation
 */

import { ClimbPerformanceSchema, ClimbSpeedSchema } from '../adapters/aircraft.schema'
import { temperatureC } from './temperature'
import { densityAltitudeFt } from './density-altitude'
import { assessExtrapolation, cubeEnvelopeRanges, EXTRAPOLATION_CAP_FRACTION } from './performance.extrapolation'
import { pivotDataPointsToCube, trilinearInterpolate, type PerformanceCube3D } from './performance.poh-distance'
import { FT_TO_M, LB_TO_KG, MPH_TO_KT } from './unit-conversion-constants'

/** Height of the aircraft at the end of the takeoff distance, as the POH defines it. */
export const TOD_SCREEN_HEIGHT_FT = 50 as const
/** Metres per second per knot (1852 m / 3600 s). */
const MS_PER_KT = 1852 / 3600
/** ISA density ratio at density altitude h (ft): (1 − 6.8755856e-6·h)^4.2558797 (U.S. Standard Atmosphere 1976, troposphere). */
export const ISA_DENSITY_LAPSE_PER_FT = 6.8755856e-6 as const
export const ISA_DENSITY_EXPONENT = 4.2558797 as const

export interface ClimbConditions {
  /** Mass at takeoff (kg). */
  readonly massKg: number
  readonly pressureAltitudeFt: number
  readonly temperatureC: number
  /** Tailwind component along the runway (kt), zero or positive. A headwind earns no credit: pass 0. */
  readonly tailwindKt: number
}

export interface ClimbObstacle {
  readonly id: string
  /** From the start of the takeoff roll (m). */
  readonly distanceM: number
  /** Above the runway (m). */
  readonly heightM: number
}

export type ClimbObstacleEstimate =
  | { readonly id: string; readonly status: 'within-tod' }
  | {
    readonly id: string
    readonly status: 'estimated'
    readonly estimated: true
    readonly aircraftHeightM: number
    readonly obstacleHeightM: number
    /** Aircraft height minus obstacle height; zero or negative when the estimate is not above the obstacle. */
    readonly marginM: number
    readonly above: boolean
  }

export type ClimbClearanceFailureReason = 'invalid_input' | 'invalid_table' | 'extrapolation_exceeds_cap'

export type ClimbClearanceResult =
  | {
    readonly status: 'ok'
    readonly estimated: true
    readonly rateOfClimbMs: number
    readonly groundSpeedMs: number
    readonly trueAirspeedMs: number
    /** Rise over ground distance. */
    readonly gradient: number
    /** The table was extended past its worse end; the rate of climb already carries the penalty. */
    readonly extrapolated: boolean
    /** False for a table without a mass column: its rate of climb is taken as valid at every mass. */
    readonly tableHasMass: boolean
    readonly obstacles: readonly ClimbObstacleEstimate[]
  }
  | { readonly status: 'failure'; readonly reason: ClimbClearanceFailureReason; readonly message: string }

export interface ClimbClearanceInput {
  /** The profile's `climbPerformance`, as stored. */
  readonly table: unknown
  /** The profile's `climbSpeed`, as stored. */
  readonly speed: unknown
  readonly conditions: ClimbConditions
  /** Factored takeoff distance to 50 ft (m). */
  readonly todM: number
  readonly obstacles: readonly ClimbObstacle[]
}

const fail = (reason: ClimbClearanceFailureReason, message: string): ClimbClearanceResult => ({ status: 'failure', reason, message })

const finite = (...values: number[]) => values.every(Number.isFinite)

/** Knots per speed unit. */
function knotsPer(unit: 'kt' | 'km/h' | 'mph'): number {
  return unit === 'kt' ? 1 : unit === 'km/h' ? 1 / 1.852 : MPH_TO_KT
}

/** True airspeed (m/s) of a calibrated airspeed (kt) at a density altitude; compressibility is negligible at climb speeds. */
export function trueAirspeedMs(calibratedKt: number, densityAltFt: number): number {
  const ratio = (1 - ISA_DENSITY_LAPSE_PER_FT * densityAltFt) ** ISA_DENSITY_EXPONENT
  return calibratedKt * MS_PER_KT / Math.sqrt(ratio)
}

type ClimbCube = { readonly cube: PerformanceCube3D; readonly withMass: boolean }

/** The table as a cube of rates of climb (m/s) in SI axes; `null` for a table that is not a regular grid. */
function climbCube(raw: unknown): ClimbCube | { readonly message: string } {
  const parsed = ClimbPerformanceSchema.safeParse(raw)
  if (!parsed.success) return { message: 'The climb table is not valid: check its units and reference, that every row states a mass or none does, and that every combination of altitude, temperature and mass appears once.' }
  const { sourceUnits: units, dataPoints } = parsed.data
  const withMass = units.mass !== undefined
  const points = dataPoints.map((p) => ({
    mass: withMass ? (units.mass === 'lb' ? p.mass! * LB_TO_KG : p.mass!) : 1,
    pressureAltitude: units.pressureAltitude === 'm' ? p.pressureAltitude / FT_TO_M : p.pressureAltitude,
    temperature: units.temperature === '°F' ? temperatureC(p.temperature, '°F') : p.temperature,
    distance: units.rateOfClimb === 'ft/min' ? p.rateOfClimb * FT_TO_M / 60 : p.rateOfClimb,
  }))
  try {
    return { cube: pivotDataPointsToCube(points), withMass }
  } catch {
    return { message: 'The climb table must be a regular grid: every pressure altitude and temperature (and mass) combination exactly once.' }
  }
}

/** Rate of climb never rises with mass, pressure altitude or temperature; a table that does cannot be extended safely. */
function fallsAlongEveryAxis(cube: PerformanceCube3D): boolean {
  const { values } = cube
  for (let t = 0; t < values.length; t++) {
    for (let a = 0; a < values[t]!.length; a++) {
      for (let m = 0; m < values[t]![a]!.length; m++) {
        const here = values[t]![a]![m]!
        if (t > 0 && values[t - 1]![a]![m]! < here) return false
        if (a > 0 && values[t]![a - 1]![m]! < here) return false
        if (m > 0 && values[t]![a]![m - 1]! < here) return false
      }
    }
  }
  return true
}

/**
 * Estimated aircraft height at each obstacle. Never throws; a table or input that cannot be used is
 * a typed failure so that no height is shown. An obstacle at or before the factored TOD point gets
 * no estimate. Heights are exact; the caller rounds the aircraft's height down and the obstacle's up.
 */
export function climbClearance(input: ClimbClearanceInput): ClimbClearanceResult {
  const { conditions: c, todM } = input
  if (!finite(c.massKg, c.pressureAltitudeFt, c.temperatureC, c.tailwindKt, todM) || c.massKg <= 0 || c.tailwindKt < 0 || todM <= 0) {
    return fail('invalid_input', 'Mass, pressure altitude, temperature, tailwind and takeoff distance must be valid numbers.')
  }
  if (input.obstacles.some((o) => !finite(o.distanceM, o.heightM) || o.distanceM <= 0 || o.heightM <= 0)) {
    return fail('invalid_input', 'Obstacle distances and heights must be valid numbers greater than zero.')
  }
  const speed = ClimbSpeedSchema.safeParse(input.speed)
  if (!speed.success) return fail('invalid_table', 'The POH climb speed is missing or not valid.')
  const table = climbCube(input.table)
  if ('message' in table) return fail('invalid_table', table.message)

  const { cube, withMass } = table
  const point = { mass: withMass ? c.massKg : 1, pressureAltitude: c.pressureAltitudeFt, temperature: c.temperatureC }
  const assessment = assessExtrapolation(point, cubeEnvelopeRanges(cube))
  if (assessment.state === 'blocked') return fail('extrapolation_exceeds_cap', `The conditions exceed the climb table by more than ${EXTRAPOLATION_CAP_FRACTION * 100}%; no height is estimated.`)
  if (assessment.state === 'extrapolated' && !fallsAlongEveryAxis(cube)) {
    return fail('invalid_table', 'The climb table rises along an axis, so it cannot be extended beyond its range.')
  }
  const baseRateMs = trilinearInterpolate({ ...point, cube }).distance
  const rateOfClimbMs = baseRateMs / assessment.penaltyFactor

  const densityAltFt = densityAltitudeFt(c.pressureAltitudeFt, c.temperatureC)
  const speedKt = speed.data.value * knotsPer(speed.data.unit)
  const trueAirspeed = trueAirspeedMs(speedKt, densityAltFt)
  const groundSpeedMs = trueAirspeed + c.tailwindKt * MS_PER_KT
  // A density altitude beyond the model's atmosphere gives no true airspeed.
  if (!finite(rateOfClimbMs, trueAirspeed, groundSpeedMs)) {
    return fail('invalid_input', 'The conditions give no usable climb speed or rate of climb.')
  }
  const gradient = rateOfClimbMs / groundSpeedMs
  const screenM = TOD_SCREEN_HEIGHT_FT * FT_TO_M
  const obstacles = input.obstacles.map((o): ClimbObstacleEstimate => {
    if (o.distanceM <= todM) return { id: o.id, status: 'within-tod' }
    const aircraftHeightM = screenM + gradient * (o.distanceM - todM)
    const marginM = aircraftHeightM - o.heightM
    return { id: o.id, status: 'estimated', estimated: true, aircraftHeightM, obstacleHeightM: o.heightM, marginM, above: marginM > 0 }
  })
  return {
    status: 'ok', estimated: true, rateOfClimbMs, groundSpeedMs, trueAirspeedMs: trueAirspeed, gradient,
    extrapolated: assessment.state === 'extrapolated', tableHasMass: withMass, obstacles,
  }
}
