import { parseDecimalNumber } from './decimal-text'
import type { TemperatureUnit } from '../domain/units'

export function temperatureC(value: number, unit: TemperatureUnit): number {
  return unit === '°F' ? (value - 32) / 1.8 : value
}

export function convertTemperatureText(text: string, from: TemperatureUnit, to: TemperatureUnit): string | null {
  const value = parseDecimalNumber(text, true)
  if (value === null) return null
  if (from === to) return text
  return String(from === '°F' ? temperatureC(value, from) : value * 1.8 + 32)
}
