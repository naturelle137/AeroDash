import type { ArmUnit, MassUnit } from '../domain/units'
import { formatArm } from './display-rounding'
import { FT_TO_M, IN_TO_M, LB_TO_KG } from './unit-conversion-constants'

/**
 * Display-only conversion of M&B results from the calculation units (kg, m,
 * kg·m). The calculation keeps SI values; callers pass unrounded SI numbers
 * and round only the converted figure for display.
 */

const MASS_TO_KG: Record<MassUnit, number> = { kg: 1, lb: LB_TO_KG }
const ARM_TO_M: Record<ArmUnit, number> = { m: 1, in: IN_TO_M, ft: FT_TO_M }

/** Decimal places shown for an arm in each unit (about 1 mm or finer). */
export const ARM_DISPLAY_DECIMALS: Record<ArmUnit, number> = { m: 3, in: 2, ft: 3 }

/** An arm already expressed in `unit`, at that unit's display precision. */
export function formatArmInUnit(value: number, unit: ArmUnit): string {
  return formatArm(value, ARM_DISPLAY_DECIMALS[unit])
}

export function massToDisplay(kg: number, unit: MassUnit): number {
  return kg / MASS_TO_KG[unit]
}

export function armToDisplay(m: number, unit: ArmUnit): number {
  return m / ARM_TO_M[unit]
}

/** Moment (kg·m) expressed as mass unit × arm unit. */
export function momentToDisplay(kgm: number, mass: MassUnit, arm: ArmUnit): number {
  return kgm / (MASS_TO_KG[mass] * ARM_TO_M[arm])
}

/** Supported moment symbols for lb with in/ft and kg with m; other pairings are composed. */
export function momentUnitLabel(mass: MassUnit, arm: ArmUnit): string {
  if (mass === 'kg' && arm === 'm') return 'kg·m'
  if (mass === 'lb' && arm === 'in') return 'in-lb'
  if (mass === 'lb' && arm === 'ft') return 'ft-lb'
  return `${mass}·${arm}`
}
