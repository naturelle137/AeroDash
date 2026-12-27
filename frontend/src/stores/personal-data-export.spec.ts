import { createManualRunwayRecord } from '@/core/logic/manual-runway'
import { groupRunwayRecords, serializeAerodromes } from '@/core/logic/aerodrome-library'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flightPrepUnits } from '@/modules/export/flight-prep-json'
import { exportPersonalData } from './personal-data-export'

const { profiles } = vi.hoisted(() => ({ profiles: [
  { id: 'a', sourceUnit: 'kg-m', loadPoints: [{}, { unit: 'L' }] },
  { id: 'b', sourceUnit: 'lb-in', loadPoints: [{}] },
] }))
vi.mock('@/modules/aircraft/services/data-rights.service', () => ({
  exportAllProfiles: async () => ({ envelope: { exportSchemaVersion: 1, exportedAt: '2026-01-01T00:00:00Z', profileCount: profiles.length, profiles }, omitted: [] }),
}))

const session = (aircraftId: string) => ({ version: 1, aircraftId, activeCategory: 'Normal', stations: [{ index: 0, weight: 42, touched: true, verified: false }], savedAt: '2026-01-01T00:00:00Z' })

describe('personal data copy', () => {
  beforeEach(() => localStorage.clear())
  it('includes active and per-aircraft sessions and reports malformed entries', async () => {
    localStorage.setItem('aerodash:session:payload', JSON.stringify(session('a')))
    localStorage.setItem('aerodash:session:by-aircraft', JSON.stringify({ b: session('b'), c: session('wrong') }))
    localStorage.setItem('aerodash:flightprep:draft', '{bad')
    localStorage.setItem('aerodash:secret', 'never export')
    const result = await exportPersonalData()
    expect(result.sessions.map((s) => s.aircraftId)).toEqual(['a', 'b'])
    expect(result.sessions.map(s => s.stations[0]?.unit)).toEqual(['kg', 'lb'])
    expect(result.omissions).toHaveLength(2)
    expect(result.complete).toBe(false)
    expect(JSON.stringify(result)).not.toContain('never export')
  })
  it('keeps explicit station units and reports missing profiles', async () => {
    localStorage.setItem('aerodash:session:by-aircraft', JSON.stringify({
      a: { ...session('a'), stations: [{ ...session('a').stations[0], index: 1 }] },
      missing: session('missing'),
    }))
    const result = await exportPersonalData()
    expect(result.sessions.map(s => s.stations[0]?.unit)).toEqual(['L', null])
    expect(result.complete).toBe(false)
  })
  it('includes electric planning entries from a saved draft', async () => {
    const electric = { available: '22,5', power: '12', minutes: '40', reserveMinutes: '15' }
    const draft = {
      aircraftId: 'a', savedAt: '2026-01-01T00:00:00Z', electric,
      fuel: { method: '', sequence: '', directTripFuel: '', consumption: '', trip: '', reserve: '' },
      performance: {
        temperature: '', pressureAltitude: { method: '', direct: '', qnh: '', qnhUnit: 'hPa', elevation: '', elevationUnit: 'ft' },
        corrections: { takeoff: { headwind: '', slope: '' }, landing: { headwind: '', slope: '' } },
        safetyFactors: { takeoff: { preset: 'poh-afm', custom: '' }, landing: { preset: 'poh-afm', custom: '' } },
        obstacle: { height: '', heightUnit: 'ft', distance: '', distanceUnit: 'ft' },
      },
    }
    localStorage.setItem('aerodash:flightprep:draft', JSON.stringify({ version: 1, drafts: { a: draft } }))
    const result = await exportPersonalData()
    expect(result.complete).toBe(true)
    expect(result.drafts[0]?.electric).toEqual(electric)
  })
  it('exports saved runways with units and provenance', async () => {
    const record = (designator: string, unit: 'm' | 'ft') => ({
      schemaVersion: 5, savedAt: '2026-01-01T00:00:00Z',
      runway: { aerodrome: 'EDXX', designator, source: 'Pilot source', tora: { value: 900, unit }, lda: { value: 800, unit }, fieldElevation: { value: 100, unit }, surface: { type: 'paved', condition: 'dry' } },
      weatherSurface: { station: 'EDXX', time: '2026-01-01T00:00:00Z' },
    })
    const first = record('09', 'm')
    const second = record('27', 'ft')
    localStorage.setItem('aerodash.performance.manual-runway.v1', JSON.stringify(first))
    localStorage.setItem('aerodash.performance.recent-airports.v1', JSON.stringify([first, second]))
    const result = await exportPersonalData()
    const migrated = (value: typeof first) => ({ ...value, schemaVersion: 8, verifiedFields: {}, runway: { ...value.runway, icao: 'EDXX' } })
    expect(result.manualRunway).toEqual(migrated(first))
    expect(result.recentRunways).toEqual([first, second].map(migrated))
    expect(result.complete).toBe(true)
  })
  it('exports the grouped aerodrome library per runway direction', async () => {
    const record = (designator: string) => createManualRunwayRecord({ aerodrome: 'EDXX', icao: 'EDXX', designator, tora: { value: 900, unit: 'm' }, lda: { value: 800, unit: 'm' }, fieldElevation: { value: 100, unit: 'ft' }, surface: { type: 'paved', condition: 'dry' } }, new Date('2026-01-01T00:00:00Z'))
    localStorage.setItem('aerodash.performance.recent-airports.v1', serializeAerodromes(groupRunwayRecords([record('09'), record('27')])))
    const result = await exportPersonalData()
    expect(result.recentRunways).toEqual([record('09'), record('27')])
    expect(result.complete).toBe(true)
  })
  it('keeps airport name, ASDA and slope in the personal data copy and loads a version 3 record without them', async () => {
    const base = { schemaVersion: 5, savedAt: '2026-01-01T00:00:00Z', runway: { aerodrome: 'EDXX', airportName: 'Testfield', designator: '09', tora: { value: 900, unit: 'm' }, lda: { value: 800, unit: 'm' }, asda: { value: 950, unit: 'm' }, slope: { percent: 1.5, direction: 'down' }, fieldElevation: { value: 100, unit: 'm' }, surface: { type: 'paved', condition: 'dry' } } }
    localStorage.setItem('aerodash.performance.manual-runway.v1', JSON.stringify(base))
    expect((await exportPersonalData()).manualRunway).toEqual({ ...base, schemaVersion: 8, verifiedFields: {}, runway: { ...base.runway, icao: 'EDXX' } })
    const { airportName, asda, slope, ...old } = base.runway
    void airportName; void asda; void slope
    localStorage.setItem('aerodash.performance.manual-runway.v1', JSON.stringify({ ...base, schemaVersion: 3, runway: old }))
    expect((await exportPersonalData()).manualRunway).toEqual({ ...base, schemaVersion: 8, runway: { ...old, icao: 'EDXX', airportName: undefined } })
  })
  it('includes notes and reports malformed runway and note entries', async () => {
    const note = { id: '1', aircraftId: 'a', anchor: 'takeoff', author: 'Pilot', text: 'Private note', createdAt: 'now', updatedAt: 'now' }
    localStorage.setItem('aerodash:annotations:v1', JSON.stringify([note, { author: 'bad' }]))
    localStorage.setItem('aerodash.performance.manual-runway.v1', '{}')
    localStorage.setItem('aerodash.performance.recent-airports.v1', JSON.stringify([{}]))
    const result = await exportPersonalData()
    expect(result.notes).toEqual([note])
    expect(result.omissions).toHaveLength(3)
    expect(result.complete).toBe(false)
    expect(result.units).toEqual(flightPrepUnits)
  })
  it('includes the training review record, which holds only the public key', async () => {
    const record = { version: 1, role: 'instructor', name: 'Ida', confirmedKeys: [], reviews: {}, audit: [], ownKey: { kty: 'EC', crv: 'P-256', x: 'x'.repeat(43), y: 'y'.repeat(43) } }
    localStorage.setItem('aerodash.training.v1', JSON.stringify(record))
    expect((await exportPersonalData()).training).toEqual(record)
  })
  it('reports inaccessible storage and handles absent data', async () => {
    expect((await exportPersonalData()).complete).toBe(true)
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied') })
    expect((await exportPersonalData()).omissions).toHaveLength(10)
    spy.mockRestore()
  })
})
