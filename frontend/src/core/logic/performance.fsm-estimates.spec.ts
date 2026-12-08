import { describe, expect, it } from 'vitest'
import { estimateFsmTakeoff } from './performance.fsm-estimates'

// Synthetic vectors for the arithmetic only; not aircraft data.
const base = { groundRoll: 400, distanceOver50ft: 700, surface: 'paved:dry', headwindKt: 0, slopePercent: 0 }

describe('estimateFsmTakeoff', () => {
  it('changes nothing on level dry paved ground with calm wind', () => {
    expect(estimateFsmTakeoff(base)).toEqual({ status: 'estimated', groundRoll: 400, distanceOver50ft: 700, notCredited: [] })
  })

  it.each([
    [{ slopePercent: 2 }, 480],
    [{ surface: 'unpaved:dry-short-grass' }, 480],
    [{ surface: 'unpaved:long-grass' }, 576],
    [{ surface: 'grass:long-grass' }, 576],
    [{ surface: 'unpaved:damaged-turf' }, 528],
    [{ surface: 'grass:damaged-turf' }, 528],
  ])('applies each adverse correction to ground roll', (change, expected) => {
    const result = estimateFsmTakeoff({ ...base, ...change })
    if (result.status !== 'estimated') throw new Error('expected estimate')
    expect(result.groundRoll).toBeCloseTo(expected)
    expect(result.distanceOver50ft).toBeCloseTo(expected + 300)
  })

  describe('damp grass (rows 5a then 5b)', () => {
    it('compounds +20 % then +10 % after slope only when confirmed', () => {
      expect(estimateFsmTakeoff({ ...base, surface: 'grass:wet-grass', dampConfirmed: true })).toMatchObject({ status: 'estimated', groundRoll: 400 * 1.2 * 1.1 })
      const sloped = estimateFsmTakeoff({ ...base, surface: 'grass:wet-grass', dampConfirmed: true, slopePercent: 2 })
      if (sloped.status !== 'estimated') throw new Error('expected estimate')
      expect(sloped.groundRoll).toBeCloseTo(400 * 1.2 * 1.2 * 1.1)
    })
    it.each([undefined, false])('has no row without confirmation (%s)', (dampConfirmed) => {
      expect(estimateFsmTakeoff({ ...base, surface: 'grass:wet-grass', dampConfirmed })).toEqual({ status: 'unsupported', reason: 'damp-confirmation' })
    })
  })

  describe('paved standing water and slush (row 6a)', () => {
    it.each(['paved:standing-water', 'paved:slush'])('adds 30 %% to the ground roll of %s for an explicit depth of 1 cm', (surface) => {
      expect(estimateFsmTakeoff({ ...base, surface, depthCm: 1 })).toEqual({ status: 'estimated', groundRoll: 520, distanceOver50ft: 820, notCredited: [] })
      const sloped = estimateFsmTakeoff({ ...base, surface, depthCm: 0.2, slopePercent: 2 })
      if (sloped.status !== 'estimated') throw new Error('expected estimate')
      expect(sloped.groundRoll).toBeCloseTo(400 * 1.2 * 1.3)
    })
    it.each([undefined, 0, -1, 1.0001, 5, Number.NaN, Number.POSITIVE_INFINITY])('has no row for depth %s', (depthCm) => {
      expect(estimateFsmTakeoff({ ...base, surface: 'paved:slush', depthCm })).toEqual({ status: 'unsupported', reason: 'depth' })
    })
    it('ignores depth for other surfaces', () => {
      expect(estimateFsmTakeoff({ ...base, depthCm: 5 })).toMatchObject({ groundRoll: 400 })
    })
  })

  describe('grass snow (rows 5a then 6b or 6c)', () => {
    const snow = { ...base, surface: 'grass:snow-ice' }
    it.each([[5, 'normal-moist', 400 * 1.2 * 1.5], [8, 'powder', 400 * 1.2 * 1.25]] as const)('compounds 5a and the snow row for %s cm of %s snow', (depthCm, snowType, roll) => {
      expect(estimateFsmTakeoff({ ...snow, snowType, depthCm })).toEqual({ status: 'estimated', groundRoll: roll, distanceOver50ft: roll + 300, notCredited: [] })
    })
    it('chains slope before both surcharges', () => {
      const sloped = estimateFsmTakeoff({ ...snow, snowType: 'powder', depthCm: 2, slopePercent: 2 })
      expect(sloped.status === 'estimated' && sloped.groundRoll).toBeCloseTo(400 * 1.2 * 1.2 * 1.25, 9)
    })
    it.each([[undefined, 3], ['normal-moist', undefined], ['normal-moist', 0], ['normal-moist', 5.1], ['powder', 8.1]] as const)('is unsupported for type %s and depth %s', (snowType, depthCm) => {
      expect(estimateFsmTakeoff({ ...snow, snowType, depthCm })).toEqual({ status: 'unsupported', reason: 'depth' })
    })
    it('stays unsupported with a tailwind', () => {
      expect(estimateFsmTakeoff({ ...snow, snowType: 'powder', depthCm: 2, headwindKt: -1 })).toEqual({ status: 'unsupported', reason: 'tailwind' })
    })
  })

  describe('paved snow (rows 6b and 6c)', () => {
    it.each([[5, 'normal-moist', 600], [0.1, 'normal-moist', 600], [8, 'powder', 500], [1, 'powder', 500]] as const)('adds the row surcharge for %s cm of %s snow', (depthCm, snowType, roll) => {
      expect(estimateFsmTakeoff({ ...base, surface: 'paved:snow', snowType, depthCm })).toEqual({ status: 'estimated', groundRoll: roll, distanceOver50ft: roll + 300, notCredited: [] })
    })
    it('chains slope before the snow surcharge', () => {
      const sloped = estimateFsmTakeoff({ ...base, surface: 'paved:snow', snowType: 'powder', depthCm: 2, slopePercent: 2 })
      if (sloped.status !== 'estimated') throw new Error('expected estimate')
      expect(sloped.groundRoll).toBeCloseTo(400 * 1.2 * 1.25)
    })
    it.each([[0], [-1], [5.1], [8], [Number.NaN], [undefined]])('has no normal-moist row for depth %s', (depthCm) => {
      expect(estimateFsmTakeoff({ ...base, surface: 'paved:snow', snowType: 'normal-moist', depthCm })).toEqual({ status: 'unsupported', reason: 'depth' })
    })
    it.each([[0], [8.1], [Number.POSITIVE_INFINITY], [undefined]])('has no powder row for depth %s', (depthCm) => {
      expect(estimateFsmTakeoff({ ...base, surface: 'paved:snow', snowType: 'powder', depthCm })).toEqual({ status: 'unsupported', reason: 'depth' })
    })
    it('never infers a missing snow type', () => {
      expect(estimateFsmTakeoff({ ...base, surface: 'paved:snow', depthCm: 3 })).toEqual({ status: 'unsupported', reason: 'depth' })
    })
  })

  it('chains slope then grass on the ground roll and keeps the airborne part', () => {
    const result = estimateFsmTakeoff({ ...base, surface: 'unpaved:dry-short-grass', slopePercent: 2 })
    if (result.status !== 'estimated') throw new Error('expected estimate')
    expect(result.groundRoll).toBeCloseTo(400 * 1.2 * 1.2)
    expect(result.distanceOver50ft - result.groundRoll).toBeCloseTo(300)
  })

  it('compounds the source surcharges: 300 m roll gives 432 m long grass and 396 m damaged turf', () => {
    const roll = (surface: string, slopePercent = 0) => estimateFsmTakeoff({ ...base, groundRoll: 300, surface, slopePercent })
    for (const [surface, expected] of [['unpaved:long-grass', 432], ['unpaved:damaged-turf', 396]] as const) {
      const result = roll(surface)
      if (result.status !== 'estimated') throw new Error('expected estimate')
      expect(result.groundRoll).toBeCloseTo(expected)
    }
  })

  it('applies slope before long grass and damaged turf and keeps the airborne part', () => {
    for (const [surface, factor] of [['unpaved:long-grass', 1.2 * 1.2], ['unpaved:damaged-turf', 1.2 * 1.1]] as const) {
      const result = estimateFsmTakeoff({ ...base, surface, slopePercent: 2 })
      if (result.status !== 'estimated') throw new Error('expected estimate')
      expect(result.groundRoll).toBeCloseTo(400 * 1.2 * factor)
      expect(result.distanceOver50ft - result.groundRoll).toBeCloseTo(300)
    }
  })

  it('never credits headwind or downhill slope and reports both', () => {
    expect(estimateFsmTakeoff({ ...base, headwindKt: 10, slopePercent: -2 })).toEqual({
      status: 'estimated', groundRoll: 400, distanceOver50ft: 700, notCredited: ['headwind', 'favourable-slope'],
    })
  })

  it('refuses tailwind and surfaces without an unambiguous source row', () => {
    expect(estimateFsmTakeoff({ ...base, headwindKt: -1 })).toEqual({ status: 'unsupported', reason: 'tailwind' })
    for (const surface of ['unpaved:wet-soft-ground', 'paved:wet', 'unpaved:wet-grass', 'unpaved:soft-ground', 'unpaved:standing-water', 'unpaved:snow-ice', 'paved:ice', 'grass:snow']) {
      expect(estimateFsmTakeoff({ ...base, surface })).toEqual({ status: 'unsupported', reason: 'surface' })
    }
  })

  it('rejects non-finite input and inconsistent distances', () => {
    expect(() => estimateFsmTakeoff({ ...base, slopePercent: Number.NaN })).toThrow(RangeError)
    expect(() => estimateFsmTakeoff({ ...base, distanceOver50ft: 300 })).toThrow(RangeError)
  })
})
