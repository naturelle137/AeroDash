import { z } from 'zod'

const PlanSchema = z.object({
  usableFuelKg: z.number().nonnegative(),
  consumptionKgPerHour: z.number().positive(),
  tripMinutes: z.number().nonnegative(),
  reserveMinutes: z.number().nonnegative(),
})

export interface FuelPlan {
  enduranceMinutes: number
  tripFuelKg: number
  reserveFuelKg: number
  requiredFuelKg: number
  marginKg: number
  reserveShortfall: boolean
  warning: 'WARN-FE-001' | null
}

export type FuelPlanResult =
  { ok: true; plan: FuelPlan } | { ok: false; reason: 'INVALID_INPUT' | 'NUMERIC_OVERFLOW' }

export function calculateFuelEndurance(input: unknown): FuelPlanResult {
  const parsed = PlanSchema.safeParse(input)
  if (!parsed.success) return { ok: false, reason: 'INVALID_INPUT' }
  const { usableFuelKg, consumptionKgPerHour, tripMinutes, reserveMinutes } = parsed.data
  const enduranceMinutes = (usableFuelKg / consumptionKgPerHour) * 60
  const tripFuelKg = (tripMinutes / 60) * consumptionKgPerHour
  const reserveFuelKg = (reserveMinutes / 60) * consumptionKgPerHour
  const requiredFuelKg = tripFuelKg + reserveFuelKg
  const marginKg = usableFuelKg - requiredFuelKg
  if (
    ![enduranceMinutes, tripFuelKg, reserveFuelKg, requiredFuelKg, marginKg].every(Number.isFinite)
  ) {
    return { ok: false, reason: 'NUMERIC_OVERFLOW' }
  }
  return {
    ok: true,
    plan: {
      enduranceMinutes,
      tripFuelKg,
      reserveFuelKg,
      requiredFuelKg,
      marginKg,
      reserveShortfall: reserveFuelKg > usableFuelKg,
      warning: marginKg < 0 ? 'WARN-FE-001' : null,
    },
  }
}

const NeedSchema = z.object({
  /** Null or absent without an entered taxi fuel. */
  taxiFuelKg: z.number().nonnegative().nullable().optional(),
  tripFuelKg: z.number().nonnegative(),
  reserveFuelKg: z.number().nonnegative(),
  /** Null without an entered extra. */
  extraFuelKg: z.number().nonnegative().nullable(),
})

/** Fuel the plan itself needs, for either planning method; an alternate is added on top by the fuel comparison. */
export function calculateFuelNeed(input: unknown): number | null {
  const parsed = NeedSchema.safeParse(input)
  if (!parsed.success) return null
  const { taxiFuelKg, tripFuelKg, reserveFuelKg, extraFuelKg } = parsed.data
  const requiredKg = (taxiFuelKg ?? 0) + tripFuelKg + reserveFuelKg + (extraFuelKg ?? 0)
  return Number.isFinite(requiredKg) ? requiredKg : null
}
