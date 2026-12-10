import { describe, expect, it } from 'vitest'
import { formatFuelVolume, convertLengthText, DEFAULT_UNIT_PREFERENCES, isLengthUnit, recoverUnitPreferences } from './unit-preferences'

describe('unit preferences and physical lengths', () => {
  it('uses the fixed fallback and accepts explicit saved overrides', () => {
    expect(DEFAULT_UNIT_PREFERENCES).toEqual({ schemaVersion: 2, qnh: 'hPa', temperature: '°C', pressureAltitude: 'ft', fieldElevation: 'ft', runwayDistance: 'm', resultMass: 'kg', resultArm: 'm', fuelVolume: 'L', windSpeed: 'kt', tripDistance: 'nm', tripSpeed: 'kt' })
    expect(recoverUnitPreferences(null)).toEqual({ status: 'empty' })
    const saved = { ...DEFAULT_UNIT_PREFERENCES, fieldElevation: 'm', runwayDistance: 'ft' }
    expect(recoverUnitPreferences(JSON.stringify(saved))).toEqual({ status: 'loaded', preferences: saved })
  })
  it.each(['{', '{}', 'null', JSON.stringify({ ...DEFAULT_UNIT_PREFERENCES, qnh: 'psi' }), JSON.stringify({ ...DEFAULT_UNIT_PREFERENCES, schemaVersion: 3 }), JSON.stringify({ ...DEFAULT_UNIT_PREFERENCES, numericPa: 1000 })])('rejects unsupported storage %s', (raw) => {
    expect(recoverUnitPreferences(raw)).toEqual({ status: 'invalid' })
  })
  it('migrates version 1 and falls back per field without losing other choices', () => {
    const v1 = { schemaVersion: 1, qnh: 'inHg', pressureAltitude: 'ft', fieldElevation: 'm', runwayDistance: 'ft' }
    expect(recoverUnitPreferences(JSON.stringify(v1))).toEqual({ status: 'loaded', preferences: { ...DEFAULT_UNIT_PREFERENCES, qnh: 'inHg', fieldElevation: 'm', runwayDistance: 'ft' } })
    const bad = { ...DEFAULT_UNIT_PREFERENCES, qnh: 'inHg', temperature: 'K', pressureAltitude: 'km' }
    expect(recoverUnitPreferences(JSON.stringify(bad))).toEqual({ status: 'loaded', preferences: { ...DEFAULT_UNIT_PREFERENCES, qnh: 'inHg' } })
    const saved = { ...DEFAULT_UNIT_PREFERENCES, temperature: '°F', pressureAltitude: 'm' }
    expect(recoverUnitPreferences(JSON.stringify(saved))).toEqual({ status: 'loaded', preferences: saved })
  })
  it('loads a version-2 record without a wind-speed unit with kt and keeps the other choices', () => {
    const { windSpeed: _omitted, ...older } = { ...DEFAULT_UNIT_PREFERENCES, qnh: 'inHg', resultMass: 'lb', fieldElevation: 'm' }
    expect(recoverUnitPreferences(JSON.stringify(older))).toEqual({ status: 'loaded', preferences: { ...DEFAULT_UNIT_PREFERENCES, qnh: 'inHg', resultMass: 'lb', fieldElevation: 'm', windSpeed: 'kt' } })
    const bad = { ...DEFAULT_UNIT_PREFERENCES, qnh: 'inHg', windSpeed: 'knots' }
    expect(recoverUnitPreferences(JSON.stringify(bad))).toEqual({ status: 'loaded', preferences: { ...DEFAULT_UNIT_PREFERENCES, qnh: 'inHg' } })
    const saved = { ...DEFAULT_UNIT_PREFERENCES, windSpeed: 'm/s' }
    expect(recoverUnitPreferences(JSON.stringify(saved))).toEqual({ status: 'loaded', preferences: saved })
  })
  it('loads a record without trip units with nm and kt and keeps the other choices', () => {
    const { tripDistance: _d, tripSpeed: _s, ...older } = { ...DEFAULT_UNIT_PREFERENCES, qnh: 'inHg', windSpeed: 'm/s' }
    expect(recoverUnitPreferences(JSON.stringify(older))).toEqual({ status: 'loaded', preferences: { ...DEFAULT_UNIT_PREFERENCES, qnh: 'inHg', windSpeed: 'm/s' } })
    const bad = { ...DEFAULT_UNIT_PREFERENCES, qnh: 'inHg', tripDistance: 'furlong', tripSpeed: 'knots' }
    expect(recoverUnitPreferences(JSON.stringify(bad))).toEqual({ status: 'loaded', preferences: { ...DEFAULT_UNIT_PREFERENCES, qnh: 'inHg' } })
    const saved = { ...DEFAULT_UNIT_PREFERENCES, tripDistance: 'km', tripSpeed: 'mph' }
    expect(recoverUnitPreferences(JSON.stringify(saved))).toEqual({ status: 'loaded', preferences: saved })
  })
  it('converts positive and negative quantities without relabelling', () => {
    expect(convertLengthText('1000', 'ft', 'm')).toBe('304.8')
    expect(convertLengthText('1e3', 'ft', 'm')).toBe('304.8')
    expect(convertLengthText('3.048E2', 'm', 'ft')).toBe('1000')
    expect(convertLengthText('304.8', 'm', 'ft')).toBe('1000')
    expect(convertLengthText('-100', 'ft', 'm')).toBe('-30.48')
    expect(convertLengthText(' 0 ', 'm', 'ft')).toBe('0')
    expect(convertLengthText(' 12.50 ', 'm', 'm')).toBe('12.50')
    expect(isLengthUnit('m')).toBe(true)
    expect(isLengthUnit('ft')).toBe(true)
    expect(isLengthUnit('nm')).toBe(false)
  })
  it.each(['', 'Infinity', 'NaN', '1x', '0x10', '1e999', '9'.repeat(400)])('leaves invalid text %s for field validation', (text) => {
    expect(convertLengthText(text, 'ft', 'm')).toBeNull()
  })
})

