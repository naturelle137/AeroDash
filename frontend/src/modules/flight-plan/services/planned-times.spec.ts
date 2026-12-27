import { describe, expect, it } from 'vitest'
import { plannedTimes } from './planned-times'

const at = (value: string) => Date.parse(value)
const departure = '2026-11-30T10:00'

describe('planned times', () => {
  it('derives arrival and alternate from the trip and alternate times', () => {
    expect(plannedTimes(departure, '2026-11-30T23:00', 90, 30)).toEqual({ departure: at(departure), arrival: at('2026-11-30T11:30'), alternate: at('2026-11-30T12:00') })
  })
  it('takes the typed arrival without a trip time, also for the alternate', () => {
    expect(plannedTimes(departure, '2026-11-30T12:15', null, null)).toEqual({ departure: at(departure), arrival: at('2026-11-30T12:15'), alternate: at('2026-11-30T12:15') })
  })
  it('knows no arrival before the departure', () => {
    expect(plannedTimes(departure, '2026-11-30T09:00', null, 30)).toEqual({ departure: at(departure), arrival: null, alternate: null })
  })
  it('knows nothing from empty entries', () => {
    expect(plannedTimes('', '', 60, 30)).toEqual({ departure: null, arrival: null, alternate: null })
  })
})
