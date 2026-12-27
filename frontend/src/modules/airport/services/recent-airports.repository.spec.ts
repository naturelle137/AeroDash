import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createManualRunwayRecord, type ManualRunway } from '@/core/logic/manual-runway'
import { loadAerodromes, loadRecentAirports, markAerodromeUsed, RECENT_AIRPORTS_KEY, removeRecentAirport, saveRecentAirport } from './recent-airports.repository'

const runway: ManualRunway = { aerodrome: 'A', airportName: 'A', designator: '09', tora: { value: 1000, unit: 'm' }, lda: { value: 900, unit: 'm' }, fieldElevation: { value: 0, unit: 'ft' }, surface: { type: 'paved', condition: 'dry' } }
const record = (aerodrome: string) => createManualRunwayRecord({ ...runway, aerodrome, airportName: aerodrome }, new Date('2026-01-01T00:00:00Z'))

// Only directions with an ICAO indicator are grouped into one aerodrome.
const runwayOf = (aerodrome: string, designator: string) => createManualRunwayRecord({ ...runway, aerodrome, icao: aerodrome, airportName: aerodrome, designator }, new Date('2026-01-01T00:00:00Z'))

beforeEach(() => localStorage.clear())
describe('aerodrome library', () => {
  it('keeps 30 aerodromes, some with two directions, across a reload, the last saved first', () => {
    const names = Array.from({ length: 30 }, (_, index) => `ED${String.fromCharCode(65 + Math.floor(index / 26))}${String.fromCharCode(65 + (index % 26))}`)
    for (const [index, name] of names.entries()) {
      saveRecentAirport(runwayOf(name, '09'))
      if (index % 3 === 0) saveRecentAirport(runwayOf(name, '27'))
    }
    expect(loadAerodromes()?.map((item) => item.shared.aerodrome)).toEqual([...names].reverse())
    expect(loadRecentAirports()).toHaveLength(40)
    saveRecentAirport(runwayOf('EDAA', '09'))
    expect(loadAerodromes()).toHaveLength(30)
    expect(loadRecentAirports()).toHaveLength(40)
  })
  it('moves a used aerodrome to the front without changing a stored value', () => {
    for (const [name, designator] of [['EDAA', '09'], ['EDAA', '27'], ['EDAB', '09']] as const) saveRecentAirport(runwayOf(name, designator))
    const before = loadAerodromes()!
    markAerodromeUsed(runwayOf('EDAA', '09'))
    expect(loadAerodromes()).toEqual([before[1], before[0]])
  })
  it('loads a library stored as the former flat list unchanged', () => {
    const stored = ['E', 'D', 'C', 'B', 'A'].map(record)
    localStorage.setItem(RECENT_AIRPORTS_KEY, JSON.stringify(stored))
    expect(loadRecentAirports()).toEqual(stored)
  })
  it.each(['saving a new aerodrome', 'reordering', 'removing'])('keeps the stored library intact when %s fails on a full storage', (operation) => {
    for (let index = 0; index < 30; index++) saveRecentAirport(record(`AD${index}`))
    const stored = localStorage.getItem(RECENT_AIRPORTS_KEY)
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError') })
    const result = operation === 'removing' ? removeRecentAirport(record('AD0')) : operation === 'reordering' ? markAerodromeUsed(record('AD0')) : saveRecentAirport(record('NEW'))
    write.mockRestore()
    expect(result).toBeNull()
    expect(localStorage.getItem(RECENT_AIRPORTS_KEY)).toBe(stored)
  })
  it('preserves separate runway directions and their declared source dates', () => {
    const first = createManualRunwayRecord({ ...runway, source: 'Chart A', expiryDate: '2026-01-31' }, new Date('2026-01-01T00:00:00Z'))
    const second = createManualRunwayRecord({ ...runway, designator: '27', source: 'Chart B', expiryDate: '2026-02-28' }, new Date('2026-01-02T00:00:00Z'))
    saveRecentAirport(first)
    saveRecentAirport(second)
    expect(loadRecentAirports()).toEqual([second, first])
    saveRecentAirport({ ...first, runway: { ...first.runway, aerodrome: 'a', airportName: 'a' } })
    expect(loadRecentAirports()?.map(item => item.runway.designator)).toEqual(['09', '27'])
  })
  it.each(['{', '{}', '[null]', '[{"schemaVersion":999}]'])('ignores malformed history %s', (raw) => {
    localStorage.setItem(RECENT_AIRPORTS_KEY, raw)
    expect(loadRecentAirports()).toBeNull()
    expect(removeRecentAirport(record('A'))).toBeNull()
    expect(saveRecentAirport(record('A'))).toBeNull()
    expect(localStorage.getItem(RECENT_AIRPORTS_KEY)).toBe(raw)
  })
  it('removes only the selected runway direction', () => {
    const first = record('A')
    const second = { ...first, runway: { ...first.runway, designator: '27' } }
    saveRecentAirport(first)
    saveRecentAirport(second)
    expect(removeRecentAirport(first)).toEqual([second])
    expect(loadRecentAirports()).toEqual([second])
  })
})
