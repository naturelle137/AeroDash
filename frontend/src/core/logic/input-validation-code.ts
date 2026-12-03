import { parseDecimalText } from './decimal-text'

export type InputValidationCode = 'MISSING' | 'NOT_A_NUMBER' | 'NOT_FINITE' | 'AMBIGUOUS' | 'OUT_OF_RANGE' | 'INVALID_SELECTION'

const NON_FINITE_WORD = /^[+-]?(inf(inity)?|nan)$/i
const EXPONENT = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)e[+-]?\d+$/i

/** Why a rejected numeric entry failed; the entered value itself is never part of the result. */
export function numericInputCode(text: string, thousandsAmbiguous = false): InputValidationCode {
  const trimmed = text.trim()
  if (trimmed === '') return 'MISSING'
  if (NON_FINITE_WORD.test(trimmed) || (EXPONENT.test(trimmed) && !Number.isFinite(Number(trimmed)))) return 'NOT_FINITE'
  const parsed = parseDecimalText(trimmed, thousandsAmbiguous)
  if (parsed.status === 'ambiguous') return 'AMBIGUOUS'
  return parsed.status === 'invalid' ? 'NOT_A_NUMBER' : 'OUT_OF_RANGE'
}
