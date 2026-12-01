import { expect, it } from 'vitest'
import { formatFactorDown, formatMarginPercent, formatNumberUp } from './performance-presentation'

it('never displays a safety factor above its value and keeps exact factors exact', () => {
  expect(formatFactorDown(1.25)).toBe('1.25')
  expect(formatFactorDown(1.43)).toBe('1.43')
  expect(formatFactorDown(1.15)).toBe('1.15')
  expect(formatFactorDown(1.248)).toBe('1.24')
  expect(formatFactorDown(1.2499999)).toBe('1.24')
  expect(formatFactorDown(1.251)).toBe('1.25')
  expect(formatFactorDown(1.429)).toBe('1.42')
})

it('rounds masses and raw distances up at the boundaries and keeps grouping', () => {
  expect(formatNumberUp(1012.41)).toBe('1,012.5')
  expect(formatNumberUp(1012.4)).toBe('1,012.4')
  expect(formatNumberUp(1012.401)).toBe('1,012.5')
  expect(formatNumberUp(0.1 + 0.2)).toBe('0.3')
  expect(formatNumberUp(1012.49)).toBe('1,012.5')
})

it('rounds a positive margin down and a negative one away from zero', () => {
  expect(formatMarginPercent(12.39)).toBe('+12.3')
  expect(formatMarginPercent(12.3)).toBe('+12.3')
  expect(formatMarginPercent(0.05)).toBe('+0.0')
  expect(formatMarginPercent(-12.31)).toBe('−12.4')
  expect(formatMarginPercent(-12.3)).toBe('−12.3')
  expect(formatMarginPercent(-0.01)).toBe('−0.1')
})
