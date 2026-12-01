import { describe, expect, it } from 'vitest'
import { calculateElectricAddedReserve, calculateElectricEndurance, calculateElectricEnergy } from './electric-energy'
import { calculateFuelEndurance } from './fuel-endurance'
import { obstacleGradient } from './obstacle-gradient'
import { computePohDistances, trilinearInterpolate } from './performance.poh-distance'
import { bilinearInterpolate } from './performance.bilinear-interpolation'
import { applyTecnamS9Corrections } from './performance.tecnam-s9-corrections'
import { derivePressureAltitude } from './pressure-altitude'
import { calculateLookupTripArrivalCg, calculateSequencedTripArrivalCg, calculateTripArrival, calculateTripArrivalCg } from './trip-arrival'
import { tripPathWithinEnvelope } from './trip-envelope'
import { computeWindComponents } from './wind-components'

// Hostile values for a field: missing, wrong type, non-finite, out of range.
const NON_NUMBERS: unknown[] = [undefined, null, '5', {}, [], true, NaN, Infinity, -Infinity]
const isRejection = (v: unknown) => v === null || (typeof v === 'object' && v !== null && ('ok' in v ? (v as { ok: unknown }).ok === false : 'status' in v && ['invalid', 'incomplete', 'failure'].includes((v as { status: string }).status)))

interface Entry { name: string; valid: unknown[]; call: (args: unknown[]) => unknown; ranges: Array<[index: number, value: unknown]> }

const fuel = { usableFuelKg: 60, consumptionKgPerHour: 20, tripMinutes: 60, reserveMinutes: 30 }
const arrival = { takeoffMassKg: 700, usableFuelKg: 60, tripFuelKg: 20 }
const arrivalCg = { ...arrival, takeoffMomentKgM: 1000, tankArmM: 1.2 }
const sequenced = { takeoffMassKg: 700, takeoffMomentKgM: 1000, tripFuelKg: 20, sequenceName: 'A', tanks: [1, 2].map(n => ({ usableFuelKg: 30, unusableFuelKg: 1, tankArmM: 1.2, burnSequences: [{ sequenceName: 'A', ordinalPosition: n }] })) }
const lookupArrival = { ...arrival, takeoffMomentKgM: 1000, unusableFuelKg: 2, lookup: [{ massOrVolume: 0, moment: 0 }, { massOrVolume: 100, moment: 120 }] }
const envelope = [{ mass: 500, armOrMoment: 0.8 }, { mass: 500, armOrMoment: 1 }, { mass: 800, armOrMoment: 1 }, { mass: 800, armOrMoment: 0.8 }]
const wind = { runwayHeading: '270', windDirection: '250', windSpeed: '10', unit: 'kt' }

const ENTRIES: Entry[] = [
  { name: 'calculateElectricEndurance', valid: [10, 1, 8, 4], call: a => (calculateElectricEndurance as (...x: unknown[]) => unknown)(...a), ranges: [[0, 0], [1, -1], [1, 10], [2, -1], [2, 11], [3, 0]] },
  { name: 'calculateElectricEnergy', valid: [10, 1, 8, 4, 30], call: a => (calculateElectricEnergy as (...x: unknown[]) => unknown)(...a), ranges: [[0, 0], [1, -1], [2, 11], [3, 0], [4, -1]] },
  { name: 'calculateElectricAddedReserve', valid: [4, 30, 6, 1], call: a => (calculateElectricAddedReserve as (...x: unknown[]) => unknown)(...a), ranges: [[0, 0], [1, -1], [3, -1]] },
  { name: 'obstacleGradient', valid: [50, 'ft', 1000, 'm'], call: a => (obstacleGradient as (...x: unknown[]) => unknown)(...a), ranges: [[0, 0], [0, -5], [2, 0], [1, 'km'], [3, 'nm'], [1, undefined]] },
]
const OBJECT_ENTRIES: Array<{ name: string; valid: Record<string, unknown>; call: (i: unknown) => unknown; ranges: Array<[string, unknown]> }> = [
  { name: 'calculateFuelEndurance', valid: fuel, call: calculateFuelEndurance, ranges: [['usableFuelKg', -1], ['consumptionKgPerHour', 0], ['tripMinutes', -1], ['reserveMinutes', -1]] },
  { name: 'calculateTripArrival', valid: arrival, call: calculateTripArrival, ranges: [['takeoffMassKg', 0], ['usableFuelKg', -1], ['tripFuelKg', -1]] },
  { name: 'calculateTripArrivalCg', valid: arrivalCg, call: calculateTripArrivalCg, ranges: [['takeoffMassKg', 0], ['tripFuelKg', -1]] },
  { name: 'calculateSequencedTripArrivalCg', valid: sequenced, call: calculateSequencedTripArrivalCg, ranges: [['takeoffMassKg', 0], ['tripFuelKg', -1]] },
  { name: 'calculateLookupTripArrivalCg', valid: lookupArrival, call: calculateLookupTripArrivalCg, ranges: [['takeoffMassKg', 0], ['tripFuelKg', -1]] },
]

