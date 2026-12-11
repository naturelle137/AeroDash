import { describe, expect, it } from 'vitest'
import { numberEntryError, qnhWarning, temperatureWarning } from './entry-checks'
import { windEntryErrors } from './wind-components'

const wind = (windDirection: string, windSpeed: string, gustSpeed = '') => windEntryErrors({ windDirection, windSpeed, gustSpeed })

describe('entry checks', () => {
  it('warns only outside the temperature band, in either unit', () => {
    for (const value of [-40, 50]) expect(temperatureWarning(value, '°C')).toBeNull()
    expect(temperatureWarning(-40.1, '°C')).toContain('WARN-UI-001: Temperature -40.1 °C')
    expect(temperatureWarning(50.1, '°C')).toContain('WARN-UI-001')
    expect(temperatureWarning(122, '°F')).toBeNull()
    expect(temperatureWarning(123, '°F')).toContain('123 °F')
  })

  it('warns only outside the QNH band, naming hPa for other units', () => {
    for (const value of [950, 1100]) expect(qnhWarning(value, 'hPa')).toBeNull()
    expect(qnhWarning(949.9, 'hPa')).toContain('WARN-UI-001: QNH 949.9 hPa')
    expect(qnhWarning(1100.1, 'hPa')).toContain('WARN-UI-001')
    expect(qnhWarning(27, 'inHg')).toContain('27 inHg (914.3 hPa)')
  })

  it.each([
    ['', null], ['  ', null], ['0', null], ['-4,5', null],
    ['abc', 'QNH must be a number.'], ['-', 'QNH must be a number.'], ['0x10', 'QNH must be a number.'],
    ['NaN', 'QNH must be a finite number.'], ['1e999', 'QNH must be a finite number.'],
  ])('names the field for %j', (text, expected) => {
    expect(numberEntryError(text, 'QNH')).toBe(expected)
  })

  it('never guesses an ambiguous comma', () => {
    expect(numberEntryError('1,013', 'QNH', true)).toContain('could mean 1.013 or 1013')
  })

  it('does not judge blank wind entries, and keeps 0 distinct from blank', () => {
    expect(wind('', '', '')).toEqual({})
    expect(wind('', '0')).toEqual({})
    expect(wind('0', '').windDirection).toContain('from 1 to 360')
    expect(wind('', '', '0')).toEqual({})
  })

  it('rejects direction, speed and gust outside their bounds or not numeric', () => {
    for (const direction of ['1', '360']) expect(wind(direction, '10')).toEqual({})
    for (const direction of ['0', '361', 'VRB']) expect(wind(direction, '10').windDirection).toContain('Wind direction')
    for (const speed of ['-1', '201', 'x']) expect(wind('90', speed).windSpeed).toContain('Wind speed')
    for (const gust of ['-1', '201', 'x']) expect(wind('90', '10', gust).gustSpeed).toContain('Gust speed')
  })

  it('rejects a gust below the wind speed only', () => {
    expect(wind('90', '10', '9,9').gustSpeed).toBe('Gust speed is below the wind speed.')
    expect(wind('90', '10', '10')).toEqual({})
    expect(wind('90', '0', '0')).toEqual({})
  })
})
