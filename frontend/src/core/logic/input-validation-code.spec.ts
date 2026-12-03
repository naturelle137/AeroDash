import { describe, expect, it } from 'vitest'
import { numericInputCode } from './input-validation-code'

describe('numericInputCode', () => {
  it.each([
    ['', 'MISSING'],
    ['   ', 'MISSING'],
    ['Infinity', 'NOT_FINITE'],
    ['-inf', 'NOT_FINITE'],
    ['NaN', 'NOT_FINITE'],
    ['1e999', 'NOT_FINITE'],
    ['abc', 'NOT_A_NUMBER'],
    ['1,2,3', 'NOT_A_NUMBER'],
    ['0x10', 'NOT_A_NUMBER'],
    ['400', 'OUT_OF_RANGE'],
    ['1,5', 'OUT_OF_RANGE'],
  ])('%j → %s', (text, code) => expect(numericInputCode(text)).toBe(code))
  it('flags a thousands-ambiguous comma only when asked', () => {
    expect(numericInputCode('1,500', true)).toBe('AMBIGUOUS')
    expect(numericInputCode('1,500')).toBe('OUT_OF_RANGE')
  })
})
