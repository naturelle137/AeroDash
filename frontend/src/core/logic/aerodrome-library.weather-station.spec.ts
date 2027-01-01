import { describe, expect, it } from 'vitest'
import { createManualRunwayRecord, recoverManualRunwayRecord, sameManualRunway, type ManualRunway } from './manual-runway'
import { aerodromeRecords, recoverAerodromes, saveDirection, serializeAerodromes, setWeatherStation, weatherStationOf, type Aerodrome } from './aerodrome-library'

// Synthetic strips and indicators; not real aerodromes.
const strip: ManualRunway = {
  aerodrome: 'Testwiese', airportName: 'Testwiese', designator: '09', tora: { value: 600, unit: 'm' }, lda: { value: 550, unit: 'm' },
  fieldElevation: { value: 900, unit: 'ft' }, surface: { type: 'grass', condition: 'dry-short-grass' },
}
const at = new Date('2026-03-01T00:00:00Z')
const save = (list: Aerodrome[], runway: ManualRunway) => saveDirection(list, createManualRunwayRecord(runway, at))
const stations = (list: Aerodrome[]) => aerodromeRecords(list).map((record) => record.runway.weatherStation)

describe('weather station of an aerodrome', () => {
  it('is stored on every entry of the aerodrome and only there, then removed again', () => {
    // Another elevation keeps two library groups of one ICAO aerodrome.
    const icao: ManualRunway = { ...strip, aerodrome: 'ZZZA', icao: 'ZZZA', airportName: undefined }
    const list = save(save(save([], icao), { ...icao, designator: '27', fieldElevation: { value: 910, unit: 'ft' } }), strip)
    const set = setWeatherStation(list, icao, ' zzzm ')!
    expect(aerodromeRecords(set).map((r) => [r.runway.aerodrome, r.runway.weatherStation])).toEqual([['Testwiese', undefined], ['ZZZA', 'ZZZM'], ['ZZZA', 'ZZZM']])
    expect(weatherStationOf(set, icao)).toBe('ZZZM')
    expect(setWeatherStation(set, icao, null)).toEqual(list)
  })

  it.each(['', 'ZZZ', 'ZZZZZ', 'ZZ1A'])('refuses "%s"', (value) => {
    expect(setWeatherStation(save([], strip), strip, value)).toBeNull()
  })

  it('refuses the aerodrome itself', () => {
    const icao: ManualRunway = { ...strip, aerodrome: 'ZZZA', icao: 'ZZZA' }
    expect(setWeatherStation(save([], icao), icao, 'zzza')).toBeNull()
  })

  it('stays when a runway is typed again or a direction is added', () => {
    const set = setWeatherStation(save([], strip), strip, 'ZZZM')!
    expect(stations(save(set, { ...strip, tora: { value: 650, unit: 'm' } }))).toEqual(['ZZZM'])
    expect(stations(save(set, { ...strip, designator: '27' }))).toEqual(['ZZZM', 'ZZZM'])
    // A changed elevation makes its own group for an ICAO-less strip; the station still belongs to the aerodrome.
    expect(stations(save(set, { ...strip, designator: '18', fieldElevation: { value: 1, unit: 'm' } }))).toEqual(['ZZZM', 'ZZZM'])
  })

  it('is no part of the runway declaration', () => {
    expect(sameManualRunway(strip, { ...strip, weatherStation: 'ZZZM' })).toBe(true)
  })

  it('travels through the stored library', () => {
    const set = setWeatherStation(save([], strip), strip, 'ZZZM')!
    const raw = serializeAerodromes(set)
    expect(JSON.parse(raw).aerodromes[0].shared.weatherStation).toBe('ZZZM')
    expect(recoverAerodromes(raw)).toEqual(set)
  })

  it('opens a library stored before unchanged', () => {
    const current = serializeAerodromes(save([], strip))
    const before = current.replace('"schemaVersion":9', '"schemaVersion":8')
    expect(before).not.toBe(current)
    expect(serializeAerodromes(recoverAerodromes(before)!)).toBe(current)
  })

  it('rejects a version 8 record that names a station, which that version never wrote', () => {
    const record = { schemaVersion: 8, savedAt: at.toISOString(), runway: { ...strip, weatherStation: 'ZZZM' } }
    expect(recoverManualRunwayRecord(JSON.stringify(record))).toEqual({ status: 'corrupt' })
    expect(recoverManualRunwayRecord(JSON.stringify({ ...record, schemaVersion: 9 })).status).toBe('loaded')
  })
})
