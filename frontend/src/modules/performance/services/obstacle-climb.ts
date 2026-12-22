import type { AircraftProfile } from '@/core/adapters/aircraft.schema'
import type { Answer, MissingInput, ObstacleInput } from '@/core/logic/decision-view'
import type { ManualRunway, RunwayObstacle } from '@/core/logic/manual-runway'
import { climbClearance, type ClimbObstacle } from '@/core/logic/performance.climb-clearance'
import { FT_TO_M } from '@/core/logic/unit-conversion-constants'

/** Conditions of the takeoff, as the takeoff distance used them. */
export interface TakeoffClimbConditions {
  readonly massKg: number
  readonly pressureAltitudeFt: number
  readonly temperatureC: number
  /** Positive headwind, negative tailwind (kt). */
  readonly headwindKt: number
}

export interface ObstacleClimbContext {
  readonly obstacles: readonly RunwayObstacle[]
  readonly fieldElevation: ManualRunway['fieldElevation']
  readonly basis: 'TODA' | 'TORA'
  /** Length of TODA, or TORA without TODA (m); the declared distance of an obstacle starts here. */
  readonly basisLengthM: Answer<{ readonly distanceM: number }>
  /** Factored takeoff distance to 50 ft (m). */
  readonly takeoffDistance: Answer<{ readonly distanceM: number }>
  readonly conditions: Answer<{ readonly conditions: TakeoffClimbConditions }>
  readonly profile: Pick<AircraftProfile, 'status' | 'climbPerformance' | 'climbSpeed'> | null
}

const PROFILE_LINK = '/fleet'
/** `climb` opens the climb section of the profile editor. */
const profileInput = (label: string, id: string | undefined, climb = false): MissingInput => ({ label, anchor: 'fleet', to: id ? `/fleet/${id}/edit${climb ? '?section=climb' : ''}` : PROFILE_LINK })
const toM = (value: number, unit: 'ft' | 'm') => unit === 'ft' ? value * FT_TO_M : value

/** Height above the aerodrome elevation in metres; zero or less when the declared height is not above it. */
export function obstacleHeightAboveAerodromeM(obstacle: RunwayObstacle, fieldElevation: ManualRunway['fieldElevation']): number {
  const height = toM(obstacle.height.value, obstacle.height.unit)
  return obstacle.height.reference === 'amsl' ? height - toM(fieldElevation.value, fieldElevation.unit) : height
}

/**
 * One answer per obstacle saved with the runway: an estimated height, "inside the TOD", or the one
 * input that is missing. The profile's own climb table and speed are the only climb data used.
 */
export function obstacleClimbInputs(ctx: ObstacleClimbContext, profileId?: string): ObstacleInput[] {
  const rows = ctx.obstacles.map((obstacle) => ({
    id: obstacle.id,
    description: obstacle.description,
    basis: ctx.basis,
    pastEndM: toM(obstacle.distance.value, obstacle.distance.unit),
    obstacleHeightM: obstacleHeightAboveAerodromeM(obstacle, ctx.fieldElevation),
  }))
  const gone = (missing: MissingInput) => rows.map((row): ObstacleInput => ({ ...row, estimate: { status: 'missing', input: missing } }))
  const { profile } = ctx
  if (profile && profile.status !== 'verified') return gone(profileInput('verified aircraft profile', profileId))
  if (!profile?.climbPerformance) return gone(profileInput('POH climb table (aircraft profile)', profileId, true))
  if (!profile.climbSpeed) return gone(profileInput('POH climb speed (aircraft profile)', profileId, true))
  if (ctx.takeoffDistance.status !== 'ok') return gone(ctx.takeoffDistance.input)
  if (ctx.basisLengthM.status !== 'ok') return gone(ctx.basisLengthM.input)
  if (ctx.conditions.status !== 'ok') return gone(ctx.conditions.input)
  const basisLengthM = ctx.basisLengthM.distanceM
  const { conditions } = ctx.conditions
  const estimable = rows.filter((row) => row.obstacleHeightM > 0)
  const climb: ClimbObstacle[] = estimable.map((row) => ({ id: row.id, distanceM: basisLengthM + row.pastEndM, heightM: row.obstacleHeightM }))
  const result = climbClearance({
    table: profile.climbPerformance,
    speed: profile.climbSpeed,
    conditions: { massKg: conditions.massKg, pressureAltitudeFt: conditions.pressureAltitudeFt, temperatureC: conditions.temperatureC, tailwindKt: Math.max(0, -conditions.headwindKt) },
    todM: ctx.takeoffDistance.distanceM,
    obstacles: climb,
  })
  // An unusable table, or one that must be extended past its range, gives no height at all.
  const unusable: MissingInput = profileInput('POH climb table covering these conditions (aircraft profile)', profileId, true)
  return rows.map((row): ObstacleInput => {
    if (row.obstacleHeightM <= 0) return { ...row, estimate: { status: 'missing', input: { label: 'obstacle height above the aerodrome elevation (saved runway)', anchor: 'prep-card-performance' } } }
    if (result.status !== 'ok' || result.extrapolated) return { ...row, estimate: { status: 'missing', input: unusable } }
    const found = result.obstacles.find((o) => o.id === row.id)!
    return { ...row, estimate: { status: 'ok', outcome: found.status === 'within-tod' ? { kind: 'within-tod' } : { kind: 'estimated', aircraftHeightM: found.aircraftHeightM, marginM: found.marginM, above: found.above } } }
  })
}
