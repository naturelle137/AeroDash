import { describe, expect, it } from 'vitest'
import { compareWindLimits, convertWindLimitValue, windLimitsNotChecked } from './wind-limits'
import type { AircraftProfileWindLimit } from '../adapters/aircraft.schema'

const limits: AircraftProfileWindLimit[] = [
  { component: 'MaxCrosswind', value: 10, classification: 'Demonstrated' },
  { component: 'MaxTailwind', value: 5, classification: 'Limit' },
  { component: 'MaxTotalWind', value: 20, classification: 'Limit' },
  { component: 'MaxGust', value: 30, classification: 'Limit' },
]
const input = (direction: string, windSpeed = '20', unit = 'kt') => ({ runwayHeading: '90', windDirection: direction, windSpeed, unit })

describe('manual wind limit comparison', () => {
  it('distinguishes both crosswind sides and tailwind from headwind', () => {
    expect(compareWindLimits(input('180'), limits).map(n => n.id)).toEqual(['WARN-WX-001'])
    expect(compareWindLimits(input('360'), limits).map(n => n.id)).toEqual(['WARN-WX-001'])
    expect(compareWindLimits(input('270'), limits).map(n => n.id)).toEqual(['CRIT-WX-001'])
    expect(compareWindLimits(input('90'), limits)).toEqual([])
  })
  it('uses unrounded components, units, strict boundaries and reports multiple exceedances', () => {
    expect(compareWindLimits(input('180', '18.52', 'km/h'), limits)).toEqual([])
    expect(compareWindLimits(input('180', '10.01'), limits)).toHaveLength(1)
    expect(compareWindLimits(input('225', '25'), limits).map(n => n.id)).toEqual(['WARN-WX-001', 'CRIT-WX-001', 'CRIT-WX-001'])
    expect(compareWindLimits(input('180', '6', 'm/s'), limits)).toHaveLength(1)
  })
  it('names a retrieved gust distinctly and compares it with the gust limit', () => {
    const notes = compareWindLimits({ ...input('90', '10'), gustSpeed: '35' }, limits, 'retrieved')
    expect(notes.map(n => n.provenance)).toContain('retrieved gust')
    expect(notes.some(n => n.provenance === 'manual gust')).toBe(false)
    expect(notes.find(n => n.component === 'MaxGust')?.message).toContain('retrieved gust')
  })
  it('does not invent results for invalid inputs, missing or invalid limits, or gusts', () => {
    expect(compareWindLimits(input('VRB'), limits)).toEqual([])
    expect(compareWindLimits(input('180'), undefined)).toEqual([])
    expect(compareWindLimits(input('180'), [{ ...limits[0]!, value: NaN }, limits[3]!])).toEqual([])
  })
})

describe('wind limit units', () => {
  it('treats a limit without unit as kt and names the stored unit in the message', () => {
    const km = [{ component: 'MaxCrosswind' as const, value: 18.52, unit: 'km/h' as const, classification: 'Limit' as const }]
    expect(compareWindLimits(input('180', '10'), km)).toEqual([])
    expect(compareWindLimits(input('180', '10.1'), km)[0]!.message).toContain('18.52 km/h')
    expect(compareWindLimits(input('180', '10.1'), [{ ...km[0]!, value: 10, unit: undefined }])[0]!.message).toContain('10 kt')
  })
  it('converts through the selector rounding down and keeps blanks', () => {
    expect(convertWindLimitValue(10, 'km/h', 'kt')).toBe(5.39)
    expect(convertWindLimitValue(15, 'kt', 'km/h')).toBe(27.78)
    expect(convertWindLimitValue(15, 'kt', 'kt')).toBe(15)
    expect(convertWindLimitValue(Number.NaN, 'kt', 'mph')).toBeNaN()
  })
})

describe('manual gust limit comparison', () => {
  it('compares gust speed with stored gust limits only for valid gusts', () => {
    const gustLimits: AircraftProfileWindLimit[] = [
      { component: 'MaxGust', value: 10, classification: 'Demonstrated' },
      { component: 'MaxGust', value: 20, classification: 'Limit' },
    ]
    expect(compareWindLimits(input('180', '25'), gustLimits)).toEqual([])
    expect(compareWindLimits({ ...input('180', '1', 'km/h'), gustSpeed: '18.52' }, gustLimits)).toEqual([])
    expect(compareWindLimits({ ...input('180', '1'), gustSpeed: '20' }, gustLimits).map(n => n.id)).toEqual(['WARN-WX-001'])
    expect(compareWindLimits({ ...input('180', '1', 'm/s'), gustSpeed: '11' }, gustLimits).map(n => n.id)).toEqual(['WARN-WX-001', 'CRIT-WX-001'])
    expect(compareWindLimits({ ...input('180', '1'), gustSpeed: 'invalid' }, gustLimits)).toEqual([])
  })
  it('compares total, tailwind and crosswind with unrounded boundaries and units', () => {
    const gust = { ...input('225', '5'), gustSpeed: '25' }
    expect(compareWindLimits(gust, limits).map(n => n.id)).toEqual(['WARN-WX-001', 'CRIT-WX-001', 'CRIT-WX-001'])
    expect(compareWindLimits({ ...input('180', '1', 'km/h'), gustSpeed: '18.52' }, limits)).toEqual([])
    expect(compareWindLimits({ ...input('180', '1', 'm/s'), gustSpeed: '6' }, limits)[0]?.message).toContain('manual gust')
  })
  it('does not compare missing or malformed gusts or missing direction, heading or limits', () => {
    for (const gustSpeed of ['', 'VRB', '-1', '201']) expect(compareWindLimits({ ...input('180', '1'), gustSpeed }, limits)).toEqual([])
    expect(compareWindLimits({ ...input('', '0'), gustSpeed: '25' }, limits)).toEqual([])
    expect(compareWindLimits({ ...input('180', '1'), runwayHeading: '', gustSpeed: '25' }, limits)).toEqual([])
    expect(compareWindLimits({ ...input('180', '1'), gustSpeed: '25' })).toEqual([])
  })
})

