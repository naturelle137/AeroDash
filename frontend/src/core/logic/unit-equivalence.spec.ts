import { describe, expect, it } from 'vitest'
import { compareWindLimits } from './wind-limits'
import { computeWindComponents, convertWindSpeedText } from './wind-components'
import { convertQnhText, derivePressureAltitude, qnhToHpa } from './pressure-altitude'
import { recoverUnitPreferences } from './unit-preferences'

const wind = (windSpeed: string, unit: string) => ({ runwayHeading: '90', windDirection: '60', windSpeed, unit })
const pa = (qnh: string, qnhUnit: string) => derivePressureAltitude({ qnh, qnhUnit, elevation: '500', elevationUnit: 'ft' })

describe('mph wind', () => {
  it('gives the same components as the equivalent knots', () => {
    const mph = computeWindComponents(wind('23.0', 'mph'))
    const kt = computeWindComponents(wind(String(23 * 1609.344 / 1852), 'kt'))
    if (mph.status !== 'valid' || kt.status !== 'valid') throw new Error('expected valid')
    expect(mph.unit).toBe('mph')
    expect(mph.headwind * (1609.344 / 1852)).toBeCloseTo(kt.headwind, 1)
  })
  it('does not compare mph as m/s against knot limits', () => {
    const limits = [{ component: 'MaxTotalWind' as const, value: 20, classification: 'Limit' as const }]
    // 20 mph = 17.4 kt (within); 22 mph = 19.1 kt (within); 24 mph = 20.9 kt (exceeds).
    expect(compareWindLimits(wind('22', 'mph'), limits)).toEqual([])
    expect(compareWindLimits(wind('24', 'mph'), limits)).toHaveLength(1)
    expect(compareWindLimits(wind('20.9', 'kt'), limits)).toHaveLength(1)
    expect(compareWindLimits(wind('10.4', 'm/s'), limits)).toHaveLength(1)
  })
  it('compares a limit entered in each unit as the same limit, at it and just above it', () => {
    // 10 kt = 18.52 km/h = 11.5078 mph = 5.1444 m/s.
    const entered: [number, string][] = [[10, 'kt'], [18.52, 'km/h'], [10 * 1852 / 1609.344, 'mph'], [18.52 / 3.6, 'm/s']]
    for (const [value, unit] of entered) {
      const limits = [{ component: 'MaxTotalWind' as const, value, unit: unit as 'kt', classification: 'Limit' as const }]
      expect(compareWindLimits(wind('10', 'kt'), limits)).toEqual([])
      expect(compareWindLimits(wind('10.01', 'kt'), limits)).toHaveLength(1)
    }
    expect(compareWindLimits(wind('10.2', 'kt'), [{ component: 'MaxTotalWind', value: 10, classification: 'Limit' }])).toHaveLength(1)
  })
  it('converts text on a unit change and leaves invalid text unchanged', () => {
    expect(convertWindSpeedText('20', 'kt', 'mph')).toBe('23.02')
    expect(convertWindSpeedText('23,02', 'mph', 'kt')).toBe('20')
    expect(convertWindSpeedText('', 'kt', 'mph')).toBeNull()
    expect(convertWindSpeedText('abc', 'kt', 'mph')).toBeNull()
  })
})

describe('inHg and mmHg QNH', () => {
  it('normalizes to hPa', () => {
    expect(qnhToHpa(29.92, 'inHg')).toBeCloseTo(1013.2, 1)
    expect(qnhToHpa(760, 'mmHg')).toBeCloseTo(1013.25, 1)
  })
  it('gives equivalent pressure altitude for equivalent inputs', () => {
    const hpa = pa('1013.25', 'hPa')
    const inhg = pa(String(1013.25 / 33.86389), 'inHg')
    const mmhg = pa(String(1013.25 / 1.33322387415), 'mmHg')
    for (const r of [inhg, mmhg]) {
      if (r.status !== 'valid' || hpa.status !== 'valid') throw new Error('expected valid')
      expect(r.pressureAltitudeFt).toBeCloseTo(hpa.pressureAltitudeFt, 6)
    }
  })
  it('applies range check and advisory to the normalized value', () => {
    const low = pa('28.00', 'inHg') // 948.2 hPa: advisory only
    expect(low.status === 'valid' && low.warnings.qnhOutsideAdvisoryRange).toBe(true)
    expect(pa('29.92', 'inHg')).toMatchObject({ status: 'valid', warnings: { qnhOutsideAdvisoryRange: false } })
    expect(pa('1013', 'inHg').status).toBe('invalid')
    expect(pa('24', 'inHg').status).toBe('invalid')
    expect(pa('29.92', 'psi').status).toBe('invalid')
  })
  it('converts text on a unit change', () => {
    expect(convertQnhText('1013.25', 'hPa', 'inHg')).toBe('29.921')
    expect(convertQnhText('29.92', 'inHg', 'hPa')).toBe('1013.2')
    expect(convertQnhText('', 'hPa', 'inHg')).toBeNull()
  })
  it('still loads saved preferences with hPa and accepts the other units', () => {
    const base = { schemaVersion: 1, qnh: 'hPa', pressureAltitude: 'ft', fieldElevation: 'ft', runwayDistance: 'm' }
    expect(recoverUnitPreferences(JSON.stringify(base)).status).toBe('loaded')
    expect(recoverUnitPreferences(JSON.stringify({ ...base, qnh: 'inHg' })).status).toBe('loaded')
    expect(recoverUnitPreferences(JSON.stringify({ ...base, qnh: 'psi' })).status).toBe('invalid')
  })
})
