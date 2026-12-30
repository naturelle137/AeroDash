import { directionBounds, VARIABLE_DIRECTION } from '@/core/logic/wind-components'
import { translate } from '@/shared/i18n/translate'

const degrees = (value: number) => String(value).padStart(3, '0')

/** The changing direction of a report in words; empty without one. */
export function rangeText(range: string | undefined): string {
  if (range === VARIABLE_DIRECTION) return translate('wx.range.variable')
  const bounds = directionBounds(range)
  return bounds ? translate('wx.range.span', { from: degrees(bounds.from), to: degrees(bounds.to) }) : ''
}
