import type { ManualRunway, ManualRunwayRecord } from '@/core/logic/manual-runway'
import {
  aerodromeRecords,
  recoverAerodromes,
  removeDirection,
  saveDirection,
  serializeAerodromes,
  type Aerodrome,
} from '@/core/logic/aerodrome-library'

/** The aerodrome library. The key is kept from the former flat list, which is migrated on read. */
export const RECENT_AIRPORTS_KEY = 'aerodash.performance.recent-airports.v1'

const MAX_RECENT_AIRPORTS = 5

// The cap counts distinct aerodromes; every runway direction saved for a kept aerodrome stays.
function limitToRecentAirports(aerodromes: Aerodrome[]): Aerodrome[] {
  const kept = new Set<string>()
  return aerodromes.filter(({ shared }) => {
    const identifier = shared.aerodrome.toLowerCase()
    if (!kept.has(identifier) && kept.size >= MAX_RECENT_AIRPORTS) return false
    kept.add(identifier)
    return true
  })
}

export function loadAerodromes(): Aerodrome[] | null {
  try {
    const aerodromes = recoverAerodromes(localStorage.getItem(RECENT_AIRPORTS_KEY))
    return aerodromes && limitToRecentAirports(aerodromes)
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
  // Verification belongs to the active saved record; a recalled recent entry starts unverified.
  const { verification: _verification, verifiedFields: _verifiedFields, ...plain } = record
  return write(limitToRecentAirports(saveDirection(existing, plain, origin)))
}

export function removeRecentAirport(record: ManualRunwayRecord): ManualRunwayRecord[] | null {
  const existing = loadAerodromes()
  if (!existing) return null
  return write(removeDirection(existing, record.runway))
}
