/**
 * Fuel-quantity → mass normalisation — P1 Safety Core.
 *
 * A fuel tank's capacity and unusable-fuel value may be stored in volume
 * units (L, US gal, Imperial gal) or mass units (kg, lb). The Mass & Balance
 * math core always consumes mass in kg, so every fuel quantity must be
 * normalised at the adapter boundary using the fuel density for the tank's
 * first permissible fuel type.
 *
 * Previously this conversion was silently skipped — a fuel station entered in
 * litres was treated as if the numeric value were kilograms, producing a
 * 100 L → 100 kg result (actual AvGas mass: 72 kg). This is a Go/No-Go
 * defect (H-002 — fuel unit confusion).
 *
 * Pure function — no framework dependencies.
 */


import { getFuelDensityKgPerL, isKnownFuelType } from './fuel-density'
import { normalizeMassToKg } from './unit-normalization'
import { IMP_GAL_TO_L, LB_TO_KG, US_GAL_TO_L } from './unit-conversion-constants'

/** Unit strings accepted for a fuel-tank station. Superset of VolumeUnit + MassUnit. */
export type FuelQuantityUnit = 'kg' | 'lb' | 'L' | 'USG' | 'IMPgal' | 'gal'

/** The step a tank load is stated in, per unit. */
export const FUEL_ENTRY_STEPS: Record<FuelQuantityUnit, number> = { kg: 1, lb: 1, L: 1, USG: 0.1, IMPgal: 0.1, gal: 0.1 }

/**
 * Return true if the given unit string is a recognised fuel-tank unit.
 * 'gal' is treated as a US gallon alias (matches the existing VolumeUnit).
 */
export function isFuelQuantityUnit(unit: string): unit is FuelQuantityUnit {
  return unit === 'kg' || unit === 'lb' || unit === 'L' || unit === 'USG' ||
    unit === 'IMPgal' || unit === 'gal'
}

/** True when the tank's known permissible fuel types differ in density (H-003). */
export function hasMixedFuelDensity(permissibleFuelTypes: readonly string[]): boolean {
  return new Set(permissibleFuelTypes.filter(isKnownFuelType).map(getFuelDensityKgPerL)).size > 1
}

/** Named reason for a mixed-density tank whose volume quantity cannot be converted. */
export function mixedFuelDensityReason(tankName: string): string {
  return `${tankName}: permissible fuel types differ in density, so a volume quantity cannot be converted to mass. Set a single fuel type or a mass unit (kg/lb) for this tank in the Fleet editor.`
}

/**
 * Convert a fuel quantity expressed in the tank's unit (volume or mass) to a
 * mass in kg, applying the appropriate density for volume units.
 *
 * @param value - numeric quantity in the tank's `unit`
 * @param unit - 'kg', 'lb', 'L', 'USG', 'IMPgal', or 'gal'
 * @param permissibleFuelTypes - the tank's permissible fuel types. The first
 *   entry's density is used for the conversion; if the array is empty, the
 *   heaviest fallback (Jet A-1, 0.84 kg/L) is applied as a conservative guard.
 *   Volume units on a tank whose known fuel types differ in density (H-003)
 *   are not converted: NaN is returned so no list-order-dependent mass leaks.
 * @returns mass in kg. Negative inputs clamp to 0 (mass cannot be negative).
 */
export function normalizeFuelQuantityToKg(
  value: number,
  unit: FuelQuantityUnit,
  permissibleFuelTypes: readonly string[],
): number {
  if (value <= 0) return 0

  if (unit === 'kg' || unit === 'lb') {
    return normalizeMassToKg(value, unit)
  }

  const litres =
    unit === 'L' ? value :
    unit === 'IMPgal' ? value * IMP_GAL_TO_L :
    /* USG or gal */ value * US_GAL_TO_L

  if (hasMixedFuelDensity(permissibleFuelTypes)) return NaN

  const fuelType = permissibleFuelTypes[0] ?? 'Jet A-1'
  const density = getFuelDensityKgPerL(fuelType)
  return litres * density
}

/** Units a pilot may enter a planned fuel quantity (or hourly rate) in. */
export const FUEL_ENTRY_UNITS = ['kg', 'lb', 'L', 'USG'] as const
export type FuelEntryUnit = (typeof FUEL_ENTRY_UNITS)[number]

export type FuelEntryDensity =
  | { ok: true; densityKgPerL: number; fuelType: string }
  | { ok: false; reason: string }

/**
 * Single density valid for every fuel the available tanks may hold. Volume
 * entries are unavailable (no fallback) when a type is unknown or the types
 * differ in density, because the burned fuel could be any of them.
 */
export function uniformFuelEntryDensity(permissibleFuelTypes: readonly string[]): FuelEntryDensity {
  if (permissibleFuelTypes.length === 0 || !permissibleFuelTypes.every(isKnownFuelType))
    return { ok: false, reason: 'the fuel type is unknown' }
  const densities = new Set(permissibleFuelTypes.map(getFuelDensityKgPerL))
  if (densities.size !== 1)
    return { ok: false, reason: 'the available tanks hold fuels of different densities' }
  return { ok: true, densityKgPerL: [...densities][0]!, fuelType: permissibleFuelTypes[0]! }
}

/**
 * Convert an entered fuel quantity (or per-hour rate; the time base cancels)
 * to kg with unrounded precision. Volume units need a density; NaN is
 * returned when one is required but absent so callers cannot use a fallback.
 */
export function fuelEntryToKg(value: number, unit: FuelEntryUnit, densityKgPerL?: number): number {
  if (unit === 'kg') return value
  if (unit === 'lb') return value * LB_TO_KG
  if (densityKgPerL === undefined) return NaN
  return value * (unit === 'L' ? 1 : US_GAL_TO_L) * densityKgPerL
}

/**
 * Inverse of {@link normalizeFuelQuantityToKg}: a fuel mass expressed in a tank's unit, unrounded.
 * NaN where the forward conversion has none (mixed densities for a volume unit) and for negative input.
 */
export function fuelKgToTankQuantity(kg: number, unit: FuelQuantityUnit, permissibleFuelTypes: readonly string[]): number {
  if (!Number.isFinite(kg) || kg < 0) return NaN
  const kgPerUnit = normalizeFuelQuantityToKg(1, unit, permissibleFuelTypes)
  return Number.isFinite(kgPerUnit) && kgPerUnit > 0 ? kg / kgPerUnit : NaN
}
