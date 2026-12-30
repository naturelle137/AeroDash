import type { CorrectionWind } from '@/core/logic/wind-components'
import { rangeText } from '@/modules/weather/range-text'
import { parseLookupNumber } from './poh-inspection'
import { formatNumber, translate } from '@/shared/i18n/translate'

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
    const notes = [
      ...(input.uncredited.includes('headwind not credited') ? [translate('perf.assumed.notCredited')] : []),
      ...(input.override ? [translate('perf.assumed.pilotEntered')] : []),
    ]
    const wind = input.override ? null : input.wind
    if (wind?.status === 'valid' && wind.range) notes.push(rangeText(wind.range))
    if (wind?.status === 'valid' && wind.converted) {
      const { from, to, variation, direction } = wind.converted
      notes.push(translate('perf.assumed.converted', { from, to, variation: formatNumber(variation, { maximumFractionDigits: 20 }), direction }))
    } else if (wind?.status === 'valid' && wind.bounded) notes.push(translate('perf.assumed.bounded', { bound: formatNumber(wind.bound, { maximumFractionDigits: 20 }) }))
    parts.push(`${translate(headwind < 0 ? 'perf.assumed.tailwind' : 'perf.assumed.headwind', { value: formatNumber(Math.abs(headwind), { maximumFractionDigits: 20 }) })}${notes.length ? ` (${notes.join(', ')})` : ''}`)
  }
  const slope = parseLookupNumber(input.slope)
  if (slope !== null) {
    const text = slope === 0 ? translate('perf.assumed.level') : translate(slope > 0 ? 'perf.assumed.slopeUp' : 'perf.assumed.slopeDown', { value: formatNumber(Math.abs(slope), { maximumFractionDigits: 20 }) })
    parts.push(slope !== 0 && input.uncredited.includes('favourable slope not credited') ? `${text} (${translate('perf.assumed.notCredited')})` : text)
  }
  return parts.length ? parts.join(' · ') : null
}
