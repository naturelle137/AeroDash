import { describe, expect, it } from 'vitest'
import { aerodromeAppendix, fuelAppendix } from './briefing-appendix'
import { createManualRunwayRecord, verifyManualRunwayRecord } from '@/core/logic/manual-runway'

describe('briefing appendix', () => {
  it('keeps destination runway, weather, overrides and zero slope together', () => {
    const record = createManualRunwayRecord({ aerodrome: 'TEST', designator: '27', tora: { value: 1000, unit: 'm' }, toda: { value: 1100, unit: 'm' }, lda: { value: 850, unit: 'm' }, fieldElevation: { value: 500, unit: 'ft' }, surface: { type: 'paved', condition: 'dry' }, slope: { percent: 0, direction: 'up' } }, new Date('2026-01-01T00:00:00Z'))
    const result = aerodromeAppendix('Destination', record, { temperature: '12', temperatureUnit: '°C', qnh: { qnh: '1008', qnhUnit: 'hPa' }, wind: { windDirection: '270', windSpeed: '12', unit: 'kt', gustSpeed: '' }, windReference: 'true' }, [{ label: 'Landing', wind: '12 kt (pilot-entered override)', slope: '0' }])
    expect(result.title).toBe('Destination: TEST runway 27')
    expect(result.rows).toContainEqual({ id: 'runway', label: 'TORA / TODA / LDA', value: '1000 m / 1100 m / 850 m' })
    expect(result.rows).toContainEqual({ id: 'wind', label: 'Wind', value: '270° true, 12 kt' })
    expect(result.rows).toContainEqual({ id: 'slopeInput', label: 'Landing slope input', value: '0 % (pilot-entered or copied)' })
  })
  it('converts fuel from unrounded masses to the entered volume with conservative rounding', () => {
    const result = fuelAppendix({ unit: 'L', density: 0.72, onBoard: 72, consumption: '20', trip: 14.4, reserve: 7.2, alternate: 3.6, arrival: 57.6 })
    expect(result.rows.map(row => row.value)).toEqual(['100.0 L', '20 L/h', '20.0 L', '10.0 L', '5.0 L', '80.0 L'])
    expect(result.rows.every(row => !row.value.includes('kg'))).toBe(true)
    expect(result.note).toContain('0.72 kg/L')
  })
  it('distinguishes selected and device date checks without claiming source currency', () => {
    const record = createManualRunwayRecord({ aerodrome: 'TEST', designator: '09', tora: { value: 1000, unit: 'm' }, lda: { value: 900, unit: 'm' }, fieldElevation: { value: 0, unit: 'ft' }, surface: { type: 'paved', condition: 'dry' }, effectiveDate: '2026-01-01', expiryDate: '2026-12-01' }, new Date('2026-01-01T00:00:00Z'))
    const result = aerodromeAppendix('Destination', record, { temperature: '', temperatureUnit: '°C', qnh: { qnh: '', qnhUnit: 'hPa' }, wind: { windDirection: '', windSpeed: '', unit: 'kt', gustSpeed: '' }, windReference: 'not stated' }, [], { selected: '2026-11-01', device: '2026-12-02' })
    expect(result.source).toContain('2026-11-01: within declared dates')
    expect(result.source).toContain('2026-12-02: expired')
    expect(result.source).toContain('source currency and NOTAM/SUP coverage unverified')
  })
  it('states obstacle height reference and distance basis in plain language', () => {
    const record = createManualRunwayRecord({ aerodrome: 'TEST', designator: '09', tora: { value: 1000, unit: 'm' }, lda: { value: 900, unit: 'm' }, fieldElevation: { value: 0, unit: 'ft' }, surface: { type: 'paved', condition: 'dry' }, obstacles: [{ id: 'a', description: 'Trees', height: { value: 50, unit: 'ft', reference: 'aerodrome' }, distance: { value: 600, unit: 'm' } }] }, new Date('2026-01-01T00:00:00Z'))
    const result = aerodromeAppendix('Departure', record, { temperature: '', temperatureUnit: '°C', qnh: { qnh: '', qnhUnit: 'hPa' }, wind: { windDirection: '', windSpeed: '', unit: 'kt', gustSpeed: '' }, windReference: 'not stated' }, [])
    expect(result.rows.find(row => row.label === 'Obstacles')?.value).toContain('50 ft above aerodrome elevation, 600 m beyond the end of TORA')
  })
  it('uses the saved field verification state and respects expiry', () => {
    const record = verifyManualRunwayRecord(createManualRunwayRecord({ aerodrome: 'TEST', designator: '09', tora: { value: 1000, unit: 'm' }, lda: { value: 900, unit: 'm' }, fieldElevation: { value: 0, unit: 'ft' }, surface: { type: 'paved', condition: 'dry' }, source: 'Test source', expiryDate: '2026-12-01' }, new Date('2026-01-01T00:00:00Z')), new Date('2026-01-02T00:00:00Z'))
    const weather = { temperature: '', temperatureUnit: '°C', qnh: { qnh: '', qnhUnit: 'hPa' }, wind: { windDirection: '', windSpeed: '', unit: 'kt', gustSpeed: '' }, windReference: 'not stated' }
    const verified = aerodromeAppendix('Departure', record, weather, [], { selected: '2026-11-01', device: '2026-11-01' })
    expect(verified.unverified).toBe(false)
    expect(verified.source).toContain('verified 2026-01-02')
    expect(aerodromeAppendix('Departure', record, weather, [], { selected: '2026-11-01', device: '2026-12-02' }).unverified).toBe(true)
  })
})
