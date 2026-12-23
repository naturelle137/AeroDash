import { describe, expect, it } from 'vitest'
import { computeWindComponents, correctionWindComponents, knotsPerUnit, missingVariationText, runwayWindReferences, windComponentsInUnit } from './wind-components'
import { windLimitToDisplay } from './unit-preferences'

const calc = (runwayHeading: string, windDirection: string, windSpeed: string, unit = 'kt') =>
  computeWindComponents({ runwayHeading, windDirection, windSpeed, unit })

describe('correction wind components', () => {
  const base = { runwayHeading: '210', windDirection: '240', windSpeed: '12', unit: 'kt', runwayReference: 'true' as const, windReference: 'true' as const }
  it('uses mean headwind but gust crosswind', () => {
    expect(correctionWindComponents({ ...base, gustSpeed: '20' })).toEqual({ status: 'valid', headwind: 10.3, crosswind: 10, bounded: false, bound: 0 })
  })
  it('derives nothing for an unstated reference without a stored variation, never a full-circle bound', () => {
    expect(correctionWindComponents({ ...base, runwayReference: 'not-stated', gustSpeed: '20' })).toEqual({ status: 'missing-variation' })
    expect(correctionWindComponents({ ...base, windReference: 'not-stated' })).toEqual({ status: 'missing-variation' })
    expect(correctionWindComponents({ ...base, runwayReference: 'magnetic', variationDirection: 'E' })).toEqual({ status: 'missing-variation' })
  })
  it('bounds an unstated reference by the stored variation and checks interior extrema', () => {
    expect(correctionWindComponents({ ...base, runwayReference: 'not-stated', variation: '100', gustSpeed: '20' })).toEqual({ status: 'valid', headwind: -12.9, crosswind: 20, bounded: true, bound: 100 })
  })
  it('converts differing stated references with the stored variation instead of bounding them', () => {
    // True wind 230 with 3 degrees east variation is 227 magnetic; runway 257 magnetic: 30 degrees off.
    const result = correctionWindComponents({ runwayHeading: '257', windDirection: '230', windSpeed: '12', unit: 'kt', runwayReference: 'magnetic', windReference: 'true', variation: '3', variationDirection: 'E' })
    expect(result).toEqual({ status: 'valid', headwind: 10.3, crosswind: 6, bounded: false, bound: 0, converted: { from: 'true', to: 'magnetic', variation: 3, direction: 'E' } })
    expect(correctionWindComponents({ runwayHeading: '257', windDirection: '230', windSpeed: '12', unit: 'kt', runwayReference: 'magnetic', windReference: 'true', variation: '3' })).toEqual({ status: 'missing-variation' })
  })
  it('gives the bet walk values with equal stated references and no variation', () => {
    // EDXA 26 bearing 257, wind 230/12: 27 degrees off, 12 cos 27 = 10.69; EDXB 05 bearing 048, wind 070/8: 22 degrees off, 8 cos 22 = 7.42.
    expect(correctionWindComponents({ runwayHeading: '257', windDirection: '230', windSpeed: '12', unit: 'kt', runwayReference: 'magnetic', windReference: 'magnetic' })).toMatchObject({ status: 'valid', headwind: 10.6, bounded: false })
    expect(correctionWindComponents({ runwayHeading: '048', windDirection: '070', windSpeed: '8', unit: 'kt', runwayReference: 'magnetic', windReference: 'magnetic' })).toMatchObject({ status: 'valid', headwind: 7.4, bounded: false })
  })
  it('a real tailwind stays a tailwind with equal references', () => {
    expect(correctionWindComponents({ runwayHeading: '090', windDirection: '270', windSpeed: '10', unit: 'kt', runwayReference: 'magnetic', windReference: 'magnetic' })).toMatchObject({ status: 'valid', headwind: -10 })
  })
  it('rejects a gust below mean wind', () => {
    expect(correctionWindComponents({ ...base, gustSpeed: '5' })).toEqual({ status: 'unavailable' })
  })
  it('uses the gust for tailwind and converts before conservative rounding', () => {
    expect(correctionWindComponents({ ...base, windDirection: '30', windSpeed: '18.52', gustSpeed: '37.04', unit: 'km/h' })).toMatchObject({ status: 'valid', headwind: -20, crosswind: 0 })
    expect(correctionWindComponents({ ...base, windDirection: '300', windSpeed: '18.52', gustSpeed: '37.04', unit: 'km/h' })).toMatchObject({ status: 'valid', headwind: 0, crosswind: 20 })
  })
  it('does not credit a gust as extra headwind', () => {
    expect(correctionWindComponents({ ...base, windDirection: '210', gustSpeed: '30' })).toMatchObject({ status: 'valid', headwind: 12, crosswind: 0 })
  })
  it('rejects missing direction for a nonzero gust and an invalid variation', () => {
    expect(correctionWindComponents({ ...base, windDirection: '', windSpeed: '0', gustSpeed: '5' })).toEqual({ status: 'unavailable' })
    expect(correctionWindComponents({ ...base, runwayReference: 'not-stated', variation: '181' })).toEqual({ status: 'unavailable' })
    expect(correctionWindComponents({ ...base, gustSpeed: 'oops' })).toEqual({ status: 'unavailable' })
  })
  it('handles a bound that crosses north and zero wind', () => {
    expect(correctionWindComponents({ ...base, runwayHeading: '350', windDirection: '10', runwayReference: 'not-stated', variation: '30' })).toMatchObject({ status: 'valid', headwind: 7.7, crosswind: 9.2, bound: 30 })
    expect(correctionWindComponents({ ...base, windDirection: '', windSpeed: '0' })).toMatchObject({ status: 'valid', headwind: 0, crosswind: 0 })
  })
  it('reads reference and variation from the values stored with the runway', () => {
    expect(runwayWindReferences({})).toEqual({ runwayReference: 'not-stated', variation: '' })
    expect(runwayWindReferences({ headingReference: 'magnetic', magneticVariation: { degrees: 3, direction: 'W' } })).toEqual({ runwayReference: 'magnetic', variation: '3', variationDirection: 'W' })
    expect(missingVariationText('EDXA')).toBe('missing: magnetic variation of EDXA')
  })
})

