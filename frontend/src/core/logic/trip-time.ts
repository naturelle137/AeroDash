import { MI_TO_M, NM_TO_M } from './unit-conversion-constants'

export const TRIP_DISTANCE_UNITS = ['km', 'mi', 'nm'] as const
export const TRIP_SPEED_UNITS = ['kt', 'km/h', 'mph', 'm/s'] as const
export type TripDistanceUnit = (typeof TRIP_DISTANCE_UNITS)[number]
export type TripSpeedUnit = (typeof TRIP_SPEED_UNITS)[number]

const METRES_PER_DISTANCE_UNIT: Record<TripDistanceUnit, number> = { km: 1000, mi: MI_TO_M, nm: NM_TO_M }
/** Metres per hour; 1 kt = 1 nm/h. */
const METRES_PER_HOUR: Record<TripSpeedUnit, number> = { kt: NM_TO_M, 'km/h': 1000, mph: MI_TO_M, 'm/s': 3600 }

// Absorbs binary representation error only, so an exact whole number of minutes is not rounded up.
const EPSILON = 1e-9

export type TripTimeResult =
  | { ok: true; minutes: number }
  | { ok: false; reason: 'INVALID_DISTANCE' | 'INVALID_GROUND_SPEED' }

/**
 * Trip time in whole minutes, rounded up from the unrounded value so the planned
 * duration never understates the time implied by distance and ground speed.
 * Distance must be finite and nonnegative, ground speed finite and positive.
 */
export function tripTimeMinutes(distance: number, distanceUnit: TripDistanceUnit, groundSpeed: number, speedUnit: TripSpeedUnit): TripTimeResult {
  if (!Number.isFinite(distance) || distance < 0) return { ok: false, reason: 'INVALID_DISTANCE' }
  if (!Number.isFinite(groundSpeed) || groundSpeed <= 0) return { ok: false, reason: 'INVALID_GROUND_SPEED' }
  const minutes = (distance * METRES_PER_DISTANCE_UNIT[distanceUnit]) / (groundSpeed * METRES_PER_HOUR[speedUnit]) * 60
  if (!Number.isFinite(minutes)) return { ok: false, reason: 'INVALID_DISTANCE' }
  return { ok: true, minutes: Math.max(0, Math.ceil(minutes - EPSILON)) }
}
