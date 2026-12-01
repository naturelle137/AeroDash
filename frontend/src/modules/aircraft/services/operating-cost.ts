import { ambiguousCommaMessage, parseDecimalText } from '../../../core/logic/decimal-text'

export type OperatingCostParse =
  | { ok: true; value: number | undefined }
  | { ok: false; error: string }

const DECIMAL = /^\d+([.,]\d+)?$|^[.,]\d+$/

/**
 * Map the raw editor text to `costPerHour`. Empty text means "not stored"
 * (`undefined`), never 0. The amount is a plain number in the pilot's own
 * currency; no conversion or currency is assumed.
 */
export function parseOperatingCost(raw: string): OperatingCostParse {
  const text = raw.trim()
  if (text === '') return { ok: true, value: undefined }
  if (text.startsWith('-')) return { ok: false, error: 'Cost per flight hour cannot be negative.' }
  const parsed = parseDecimalText(text, true)
  if (parsed.status === 'ambiguous') return { ok: false, error: ambiguousCommaMessage(text, 'operating cost')! }
  if (!DECIMAL.test(text)) return { ok: false, error: 'Enter a number, for example 185.50.' }
  if (parsed.status !== 'ok') return { ok: false, error: 'Enter a finite number.' }
  return { ok: true, value: parsed.value }
}

/** Editor text for a stored value; `undefined` shows an empty field. */
export function formatOperatingCost(value: number | undefined): string {
  return value === undefined ? '' : String(value)
}
