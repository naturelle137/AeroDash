import { describe, expect, it } from 'vitest'
import { calculateMassBalance } from '../adapters/mass-balance.adapter'
import type { MathCoreInput } from '../domain/mass-balance.math-types'
import { calculateFuelRange, type FuelRangeInput, type FuelRangeResult } from './fuel-range'
import { envelopeLimitsAtMass } from './mb.envelope'

// Synthetic arithmetic, not aircraft data. Empty 600 kg at 2.0 m, 80 kg occupant at 2.1 m.
type Options = Partial<Omit<FuelRangeInput, 'base' | 'tanks'>> & {
  mtom?: number
  mzfm?: number | null
  arm?: number
  /** Total tank moments (kg, kg·m) instead of the fixed arm. */
  lookup?: [number, number][]
  forward?: number
  aft?: number
  tank?: Partial<FuelRangeInput['tanks'][number]>
}

function input(o: Options = {}): FuelRangeInput {
  const { mtom = 1000, mzfm = null, arm = 3, lookup, forward = 1, aft = 3, tank, ...rest } = o
  const unusable = tank?.unusable ?? 10
  const base: MathCoreInput = {
    basicEmptyMass: 600, emptyCenterOfGravity: 2, maxTakeoffMass: mtom, maxZeroFuelMass: mzfm, graphType: 'arm',
    envelope: [{ mass: 500, armOrMoment: forward }, { mass: 2000, armOrMoment: forward }, { mass: 2000, armOrMoment: aft }, { mass: 500, armOrMoment: aft }],
    stations: [{ index: 0, mass: 80, arm: 2.1, armLookup: [] }],
    fuelStations: [{
      index: 1, mass: unusable, unusableFuel: unusable, burnSequences: [], arm: lookup ? null : arm,
      armLookup: (lookup ?? []).map(([massOrVolume, moment]) => ({ massOrVolume, moment })),
    }],
  }
  return {
    base,
    tanks: [{ index: 1, unit: 'kg', permissibleFuelTypes: ['AvGas 100LL'], unusable, limit: null, entered: unusable, ...tank }],
    taxiFuelKg: 0, tripFuelKg: 0, requiredFuelKg: 40, sequenceName: '', sequenceTankCount: 0,
    maxRampMassKg: null, maxLandingMassKg: null, overloadedStation: null, ...rest,
  }
}

function range(value: FuelRangeInput): Extract<FuelRangeResult, { ok: true }> {
  const result = calculateFuelRange(value)
  if (!result.ok) throw new Error(`missing ${result.missing}`)
  return result
}

