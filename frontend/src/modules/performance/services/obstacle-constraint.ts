import type { ManualRunway, RunwayObstacle } from '@/core/logic/manual-runway'
import { ambiguousCommaMessage } from '@/core/logic/decimal-text'
import { DEFAULT_UNIT_PREFERENCES, type UnitPreferences } from '@/core/logic/unit-preferences'
import { parseLookupNumber } from './poh-inspection'

export const OBSTACLE_UNITS = ['ft', 'm'] as const
export type ObstacleUnit = typeof OBSTACLE_UNITS[number]

export type ObstacleInput = { height: string; heightUnit: ObstacleUnit; distance: string; distanceUnit: ObstacleUnit }

/** An empty entry starts in the saved field-elevation (height) and runway-distance (distance) units. */
export const emptyObstacleInput = (
  { fieldElevation, runwayDistance }: Pick<UnitPreferences, 'fieldElevation' | 'runwayDistance'> = DEFAULT_UNIT_PREFERENCES,
): ObstacleInput => ({ height: '', heightUnit: fieldElevation, distance: '', distanceUnit: runwayDistance })

export type ObstacleAssessment =
  | { status: 'none' }
  | { status: 'invalid'; errors: { height?: string; distance?: string } }
  | { status: 'active'; height: number; heightUnit: ObstacleUnit; distance: number; distanceUnit: ObstacleUnit }

function field(raw: string, label: string): { value: number } | { error: string } {
  const value = parseLookupNumber(raw, true)
  if (value === null) return { error: ambiguousCommaMessage(raw, label.toLowerCase()) ?? `${label} must be a number, for example 150.` }
  if (value <= 0) return { error: `${label} must be greater than zero.` }
  return { value }
}

/** Both fields blank is "no obstacle"; any partial or invalid entry is never active. */
export function assessObstacle(input: ObstacleInput): ObstacleAssessment {
  if (!input.height.trim() && !input.distance.trim()) return { status: 'none' }
  const height = input.height.trim() ? field(input.height, 'Obstacle height') : { error: 'Enter the obstacle height or clear the distance.' }
  const distance = input.distance.trim() ? field(input.distance, 'Obstacle distance') : { error: 'Enter the obstacle distance or clear the height.' }
  if ('error' in height || 'error' in distance) {
    return { status: 'invalid', errors: { ...('error' in height ? { height: height.error } : {}), ...('error' in distance ? { distance: distance.error } : {}) } }
  }
  return { status: 'active', height: height.value, heightUnit: input.heightUnit, distance: distance.value, distanceUnit: input.distanceUnit }
}

export function describeObstacle(assessment: ObstacleAssessment): string {
  return assessment.status === 'active'
    ? `${assessment.height} ${assessment.heightUnit} above the runway at ${assessment.distance} ${assessment.distanceUnit} from the runway`
    : assessment.status === 'invalid' ? 'Invalid entry, not used' : 'None'
}

/** Stated once in the briefing appendix, beside the obstacle rows. */
export const OBSTACLE_METHOD = 'Obstacle heights: the aircraft is 50 ft above the runway at the factored takeoff distance, then climbs at the aircraft profile\'s POH rate of climb (this flight\'s mass, pressure altitude and temperature) divided by the ground speed: true airspeed at the POH climb speed and the density altitude, a tailwind added in full, a headwind not credited. The result is an ESTIMATE from the aircraft\'s own POH data, not a clearance verdict: no turn, acceleration, engine failure or pilot margin is modelled. Verify obstacle data and climb data against the POH/AFM and official sources.'

/** The displayed obstacle rows; a runway obstacle gets a numbered row, the earlier per-flight entry keeps its original label. */
export const obstacleRowLabel = (index: number): string => `Unverified obstacle ${index + 1}`

/** TODA when declared, else TORA: the end the obstacle distance is counted from. */
export const obstacleDistanceBasis = (runway: Pick<ManualRunway, 'toda'>): 'TODA' | 'TORA' => runway.toda ? 'TODA' : 'TORA'

export function describeRunwayObstacle(obstacle: RunwayObstacle, basis: 'TODA' | 'TORA'): string {
  const { height, distance } = obstacle
  return `${obstacle.description}: ${height.value} ${height.unit} ${height.reference === 'amsl' ? 'AMSL' : 'above aerodrome elevation'}, ${distance.value} ${distance.unit} beyond the end of ${basis}${obstacle.source ? ` · source: ${obstacle.source}` : ''}`
}
