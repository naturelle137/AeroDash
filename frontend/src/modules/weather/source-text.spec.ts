import { afterEach, describe, expect, it } from 'vitest'

import { useLocale } from '@/shared/i18n/locale'
import { localizeWeatherSource } from './source-text'

const { setLocale } = useLocale()
const ISO = '2026-12-24T10:00:00.000Z'

// The sentences exactly as the Weather panel and the forecast selection store them.
const STORED = [
  `METAR EDXA via wxdecoder.com, observed ${ISO}`,
  `TAF EDXA via wxdecoder.com, issued ${ISO}, valid ${ISO} to ${ISO}, forecast for ${ISO}`,
  `NWS forecast via wxdecoder.com for KABC, valid ${ISO}, source fetched ${ISO}, retrieved ${ISO}; source fetch time is not forecast issue time`,
  `Open-Meteo DWD ICON forecast for EDXA (requested 53.5, 10.1; model grid 53.52, 10.08), valid ${ISO}, retrieved ${ISO}; model issue time unavailable`,
  `Open-Meteo model forecast for EDXA (requested 53.5, 10.1; model grid 53.52, 10.08), valid ${ISO}, retrieved ${ISO}; model issue time unavailable; ISA-derived model estimate from surface pressure at grid elevation 12 m, not official QNH`,
  `Pilot-entered forecast for arrival, EDXB, 2026-12-24 11:00 local time (${ISO}); pilot-entered QNH: 1013 hPa; pilot-declared QNH source: AIS; desk 2; pilot-declared QNH source time: 2026-12-24 10:00 local time (${ISO}); pilot-declared QNH time type: issue; pilot-declared QNH validity: 2026-12-24 10:00 to 2026-12-24 12:00 local time (${ISO} to ${ISO} UTC; end exclusive)`,
]

afterEach(() => setLocale('en'))

describe('localizeWeatherSource', () => {
  it.each(STORED)('words %s in German without English or machine dates', (source) => {
    setLocale('de')
    const text = localizeWeatherSource(source)
    expect(text).toContain('24.12.2026')
    expect(text).not.toMatch(/\d{4}-\d\d-\d\d/)
    expect(text).not.toMatch(/\b(observed|issued|valid|retrieved|forecast|pilot-|requested|local time|model)\b/i)
  })

  it.each(STORED)('keeps the English wording of %s apart from the dates', (source) => {
    setLocale('en')
    expect(localizeWeatherSource(source)).not.toMatch(/\d\dT\d\d/)
    const withoutDates = (text: string) => text.replace(/\d{4}-\d\d-\d\d(T[\d:.]+Z| \d\d:\d\d( UTC)?)?/g, '#').replace('# UTC; end', '#; end')
    expect(withoutDates(localizeWeatherSource(source))).toBe(withoutDates(source))
  })

  it('keeps the pilot\'s own source reference as typed', () => {
    setLocale('de')
    expect(localizeWeatherSource(STORED[5]!)).toContain('AIS; desk 2;')
  })

  it('leaves unknown text and no source alone', () => {
    setLocale('de')
    expect(localizeWeatherSource('Handnotiz')).toBe('Handnotiz')
    expect(localizeWeatherSource(null)).toBeNull()
  })
})
