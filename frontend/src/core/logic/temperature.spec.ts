import { describe, expect, it } from 'vitest'
import { convertTemperatureText, temperatureC } from './temperature'

describe('temperature conversion', () => {
  it.each([[-40, -40], [32, 0], [59, 15], [122, 50]])('%s °F is %s °C', (fahrenheit, celsius) => {
    expect(temperatureC(fahrenheit, '°F')).toBe(celsius)
  })
  it('keeps Celsius values and unchanged units as entered', () => {
    expect(temperatureC(15, '°C')).toBe(15)
    expect(convertTemperatureText('15.0', '°C', '°C')).toBe('15.0')
  })
  it('converts valid text and leaves invalid or ambiguous text for validation', () => {
    expect(convertTemperatureText('15', '°C', '°F')).toBe('59')
    expect(convertTemperatureText('59', '°F', '°C')).toBe('15')
    expect(convertTemperatureText('invalid', '°C', '°F')).toBeNull()
    expect(convertTemperatureText('1,200', '°C', '°F')).toBeNull()
  })
})
