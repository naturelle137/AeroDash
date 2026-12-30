import { describe, expect, it } from 'vitest'
import { computeWindComponents, correctionWindComponents, gustWindInput, type WindComponentInput } from './wind-components'
import { compareWindLimits, windLimitsNotChecked } from './wind-limits'
import type { AircraftProfileWindLimit } from '../adapters/aircraft.schema'

const input = (extra: Partial<WindComponentInput>): WindComponentInput =>
  ({ runwayHeading: '250', runwayReference: 'true', windDirection: '210', windReference: 'true', windSpeed: '10', unit: 'kt', ...extra })

/** Every whole degree from the first bound clockwise to the second. */
const degrees = (from: number, to: number) => Array.from({ length: (to - from + 360) % 360 + 1 }, (_, i) => from + i)
const floor = (value: number) => Math.floor(value * 10 + 1e-9) / 10 + 0
const ceil = (value: number) => Math.ceil(value * 10 - 1e-9) / 10 + 0
const cos = (angle: number) => Math.cos(angle * Math.PI / 180)
const sin = (angle: number) => Math.sin(angle * Math.PI / 180)

const RANGES: [number, number, number][] = [[160, 250, 210], [330, 40, 10], [350, 10, 360], [80, 100, 90], [10, 189, 100], [200, 190, 200], [45, 135, 90]]
const HEADINGS = [10, 70, 90, 160, 215, 250, 270, 315, 360]

describe('direction range compared with a 1° scan', () => {
  it.each(RANGES)('%i to %i: steady components', (from, to, mean) => {
    for (const heading of HEADINGS) {
      const scan = degrees(from, to).map((direction) => direction - heading)
      const head = Math.min(...scan.map((angle) => 17 * cos(angle)))
      const cross = Math.max(...scan.map((angle) => Math.abs(17 * sin(angle))))
      const result = computeWindComponents(input({ runwayHeading: String(heading), windDirection: String(mean), windSpeed: '17', directionRange: `${String(from).padStart(3, '0')}V${String(to).padStart(3, '0')}` }))
      expect(result.status, `${heading}`).toBe('valid')
      if (result.status !== 'valid') continue
      expect(result.headwind, `head on ${heading}`).toBe(floor(head))
      expect(Math.abs(result.crosswind), `cross on ${heading}`).toBe(ceil(cross))
    }
  })

  it.each(RANGES)('%i to %i: correction components with gust, stored variation and an unstated reference', (from, to, mean) => {
    const range = `${String(from).padStart(3, '0')}V${String(to).padStart(3, '0')}`
    const cases = [
      { extra: {}, offsets: [0] },
      // Runway magnetic, wind true, 5° E: magnetic = true - 5.
      { extra: { runwayReference: 'magnetic' as const, variation: '5', variationDirection: 'E' as const }, offsets: [-5] },
      // Unstated runway reference: the direction may be off by the variation either way.
      { extra: { runwayReference: 'not-stated' as const, variation: '7', variationDirection: 'W' as const }, offsets: Array.from({ length: 15 }, (_, i) => i - 7) },
    ]
    for (const { extra, offsets } of cases) {
      for (const heading of HEADINGS) {
        const scan = degrees(from, to).flatMap((direction) => offsets.map((offset) => direction + offset - heading))
        const head = Math.min(...scan.map((angle) => (cos(angle) < 0 ? 25 : 17) * cos(angle)))
        const cross = Math.max(...scan.map((angle) => 25 * Math.abs(sin(angle))))
        const result = correctionWindComponents(input({ runwayHeading: String(heading), windDirection: String(mean), windSpeed: '17', gustSpeed: '25', directionRange: range, ...extra }))
        expect(result, `${heading} ${JSON.stringify(extra)}`).toMatchObject({ status: 'valid', headwind: floor(head), crosswind: ceil(cross), range })
      }
    }
  })
})

describe('direction range', () => {
  it('takes each component from its own direction', () => {
    // Runway 25, wind 160 to 250: the headwind is least at 160 (a crosswind), where the crosswind is greatest.
    expect(computeWindComponents(input({ directionRange: '160V250' }))).toMatchObject({ headwind: 0, crosswind: -10 })
    expect(computeWindComponents(input({ runwayHeading: '70', directionRange: '160V250' }))).toMatchObject({ headwind: -10, crosswind: 10 })
  })

  it('counts a range across north', () => {
    expect(computeWindComponents(input({ runwayHeading: '180', windDirection: '010', directionRange: '330V040' }))).toMatchObject({ headwind: -10, crosswind: -6.5 })
  })

  it('counts a VRB wind in full as tailwind and crosswind, without any reference or variation', () => {
    const variable = input({ windDirection: '', windSpeed: '2', directionRange: 'VRB', runwayReference: 'not-stated', windReference: 'not-stated' })
    expect(computeWindComponents(variable)).toMatchObject({ status: 'valid', headwind: -2, crosswind: 2 })
    expect(correctionWindComponents(variable)).toEqual({ status: 'valid', headwind: -2, crosswind: 2, bounded: false, bound: 0, range: 'VRB' })
    expect(correctionWindComponents({ ...variable, gustSpeed: '8', unit: 'm/s' })).toMatchObject({ headwind: -15.6, crosswind: 15.6 })
    expect(windLimitsNotChecked(variable, [limit('MaxTailwind', 1)])).toBeNull()
  })

  it('is identical to a single direction when the range is absent or a single point', () => {
    for (const heading of HEADINGS) {
      const plain = input({ runwayHeading: String(heading), gustSpeed: '18' })
      expect(computeWindComponents({ ...plain, directionRange: '210V210' })).toEqual(computeWindComponents(plain))
      expect(correctionWindComponents({ ...plain, directionRange: '' })).toEqual(correctionWindComponents(plain))
      expect(correctionWindComponents(plain)).not.toHaveProperty('range')
    }
  })

  it('rejects a range that cannot be read', () => {
    expect(computeWindComponents(input({ directionRange: '16V250' })).status).toBe('invalid')
    expect(correctionWindComponents(input({ directionRange: '400V500' }))).toEqual({ status: 'unavailable' })
  })

  it('checks wind limits with the same components, gust included', () => {
    const limits = [limit('MaxTailwind', 5), limit('MaxCrosswind', 9)]
    const messages = (extra: Partial<WindComponentInput>) => compareWindLimits(input(extra), limits).map((note) => `${note.component} ${note.provenance}`)
    expect(messages({ runwayHeading: '70' })).toEqual(['MaxTailwind manual wind'])
    expect(messages({ runwayHeading: '70', directionRange: '160V250' })).toEqual(['MaxTailwind manual wind', 'MaxCrosswind manual wind'])
    expect(gustWindInput(input({ gustSpeed: '20', directionRange: '160V250' }))).toMatchObject({ directionRange: '160V250' })
    expect(messages({ windSpeed: '4', gustSpeed: '12', directionRange: '160V250' })).toEqual(['MaxCrosswind manual gust'])
    expect(messages({ windDirection: '', directionRange: 'VRB' })).toEqual(['MaxTailwind manual wind', 'MaxCrosswind manual wind'])
  })
})

function limit(component: AircraftProfileWindLimit['component'], value: number): AircraftProfileWindLimit {
  return { component, value, classification: 'Limit', unit: 'kt' } as AircraftProfileWindLimit
}
