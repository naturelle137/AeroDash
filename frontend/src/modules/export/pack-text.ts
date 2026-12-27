import type { MessageKey } from '@/shared/i18n/catalogue'
import type { DisplayBlock } from '@/modules/mass-balance/services/decision-view-format'
import { notificationText } from '@/shared/i18n/notification-text'
import { localizeNumberText } from '@/shared/i18n/number-text'
import { useLocale } from '@/shared/i18n/locale'
import { translate } from '@/shared/i18n/translate'
import { localizeAirportText } from '@/modules/airport/airport-text'
import { fuelText, localNumbers } from '@/modules/fuel-endurance/services/fuel-text'
import { localizeCoreText } from '@/modules/performance/services/core-text'

/**
 * The Briefing Pack is built from sources that write English sentences (fuel, core, airport and
 * marking text) next to sources that already follow the language. These helpers render the English
 * ones in the chosen language when the pack is displayed; text in English or unrecognised stays as written.
 */

const MARKERS: readonly (readonly [string, MessageKey])[] = [
  ['ESTIMATED — EXTRAPOLATED (+20 % penalty)', 'bp.mark.extrapolated'],
  ['ESTIMATED (lower-axis table boundary)', 'bp.mark.lowerAxis'],
  ['ESTIMATED (CAA SSL 07)', 'bp.mark.caaSsl'],
  ['ESTIMATED (FSM 3/75)', 'bp.mark.fsm'],
  ['[ESTIMATED]', 'bp.mark.estimatedLoad'],
  ['[UNVERIFIED PILOT-ENTERED WIND FACTOR]', 'bp.mark.windFactor'],
  ['[UNVERIFIED PILOT-ENTERED WIND ADDEND]', 'bp.mark.windAddend'],
  ['[UNVERIFIED PILOT-ENTERED SURFACE FACTOR]', 'bp.mark.surfaceFactor'],
  ['[UNVERIFIED PILOT-ENTERED SURFACE ADDEND]', 'bp.mark.surfaceAddend'],
  ['[UNVERIFIED PILOT-ENTERED SLOPE FACTOR]', 'bp.mark.slopeFactor'],
  ['[UNVERIFIED PILOT-ENTERED SLOPE ADDEND]', 'bp.mark.slopeAddend'],
]

/** The estimate and pilot-entry markers that distance results carry. */
export function markerText(text: string): string {
  if (useLocale().locale.value === 'en') return text
  return MARKERS.reduce((out, [english, key]) => out.split(english).join(translate(key)), text)
}

/** Free English sentences from the fuel, core and airport text sources. */
export function packText(text: string | null | undefined): string {
  if (!text) return ''
  const locale = useLocale().locale.value
  if (locale === 'en') return text
  for (const convert of [fuelText, (value: string) => localizeCoreText(value), (value: string) => localizeAirportText(value, locale)]) {
    const converted = convert(text)
    if (converted !== text) return markerText(converted)
  }
  return markerText(text)
}

/** Fuel and energy rows: labels and sentences by recognition, numbers in the language's format. */
export function packFuel(text: string | null | undefined): string {
  return localNumbers(packText(text))
}

/** A notification as the pack prints it: catalogue text when it has a key, otherwise recognised source text; no id prefix. */
export function noteText(note: Parameters<typeof notificationText>[0]): string {
  const text = note.messageKey ? notificationText(note) : packText(note.message)
  return text.replace(/\b(?:WARN|CRIT|ERR|INFO)-[A-Z0-9]+-\d+\b(?:\s*[—·:]\s*|\s+|$)/g, '')
}

export const packNumber = (value: number, digits = 1): string => localizeNumberText(Math.abs(value).toFixed(digits))

const ENTRY_LABELS: Readonly<Record<string, MessageKey>> = {
  'Direct trip fuel': 'bp.entry.directTrip',
  'Fuel consumption': 'bp.entry.consumption',
  'Trip duration': 'bp.entry.tripDuration',
  'Reserve duration': 'bp.entry.reserveDuration',
  'Reserve fuel': 'bp.entry.reserveFuel',
  'Taxi fuel': 'bp.entry.taxiFuel',
  'Extra fuel': 'bp.entry.extraFuel',
  'Extra duration': 'bp.entry.extraDuration',
  'Trip distance': 'bp.entry.tripDistance',
  'Ground speed': 'bp.entry.groundSpeed',
  'Pressure altitude': 'bp.entry.pressureAltitude',
  'Field elevation': 'perf.in.elevation',
  'Obstacle height': 'bp.entry.obstacleHeight',
  'Obstacle distance': 'bp.entry.obstacleDistance',
  'Wind panel runway heading': 'bp.entry.windHeading',
  'Wind panel magnetic variation': 'bp.entry.variation',
}
const OPERATION_ENTRIES: readonly (readonly [string, MessageKey])[] = [
  ['headwind component', 'perf.in.headwind'], ['runway slope', 'perf.in.slope'],
  ['surface multiplier', 'perf.in.surfaceFactor'], ['additive surface correction', 'perf.in.surfaceAddend'],
  ['slope multiplier', 'perf.in.slopeFactor'], ['additive slope correction', 'perf.in.slopeAddend'],
  ['wind multiplier', 'perf.in.windFactor'], ['additive wind correction', 'perf.in.windAddend'],
]

/** Label of a typed value in the unverified-data list, in the chosen language. */
export function pilotEntryLabel(label: string): string {
  const exact = ENTRY_LABELS[label]
  if (exact) return translate(exact)
  for (const [suffix, key] of OPERATION_ENTRIES) {
    if (label.endsWith(` ${suffix}`)) return translate(key, { op: label.slice(0, -suffix.length - 1) })
  }
  const custom = / custom safety factor$/.exec(label)
  if (custom) return translate('bp.entry.customSafety', { op: label.slice(0, custom.index) })
  const obstacle = /^(.+) (height|distance)$/.exec(label)
  if (obstacle) return translate(obstacle[2] === 'height' ? 'bp.entry.heightOf' : 'bp.entry.distanceOf', { description: obstacle[1]! })
  return label
}

/** Page one's decision rows with the estimate markers they carry in the chosen language. */
export function localizeDecision(blocks: readonly DisplayBlock[]): readonly DisplayBlock[] {
  if (useLocale().locale.value === 'en') return blocks
  return blocks.map(block => ({
    ...block,
    caption: block.caption.map(markerText),
    rows: block.rows.map((row): DisplayBlock['rows'][number] => {
      if ('text' in row) return { ...row, text: markerText(row.text) }
      return { ...row, value: markerText(row.value), limit: markerText(row.limit), difference: markerText(row.difference) }
    }),
  }))
}
