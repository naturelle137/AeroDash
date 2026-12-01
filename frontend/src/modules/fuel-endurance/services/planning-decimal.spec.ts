import { describe, expect, it } from 'vitest'
import { ambiguousComma, planningDecimal } from './planning-decimal'

describe('planning decimal input', () => {
  it.each(['1,200', ' 12,500 '])('rejects ambiguous %s', (value) => {
    expect(ambiguousComma(value)).toBe(true)
    expect(planningDecimal(value)).toBeNaN()
  })
  it.each([['12,5', 12.5], ['12,50', 12.5], ['12.500', 12.5], ['1200', 1200]])('accepts %s', (value, expected) => {
    expect(planningDecimal(value)).toBe(expected)
  })
})