it('keeps conversion overflow invalid instead of silently relabelling a finite input', () => {
  expect(convertLengthText('1e308', 'm', 'ft')).toBe('Infinity')
})

describe('fuel volume display', () => {
  it('restores the fuel volume preference, defaults an absent or unknown one to L and keeps other choices', () => {
    const saved = { ...DEFAULT_UNIT_PREFERENCES, fuelVolume: 'USG' }
    expect(recoverUnitPreferences(JSON.stringify(saved))).toEqual({ status: 'loaded', preferences: saved })
    const { fuelVolume: _absent, ...earlier } = { ...DEFAULT_UNIT_PREFERENCES, qnh: 'inHg' }
    expect(recoverUnitPreferences(JSON.stringify(earlier))).toEqual({ status: 'loaded', preferences: { ...DEFAULT_UNIT_PREFERENCES, qnh: 'inHg', fuelVolume: 'L' } })
    const bad = { ...DEFAULT_UNIT_PREFERENCES, fuelVolume: 'gal', qnh: 'inHg' }
    expect(recoverUnitPreferences(JSON.stringify(bad))).toEqual({ status: 'loaded', preferences: { ...DEFAULT_UNIT_PREFERENCES, qnh: 'inHg' } })
  })
  it.each(['L', 'USG'] as const)('rounds %s volumes from the unrounded value and never shows a shortage as 0', (unit) => {
    const perUnit = unit === 'L' ? 1 : 3.785411784
    const step = (n: number) => n * perUnit * 0.72
    // 10.04 and 10.06 display units straddle the 10.0 / 10.1 step.
    expect(formatFuelVolume(step(10.04), 0.72, unit, 'down')).toBe(`10.0 ${unit === 'L' ? 'L' : 'US gal'}`)
    expect(formatFuelVolume(step(10.04), 0.72, unit, 'up')).toBe(`10.1 ${unit === 'L' ? 'L' : 'US gal'}`)
    expect(formatFuelVolume(step(10.06), 0.72, unit, 'down')).toBe(`10.0 ${unit === 'L' ? 'L' : 'US gal'}`)
    expect(formatFuelVolume(step(0.01), 0.72, unit, 'up')).toMatch(/^<0\.1|^0\.1/)
    expect(formatFuelVolume(step(0.01), 0.72, unit, 'down')).toMatch(/^<0\.1/)
  })
})
