import type { MessageKey } from '@/shared/i18n/catalogue'
import { useLocale } from '@/shared/i18n/locale'
import { fuel } from '@/shared/i18n/messages/fuel'
import { translate } from '@/shared/i18n/translate'

/**
 * Fuel and energy planning builds its reasons, row labels and warnings as English text because the
 * briefing print and PDF read the same strings. The screen shows them in the chosen language by
 * recognising each known sentence; anything unknown stays as it is.
 */
const BY_ENGLISH = new Map<string, MessageKey>(Object.entries(fuel.en).map(([key, text]) => [text, key as MessageKey]))

const PATTERNS: readonly (readonly [RegExp, MessageKey])[] = [
  [/^(?<tank>.+): exactly one current tank load is required\.$/, 'fuel.err.oneTankLoad'],
  [/^(?<tank>.+): unsupported fuel unit or type; fallback density cannot be used\.$/, 'fuel.err.unsupportedFuel'],
  [/^(?<tank>.+): permissible fuel types differ in density, so a volume quantity cannot be converted to mass\. Set a single fuel type or a mass unit \(kg\/lb\) for this tank in the Fleet editor\.$/, 'fuel.err.mixedDensity'],
  [/^(?<tank>.+): enter a tank load between unusable fuel and the tank limit\.$/, 'fuel.err.tankLoadRange'],
  [/^Litres and US gallons are unavailable: (?<reason>.+); no fallback density is used\.$/, 'fuel.err.volumeUnavailable'],
  [/^Unavailable: (?<reason>.+)$/, 'fuel.path.unavailable'],
  [/^WARN-FE-001 — (?<reason>.+)$/, 'fuel.warn.withId'],
]

export function fuelText(text: string | null | undefined): string {
  if (!text) return ''
  const exact = BY_ENGLISH.get(text)
  if (exact) return translate(exact)
  for (const [pattern, key] of PATTERNS) {
    const groups = pattern.exec(text)?.groups
    if (!groups) continue
    const params = { ...groups }
    if (params.reason !== undefined) params.reason = fuelText(params.reason)
    return translate(key, params)
  }
  return text
}

/** Decimal comma and point grouping in German for every number in a result string; display only. */
export function localNumbers(text: string | undefined | null): string {
  if (!text) return ''
  if (useLocale().locale.value !== 'de') return text
  return text.replace(/\d[\d.,]*\d|\d/g, (number) => number.replace(/[.,]/g, (mark) => (mark === '.' ? ',' : '.')))
}
