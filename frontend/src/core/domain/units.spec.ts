import { describe, expect, it } from 'vitest'
import {
  ALTITUDE_UNITS,
  ARM_UNITS,
  DISTANCE_UNITS,
  MASS_UNITS,
  MOMENT_UNITS,
  PRESSURE_UNITS,
  SPEED_UNITS,
  TEMPERATURE_UNITS,
  VOLUME_UNITS,
} from './units'

// REQ-SYS-004 / REQ-SYS-050: the supported unit symbols per physical kind.
describe('supported unit symbols', () => {
  it('lists exactly the units named by the requirements', () => {
    expect(VOLUME_UNITS).toEqual(['L', 'gal'])
    expect(MASS_UNITS).toEqual(['kg', 'lb'])
    expect(SPEED_UNITS).toEqual(['km/h', 'mph', 'kt', 'm/s'])
    expect(ARM_UNITS).toEqual(['m', 'in', 'ft'])
    expect(MOMENT_UNITS).toEqual(['kg·m', 'in-lb', 'ft-lb'])
    expect(TEMPERATURE_UNITS).toEqual(['°C', '°F'])
    expect(ALTITUDE_UNITS).toEqual(['ft', 'm'])
    expect(DISTANCE_UNITS).toEqual(['km', 'mi', 'nm'])
    expect(PRESSURE_UNITS).toEqual(['hPa', 'inHg', 'mmHg'])
  })
})