describe('invalid inputs never reach the calculation', () => {
  for (const entry of ENTRIES) {
    describe(`${entry.name}`, () => {
      it('accepts the valid baseline', () => expect(isRejection(entry.call(entry.valid))).toBe(false))
      for (let i = 0; i < entry.valid.length; i++) {
        if (typeof entry.valid[i] !== 'number') continue
        it.each(NON_NUMBERS)(`rejects argument ${i} = %s`, bad => {
          const args = [...entry.valid]; args[i] = bad
          expect(entry.call(args)).toBeNull()
        })
      }
      it.each(entry.ranges)('rejects out-of-range argument %i = %s', (i, bad) => {
        const args = [...entry.valid]; args[i] = bad
        expect(entry.call(args)).toBeNull()
      })
      it('rejects missing arguments', () => expect(entry.call([])).toBeNull())
    })
  }

  for (const entry of OBJECT_ENTRIES) {
    describe(`${entry.name}`, () => {
      it('accepts the valid baseline', () => expect(isRejection(entry.call(entry.valid))).toBe(false))
      it.each([undefined, null, 5, 'x', []])('rejects non-object input %s', bad => {
        expect(entry.call(bad)).toMatchObject({ ok: false, reason: 'INVALID_INPUT' })
      })
      for (const key of Object.keys(entry.valid)) {
        it(`rejects missing ${key}`, () => {
          const { [key]: _omitted, ...rest } = entry.valid
          expect(entry.call(rest)).toMatchObject({ ok: false, reason: 'INVALID_INPUT' })
        })
        it.each(NON_NUMBERS)(`rejects ${key} = %s`, bad => {
          expect(entry.call({ ...entry.valid, [key]: bad })).toMatchObject({ ok: false })
        })
      }
      it.each(entry.ranges)('rejects out-of-range %s = %s', (key, bad) => {
        expect(entry.call({ ...entry.valid, [key]: bad })).toMatchObject({ ok: false })
      })
    })
  }

  describe('tripPathWithinEnvelope', () => {
    const path = [{ mass: 700, moment: 650 }, { mass: 680, moment: 630 }]
    const call = (p: unknown, e: unknown, ...g: unknown[]) => (tripPathWithinEnvelope as (...x: unknown[]) => unknown)(p, e, g.length ? g[0] : 'arm')
    it('accepts the valid baseline', () => expect(call(path, envelope)).toBe(true))
    it.each([undefined, null, 5, 'x', {}, [], [null], [{ mass: NaN, moment: 1 }], [{ mass: 0, moment: 1 }], [{ mass: -5, moment: 1 }], [{ mass: 700, moment: Infinity }], [{ mass: '700', moment: 1 }], [{ mass: 700 }]])('rejects path %j', bad => {
      expect(call(bad, envelope)).toBeNull()
    })
    it.each([undefined, null, 5, 'x', {}, [], [null, null, null], envelope.slice(0, 2), [...envelope.slice(0, 3), { mass: 800, armOrMoment: NaN }], [...envelope.slice(0, 3), { mass: '800', armOrMoment: 0.8 }], [...envelope.slice(0, 3), { mass: 800 }]])('rejects envelope %j', bad => {
      expect(call(path, bad)).toBeNull()
    })
    it.each([undefined, 'x', 5])('rejects graph type %s', bad => expect(call(path, envelope, bad)).toBeNull())
  })

  describe('computeWindComponents', () => {
    const call = (i: unknown) => computeWindComponents(i as typeof wind)
    it('accepts the valid baseline', () => expect(call(wind)).toMatchObject({ status: 'valid' }))
    it.each([undefined, null, 5, 'x'])('rejects non-object input %s', bad => expect(call(bad).status).toBe('invalid'))
    for (const key of ['runwayHeading', 'windDirection', 'windSpeed', 'unit']) {
      it.each([undefined, null, 5, NaN, {}, []])(`rejects ${key} = %s`, bad => expect(call({ ...wind, [key]: bad }).status).toBe('invalid'))
    }
    it.each([['runwayHeading', '0'], ['runwayHeading', '361'], ['windDirection', '400'], ['windSpeed', '-1'], ['windSpeed', '201'], ['windSpeed', 'Infinity'], ['windSpeed', 'NaN'], ['windSpeed', '1e400'], ['unit', 'furlong/fortnight']])('rejects out-of-range %s = %s', (key, bad) => {
      expect(call({ ...wind, [key]: bad }).status).toBe('invalid')
    })
    it.each([5, NaN, {}, 'abc', '-1', '181'])('rejects variation %s between different references', bad => {
      expect(call({ ...wind, runwayReference: 'magnetic', windReference: 'true', variation: bad, variationDirection: 'E' }).status).toBe('invalid')
    })
  })

  describe('derivePressureAltitude', () => {
    const draft = { qnh: '1013.2', qnhUnit: 'hPa', elevation: '500', elevationUnit: 'ft' }
    const call = (i: unknown) => derivePressureAltitude(i as typeof draft)
    it('accepts the valid baseline', () => expect(call(draft).status).toBe('valid'))
    it.each([undefined, null, 5, 'x'])('rejects non-object draft %s', bad => expect(call(bad).status).toBe('invalid'))
    for (const key of Object.keys(draft)) {
      it.each([undefined, null, 5, NaN, {}, []])(`rejects ${key} = %s`, bad => expect(call({ ...draft, [key]: bad }).status).toBe('invalid'))
    }
    it.each([['qnh', '0'], ['qnh', '-1013'], ['qnh', '5000'], ['qnh', 'Infinity'], ['qnh', '1e999'], ['elevation', '1e9'], ['elevation', '-99999'], ['elevation', 'NaN'], ['qnhUnit', 'psi'], ['elevationUnit', 'km']])('rejects out-of-range %s = %s', (key, bad) => {
      expect(call({ ...draft, [key]: bad }).status).toBe('invalid')
    })
  })

  describe('POH distance and interpolation', () => {
    const table = { massAxis: [600, 700], altitudeAxis: [0, 2000], values: [[300, 400], [350, 450]] }
    const cube = { massAxis: [600, 700], altitudeAxis: [0, 2000], temperatureAxis: [0, 30], values: [table.values, table.values] }
    const rejects = (fn: () => unknown) => {
      let outcome: unknown
      try { outcome = fn() } catch (e) { return e instanceof Error }
      return typeof outcome === 'object' && outcome !== null && 'status' in outcome && (outcome as { status: string }).status === 'failure'
    }
    it.each([undefined, null, '700', NaN, Infinity, -Infinity])('bilinearInterpolate rejects mass %s', bad => {
      expect(rejects(() => bilinearInterpolate({ mass: bad as number, pressureAltitude: 0, table }))).toBe(true)
    })
    it.each([undefined, null, '0', NaN, Infinity, -Infinity])('bilinearInterpolate rejects altitude %s', bad => {
      expect(rejects(() => bilinearInterpolate({ mass: 650, pressureAltitude: bad as number, table }))).toBe(true)
    })
    it.each([undefined, null, {}, { massAxis: [], altitudeAxis: [0], values: [] }, { ...table, values: [[1]] }, { ...table, values: [[1, NaN], [1, 2]] }, { ...table, massAxis: [600, NaN] }])('bilinearInterpolate rejects table %j', bad => {
      expect(rejects(() => bilinearInterpolate({ mass: 650, pressureAltitude: 0, table: bad as typeof table }))).toBe(true)
    })
    it.each([undefined, null, '700', NaN, Infinity])('trilinearInterpolate rejects mass/PA/temp %s', bad => {
      for (const field of ['mass', 'pressureAltitude', 'temperature']) {
        expect(rejects(() => trilinearInterpolate({ mass: 650, pressureAltitude: 0, temperature: 10, [field]: bad, cube } as never))).toBe(true)
      }
    })
    it.each([undefined, null, {}, { ...cube, values: [] }, { ...cube, values: [table.values, [[1]]] }, { ...cube, values: [table.values, [[1, NaN], [1, 2]]] }, { ...cube, temperatureAxis: [0, NaN] }])('trilinearInterpolate rejects cube %j', bad => {
      expect(rejects(() => trilinearInterpolate({ mass: 650, pressureAltitude: 0, temperature: 10, cube: bad as typeof cube }))).toBe(true)
    })
    it.each([undefined, null, {}, { status: 'draft' }, { status: 'verified' }, { status: 'verified', performanceProfiles: [null] }, { status: 'verified', performanceProfiles: [{}] }])('computePohDistances rejects profile %j', bad => {
      expect(computePohDistances(bad as never, { mass: 650, pressureAltitude: 0, temperature: 10 })).toMatchObject({ status: 'failure' })
    })
    it.each([undefined, null, {}, { mass: NaN, pressureAltitude: 0, temperature: 0 }, { mass: '650', pressureAltitude: 0, temperature: 0 }, { mass: 650, pressureAltitude: Infinity, temperature: 0 }, { mass: 650, pressureAltitude: 0 }, { mass: -1, pressureAltitude: 0, temperature: 0 }, { mass: 0, pressureAltitude: 0, temperature: 0 }])('computePohDistances rejects conditions %j', bad => {
      expect(computePohDistances({ status: 'verified', performanceProfiles: [] } as never, bad as never)).toMatchObject({ status: 'failure' })
    })
  })

  describe('applyTecnamS9Corrections', () => {
    const base = { operation: 'takeoff', groundRoll: 300, distanceOver50ft: 500, surface: 'grass', headwindKt: 0, slopePercent: 0 }
    const call = (i: unknown) => applyTecnamS9Corrections(i as never)
    it('accepts the valid baseline', () => expect(call(base).factoredGroundRoll).toBeGreaterThan(0))
    it.each([undefined, null, 5, 'x'])('rejects non-object input %s', bad => expect(() => call(bad)).toThrow(RangeError))
    for (const key of ['groundRoll', 'distanceOver50ft', 'headwindKt', 'slopePercent']) {
      it.each([undefined, null, '5', {}, NaN, Infinity])(`rejects ${key} = %s`, bad => expect(() => call({ ...base, [key]: bad })).toThrow(RangeError))
    }
    it.each([undefined, 'go-around', 5, 'constructor', '__proto__'])('rejects operation %s', bad => expect(() => call({ ...base, operation: bad })).toThrow(RangeError))
    it.each([undefined, 'ice', 5])('rejects surface %s', bad => expect(() => call({ ...base, surface: bad })).toThrow(RangeError))
    it.each([[-1, 500], [300, 200]])('rejects distances %s / %s', (roll, over50) => expect(() => call({ ...base, groundRoll: roll, distanceOver50ft: over50 })).toThrow(RangeError))
    it.each([-100, 100, -150, 150])('rejects slope %s percent', slope => expect(() => call({ ...base, slopePercent: slope })).toThrow(RangeError))
  })
})
