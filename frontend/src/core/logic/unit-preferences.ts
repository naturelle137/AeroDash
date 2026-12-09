import { z } from 'zod'
import { parseDecimalNumber } from './decimal-text'
import { ARM_UNITS, MASS_UNITS, PRESSURE_UNITS, TEMPERATURE_UNITS } from '../domain/units'
import { FT_TO_M, US_GAL_TO_L } from './unit-conversion-constants'
import { formatFuelConservativeNonZero, formatMassConservativeNonZero } from './display-rounding'
import { TRIP_DISTANCE_UNITS, TRIP_SPEED_UNITS } from './trip-time'
import { WIND_SPEED_UNITS, knotsPerUnit, type WindSpeedUnit } from './wind-components'

/**
 * Pilot display-unit preferences for Performance inputs. Pure validation and
 * conversion; persistence lives in the shell. AeroDash reads no locale or region,
 * so fresh preferences use the fixed fallback hPa / ft / ft / m.
 */

export const LENGTH_UNITS = ['m', 'ft'] as const
export type LengthUnit = (typeof LENGTH_UNITS)[number]

export const FUEL_VOLUME_UNITS = ['L', 'USG'] as const
export type FuelVolumeUnit = (typeof FUEL_VOLUME_UNITS)[number]
export const FUEL_VOLUME_LABELS: Record<FuelVolumeUnit, string> = { L: 'L', USG: 'US gal' }

export const UnitPreferencesSchema = z.object({
  schemaVersion: z.literal(2),
  qnh: z.enum(PRESSURE_UNITS),
  /** Entry units only; core values stay °C and ft. An unknown or missing unit falls back without discarding the other choices. */
  temperature: z.enum(TEMPERATURE_UNITS).catch('°C'),
  pressureAltitude: z.enum(LENGTH_UNITS).catch('ft'),
  fieldElevation: z.enum(LENGTH_UNITS),
  runwayDistance: z.enum(LENGTH_UNITS),
  /** M&B result display only; absent in earlier saved preferences. */
  resultMass: z.enum(MASS_UNITS).default('kg'),
  resultArm: z.enum(ARM_UNITS).default('m'),
  /** Unit of an empty fuel entry and of the bracketed fuel volumes; absent or unknown in earlier saved preferences means L. */
  fuelVolume: z.enum(FUEL_VOLUME_UNITS).catch('L'),
  /** Unit of an empty wind entry and the converted wind-limit display; absent in earlier saved preferences. */
  windSpeed: z.enum(WIND_SPEED_UNITS).catch('kt'),
  /** Unit of an empty trip-time helper distance and ground-speed entry; absent in earlier saved preferences. */
  tripDistance: z.enum(TRIP_DISTANCE_UNITS).catch('nm'),
  tripSpeed: z.enum(TRIP_SPEED_UNITS).catch('kt'),
}).strict()
export type UnitPreferences = z.infer<typeof UnitPreferencesSchema>

export const DEFAULT_UNIT_PREFERENCES: Readonly<UnitPreferences> = Object.freeze({
  schemaVersion: 2,
  qnh: 'hPa',
  temperature: '°C',
  pressureAltitude: 'ft',
  fieldElevation: 'ft',
  runwayDistance: 'm',
  resultMass: 'kg',
  resultArm: 'm',
  fuelVolume: 'L',
  windSpeed: 'kt',
  tripDistance: 'nm',
  tripSpeed: 'kt',
})

export type UnitPreferencesRecovery =
  | { status: 'empty' }
  | { status: 'loaded'; preferences: UnitPreferences }
  | { status: 'invalid' }

export function recoverUnitPreferences(raw: string | null): UnitPreferencesRecovery {
  if (raw === null) return { status: 'empty' }
  try {
    const json: unknown = JSON.parse(raw)
    // Version 1 had no temperature and a fixed ft pressure altitude; both default on migration.
    const migrated = typeof json === 'object' && json !== null && (json as { schemaVersion?: unknown }).schemaVersion === 1
      ? { ...json, schemaVersion: 2 } : json
    const parsed = UnitPreferencesSchema.safeParse(migrated)
    return parsed.success ? { status: 'loaded', preferences: parsed.data } : { status: 'invalid' }
  } catch {
    return { status: 'invalid' }
  }
}

/** Fractional digits kept after converting entered text; error ≤ 0.00005 of the target unit. */
export const CONVERTED_TEXT_DECIMALS = 4

/**
 * Converts the same physical length when the pilot changes a unit. Returns null
 * for blank or non-numeric text, which the caller keeps unchanged for validation.
 */
export function convertLengthText(text: string, from: LengthUnit, to: LengthUnit): string | null {
  const trimmed = text.trim()
  const value = parseDecimalNumber(trimmed, true)
  if (value === null) return null
  if (from === to) return trimmed
  const converted = from === 'm' ? value / FT_TO_M : value * FT_TO_M
  // Number() removes trailing zeros; adding 0 turns -0 into 0.
  return String(Number(converted.toFixed(CONVERTED_TEXT_DECIMALS)) + 0)
}

export function isLengthUnit(value: string): value is LengthUnit {
  return (LENGTH_UNITS as readonly string[]).includes(value)
}

/**
 * Fuel volume text from the unrounded mass: `down` for usable and remaining
 * fuel, `up` for required fuel and shortage. A positive value never shows as 0.
 */
export function formatFuelVolume(kg: number, densityKgPerL: number, unit: FuelVolumeUnit, round: 'down' | 'up'): string {
  const volume = kg / densityKgPerL / (unit === 'USG' ? US_GAL_TO_L : 1)
  return `${round === 'down' ? formatFuelConservativeNonZero(volume) : formatMassConservativeNonZero(volume)} ${FUEL_VOLUME_LABELS[unit]}`
}

/**
 * Takes a speed in kt (wind limits pass their stored unit through kt first). Shows it in the preferred unit, rounded down to
 * 0.1 from the unrounded value so a limit never reads higher than it is.
 */
export function windLimitToDisplay(kt: number, unit: WindSpeedUnit): number {
  const converted = kt * knotsPerUnit('kt') / knotsPerUnit(unit)
  // 1e-9 absorbs binary error on exact tenths (a value that is exactly a tenth must not read one tenth lower).
  return Math.floor(converted * 10 + 1e-9) / 10
}
