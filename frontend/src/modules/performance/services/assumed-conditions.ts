import type { CorrectionWind } from '@/core/logic/wind-components'
import { parseLookupNumber } from './poh-inspection'

export interface AssumedConditionsInput {
  /** The headwind component the calculation used, in knots as text (negative = tailwind); blank when none. */
  readonly headwind: string
  /** The slope the calculation used, in percent as text (positive = uphill in the direction of use). */
  readonly slope: string
  /** The derived wind the headwind came from; its stored-variation conversion is named when one was applied. */
  readonly wind: CorrectionWind | null
  /** A typed headwind replaced the derived one. */
  readonly override: boolean
  /** Uncredited benefits of the same calculation. */
  readonly uncredited: readonly string[]
}

/** The wind component and slope a distance calculation assumed, from the values it used; null when it used neither. */
export function describeAssumedConditions(input: AssumedConditionsInput): string | null {
  const parts: string[] = []
  const headwind = parseLookupNumber(input.headwind)
  if (headwind !== null) {
    const kind = headwind < 0 ? 'tailwind' : 'headwind'
    const notes = [
      ...(input.uncredited.includes('headwind not credited') ? ['not credited'] : []),
      ...(input.override ? ['pilot-entered'] : []),
    ]
    const wind = input.override ? null : input.wind
    if (wind?.status === 'valid' && wind.converted) {
      const { from, to, variation, direction } = wind.converted
      notes.push(`wind ${from} converted to ${to} with variation ${variation}° ${direction}`)
    } else if (wind?.status === 'valid' && wind.bounded) notes.push(`unstated reference bounded by variation ±${wind.bound}°`)
    parts.push(`${kind} ${Math.abs(headwind)} kt${notes.length ? ` (${notes.join(', ')})` : ''}`)
  }
  const slope = parseLookupNumber(input.slope)
  if (slope !== null) {
    const text = slope === 0 ? 'level' : `slope ${Math.abs(slope)} % ${slope > 0 ? 'up' : 'down'}`
    parts.push(slope !== 0 && input.uncredited.includes('favourable slope not credited') ? `${text} (not credited)` : text)
  }
  return parts.length ? parts.join(' · ') : null
}