describe('possible tank loads (REQ-FE-068 to REQ-FE-071)', () => {
  it('rounds the need up and the maximum down and names MTOM', () => {
    // 680 kg zero fuel + usable ≤ 900.5 kg: 220.5 kg usable, 230.5 kg tank load.
    const result = range(input({ mtom: 900.5, requiredFuelKg: 40.2 }))
    expect(result.needed).toBe(51)
    expect(result.max).toEqual({ total: 230, loads: [{ index: 1, load: 230 }] })
    expect(result.maxLimit).toEqual({ kind: 'mtom' })
    expect(result.min).toBeNull()
    expect(result.unusable).toBe(10)
  })

  it('counts litres with the fuel density', () => {
    // 220 kg headroom / 0.72 = 305.6 L usable, plus 10 L unusable.
    const litres = input({ mtom: 900, tank: { unit: 'L' }, requiredFuelKg: 36.1 })
    litres.base.fuelStations[0]!.unusableFuel = 10 * 0.72
    const result = range(litres)
    expect(result.max!.total).toBe(315)
    expect(result.needed).toBe(61)
  })

  it('names the ramp mass, and lets taxi fuel count against it', () => {
    const result = range(input({ mtom: 900, maxRampMassKg: 903, taxiFuelKg: 5 }))
    expect(result.max!.total).toBe(233)
    expect(result.maxLimit).toEqual({ kind: 'ramp' })
    // A generous ramp mass leaves MTOM after taxi as the limit.
    const mtom = range(input({ mtom: 900, maxRampMassKg: 950, taxiFuelKg: 5 }))
    expect(mtom.max!.total).toBe(235)
    expect(mtom.maxLimit).toEqual({ kind: 'mtom' })
  })

  it('names the landing mass after the trip fuel', () => {
    const result = range(input({ mtom: 1000, maxLandingMassKg: 850, tripFuelKg: 30 }))
    expect(result.max!.total).toBe(210)
    expect(result.maxLimit).toEqual({ kind: 'landing' })
  })

  it('finds no amount when the mass without usable fuel exceeds the landing mass', () => {
    // 680 kg with no usable fuel; loads holding less than the 30 kg trip fuel burn only what they hold.
    const result = range(input({ maxLandingMassKg: 670, tripFuelKg: 30 }))
    expect(result.max).toBeNull()
    expect(result.maxLimit).toEqual({ kind: 'landing' })
    // A landing limit that fits keeps its maximum.
    expect(range(input({ maxLandingMassKg: 700, tripFuelKg: 30 })).max!.total).toBe(60)
  })

  it('names the tank limit', () => {
    const result = range(input({ tank: { limit: 120 } }))
    expect(result.max!.total).toBe(120)
    expect(result.maxLimit).toEqual({ kind: 'tank', station: 1 })
  })

  it('names the end of the fuel table', () => {
    const result = range(input({ lookup: [[0, 0], [100, 200], [150, 320]] }))
    expect(result.max!.total).toBe(150)
    expect(result.maxLimit).toEqual({ kind: 'table', station: 1 })
  })

  it('finds no amount when the burn path to empty tanks leaves the CG envelope', () => {
    // Zero fuel CG 2.012 m is forward of the limit: fuel aboard would not cure the path to empty tanks.
    const result = range(input({ forward: 2.05, mtom: 900 }))
    expect(result.max).toBeNull()
    expect(result.maxLimit).toEqual({ kind: 'cg' })
  })

  it('names CG for an aft maximum', () => {
    // (1368 + 3u) / (680 + u) ≤ 2.1 gives u ≤ 66.67 kg.
    const result = range(input({ aft: 2.1 }))
    expect(result.max!.total).toBe(76)
    expect(result.maxLimit).toEqual({ kind: 'cg' })
    expect(result.min).toBeNull()
  })

  it('says that nothing fits and why, instead of zero', () => {
    for (const [options, kind] of [
      [{ mtom: 670 }, 'mtom'], [{ mzfm: 670 }, 'mzfm'], [{ aft: 1.9 }, 'cg'], [{ overloadedStation: 0 }, 'station'],
    ] as const) {
      const result = range(input(options))
      expect(result.max).toBeNull()
      expect(result.maxLimit.kind).toBe(kind)
    }
  })

  const pair = (options: Partial<FuelRangeInput> = {}, entered = [60, 30]): FuelRangeInput => {
    const single = input({ mtom: 900 })
    const sequence = (ordinalPosition: number) => [{ sequenceName: 'L-R', ordinalPosition }]
    const station = single.base.fuelStations[0]!
    return {
      ...single,
      base: { ...single.base, fuelStations: [1, 2].map((index) => ({ ...station, index, mass: 0, unusableFuel: 0, burnSequences: sequence(index) })) },
      tanks: [1, 2].map((index, i) => ({ ...single.tanks[0]!, index, unusable: 0, entered: entered[i]! })),
      sequenceName: 'L-R', sequenceTankCount: 2, ...options,
    }
  }

  it('keeps the proportions of the entered loads across several tanks', () => {
    const result = range(pair())
    expect(result.max).toEqual({ total: 220, loads: [{ index: 1, load: 147 }, { index: 2, load: 73 }] })
    const limited = pair()
    limited.tanks[1]!.limit = 50
    expect(range(limited).max).toEqual({ total: 151, loads: [{ index: 1, load: 101 }, { index: 2, load: 50 }] })
    expect(range(limited).maxLimit).toEqual({ kind: 'tank', station: 2 })
  })

  it('finds no amount for several tanks above the landing mass without usable fuel', () => {
    // 680 kg zero fuel, burned tank by tank along the sequence.
    for (const tripFuelKg of [30, 100, 500]) {
      const result = range(pair({ maxLandingMassKg: 670, tripFuelKg }))
      expect(result.max).toBeNull()
      expect(result.maxLimit).toEqual({ kind: 'landing' })
    }
    expect(range(pair({ maxLandingMassKg: 700, tripFuelKg: 30 })).max!.total).toBe(50)
  })

  it('shows both ends when the CG limit also sets a minimum', () => {
    // Front tank at 1 m burns first. A notch in the envelope is crossed by that leg for a middle range only,
    // so more fuel passes above it again. (With one tank every smaller load lies on the burn path of a larger one.)
    const value = pair({ maxRampMassKg: null }, [50, 50])
    value.base.fuelStations[0]!.arm = 1
    value.base.envelope = ([[500, 1], [2000, 1], [2000, 3], [500, 3]] as const).map(([mass, armOrMoment]) => ({ mass, armOrMoment }))
    value.base.envelope.splice(1, 0, ...([[720, 1], [720, 2.04], [730, 2.04], [730, 1]] as const).map(([mass, armOrMoment]) => ({ mass, armOrMoment })))
    const result = range(value)
    expect(result.max!.total).toBe(220)
    expect(result.min!.limit).toEqual({ kind: 'cg' })
    expect(result.min!.total).toBeGreaterThan(60)
    const at = (total: number) => calculateMassBalance({ ...value.base, fuelStations: value.base.fuelStations.map((tank) => ({ ...tank, mass: total / 2 })) }).violations
    expect(at(result.min!.total)).toEqual([])
    expect(at(result.min!.total - 2)).toEqual([{ type: 'CG_MIGRATION_EXCEEDED' }])
  })

  it('names what is missing', () => {
    expect(calculateFuelRange(pair({ sequenceName: '' }))).toEqual({ ok: false, missing: 'burn-sequence' })
    expect(calculateFuelRange(pair({ sequenceTankCount: 3 }))).toEqual({ ok: false, missing: 'burn-sequence' })
    expect(calculateFuelRange(pair({}, [0, 0]))).toEqual({ ok: false, missing: 'tank-loads' })
    const mixed = pair()
    mixed.tanks[1]!.unit = 'L'
    expect(calculateFuelRange(mixed)).toEqual({ ok: false, missing: 'tank-units' })
    // A litre tank of unknown fuel would fall back to a guessed density.
    expect(calculateFuelRange(input({ tank: { unit: 'L', permissibleFuelTypes: ['Unknown'] } }))).toEqual({ ok: false, missing: 'tank-units' })
    expect(calculateFuelRange(input({ requiredFuelKg: Number.NaN }))).toEqual({ ok: false, missing: 'loading' })
  })

  it('states no maximum for a loading it cannot calculate or bound', () => {
    const broken = input()
    broken.base.basicEmptyMass = -1
    expect(calculateFuelRange(broken)).toEqual({ ok: false, missing: 'loading' })
    // A corrupt limit far above any light aircraft is refused instead of scanned.
    expect(calculateFuelRange(input({ mtom: 100_000 }))).toEqual({ ok: false, missing: 'loading' })
    // Taxi fuel above what the smallest candidates hold empties them; the maximum still stands.
    expect(range(input({ mtom: 900, taxiFuelKg: 30 })).max!.total).toBe(230)
    expect(calculateFuelRange(input({ tank: { unit: 'gallons' } }))).toEqual({ ok: false, missing: 'loading' })
  })

  it('matches a fine scan of the same calculation', () => {
    let seed = 7
    const random = (low: number, high: number) => {
      seed = (seed * 48271) % 2147483647
      return low + (seed / 2147483647) * (high - low)
    }
    const kinds = new Set<string>()
    for (let run = 0; run < 60; run++) {
      const forward = random(1.95, 2.08)
      const options: Options = {
        mtom: random(720, 900), forward, aft: forward + random(0.02, 0.3), arm: random(1.6, 3),
        taxiFuelKg: random(0, 6), tripFuelKg: random(0, 150),
        maxRampMassKg: run % 3 === 0 ? random(720, 910) : null,
        // 680 kg without usable fuel: some landing limits lie below it.
        maxLandingMassKg: run % 2 === 0 ? random(660, 800) : null,
      }
      const value = input(options)
      const feasible = (load: number) => {
        const fuel = (mass: number) => calculateMassBalance({ ...value.base, fuelStations: [{ ...value.base.fuelStations[0]!, mass }] })
        const taxi = Math.min(value.taxiFuelKg, load - 10)
        const loaded = fuel(load)
        const off = fuel(load - taxi)
        const point = off.takeoffCenterOfGravityPoint
        return off.violations.length === 0
          && !!envelopeLimitsAtMass(value.base.envelope.map((p) => ({ ...p })), 'arm', point.mass, point)?.inside
          && loaded.takeoffCenterOfGravityPoint.mass <= (value.maxRampMassKg ?? (taxi > 0 || value.maxRampMassKg === null ? options.mtom! : Infinity))
          // A trip longer than the fuel aboard lands with no usable fuel left.
          && (value.maxLandingMassKg === null || point.mass - Math.min(value.tripFuelKg, load - 10 - taxi) <= value.maxLandingMassKg)
      }
      // Every whole step from empty (10 kg unusable) to far above any limit here.
      const whole: number[] = []
      for (let load = 10; load <= 400; load++) if (feasible(load)) whole.push(load)
      const result = range(value)
      kinds.add(result.max ? result.maxLimit.kind : `none:${result.maxLimit.kind}`)
      const top = whole.at(-1) ?? null
      let bottom = top
      while (bottom !== null && whole.includes(bottom - 1)) bottom--
      expect([result.max?.total ?? null, result.max ? result.min?.total ?? 10 : null], `run ${run}`).toEqual([top, bottom])
      expect(feasible((top ?? 9) + 1), `run ${run}`).toBe(false)
    }
    expect([...kinds]).toEqual(expect.arrayContaining(['mtom', 'cg', 'landing', 'none:cg', 'none:landing']))
  }, 60_000)
})