// Independent hand-derived vectors (speed 20 unless stated); crosswind > 0 = from the right.
describe('computeWindComponents', () => {
  it.each([
    ['direct headwind', '90', '90', '20', 20, 0],
    ['direct tailwind', '90', '270', '20', -20, 0],
    ['crosswind from right', '90', '180', '20', 0, 20],
    ['crosswind from left', '90', '360', '20', 0, -20],
    ['60 degrees off, from right', '270', '330', '20', 10, 17.4],
    ['120 degrees off, from left', '270', '150', '20', -10, -17.4],
    ['wraparound heading 360, wind 10', '360', '10', '10', 9.8, 1.8],
    ['wraparound heading 10, wind 350', '10', '350', '10', 9.3, -3.5],
    ['heading 360 equals north wind', '360', '360', '15', 15, 0],
    ['calm with direction', '90', '180', '0', 0, 0],
  ])('%s', (_name, hdg, dir, speed, head, cross) => {
    const result = calc(hdg, dir, speed)
    expect(result).toMatchObject({ status: 'valid', unit: 'kt', headwind: head, crosswind: cross })
  })

  it.each([
    ['crosswind 10.04 rounds up', '90', '180', '10.04', 'kt', 0, 10.1],
    ['crosswind 10.00 stays', '90', '180', '10', 'kt', 0, 10],
    ['left crosswind rounds magnitude up', '90', '360', '10.04', 'km/h', 0, -10.1],
    ['headwind 10.09 rounds down', '90', '90', '10.09', 'mph', 10, 0],
    ['tailwind 10.01 rounds up', '90', '270', '10.01', 'm/s', -10.1, 0],
    ['30 degrees off is exact', '90', '120', '20', 'kt', 17.3, 10],
    ['60 degrees off is exact', '90', '150', '20', 'kt', 10, 17.4],
  ])('%s', (_n, hdg, dir, speed, unit, head, cross) => {
    expect(calc(hdg, dir, speed, unit)).toMatchObject({ headwind: head, crosswind: cross })
  })
  it('never shows a slight tailwind as 0.0 headwind', () => {
    const r = calc('90', '270', '0.01') as { headwind: number }
    expect(r.headwind).toBe(-0.1)
  })
  it('rounds the same way with converted and unreconciled references', () => {
    const base = { runwayHeading: '90', windDirection: '180', windSpeed: '10.04', unit: 'kt' }
    expect(computeWindComponents({ ...base, runwayReference: 'magnetic', windReference: 'true', variation: '0', variationDirection: 'E' })).toMatchObject({ crosswind: 10.1, reference: { status: 'converted' } })
    expect(computeWindComponents(base)).toMatchObject({ crosswind: 10.1, reference: { status: 'unreconciled' } })
  })
  it('accepts calm without a direction and keeps the unit', () => {
    expect(calc('90', '', '0', 'km/h')).toMatchObject({ status: 'valid', unit: 'km/h', headwind: 0, crosswind: 0 })
  })
  it('accepts a decimal comma', () => {
    expect(calc('90', '90', '12,5', 'm/s')).toMatchObject({ status: 'valid', headwind: 12.5 })
  })
  it('never returns negative zero', () => {
    const result = calc('90', '180', '20')
    expect(Object.is((result as { headwind: number }).headwind, 0)).toBe(true)
  })
  it('is incomplete when nothing is entered', () => {
    expect(calc('', '', '')).toEqual({ status: 'incomplete' })
  })
  it.each([
    ['missing heading', '', '90', '10', 'runwayHeading'],
    ['missing direction', '90', '', '10', 'windDirection'],
    ['missing speed', '90', '90', '', 'windSpeed'],
    ['variable direction', '90', 'VRB', '10', 'windDirection'],
    ['direction 0', '90', '0', '10', 'windDirection'],
    ['direction 361', '90', '361', '10', 'windDirection'],
    ['heading 0', '0', '90', '10', 'runwayHeading'],
    ['runway identifier text', 'RWY 09', '90', '10', 'runwayHeading'],
    ['NaN speed', '90', '90', 'NaN', 'windSpeed'],
    ['negative speed', '90', '90', '-5', 'windSpeed'],
    ['non-numeric speed', '90', '90', '1e1', 'windSpeed'],
    ['speed above limit', '90', '90', '201', 'windSpeed'],
    ['unit missing', '90', '90', '10', 'unit'],
  ])('rejects %s', (_name, hdg, dir, speed, field) => {
    const result = calc(hdg, dir, speed, field === 'unit' ? '' : 'kt')
    expect(result.status).toBe('invalid')
    expect(Object.keys((result as { errors: object }).errors)).toContain(field)
  })
  it('rejects variable direction even when calm', () => {
    expect(calc('90', 'VRB', '0').status).toBe('invalid')
  })
})

