import type { AircraftProfile } from './aircraft.schema'

/**
 * The payload a share code carries. Passenger names, operating costs, the verifier's sign-off,
 * the owner and any earlier share code never leave the device; the copy a recipient imports is
 * an unverified draft. Frontend preview and server snapshot both use this one function, so the
 * previewed payload is exactly what is stored.
 */
export function minimiseForShare(profile: AircraftProfile): AircraftProfile {
  const { passengerProfiles: _p, costPerHour: _c, fuelCostIncluded: _f, verification: _v, ...rest } = profile
  return { ...rest, passengerProfiles: [], ownerId: null, shareCode: null, status: 'draft' }
}

/** Fields removed by {@link minimiseForShare}, in user-facing wording for the preview. */
export const SHARE_EXCLUDED_FIELDS = [
  'Passenger profiles',
  'Operating costs',
  'Verification sign-off (verifier initials, date, POH revision)',
  'Owner and previous share code',
] as const

export const SHARE_TTL_DEFAULT_DAYS = 7
export const SHARE_TTL_MAX_DAYS = 30
