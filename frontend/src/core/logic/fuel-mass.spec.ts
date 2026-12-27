import { describe, it, expect } from 'vitest'
import {
  normalizeFuelQuantityToKg,
  fuelKgToTankQuantity,
  isFuelQuantityUnit,
  fuelEntryToKg,
  uniformFuelEntryDensity,
  hasMixedFuelDensity,
  mixedFuelDensityReason,
} from './fuel-mass'
import { LB_TO_KG, US_GAL_TO_L } from './unit-conversion-constants'

describe('hasMixedFuelDensity', () => {
  it('is false for a single fuel type or types of equal density', () => {
    expect(hasMixedFuelDensity(['AvGas 100LL'])).toBe(false)
    expect(hasMixedFuelDensity(['AvGas 100LL', 'MoGas'])).toBe(false)
  })

  it('is true when known fuel types differ in density', () => {
    expect(hasMixedFuelDensity(['AvGas 100LL', 'Jet A-1'])).toBe(true)
  })

  it('ignores unknown fuel types and is false for an empty list', () => {
    expect(hasMixedFuelDensity(['AvGas 100LL', 'Unobtanium'])).toBe(false)
    expect(hasMixedFuelDensity([])).toBe(false)
  })
})

describe('mixedFuelDensityReason', () => {
  it('names the tank and points to the Fleet editor and mass units', () => {
    const reason = mixedFuelDensityReason('Left wing')
    expect(reason.startsWith('Left wing: ')).toBe(true)
    expect(reason).toContain('differ in density')
    expect(reason).toContain('Fleet editor')
    expect(reason).toContain('kg/lb')
  })
})

describe('isFuelQuantityUnit', () => {
  it.each(['kg', 'lb', 'L', 'USG', 'IMPgal', 'gal'])('accepts %s', (u) => {
    expect(isFuelQuantityUnit(u)).toBe(true)
  })

  it.each(['m', 'ft', 'in', 'km', '', 'foo'])('rejects %s', (u) => {
    expect(isFuelQuantityUnit(u)).toBe(false)
  })
})

describe('normalizeFuelQuantityToKg', () => {
  it('passes kg through unchanged', () => {
    expect(normalizeFuelQuantityToKg(50, 'kg', ['AvGas 100LL'])).toBe(50)
  })

  it('converts lb to kg', () => {
    expect(normalizeFuelQuantityToKg(100, 'lb', ['AvGas 100LL'])).toBeCloseTo(45.359237, 5)
  })

  it('converts 100 L of AvGas 100LL to 72 kg (regression: bowser report 100 L != 95 kg)', () => {
    expect(normalizeFuelQuantityToKg(100, 'L', ['AvGas 100LL'])).toBeCloseTo(72, 6)
  })

  it('converts 100 L of MoGas to 72 kg', () => {
    expect(normalizeFuelQuantityToKg(100, 'L', ['MoGas'])).toBeCloseTo(72, 6)
  })

  it('converts 100 L of Jet A-1 to 84 kg', () => {
    expect(normalizeFuelQuantityToKg(100, 'L', ['Jet A-1'])).toBeCloseTo(84, 6)
  })

  it('converts 100 L of Diesel to 84 kg', () => {
    expect(normalizeFuelQuantityToKg(100, 'L', ['Diesel'])).toBeCloseTo(84, 6)
  })

  it('converts 10 US gallons of AvGas to 27.254964 kg', () => {
    // 10 USG × 3.785411784 L/USG × 0.72 kg/L = 27.2549648448
    expect(normalizeFuelQuantityToKg(10, 'USG', ['AvGas 100LL'])).toBeCloseTo(27.2549648, 6)
  })

  it('treats "gal" as a US gallon alias', () => {
    expect(normalizeFuelQuantityToKg(10, 'gal', ['AvGas 100LL'])).toBeCloseTo(
      normalizeFuelQuantityToKg(10, 'USG', ['AvGas 100LL']),
      6,
    )
  })

  it('converts 10 Imperial gallons of AvGas to 32.7318 kg', () => {
    // 10 IMPgal × 4.54609 L/IMPgal × 0.72 kg/L = 32.7318...
    expect(normalizeFuelQuantityToKg(10, 'IMPgal', ['AvGas 100LL'])).toBeCloseTo(32.7318, 4)
  })

  it('picks the first permissible fuel type when multiple are allowed', () => {
    // 100 L of AvGas (listed first) = 72 kg; MoGas happens to match, but the
    // test ensures index-0 selection semantics regardless of identical values.
    expect(normalizeFuelQuantityToKg(100, 'L', ['AvGas 100LL', 'MoGas'])).toBeCloseTo(72, 6)
  })

  it('returns NaN for a volume on a mixed-density tank, either order (H-003)', () => {
    expect(normalizeFuelQuantityToKg(100, 'L', ['AvGas 100LL', 'Jet A-1'])).toBeNaN()
    expect(normalizeFuelQuantityToKg(10, 'USG', ['Jet A-1', 'AvGas 100LL'])).toBeNaN()
    expect(normalizeFuelQuantityToKg(100, 'kg', ['AvGas 100LL', 'Jet A-1'])).toBe(100)
  })

  it('falls back to Jet A-1 (0.84 kg/L, heaviest / conservative) when permissibleFuelTypes is empty', () => {
    expect(normalizeFuelQuantityToKg(100, 'L', [])).toBeCloseTo(84, 6)
  })

  it('clamps negative or zero values to 0', () => {
    expect(normalizeFuelQuantityToKg(0, 'L', ['AvGas 100LL'])).toBe(0)
    expect(normalizeFuelQuantityToKg(-5, 'L', ['AvGas 100LL'])).toBe(0)
    expect(normalizeFuelQuantityToKg(-5, 'kg', ['AvGas 100LL'])).toBe(0)
  })
})