describe('wind reference reconciliation', () => {
  const ref = (over: Partial<Parameters<typeof computeWindComponents>[0]>) =>
    computeWindComponents({ runwayHeading: '90', windDirection: '90', windSpeed: '20', unit: 'kt', ...over })

  it('equal references give the unconverted result', () => {
    expect(ref({ runwayReference: 'true', windReference: 'true' })).toMatchObject({ headwind: 20, crosswind: 0, reference: { status: 'same', reference: 'true' } })
    expect(ref({ runwayReference: 'magnetic', windReference: 'magnetic', variation: '10', variationDirection: 'E' })).toMatchObject({ headwind: 20, reference: { status: 'same' } })
  })
  it('converts true wind to a magnetic runway with easterly variation (magnetic = true - E)', () => {
    // true 100 with 10E variation is magnetic 90 -> direct headwind
    expect(ref({ windDirection: '100', runwayReference: 'magnetic', windReference: 'true', variation: '10', variationDirection: 'E' }))
      .toMatchObject({ headwind: 20, crosswind: 0, reference: { status: 'converted', from: 'true', to: 'magnetic', variation: 10, direction: 'E' } })
  })
  it('converts with westerly variation (magnetic = true + W)', () => {
    expect(ref({ windDirection: '80', runwayReference: 'magnetic', windReference: 'true', variation: '10', variationDirection: 'W' }))
      .toMatchObject({ headwind: 20, crosswind: 0 })
  })
  it('converts magnetic wind to a true runway', () => {
    expect(ref({ windDirection: '80', runwayReference: 'true', windReference: 'magnetic', variation: '10', variationDirection: 'E' }))
      .toMatchObject({ headwind: 20, crosswind: 0 })
  })
  it('wraps around 360 while converting', () => {
    expect(ref({ runwayHeading: '360', windDirection: '5', runwayReference: 'magnetic', windReference: 'true', variation: '5', variationDirection: 'E' }))
      .toMatchObject({ headwind: 20, crosswind: 0 })
    expect(ref({ runwayHeading: '10', windDirection: '355', runwayReference: 'true', windReference: 'magnetic', variation: '15', variationDirection: 'E' }))
      .toMatchObject({ headwind: 20, crosswind: 0 })
  })
  it('keeps calm wind calm and still reports the reference state', () => {
    expect(ref({ windSpeed: '0', windDirection: '', runwayReference: 'magnetic', windReference: 'true', variation: '3', variationDirection: 'W' }))
      .toMatchObject({ headwind: 0, crosswind: 0, reference: { status: 'converted' } })
  })
  it.each([
    ['differing without variation', { runwayReference: 'magnetic', windReference: 'true' }],
    ['differing without direction', { runwayReference: 'magnetic', windReference: 'true', variation: '5' }],
    ['one not stated', { runwayReference: 'true', windReference: 'not-stated' }],
    ['both not stated', {}],
  ] as const)('%s is unreconciled but still calculated', (_n, over) => {
    expect(ref({ ...over, windDirection: '100' })).toMatchObject({ status: 'valid', reference: { status: 'unreconciled' } })
  })
  it('rejects an invalid variation', () => {
    expect(ref({ runwayReference: 'magnetic', windReference: 'true', variation: 'abc', variationDirection: 'E' })).toMatchObject({ status: 'invalid', errors: { variation: expect.any(String) } })
  })
})

