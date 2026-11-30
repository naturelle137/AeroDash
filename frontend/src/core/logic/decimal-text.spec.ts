import { describe, expect, it } from 'vitest'
import { ambiguousCommaMessage, parseDecimalNumber, parseDecimalText } from './decimal-text'

describe('parseDecimalText', () => {
  it('treats one comma and one point alike', () => {
    expect(parseDecimalNumber('12,5')).toBe(12.5)
    expect(parseDecimalNumber('12.5')).toBe(12.5)
    expect(parseDecimalNumber('-0,5')).toBe(-0.5)
  })
  it.each(['1,2,3', '1.2,3', '1,2.3', '1,,2', ',', 'abc', '', '0x10'])('rejects %j', (text) => {
    expect(parseDecimalNumber(text)).toBeNull()
  })
  it('refuses to guess a comma with three digits when ambiguous', () => {
    expect(parseDecimalText('1,200', true)).toEqual({ status: 'ambiguous', whole: '1', fraction: '200' })
    expect(parseDecimalNumber('1,200')).toBe(1.2)
    expect(parseDecimalNumber('1,20', true)).toBe(1.2)
    expect(parseDecimalNumber('1.200', true)).toBe(1.2)
    expect(ambiguousCommaMessage('1,200', 'mass')).toContain('1.200 or 1200')
    expect(ambiguousCommaMessage('1,20', 'mass')).toBeNull()
  })
})
