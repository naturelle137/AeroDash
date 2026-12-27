/**
 * Fuel burned before takeoff. P1 Safety Core.
 */
import { z } from 'zod'

const TaxiSchema = z.object({
  taxiFuelKg: z.number().finite().nonnegative(),
  sequenceName: z.string(),
  tanks: z.array(z.object({
    usableFuelKg: z.number().finite().nonnegative(),
    burnSequences: z.array(z.object({ sequenceName: z.string(), ordinalPosition: z.number().finite() })),
  })),
})

export type TaxiBurnResult =
  | { ok: true; burnedKg: number[] }
  | { ok: false; reason: 'INVALID_INPUT' | 'SEQUENCE_REQUIRED' | 'EXCEEDS_USABLE_FUEL' }

// Absorbs float summation-order drift of unit conversions only.
const TOLERANCE_KG = 1e-9

/**
 * The taxi fuel each tank supplies, in the order given. Several tanks empty in the order of the
 * named burn sequence, which is also the one that supplies the trip; one tank needs no sequence.
 */
export function burnTaxiFuel(input: unknown): TaxiBurnResult {
  const parsed = TaxiSchema.safeParse(input)
  if (!parsed.success) return { ok: false, reason: 'INVALID_INPUT' }
  const { taxiFuelKg, sequenceName, tanks } = parsed.data
  if (taxiFuelKg > tanks.reduce((sum, tank) => sum + tank.usableFuelKg, 0) + TOLERANCE_KG)
    return { ok: false, reason: 'EXCEEDS_USABLE_FUEL' }
  const order = tanks.map((tank, index) => {
    const entries = tank.burnSequences.filter((entry) => entry.sequenceName === sequenceName)
    return { index, position: entries.length === 1 ? entries[0]!.ordinalPosition : null }
  })
  if (tanks.length > 1) {
    const positions = new Set(order.map((tank) => tank.position))
    if (!sequenceName.trim() || positions.size !== tanks.length || order.some((t) => t.position === null || !Number.isInteger(t.position) || t.position < 1))
      return { ok: false, reason: 'SEQUENCE_REQUIRED' }
    order.sort((a, b) => a.position! - b.position!)
  }
  let remaining = taxiFuelKg
  const burnedKg = tanks.map(() => 0)
  for (const { index } of order) {
    const burned = Math.min(remaining, tanks[index]!.usableFuelKg)
    burnedKg[index] = burned
    remaining -= burned
  }
  return { ok: true, burnedKg }
}

export interface RampMassCheck {
  readonly massKg: number
  readonly limitKg: number
  /** Which limit applies: the profile's maximum ramp mass, or MTOM when it states none. */
  readonly basis: 'ramp' | 'mtom'
  readonly exceeded: boolean
}

/**
 * The loaded mass before taxi against the maximum ramp mass, else MTOM, so that taxi fuel never
 * hides a loading above the limit. Without a takeoff mass the loaded mass is also held against
 * MTOM. Null when a takeoff mass exists, no taxi fuel is planned and no stated ramp mass is
 * exceeded: the takeoff mass check alone then covers the loading.
 */
export function checkRampMass(input: { loadedMassKg: number; taxiFuelKg: number; maxRampMassKg: number | null; maxTakeoffMassKg: number; takeoffMassUnknown?: boolean }): RampMassCheck | null {
  const { loadedMassKg, taxiFuelKg, maxRampMassKg, maxTakeoffMassKg, takeoffMassUnknown = false } = input
  const limitKg = maxRampMassKg ?? maxTakeoffMassKg
  const exceeded = !(loadedMassKg <= limitKg)
  if (takeoffMassUnknown && !exceeded && !(loadedMassKg <= maxTakeoffMassKg))
    return { massKg: loadedMassKg, limitKg: maxTakeoffMassKg, basis: 'mtom', exceeded: true }
  if (taxiFuelKg <= 0 && (!exceeded || (maxRampMassKg === null && !takeoffMassUnknown))) return null
  return { massKg: loadedMassKg, limitKg, basis: maxRampMassKg === null ? 'mtom' : 'ramp', exceeded }
}
