import { describe, expect, it } from 'vitest'
import { assessLegWindLimits, WIND_LIMITS_UNCERTAIN, type LegWind } from './wind-limits'
import type { WindComponentInput } from './wind-components'

const limits = [
  { component: 'MaxCrosswind' as const, value: 5, classification: 'Limit' as const },
  { component: 'MaxGust' as const, value: 15, classification: 'Demonstrated' as const },
]
const input: WindComponentInput = { runwayHeading: '90', windDirection: '360', windSpeed: '7', unit: 'kt', gustSpeed: '', runwayReference: 'true', windReference: 'true' }
const leg = (patch: Partial<WindComponentInput> = {}, extra: Partial<LegWind> = {}): LegWind =>
  ({ role: 'destination', place: 'EDXB 09', gustSource: 'pilot', input: { ...input, ...patch }, ...extra })

describe('wind limits of a destination or alternate wind', () => {
  it('names the leg in every warning', () => {
    const { notifications, notChecked } = assessLegWindLimits(leg(), limits)
    expect(notifications.map(note => [note.id, note.message])).toEqual([['CRIT-WX-001', 'Crosswind exceeds Limit 5 kt (manual wind) at destination EDXB 09.']])
    expect(notChecked).toBeNull()
    expect(assessLegWindLimits(leg({}, { role: 'alternate', place: 'EDXC 18' }), limits).notifications[0]!.message).toMatch(/ at alternate EDXC 18\.$/)
  })

  it('compares a retrieved gust and shows the limit in the selected unit', () => {
    const messages = assessLegWindLimits(leg({ gustSpeed: '18' }, { gustSource: 'retrieved' }), limits, 'km/h').notifications.map(note => note.message)
    expect(messages).toContain('Gust exceeds Demonstrated 15 kt (27.7 km/h) (retrieved gust) at destination EDXB 09.')
    expect(messages).toContain('Crosswind exceeds Limit 5 kt (9.2 km/h) (retrieved gust) at destination EDXB 09.')
  })

  it('takes the least favourable of the further forecast winds', () => {
    const { notifications } = assessLegWindLimits(leg({ windDirection: '90', otherWinds: [{ windDirection: '', windSpeed: '6', gustSpeed: '', unit: 'kt' }] }), limits)
    expect(notifications.map(note => note.component)).toEqual(['MaxCrosswind'])
  })

  // Runway 09: a VRB wind counts in full as tailwind and crosswind; 340V030 reaches 250 to 300 degrees off the heading.
  it('compares a variable wind and a direction range at their least favourable', () => {
    const variable = assessLegWindLimits(leg({ windDirection: '', directionRange: 'VRB' }), limits)
    expect(variable.notifications.map(note => note.message)).toEqual(['Crosswind exceeds Limit 5 kt (manual wind) at destination EDXB 09.'])
    expect(variable.notChecked).toBeNull()
    const calm = { windDirection: '90', windSpeed: '7' }
    expect(assessLegWindLimits(leg(calm), limits).notifications).toEqual([])
    expect(assessLegWindLimits(leg({ ...calm, directionRange: '040V180' }), limits).notifications.map(note => note.component)).toEqual(['MaxCrosswind'])
  })

  it.each([
    ['no runway', leg({}, { input: null }), 'runway not selected'],
    ['no wind', leg({ windDirection: '', windSpeed: '' }), 'wind direction missing, wind speed missing'],
    ['no runway heading', leg({ runwayHeading: '' }), 'runway heading missing'],
    ['a variable wind as the only one', leg({ windDirection: '' }), 'wind direction missing'],
    ['an unstated reference', leg({ windReference: 'not-stated', variation: '5' }), WIND_LIMITS_UNCERTAIN],
    ['a missing variation', leg({ windReference: 'magnetic' }), WIND_LIMITS_UNCERTAIN],
  ])('says it did not check with %s', (_name, value, reason) => {
    expect(assessLegWindLimits(value, limits)).toEqual({ notifications: [], notChecked: reason })
  })

  it('still compares the steady wind and says so when the gust is unreadable', () => {
    const result = assessLegWindLimits(leg({ gustSpeed: 'abc' }), limits)
    expect(result.notifications).toHaveLength(1)
    expect(result.notChecked).toBe('gust speed invalid')
  })

  it('is silent without a comparable limit', () => {
    for (const none of [undefined, [], [{ component: 'MaxCrosswind' as const, value: 5, classification: 'Reported' as never }]]) {
      expect(assessLegWindLimits(leg({}, { input: null }), none)).toEqual({ notifications: [], notChecked: null })
    }
  })
})
