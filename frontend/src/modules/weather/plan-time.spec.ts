import { describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { describeSource, planMark, weatherMarkLine } from './plan-time'
import { useWeatherInputsStore } from './stores/weather-inputs.store'
import { retrievedStation } from './source-patterns'

// Synthetic sources.
const metar = 'METAR EDXA via wxdecoder.com, observed 2026-11-30T10:00:00.000Z'
const taf = 'TAF EDXA via wxdecoder.com, issued 2026-11-30T09:00:00.000Z, valid 2026-11-30T12:00:00.000Z to 2026-12-01T12:00:00.000Z, forecast for 2026-11-30T14:00:00.000Z, group PROB40 TEMPO'
const at = (time: string) => Date.parse(`2026-11-30T${time}:00.000Z`)

describe('planned time marks', () => {
  it.each([
    [metar, null, false], [metar, at('11:00'), false], [metar, at('09:00'), false],
    [metar, at('11:01'), true], [metar, at('08:59'), true],
    [taf, null, false], [taf, at('14:00'), false], [taf, at('15:00'), true],
  ] as const)('judges %s against %s', (source, planned, offPlan) => {
    expect(planMark(source, planned)?.offPlan).toBe(offPlan)
  })

  it('marks no pilot entry', () => {
    expect(planMark('Pilot-entered forecast for departure, EDXA, 2026-11-30 15:00 local time (2026-11-30T14:00:00.000Z)', at('20:00'))).toBeNull()
  })

  it('says in the source text that a value does not fit the planned time', () => {
    expect(describeSource(metar, at('14:00'))).toContain('not for the planned time')
    expect(describeSource(metar, at('10:30'))).not.toContain('not for the planned time')
    expect(describeSource(taf, at('14:00'))).toContain('group PROB40 TEMPO')
  })

  it('names per aerodrome which values are forecast and which only observed', () => {
    setActivePinia(createPinia())
    const store = useWeatherInputsStore()
    expect(weatherMarkLine(store, at('14:00'))).toBeNull()
    store.copyRetrieved('wind', { wind: { direction: '270', speed: '10', unit: 'kt' } }, taf)
    store.copyRetrieved('temperature', { temperature: '12' }, metar)
    store.copyRetrieved('qnh', { qnh: '1013' }, metar)
    expect(weatherMarkLine(store, at('14:00'))).toBe('Wind: TAF forecast for 2026-11-30 14:00 UTC (PROB40 TEMPO) · Temperature, QNH: observation from 2026-11-30 10:00 UTC, not for the planned time')
  })

  it.each([
    [metar, 'EDXA'], [taf, 'EDXA'],
    ['NWS forecast via wxdecoder.com for KXXX, valid 2026-11-30T14:00:00.000Z, source fetched x, retrieved y; source fetch time is not forecast issue time', 'KXXX'],
    ['Open-Meteo model forecast for edxa (requested 1, 2; model grid 1, 2), valid x, retrieved y; model issue time unavailable', 'EDXA'],
    ['Pilot-entered forecast for departure, EDXA, x local time (y)', null],
  ])('names the station of %s', (source, station) => {
    expect(retrievedStation(source!)).toBe(station)
  })
})
