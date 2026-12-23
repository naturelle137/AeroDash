import { describe, expect, it } from 'vitest'
import { MANUAL_RUNWAY_RECORD_VERSION, type ManualRunwayRecord } from '@/core/logic/manual-runway'
import { aerodromeLabel, libraryKey, summarizeAerodrome } from './aerodrome-summary'

// Synthetic aerodrome; not a published declaration.
const record: ManualRunwayRecord = {
  schemaVersion: MANUAL_RUNWAY_RECORD_VERSION,
  savedAt: '2026-11-12T08:00:00.000Z',
  runway: { aerodrome: 'TEST', icao: 'TEST', designator: '27', heading: 270, tora: { value: 800, unit: 'm' }, lda: { value: 700, unit: 'm' }, fieldElevation: { value: 1000, unit: 'ft' }, surface: { type: 'paved', condition: 'dry' } },
}
const empty = { qnh: { qnh: '', qnhUnit: 'hPa' }, wind: { windDirection: '', windSpeed: '', unit: 'kt', gustSpeed: '' } }

describe('aerodrome summary', () => {
  it('names the aerodrome and runway', () => {
    expect(aerodromeLabel(record)).toBe('TEST runway 27')
    expect(libraryKey(record.runway)).toBe('test|27')
  })
  it('derives pressure altitude from this aerodrome QNH and its own elevation', () => {
    const summary = summarizeAerodrome(record, { ...empty, qnh: { qnh: '1013.25', qnhUnit: 'hPa' } })
    expect(summary.pressureAltitude).toMatchObject({ status: 'ready', ft: 1000 })
    const lower = summarizeAerodrome(record, { ...empty, qnh: { qnh: '1003.25', qnhUnit: 'hPa' } })
    expect(lower.pressureAltitude.status === 'ready' && lower.pressureAltitude.ft).toBeGreaterThan(1250)
  })
  it('names the missing input instead of defaulting', () => {
    const summary = summarizeAerodrome(record, empty)
    expect(summary.pressureAltitude).toEqual({ status: 'missing', text: 'Enter QNH for this aerodrome.' })
    expect(summary.wind).toEqual({ status: 'missing', text: 'Enter wind direction and speed for this aerodrome.' })
    const noHeading = { ...record, runway: { ...record.runway, heading: undefined } }
    expect(summarizeAerodrome(noHeading, { ...empty, wind: { windDirection: '270', windSpeed: '10', unit: 'kt', gustSpeed: '' } }).wind.text).toContain('Declare the heading of runway 27')
  })
  it('names the missing variation for an unstated reference and derives exactly once both references are stated', () => {
    const wind = { windDirection: '270', windSpeed: '10', unit: 'kt', gustSpeed: '' }
    const unstated = summarizeAerodrome(record, { ...empty, wind })
    expect(unstated.wind).toEqual({ status: 'missing', text: 'missing: magnetic variation of TEST', field: 'magnetic-variation' })
    expect(unstated.wind.text).not.toContain('180')
    const bounded = summarizeAerodrome({ ...record, runway: { ...record.runway, magneticVariation: { degrees: 5, direction: 'E' } } }, { ...empty, wind })
    expect(bounded.wind.text).toContain('bounded by variation ±5°')
    const stated = summarizeAerodrome({ ...record, runway: { ...record.runway, headingReference: 'true' } }, { ...empty, wind }, { windReference: 'true' })
    expect(stated.wind).toEqual({ status: 'ready', text: 'headwind 10 kt, crosswind 0 kt' })
  })
  it('names a tailwind', () => {
    const wind = { windDirection: '090', windSpeed: '10', unit: 'kt', gustSpeed: '' }
    const summary = summarizeAerodrome({ ...record, runway: { ...record.runway, headingReference: 'true' } }, { ...empty, wind }, { windReference: 'true' })
    expect(summary.wind.text).toContain('tailwind 10 kt')
  })
})
