// Decimal/scientific notation only; Number() also accepts hexadecimal, binary and blank text.
const DECIMAL = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i
const AMBIGUOUS_COMMA = /^([+-]?\d+),(\d{3})$/

export type DecimalParse =
  | { status: 'ok'; value: number }
  | { status: 'invalid' }
  | { status: 'ambiguous'; whole: string; fraction: string }

/**
 * Accepts one decimal comma or point with equal results. Repeated separators, or a
 * comma together with a point, are invalid. With `thousandsAmbiguous`, a comma followed
 * by exactly three digits could be a decimal or a grouping separator, so it is never guessed.
 */
export function parseDecimalText(text: string, thousandsAmbiguous = false): DecimalParse {
  let trimmed = text.trim()
  if (trimmed.includes(',')) {
    if (trimmed.includes('.') || trimmed.indexOf(',') !== trimmed.lastIndexOf(',')) return { status: 'invalid' }
    const match = AMBIGUOUS_COMMA.exec(trimmed)
    if (thousandsAmbiguous && match) return { status: 'ambiguous', whole: match[1]!, fraction: match[2]! }
    trimmed = trimmed.replace(',', '.')
  }
  if (!DECIMAL.test(trimmed)) return { status: 'invalid' }
  const value = Number(trimmed)
  return Number.isFinite(value) ? { status: 'ok', value } : { status: 'invalid' }
}

/** Number for a valid entry, null for invalid or ambiguous text. */
export function parseDecimalNumber(text: string, thousandsAmbiguous = false): number | null {
  const parsed = parseDecimalText(text, thousandsAmbiguous)
  return parsed.status === 'ok' ? parsed.value : null
}

/** Error naming both readings of an ambiguous comma, or null when the text is not ambiguous. */
export function ambiguousCommaMessage(text: string, label: string, thousandsAmbiguous = true): string | null {
  const parsed = parseDecimalText(text, thousandsAmbiguous)
  if (parsed.status !== 'ambiguous') return null
  return `"${text.trim()}" is ambiguous for ${label}: it could mean ${parsed.whole}.${parsed.fraction} or ${parsed.whole}${parsed.fraction}. Enter it with a decimal point or without a separator.`
}
