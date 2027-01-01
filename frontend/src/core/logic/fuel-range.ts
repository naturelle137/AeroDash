/**
 * The tank loads one loading allows. P1 Safety Core.
 * Every candidate total runs the existing Mass & Balance calculation; there is no second formula.
 */
import { z } from 'zod'
import { calculateMassBalance } from '../adapters/mass-balance.adapter'
import type { EnvelopePoint } from '../domain/aircraft.types'
import type { MathCoreInput } from '../domain/mass-balance.math-types'
import { FUEL_ENTRY_STEPS, normalizeFuelQuantityToKg, isFuelQuantityUnit } from './fuel-mass'
import { isKnownFuelType } from './fuel-density'
import { envelopeLimitsAtMass } from './mb.envelope'
import { burnTaxiFuel, checkRampMass } from './taxi-fuel'
import { calculateTripArrival } from './trip-arrival'

/** In the order the limit is named when one step more breaks several. */
export const FUEL_RANGE_LIMITS = ['tank', 'table', 'station', 'mzfm', 'ramp', 'mtom', 'landing', 'cg'] as const
export type FuelRangeLimitKind = (typeof FUEL_RANGE_LIMITS)[number]
/** `station` names the tank or load station where the limit belongs to one. */
export interface FuelRangeLimit { kind: FuelRangeLimitKind; station?: number }

const TankSchema = z.object({
  index: z.number().int(),
  unit: z.string().refine(isFuelQuantityUnit),
  permissibleFuelTypes: z.array(z.string()),
  unusable: z.number().finite().nonnegative(),
  /** Tank limit in the tank's unit; null when the profile states none. */
  limit: z.number().finite().nonnegative().nullable(),
  /** The entered total load, unusable fuel included; only the proportions are kept. */
  entered: z.number().finite(),
})

const InputSchema = z.object({
  /** The calculation input of this loading; its fuel station masses are replaced per candidate. */
  base: z.custom<MathCoreInput>((value) => typeof value === 'object' && value !== null),
  tanks: z.array(TankSchema).min(1),
  taxiFuelKg: z.number().finite().nonnegative(),
  tripFuelKg: z.number().finite().nonnegative(),
  requiredFuelKg: z.number().finite().nonnegative(),
  sequenceName: z.string(),
  /** Every tank of the aircraft that the sequence names, including ones outside the category. */
  sequenceTankCount: z.number().int().nonnegative(),
  maxRampMassKg: z.number().finite().positive().nullable(),
  maxLandingMassKg: z.number().finite().positive().nullable(),
  /** A load station above its own limit: no fuel amount changes that. */
  overloadedStation: z.number().int().nullable(),
})

export type FuelRangeInput = z.input<typeof InputSchema>

/** A total tank load in the tanks' unit and how it is split over them. */
export interface FuelLoad { total: number; loads: { index: number; load: number }[] }

export type FuelRangeResult =
  | {
      ok: true
      unit: string
      unusable: number
      /** The fuel the plan needs as a tank load, rounded up. */
      needed: number
      /** Null when no amount is within every limit. */
      max: FuelLoad | null
      /** The limit one display step above the maximum breaks; without a maximum, what empty tanks break. */
      maxLimit: FuelRangeLimit
      /** Set only when less than a minimum load breaks a limit too. */
      min: (FuelLoad & { limit: FuelRangeLimit }) | null
    }
  | { ok: false; missing: 'burn-sequence' | 'tank-loads' | 'tank-units' | 'loading' }

/** Far above any light aircraft; keeps a corrupt profile from freezing the page. */
const MAX_STEPS = 20_000

const snap = (value: number) => Number(value.toPrecision(12))