describe('components in a display unit', () => {
  const valid = (speed: string, unit: string, direction = '180') => {
    const r = computeWindComponents({ runwayHeading: '90', windDirection: direction, windSpeed: speed, unit })
    if (r.status !== 'valid') throw new Error('expected valid')
    return r
  }
  // Crosswind of exactly 10 kt, then just above, shown in each unit: never below the exact value; limit never above.
  it.each(['kt', 'km/h', 'mph', 'm/s'] as const)('rounds the crosswind up and the limit down from the unrounded value in %s', (unit) => {
    for (const kt of [10, 10.01]) {
      const shown = windComponentsInUnit(valid(String(kt), 'kt'), unit)
      expect(shown.unit).toBe(unit)
      expect(shown.crosswind * knotsPerUnit(unit)).toBeGreaterThanOrEqual(kt - 1e-9)
      expect(shown.crosswind * knotsPerUnit(unit)).toBeLessThan(kt + 0.1 * knotsPerUnit(unit) + 1e-9)
    }
    expect(windLimitToDisplay(10, unit) * knotsPerUnit(unit)).toBeLessThanOrEqual(10 + 1e-9)
  })
  it('converts before rounding and rounds headwind down, tailwind magnitude up', () => {
    expect(windComponentsInUnit(valid('10', 'kt'), 'km/h')).toEqual({ unit: 'km/h', headwind: 0, crosswind: 18.6 })
    expect(windComponentsInUnit(valid('10', 'kt', '90'), 'km/h').headwind).toBe(18.5)
    expect(windComponentsInUnit(valid('10', 'kt', '270'), 'km/h').headwind).toBe(-18.6)
    expect(windComponentsInUnit(valid('10', 'kt'), 'kt')).toEqual({ unit: 'kt', headwind: 0, crosswind: 10 })
  })
})
