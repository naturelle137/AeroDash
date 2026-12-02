import { describe, expect, it } from 'vitest'
import { tripTimeMinutes } from './trip-time'

const minutes = (...args: Parameters<typeof tripTimeMinutes>) => {
  const r = tripTimeMinutes(...args)
  if (!r.ok) throw new Error(r.reason)
  return r.minutes
}

describe('tripTimeMinutes', () => {
  it('returns exact whole minutes without rounding up', () => {
    expect(minutes(100, 'nm', 100, 'kt')).toBe(60)
    expect(minutes(185.2, 'km', 100, 'kt')).toBe(60)
    expect(minutes(100, 'mi', 100, 'mph')).toBe(60)
    expect(minutes(60, 'km', 60, 'km/h')).toBe(60)
  })
  it('rounds up from the unrounded value', () => {
    expect(minutes(100, 'nm', 120, 'kt')).toBe(50)
    expect(minutes(101, 'nm', 120, 'kt')).toBe(51) // 50.5
    expect(minutes(100.01, 'nm', 100, 'kt')).toBe(61)
    expect(minutes(1, 'nm', 1000, 'kt')).toBe(1) // 0.06 min
  })
  it('gives zero minutes for zero distance', () => {
    expect(minutes(0, 'km', 90, 'km/h')).toBe(0)
  })
  it('converts m/s', () => {
    expect(minutes(36, 'km', 10, 'm/s')).toBe(60)
  })
  it('rejects invalid distance and ground speed', () => {
    for (const d of [-1, NaN, Infinity]) expect(tripTimeMinutes(d, 'nm', 100, 'kt')).toEqual({ ok: false, reason: 'INVALID_DISTANCE' })
    for (const s of [0, -5, NaN, Infinity]) expect(tripTimeMinutes(10, 'nm', s, 'kt')).toEqual({ ok: false, reason: 'INVALID_GROUND_SPEED' })
  })
})
