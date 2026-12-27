/**
 * Display-only unit labels for the profile source unit (REQ-UQ-005, REQ-MB-027).
 *
 * Uses the same parser as normalization, so the shown units are exactly the
 * ones the calculation applies. Stored values are never converted here.
 */
import { parseSourceUnit } from '@/core/logic/unit-normalization'
import type { ArmUnit, MassUnit } from '@/core/domain/units'
import type { AircraftProfile } from '@/core/adapters/aircraft.schema'
import { translate } from '@/shared/i18n/translate'

export interface SourceUnitLabels {
  mass: MassUnit
  arm: ArmUnit
  moment: string
}

export function sourceUnitLabels(sourceUnit: string | undefined): SourceUnitLabels | null {
  if (!sourceUnit || sourceUnit.trim() === '') return null
  const units = parseSourceUnit(sourceUnit)
  if (!units) return null
  const { massUnit, armUnit } = units
  return { mass: massUnit, arm: armUnit, moment: `${massUnit}·${armUnit}` }
}

/** "(lb·in)" or "(unit missing)": an absent unit is stated, never guessed. */
export function unitSuffix(unit: string | undefined): string {
  return ` (${unit ?? translate('wiz.unitMissing')})`
}

/** Units a stored source unit declares; a bare mass unit means arm m. Unsupported text is null. */
export function declaredSourceUnit(sourceUnit: string): { massUnit: MassUnit; armUnit: ArmUnit } | null {
  return parseSourceUnit(sourceUnit)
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
        Number.isFinite(c.maxRampMass) ||
        c.envelope.some((p) => Number.isFinite(p.armOrMoment) || Number.isFinite(p.mass)),
    )
  )
}
