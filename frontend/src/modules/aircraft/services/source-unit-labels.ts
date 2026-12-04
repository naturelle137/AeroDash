/**
 * Display-only unit labels for the profile source unit (REQ-UQ-005, REQ-MB-027).
 *
 * Uses the same parser as normalization, so the shown units are exactly the
 * ones the calculation applies. Stored values are never converted here.
 */
import { parseSourceUnit } from '@/core/logic/unit-normalization'
import type { ArmUnit, MassUnit } from '@/core/domain/units'
import type { AircraftProfile } from '@/core/adapters/aircraft.schema'

export interface SourceUnitLabels {
  mass: MassUnit
  arm: ArmUnit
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

/**
 * Units a stored source unit actually declares; a bare mass unit means arm m.
 * Anything else is null: the parser's SI fallback must not look like a declaration.
 */
export function declaredSourceUnit(sourceUnit: string): { massUnit: MassUnit; armUnit: ArmUnit } | null {
  return /^(kg|lb)(-(m|in|ft))?$/.test(sourceUnit.trim().toLowerCase()) ? parseSourceUnit(sourceUnit) : null
}

/** Metres stay implicit unless the current value already spells them out, so existing profiles keep their string. */
export function composeSourceUnit(massUnit: MassUnit, armUnit: ArmUnit, current: string): string {
  return armUnit === 'm' && !/-m$/i.test(current.trim()) ? massUnit : `${massUnit}-${armUnit}`
}

/** True when the profile holds numbers that are read in the source unit. */
export function hasSourceUnitValues(
  profile: Pick<AircraftProfile, 'certificationCategories' | 'weighingReports' | 'loadPoints'>,
): boolean {
  return (
    profile.loadPoints.length > 0 ||
    profile.weighingReports.some((r) => Number.isFinite(r.bem) || Number.isFinite(r.emptyCg)) ||
    profile.certificationCategories.some(
      (c) =>
        Number.isFinite(c.mtom) ||
        Number.isFinite(c.maxZeroFuelMass) ||
        c.envelope.some((p) => Number.isFinite(p.armOrMoment) || Number.isFinite(p.mass)),
    )
  )
}
