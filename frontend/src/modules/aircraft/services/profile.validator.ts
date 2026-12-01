/**
 * Profile Validator — ICAO registration validation and duplicate detection.
 * P2 Feature Module — pure TypeScript utilities, no Vue/Pinia dependencies.
 *
 * @see docs/requirements/aircraft_management.md REQ-AC-002, REQ-AC-003
 */

import type {
  AircraftProfile,
  AircraftProfileCertificationCategory,
  AircraftProfileLoadPoint,
} from '@/core/adapters/aircraft.schema'

/** Mandatory envelope numbers entered (a cleared field is NaN) and 4–20 points. */
export function envelopeComplete(cat: AircraftProfileCertificationCategory): boolean {
  return (
    Number.isFinite(cat.mtom) &&
    cat.mtom > 0 &&
    cat.envelope.length >= 4 &&
    cat.envelope.length <= 20 &&
    cat.envelope.every((p) => Number.isFinite(p.armOrMoment) && Number.isFinite(p.mass))
  )
}

/** A station needs exactly one of fixed arm or lookup, and a fuel tank its unusable fuel. */
export function loadPointNumbersComplete(lp: AircraftProfileLoadPoint): boolean {
  if ((lp.arm !== null) === (lp.armLookup.length > 0)) return false
  return !lp.fuelTank || (Number.isFinite(lp.fuelTank.unusableFuel) && lp.fuelTank.unusableFuel >= 0)
}


/**
 * ICAO aircraft registration format (tightened):
 * - Must start with a 1- or 2-letter country prefix
 * - Optionally followed by a single hyphen separating the prefix from the suffix
 * - Suffix is one or more alphanumeric characters (no hyphens)
 * - 2–7 characters total length
 * - Leading, trailing, and consecutive hyphens are rejected
 * Examples accepted: D-EBPN, N12345, G-ABCD, OE-KFB, VH-ABC, AB
 * Examples rejected: A------, A-A-A-A, -ABCD, ABCD-, A--B
 */
const ICAO_REGISTRATION_REGEX = /^[A-Z][A-Z0-9]*(-[A-Z0-9]+)?$/i

/**
 * Validate an ICAO aircraft registration string.
 * Accepts a letter prefix followed by an optional single hyphen + alphanumeric
 * suffix, 2–7 characters total. Rejects leading, trailing, or consecutive
 * hyphens — registrations that could otherwise bypass normalised duplicate
 * detection.
 */
export function validateIcaoRegistration(registration: string): boolean {
  if (!registration || registration.length < 2 || registration.length > 7) {
    return false
  }
  return ICAO_REGISTRATION_REGEX.test(registration)
}


/**
 * Check whether a registration already exists within a collection of profiles.
 * Case-insensitive comparison.
 *
 * @param registration - The registration string to check.
 * @param profiles - The collection of profiles to check against.
 * @param excludeId - Optionally exclude a profile by id (used when editing an existing profile).
 * @returns true if a duplicate exists (excluding the optional excludeId).
 */
export function hasDuplicateRegistration(
  registration: string,
  profiles: ReadonlyArray<Pick<AircraftProfile, 'id' | 'registration'>>,
  excludeId?: string,
): boolean {
  const normalizedReg = registration.trim().toUpperCase()
  return profiles.some(
    (p) => p.id !== excludeId && p.registration.trim().toUpperCase() === normalizedReg,
  )
}
