import { describe, expect, it } from 'vitest'
import { densityAltitudeFt, HIGH_DENSITY_ALTITUDE_FT, isaTemperatureC, isHighDensityAltitude } from './density-altitude'

describe('density altitude', () => {
  it('equals pressure altitude at ISA temperature', () => {
    expect(isaTemperatureC(0)).toBe(15)
    expect(densityAltitudeFt(0, 15)).toBeCloseTo(0, 9)
    expect(densityAltitudeFt(5000, isaTemperatureC(5000))).toBeCloseTo(5000, 9)
  })
  it('adds 118.8 ft per °C above ISA', () => {
    expect(densityAltitudeFt(0, 35)).toBeCloseTo(2376, 6)
    expect(densityAltitudeFt(4000, 30)).toBeCloseTo(4000 + 118.8 * (30 - 7.08), 6)
  })
  it('is lower than pressure altitude when colder than ISA', () => {
    expect(densityAltitudeFt(0, -5)).toBeLessThan(0)
  })
  it('rejects non-finite input', () => {
    expect(densityAltitudeFt(NaN, 15)).toBeNaN()
    expect(densityAltitudeFt(0, Infinity)).toBeNaN()
  })
  it('flags the advisory threshold inclusively', () => {
    expect(isHighDensityAltitude(HIGH_DENSITY_ALTITUDE_FT)).toBe(true)
    expect(isHighDensityAltitude(HIGH_DENSITY_ALTITUDE_FT - 0.01)).toBe(false)
    expect(isHighDensityAltitude(NaN)).toBe(false)
  })
})
