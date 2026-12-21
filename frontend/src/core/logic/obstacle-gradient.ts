import { FT_TO_M } from './unit-conversion-constants'
import type { RunwayObstacle } from './manual-runway'

/** Straight-line height/distance from the stated runway reference, not a flight path. */
export function obstacleGradient(height: number, heightUnit: 'ft' | 'm', distance: number, distanceUnit: 'ft' | 'm'): number | null {
  if (!Number.isFinite(height) || !Number.isFinite(distance) || height <= 0 || distance <= 0) return null
  if (!['ft', 'm'].includes(heightUnit) || !['ft', 'm'].includes(distanceUnit)) return null
  const ratio = height / distance * (heightUnit === distanceUnit ? 1 : heightUnit === 'ft' ? FT_TO_M : 1 / FT_TO_M) * 100
  return Number.isFinite(ratio) && ratio > 0 ? ratio : null
}

/**
 * Gradient of a declared runway obstacle. A height stated above mean sea level is first
 * reduced by the declared field elevation; the result is null when nothing remains above it.
 * The distance is taken from the end of TODA (TORA without TODA), as the pilot entered it.
 */
export function runwayObstacleGradient(
  obstacle: Pick<RunwayObstacle, 'height' | 'distance'>,
  fieldElevation: { value: number; unit: 'ft' | 'm' },
): number | null {
  const { height } = obstacle
  let above = height.value
  if (height.reference === 'amsl') {
    if (!Number.isFinite(fieldElevation.value)) return null
    const elevation = fieldElevation.unit === height.unit ? fieldElevation.value : height.unit === 'ft' ? fieldElevation.value / FT_TO_M : fieldElevation.value * FT_TO_M
    above = height.value - elevation
  }
  return obstacleGradient(above, height.unit, obstacle.distance.value, obstacle.distance.unit)
}