export function calculateFuelRange(input: unknown): FuelRangeResult {
  const parsed = InputSchema.safeParse(input)
  if (!parsed.success) return { ok: false, missing: 'loading' }
  const data = parsed.data
  const { base, tanks } = data
  const unit = tanks[0]!.unit as keyof typeof FUEL_ENTRY_STEPS
  const kgPerUnit = tanks.map((t) => normalizeFuelQuantityToKg(1, unit, t.permissibleFuelTypes))
  if (tanks.some((t) => t.unit !== unit) || kgPerUnit.some((kg) => kg !== kgPerUnit[0] || !(kg > 0)))
    return { ok: false, missing: 'tank-units' }
  // A volume needs a known density; the converter's fallback density never sets a maximum.
  if (unit !== 'kg' && unit !== 'lb' && tanks.some((t) => !t.permissibleFuelTypes.length || !t.permissibleFuelTypes.every(isKnownFuelType)))
    return { ok: false, missing: 'tank-units' }

  // Several tanks: the named sequence must cover each of them exactly once, else burn and landing are unknown.
  if (tanks.length > 1) {
    const positions = base.fuelStations.map((tank) =>
      tank.burnSequences.filter((entry) => entry.sequenceName === data.sequenceName))
    const distinct = new Set(positions.map((entries) => entries[0]?.ordinalPosition))
    if (!data.sequenceName.trim() || data.sequenceTankCount !== tanks.length || distinct.size !== tanks.length
      || positions.some((entries) => entries.length !== 1 || !Number.isInteger(entries[0]!.ordinalPosition) || entries[0]!.ordinalPosition < 1))
      return { ok: false, missing: 'burn-sequence' }
  }

  const step = FUEL_ENTRY_STEPS[unit]
  const usable = tanks.map((t) => t.entered - t.unusable)
  const usableSum = usable.reduce((sum, value) => sum + value, 0)
  if (tanks.length > 1 && (usable.some((value) => value < 0) || !(usableSum > 0)))
    return { ok: false, missing: 'tank-loads' }
  const share = tanks.length === 1 ? [1] : usable.map((value) => value / usableSum)
  /** Whole display steps each tank holds before any usable fuel. */
  const floor = tanks.map((t) => Math.ceil(snap(t.unusable / step)))
  const nMin = floor.reduce((sum, value) => sum + value, 0)
  const unusable = tanks.reduce((sum, t) => sum + t.unusable, 0)

  /** `n` total steps split in the entered proportions, by largest remainder. */
  const split = (n: number): FuelLoad => {
    const ideal = share.map((s) => snap((n - nMin) * s))
    const steps = ideal.map(Math.floor)
    let rest = n - nMin - steps.reduce((sum, value) => sum + value, 0)
    for (const i of ideal.map((_, i) => i).sort((a, b) => (ideal[b]! - steps[b]!) - (ideal[a]! - steps[a]!) || a - b)) {
      if (rest <= 0) break
      steps[i]!++
      rest--
    }
    return {
      total: snap(n * step),
      loads: tanks.map((t, i) => ({ index: t.index, load: snap((floor[i]! + steps[i]!) * step) })),
    }
  }

  /** The limits the loading with `n` steps breaks, in naming order; null when it cannot be calculated. */
  const broken = (n: number): FuelRangeLimit[] | null => {
    const { loads } = split(n)
    const limits: FuelRangeLimit[] = []
    tanks.forEach((t, i) => {
      if (t.limit !== null && loads[i]!.load > t.limit) limits.push({ kind: 'tank', station: t.index })
    })
    if (data.overloadedStation !== null) limits.push({ kind: 'station', station: data.overloadedStation })

    const fuelStations = base.fuelStations.map((station) => {
      const i = tanks.findIndex((t) => t.index === station.index)
      return i < 0 ? station : { ...station, mass: normalizeFuelQuantityToKg(loads[i]!.load, unit, tanks[i]!.permissibleFuelTypes) }
    })
    const loaded = calculateMassBalance({ ...base, fuelStations })
    if (!loaded.success) {
      const table = loaded.violations.find((v) => v.code === 'LOOKUP_OUT_OF_RANGE')
      if (!table) return null
      const at = table.path?.[1]
      return [...limits, { kind: 'table', ...(typeof at === 'number' ? { station: fuelStations[at]!.index } : {}) }]
    }

    // Below the taxi fuel the tanks are simply emptied: the need already shows that this is too little.
    const usableKg = fuelStations.map((station) => station.mass - station.unusableFuel)
    const taxiKg = Math.min(data.taxiFuelKg, usableKg.reduce((sum, kg) => sum + kg, 0))
    let takeoff = loaded
    if (taxiKg > 0) {
      const burn = burnTaxiFuel({
        taxiFuelKg: taxiKg,
        sequenceName: data.sequenceName,
        tanks: fuelStations.map((station, i) => ({ usableFuelKg: usableKg[i]!, burnSequences: station.burnSequences })),
      })
      if (!burn.ok) return null
      takeoff = calculateMassBalance({
        ...base,
        fuelStations: fuelStations.map((station, i) => ({ ...station, mass: Math.max(station.unusableFuel, station.mass - burn.burnedKg[i]!) })),
      })
      if (!takeoff.success) return null
    }

    const kinds = new Set<FuelRangeLimitKind>()
    const ramp = checkRampMass({
      loadedMassKg: loaded.takeoffCenterOfGravityPoint.mass,
      taxiFuelKg: taxiKg,
      maxRampMassKg: data.maxRampMassKg,
      maxTakeoffMassKg: base.maxTakeoffMass,
    })
    if (ramp?.exceeded) kinds.add(ramp.basis)
    for (const { type } of takeoff.violations) {
      if (type === 'MTOM_EXCEEDED') kinds.add('mtom')
      if (type === 'MZFM_EXCEEDED') kinds.add('mzfm')
      if (type === 'CG_OUT_OF_ENVELOPE' || type === 'CG_MIGRATION_EXCEEDED') kinds.add('cg')
    }
    const point = takeoff.takeoffCenterOfGravityPoint
    // The same per-mass limits the Summary shows; the calculation alone does not flag every CG outside them.
    if (!envelopeLimitsAtMass(base.envelope as EnvelopePoint[], base.graphType, point.mass, point)?.inside) kinds.add('cg')
    if (data.maxLandingMassKg !== null) {
      // A trip longer than the fuel aboard still lands no lighter than with all usable fuel burned.
      const usableFuelKg = usableKg.reduce((sum, kg) => sum + kg, 0) - taxiKg
      const arrival = calculateTripArrival({
        takeoffMassKg: point.mass,
        usableFuelKg,
        tripFuelKg: Math.min(data.tripFuelKg, usableFuelKg),
      })
      if (!arrival.ok) return null
      if (arrival.arrivalMassKg > data.maxLandingMassKg) kinds.add('landing')
    }
    limits.push(...[...kinds].map((kind) => ({ kind })))
    return limits.sort((a, b) => FUEL_RANGE_LIMITS.indexOf(a.kind) - FUEL_RANGE_LIMITS.indexOf(b.kind))
  }

  const needed = Math.max(nMin, Math.ceil(snap((unusable + data.requiredFuelKg / kgPerUnit[0]!) / step)))

  // No candidate above the ramp limit (else MTOM) can pass, so the scan starts just over it.
  const empty = calculateMassBalance({ ...base, fuelStations: base.fuelStations.map((s) => ({ ...s, mass: s.unusableFuel })) })
  if (!empty.success) return { ok: false, missing: 'loading' }
  const headroomKg = (data.maxRampMassKg ?? base.maxTakeoffMass) - empty.takeoffCenterOfGravityPoint.mass
  const top = Math.max(nMin, Math.floor(snap((unusable + Math.max(0, headroomKg) / kgPerUnit[0]!) / step)) + 1)
  if (top - nMin > MAX_STEPS) return { ok: false, missing: 'loading' }

  let max: number | null = null
  let maxLimit: FuelRangeLimit | null = null
  let min: number | null = null
  let minLimit: FuelRangeLimit | null = null
  let above: FuelRangeLimit[] = []
  for (let n = top + 1; n >= nMin; n--) {
    const limits = broken(n)
    if (limits === null) return { ok: false, missing: 'loading' }
    if (limits.length === 0) {
      if (max === null) {
        max = n
        maxLimit = above[0] ?? null
      }
      min = n
    } else if (max !== null) {
      minLimit = limits[0]!
      break
    } else above = limits
  }
  const result = { ok: true as const, unit, unusable: snap(unusable), needed: snap(needed * step) }
  if (max === null) return { ...result, max: null, maxLimit: above[0]!, min: null }
  // Feasible at the scan's start means no limit was met: the loading is not bounded by this calculation.
  if (maxLimit === null) return { ok: false, missing: 'loading' }
  return { ...result, max: split(max), maxLimit, min: minLimit ? { ...split(min!), limit: minLimit } : null }
}
