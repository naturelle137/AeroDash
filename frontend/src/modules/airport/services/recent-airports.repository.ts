import type { ManualRunway, ManualRunwayRecord } from '@/core/logic/manual-runway'
import {
  aerodromeRecords,
  recoverAerodromes,
  promoteAerodrome,
  removeDirection,
  saveDirection,
  serializeAerodromes,
  setWeatherStation,
  type Aerodrome,
} from '@/core/logic/aerodrome-library'

/** The aerodrome library, last used first; only the pilot removes entries. The key is kept from the former flat list, which is migrated on read. */
export const RECENT_AIRPORTS_KEY = 'aerodash.performance.recent-airports.v1'

export function loadAerodromes(): Aerodrome[] | null {
  try {
    return recoverAerodromes(localStorage.getItem(RECENT_AIRPORTS_KEY))
  } catch { return null }
}

export function loadRecentAirports(): ManualRunwayRecord[] | null {
  const aerodromes = loadAerodromes()
  return aerodromes && aerodromeRecords(aerodromes)
}

function write(aerodromes: Aerodrome[]): ManualRunwayRecord[] | null {
  try {
    localStorage.setItem(RECENT_AIRPORTS_KEY, serializeAerodromes(aerodromes))
    return aerodromeRecords(aerodromes)
  } catch { return null }
}

/** `origin` is the direction this one was entered as the opposite of. */
export function saveRecentAirport(record: ManualRunwayRecord, origin?: ManualRunway): ManualRunwayRecord[] | null {
  const existing = loadAerodromes()
  if (!existing) return null
  // Verification belongs to the active saved record; a recalled library entry starts unverified.
  const { verification: _verification, verifiedFields: _verifiedFields, ...plain } = record
  return write(saveDirection(existing, plain, origin))
}

/** Moves the aerodrome of this runway to the front of the library; no stored value changes. */
export function markAerodromeUsed(record: ManualRunwayRecord): ManualRunwayRecord[] | null {
  const existing = loadAerodromes()
  if (!existing) return null
  return write(promoteAerodrome(existing, record.runway))
}

export function removeRecentAirport(record: ManualRunwayRecord): ManualRunwayRecord[] | null {
  const existing = loadAerodromes()
  if (!existing) return null
  return write(removeDirection(existing, record.runway))
}

/** Stores the pilot's weather station with the aerodrome; null removes it. Null result: nothing was written. */
export function saveAerodromeWeatherStation(runway: Pick<ManualRunway, 'aerodrome' | 'icao'>, station: string | null): ManualRunwayRecord[] | null {
  const existing = loadAerodromes()
  const next = existing && setWeatherStation(existing, runway, station)
  return next ? write(next) : null
}
