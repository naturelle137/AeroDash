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
  it('reuses the conservative wind derivation: worst case without a stated reference, exact with matching true references', () => {
    const wind = { windDirection: '270', windSpeed: '10', unit: 'kt', gustSpeed: '' }
    const unstated = summarizeAerodrome(record, { ...empty, wind })
    expect(unstated.wind.text).toContain('worst case over ±180°')
    const stated = summarizeAerodrome(record, { ...empty, wind }, { windRetrieved: true, runwayReference: 'true' })
    expect(stated.wind).toEqual({ status: 'ready', text: 'headwind 10 kt, crosswind 0 kt' })
  })
})