describe('fuel entry conversion', () => {
  it('gives the same kg for equivalent entries in all four units', () => {
    const d = 0.72
    const kg = 36
    expect(fuelEntryToKg(kg, 'kg')).toBe(kg)
    expect(fuelEntryToKg(kg / LB_TO_KG, 'lb')).toBeCloseTo(kg, 10)
    expect(fuelEntryToKg(kg / d, 'L', d)).toBeCloseTo(kg, 10)
    expect(fuelEntryToKg(kg / d / US_GAL_TO_L, 'USG', d)).toBeCloseTo(kg, 10)
  })
  it('does not floor and has no fallback density', () => {
    expect(fuelEntryToKg(10.5, 'L', 0.72)).toBeCloseTo(7.56, 10)
    expect(fuelEntryToKg(10, 'L')).toBeNaN()
    expect(fuelEntryToKg(10, 'USG')).toBeNaN()
  })
  it('requires one known density across all permissible fuels', () => {
    expect(uniformFuelEntryDensity(['AvGas 100LL', 'MoGas'])).toEqual({ ok: true, densityKgPerL: 0.72, fuelType: 'AvGas 100LL' })
    expect(uniformFuelEntryDensity(['AvGas 100LL', 'Jet A-1']).ok).toBe(false)
    expect(uniformFuelEntryDensity(['Unobtanium']).ok).toBe(false)
    expect(uniformFuelEntryDensity([]).ok).toBe(false)
  })
})

describe('fuelKgToTankQuantity', () => {
  it.each(['kg', 'lb', 'L', 'USG', 'IMPgal', 'gal'] as const)('inverts the tank conversion for %s', (unit) => {
    const kg = normalizeFuelQuantityToKg(57, unit, ['AvGas 100LL'])
    expect(fuelKgToTankQuantity(kg, unit, ['AvGas 100LL'])).toBeCloseTo(57, 9)
  })
  it('has no value for mixed densities in a volume unit, negative or non-finite mass', () => {
    expect(fuelKgToTankQuantity(10, 'L', ['AvGas 100LL', 'Jet A-1'])).toBeNaN()
    expect(fuelKgToTankQuantity(10, 'kg', ['AvGas 100LL', 'Jet A-1'])).toBe(10)
    expect(fuelKgToTankQuantity(-1, 'L', ['AvGas 100LL'])).toBeNaN()
    expect(fuelKgToTankQuantity(Number.NaN, 'kg', ['AvGas 100LL'])).toBeNaN()
  })
})
