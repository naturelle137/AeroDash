import { describe, expect, it } from 'vitest'
import { armToDisplay, formatArmInUnit, massToDisplay, momentToDisplay, momentUnitLabel } from './mb-display-units'
import { LB_TO_KG } from './unit-conversion-constants'

describe('M&B display units', () => {
  it('converts a mass at the limit and back without drift', () => {
    expect(massToDisplay(LB_TO_KG * 2000, 'lb')).toBeCloseTo(2000, 9)
    expect(massToDisplay(750, 'kg')).toBe(750)
  })
  it.each([
    ['m', 2, '2.000'], ['in', 40.1234, '40.12'], ['ft', 3.5, '3.500'],
  ] as const)('formats an arm in %s at its display precision', (unit, value, shown) => {
    expect(formatArmInUnit(value, unit)).toBe(shown)
  })
  it('converts arm and moment', () => {
    expect(armToDisplay(0.0254 * 40, 'in')).toBeCloseTo(40, 9)
    expect(armToDisplay(0.3048 * 3, 'ft')).toBeCloseTo(3, 9)
    expect(momentToDisplay(LB_TO_KG * 0.0254 * 1000, 'lb', 'in')).toBeCloseTo(1000, 6)
  })
  it('labels the derived moment unit', () => {
    expect(momentUnitLabel('kg', 'm')).toBe('kg·m')
    expect(momentUnitLabel('lb', 'in')).toBe('in-lb')
    expect(momentUnitLabel('lb', 'ft')).toBe('ft-lb')
    expect(momentUnitLabel('kg', 'in')).toBe('kg·in')
  })
})
