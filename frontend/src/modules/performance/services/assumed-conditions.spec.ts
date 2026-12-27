import { describe, expect, it } from 'vitest'
import { correctionWindComponents } from '@/core/logic/wind-components'
import { describeAssumedConditions } from './assumed-conditions'

const base = { wind: null, override: false, uncredited: [] as string[] }

describe('describeAssumedConditions', () => {
  it('names an uncredited headwind and an uphill slope', () => {
    expect(describeAssumedConditions({ ...base, headwind: '10', slope: '1', uncredited: ['headwind not credited'] })).toBe('headwind 10 kt (not credited) · slope 1 % up')
  })
  it('names a tailwind on a level runway', () => {
    expect(describeAssumedConditions({ ...base, headwind: '-3', slope: '0' })).toBe('tailwind 3 kt · level')
  })
  it('marks an uncredited favourable slope and a pilot override', () => {
    expect(describeAssumedConditions({ ...base, headwind: '0', slope: '-2', override: true, uncredited: ['favourable slope not credited'] }))
      .toBe('headwind 0 kt (pilot-entered) · slope 2 % down (not credited)')
  })
  it('names the stored variation of a converted reference', () => {
    const wind = correctionWindComponents({ runwayHeading: '270', windDirection: '270', windSpeed: '10', unit: 'kt', runwayReference: 'magnetic', windReference: 'true', variation: '3', variationDirection: 'E' })
    expect(wind.status === 'valid' && wind.converted).toEqual({ from: 'true', to: 'magnetic', variation: 3, direction: 'E' })
    expect(describeAssumedConditions({ ...base, headwind: '10', slope: '0', wind })).toBe('headwind 10 kt (wind true converted to magnetic with variation 3° E) · level')
  })
  it('says nothing for blank entries', () => {
    expect(describeAssumedConditions({ ...base, headwind: '', slope: ' ' })).toBeNull()
  })
})