describe('wind limits with reference conversion', () => {
  it('uses the converted direction and stays active when unreconciled', () => {
    const limits = [{ component: 'MaxCrosswind', value: 5, classification: 'Limit' }] as never
    const base = { runwayHeading: '90', windDirection: '180', windSpeed: '20', unit: 'kt' }
    expect(compareWindLimits({ ...base, runwayReference: 'magnetic', windReference: 'true', variation: '90', variationDirection: 'E' }, limits)).toHaveLength(0)
    expect(compareWindLimits(base, limits)).toHaveLength(1)
  })
  it('converts mph to knots and applies the variation before comparing', () => {
    const limits = [{ component: 'MaxCrosswind', value: 13, classification: 'Limit' }] as never
    const base = { runwayHeading: '90', windDirection: '180', windSpeed: '20', unit: 'mph' }
    // 20 mph = 17.4 kt; 45 degrees off gives 12.3 kt (14.1 if the mph were read as kt).
    expect(compareWindLimits({ ...base, runwayReference: 'magnetic', windReference: 'true', variation: '45', variationDirection: 'E' }, limits)).toHaveLength(0)
    expect(compareWindLimits({ ...base, runwayReference: 'magnetic', windReference: 'true' }, limits)).toHaveLength(1)
    expect(compareWindLimits(base, limits)).toHaveLength(1)
  })
})

describe('wind limit message in the display unit', () => {
  it('names the stored kt limit and its converted value, comparison unchanged', () => {
    const lim = [{ component: 'MaxCrosswind', value: 10, classification: 'Limit' }] as never
    expect(compareWindLimits(input('180', '10'), lim, 'pilot', 'km/h')).toEqual([])
    expect(compareWindLimits(input('180', '10.01'), lim, 'pilot', 'km/h')[0]?.message).toContain('Limit 10 kt (18.5 km/h)')
    expect(compareWindLimits(input('180', '10.01'), lim)[0]?.message).toContain('Limit 10 kt (manual wind)')
  })
  it('converts a limit from its stored unit and omits a repeat of that unit', () => {
    const km = [{ component: 'MaxCrosswind' as const, value: 18.52, unit: 'km/h' as const, classification: 'Limit' as const }]
    const message = (unit?: 'kt' | 'km/h' | 'mph') => compareWindLimits(input('180', '10.1'), km, 'pilot', unit)[0]?.message
    expect(message('mph')).toContain('Limit 18.52 km/h (11.5 mph) (manual wind)')
    expect(message('km/h')).toContain('Limit 18.52 km/h (manual wind)')
    expect(message()).toContain('Limit 18.52 km/h (manual wind)')
  })
})

describe('wind limits not checked', () => {
  const full = input('150')
  it('names every missing input when nothing is entered', () => {
    expect(windLimitsNotChecked({ ...full, runwayHeading: '', windDirection: '', windSpeed: '' }, limits)).toBe('runway heading missing, wind direction missing, wind speed missing')
  })
  it('names a missing heading, missing wind and invalid wind separately', () => {
    expect(windLimitsNotChecked({ ...full, runwayHeading: '' }, limits)).toBe('runway heading missing')
    expect(windLimitsNotChecked({ ...full, windSpeed: '' }, limits)).toBe('wind speed missing')
    expect(windLimitsNotChecked({ ...full, windDirection: 'VRB' }, limits)).toBe('wind direction invalid')
    expect(windLimitsNotChecked({ ...full, windSpeed: 'abc' }, limits)).toBe('wind speed invalid')
  })
  it('is silent without Limit or Demonstrated wind limits and when the comparison is valid', () => {
    expect(windLimitsNotChecked({ ...full, runwayHeading: '' }, undefined)).toBeNull()
    expect(windLimitsNotChecked({ ...full, runwayHeading: '' }, [])).toBeNull()
    expect(windLimitsNotChecked({ ...full, runwayHeading: '' }, [{ component: 'MaxCrosswind', value: 10, classification: 'Reported' as never }])).toBeNull()
    expect(windLimitsNotChecked(full, limits)).toBeNull()
    expect(windLimitsNotChecked({ ...full, windDirection: '', windSpeed: '0' }, limits)).toBeNull()
  })
})
