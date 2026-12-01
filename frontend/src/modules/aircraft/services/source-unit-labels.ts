/**
 * Display-only unit labels for the profile source unit (REQ-UQ-005, REQ-MB-027).
 *
 * Uses the same parser as normalization, so the shown units are exactly the
 * ones the calculation applies. Stored values are never converted here.
 */
import { parseSourceUnit } from '@/core/logic/unit-normalization'

export interface SourceUnitLabels {
  mass: string
  arm: string
  moment: string
}

/** Empty or absent source unit: state it as missing instead of guessing. */
export const MISSING_UNIT = 'unit missing'

export function sourceUnitLabels(sourceUnit: string | undefined): SourceUnitLabels | null {
  if (!sourceUnit || sourceUnit.trim() === '') return null
  const { massUnit, armUnit } = parseSourceUnit(sourceUnit)
  return { mass: massUnit, arm: armUnit, moment: `${massUnit}·${armUnit}` }
}

/** "(lb·in)" or "(unit missing)". */
export function unitSuffix(unit: string | undefined): string {
  return ` (${unit ?? MISSING_UNIT})`
}
