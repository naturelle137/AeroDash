import { expect, it } from 'vitest'
import { formatFactorDown } from './performance-presentation'

it('never displays a safety factor above its value and keeps exact factors exact', () => {
  expect(formatFactorDown(1.25)).toBe('1.25')
  expect(formatFactorDown(1.43)).toBe('1.43')
  expect(formatFactorDown(1.15)).toBe('1.15')
  expect(formatFactorDown(1.248)).toBe('1.24')
  expect(formatFactorDown(1.2499999)).toBe('1.24')
  expect(formatFactorDown(1.251)).toBe('1.25')
  expect(formatFactorDown(1.429)).toBe('1.42')
})
