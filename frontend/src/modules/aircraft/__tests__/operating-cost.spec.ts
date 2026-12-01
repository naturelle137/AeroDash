import { describe, it, expect } from 'vitest'
import { parseOperatingCost, formatOperatingCost } from '../services/operating-cost'

describe('parseOperatingCost', () => {
  it('treats empty text as not stored, never 0', () => {
    expect(parseOperatingCost('')).toEqual({ ok: true, value: undefined })
    expect(parseOperatingCost('   ')).toEqual({ ok: true, value: undefined })
  })

  it('accepts zero and decimals with point or comma', () => {
    expect(parseOperatingCost('0')).toEqual({ ok: true, value: 0 })
    expect(parseOperatingCost('185.50')).toEqual({ ok: true, value: 185.5 })
    expect(parseOperatingCost('185,5')).toEqual({ ok: true, value: 185.5 })
    expect(parseOperatingCost('185,50')).toEqual({ ok: true, value: 185.5 })
    expect(parseOperatingCost('1200')).toEqual({ ok: true, value: 1200 })
    expect(parseOperatingCost('1.200')).toEqual({ ok: true, value: 1.2 })
  })

  it('rejects an ambiguous comma with both readings', () => {
    expect(parseOperatingCost('1,200')).toEqual({ ok: false, error: '"1,200" is ambiguous for operating cost: it could mean 1.200 or 1200. Enter it with a decimal point or without a separator.' })
    expect(parseOperatingCost('-1,200')).toEqual({ ok: false, error: 'Cost per flight hour cannot be negative.' })
  })

  it.each(['-1', '-0', 'abc', '1e3', 'Infinity', 'NaN', '1.2.3', '12 EUR', '1e999'])(
    'rejects %s',
    (raw) => {
      expect(parseOperatingCost(raw).ok).toBe(false)
    },
  )

  it('rejects numbers that overflow to infinity', () => {
    expect(parseOperatingCost('9'.repeat(400)).ok).toBe(false)
  })
})

describe('formatOperatingCost', () => {
  it('round-trips values and shows empty for unset', () => {
    expect(formatOperatingCost(undefined)).toBe('')
    expect(formatOperatingCost(0)).toBe('0')
    expect(formatOperatingCost(185.5)).toBe('185.5')
  })
})
