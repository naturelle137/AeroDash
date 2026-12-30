import { z } from 'zod'
import {
  draftFromManualRunway,
  normalizeIcaoInput,
  recoverManualRunwayRecord,
  MANUAL_RUNWAY_RECORD_VERSION,
  type ManualRunway,
  type ManualRunwayDraft,
  type ManualRunwayRecord,
} from './manual-runway'

/**
 * The aerodrome library: an aerodrome holds 1..n runway directions. Identifier, elevation,
 * variation and a picked weather station are stored once per aerodrome. Name, surface and source stay with each direction,
 * because one aerodrome can have several strips; a change to them is carried to the directions
 * they also describe (see `applySharedChanges`). Stored values are never altered by grouping.
 */

const SHARED_KEYS = ['aerodrome', 'icao', 'needsReview', 'fieldElevation', 'magneticVariation', 'weatherStation'] as const
export type SharedAerodrome = Pick<ManualRunway, (typeof SHARED_KEYS)[number]>
export type RunwayDirection = {
  savedAt: string
  weatherSurface?: ManualRunwayRecord['weatherSurface']
  /** Designator of the direction this one was entered as the opposite of, for designators without a reciprocal. */
  opposite?: string
  runway: Omit<ManualRunway, (typeof SHARED_KEYS)[number]>
}
export type Aerodrome = { shared: SharedAerodrome; runways: RunwayDirection[] }

type RunwayIdentity = Pick<ManualRunway, 'aerodrome' | 'designator'>

export function directionKey(runway: RunwayIdentity): string {
  return `${runway.aerodrome.toLowerCase()}|${runway.designator.toLowerCase()}`
}

/** ICAO indicator, or the airport name of a strip without one. */
export function isSameAerodromeIdentity(a: Pick<ManualRunway, 'aerodrome' | 'icao'>, b: Pick<ManualRunway, 'aerodrome' | 'icao'>): boolean {
  return a.aerodrome.toLowerCase() === b.aerodrome.toLowerCase() && a.icao === b.icao
}

/** The same runway with this weather station; without one the field is absent. */
export function withWeatherStation(runway: ManualRunway, station: string | undefined): ManualRunway {
  const { weatherStation: _former, ...rest } = runway
  return station ? { ...rest, weatherStation: station } : rest
}

/** The station stored for this aerodrome, whichever of its directions holds it. */
export function weatherStationOf(aerodromes: readonly Aerodrome[], runway: Pick<ManualRunway, 'aerodrome' | 'icao'>): string | undefined {
  return aerodromes.find((aerodrome) => aerodrome.shared.weatherStation && isSameAerodromeIdentity(aerodrome.shared, runway))?.shared.weatherStation
}

/**
 * Stores the pilot's station on every entry of this aerodrome; null removes it. The aerodrome's
 * own indicator and anything but four letters are refused (null).
 */
export function setWeatherStation(aerodromes: readonly Aerodrome[], runway: Pick<ManualRunway, 'aerodrome' | 'icao'>, station: string | null): Aerodrome[] | null {
  const picked = station === null ? undefined : normalizeIcaoInput(station)
  if (picked === null || (picked !== undefined && picked === runway.icao)) return null
  return aerodromes.map((aerodrome) => {
    if (!isSameAerodromeIdentity(aerodrome.shared, runway)) return aerodrome
    const { weatherStation: _former, ...shared } = aerodrome.shared
    return { ...aerodrome, shared: picked ? { ...shared, weatherStation: picked } : shared }
  })
}

/** `07L` to `25R`; null for a designator that does not name a direction in tens of degrees. */
export function reciprocalDesignator(designator: string): string | null {
  const match = /^(0[1-9]|[12][0-9]|3[0-6])([LCR]?)$/i.exec(designator.trim())
  if (!match) return null
  const number = ((Number(match[1]) + 17) % 36) + 1
  const side = match[2]!.toUpperCase()
  return `${String(number).padStart(2, '0')}${side === 'L' ? 'R' : side === 'R' ? 'L' : side}`
}

/** Opposite heading in the 1–360 range; rounding only removes binary artefacts of decimal input. */
export function reciprocalBearing(heading: number): number {
  const opposite = Math.round(((heading + 180) % 360) * 1e6) / 1e6
  return opposite < 1 ? opposite + 360 : opposite
}

/**
 * Form state for the other direction of a saved one: shared values and the reciprocal
 * designator and bearing are pre-filled; declared distances, slope direction and obstacles
 * belong to the direction and start empty.
 */
export function oppositeDraft(origin: ManualRunway): ManualRunwayDraft {
  return {
    ...draftFromManualRunway(origin),
    designator: reciprocalDesignator(origin.designator) ?? '',
    heading: origin.heading === undefined ? '' : String(reciprocalBearing(origin.heading)),
    tora: '',
    lda: '',
    toda: '',
    asda: '',
    slopeDirection: '',
    obstacles: [],
  }
}

function sharedOf(runway: ManualRunway): SharedAerodrome {
  return Object.fromEntries(SHARED_KEYS.filter((key) => runway[key] !== undefined).map((key) => [key, runway[key]])) as SharedAerodrome
}

function directionOf(record: ManualRunwayRecord, opposite?: string): RunwayDirection {
  const runway = Object.fromEntries(Object.entries(record.runway).filter(([key]) => !(SHARED_KEYS as readonly string[]).includes(key))) as RunwayDirection['runway']
  return {
    savedAt: record.savedAt,
    ...(record.weatherSurface ? { weatherSurface: record.weatherSurface } : {}),
    ...(opposite ? { opposite } : {}),
    runway,
  }
}

function recordOf(shared: SharedAerodrome, direction: RunwayDirection): ManualRunwayRecord {
  return {
    schemaVersion: MANUAL_RUNWAY_RECORD_VERSION,
    savedAt: direction.savedAt,
    runway: { ...direction.runway, ...shared },
    ...(direction.weatherSurface ? { weatherSurface: direction.weatherSurface } : {}),
  }
}

export function aerodromeRecords(aerodromes: readonly Aerodrome[]): ManualRunwayRecord[] {
  return aerodromes.flatMap((aerodrome) => aerodrome.runways.map((direction) => recordOf(aerodrome.shared, direction)))
}

/** Identical ICAO, elevation and variation; without an ICAO indicator nothing is grouped by value. */
export function aerodromeGroupKey(runway: ManualRunway): string | null {
  return runway.icao === undefined ? null : JSON.stringify([runway.icao, runway.fieldElevation.value, runway.fieldElevation.unit, runway.magneticVariation?.degrees ?? null, runway.magneticVariation?.direction ?? null])
}

const groupKeyOf = (aerodrome: Aerodrome): string | null => aerodromeGroupKey(recordOf(aerodrome.shared, aerodrome.runways[0]!).runway)

export function findAerodrome(aerodromes: readonly Aerodrome[], runway: RunwayIdentity): Aerodrome | undefined {
  const key = directionKey(runway)
  return aerodromes.find((aerodrome) => aerodrome.runways.some((direction) => directionKey({ aerodrome: aerodrome.shared.aerodrome, designator: direction.runway.designator }) === key))
}

export function findDirection(aerodromes: readonly Aerodrome[], runway: RunwayIdentity): ManualRunwayRecord | undefined {
  const key = directionKey(runway)
  return aerodromeRecords(aerodromes).find((record) => directionKey(record.runway) === key)
}

/** Groups flat runway records (the former library format) without changing any stored value. */
export function groupRunwayRecords(records: readonly ManualRunwayRecord[]): Aerodrome[] {
  const aerodromes: Aerodrome[] = []
  const seen = new Set<string>()
  for (const record of records) {
    const identity = directionKey(record.runway)
    if (seen.has(identity)) continue
    seen.add(identity)
    const key = aerodromeGroupKey(record.runway)
    const group = key === null ? undefined : aerodromes.find((aerodrome) => groupKeyOf(aerodrome) === key)
    if (group) group.runways.push(directionOf(record))
    else aerodromes.push({ shared: sharedOf(record.runway), runways: [directionOf(record)] })
  }
  return aerodromes
}

/** True when the two designators are the two directions of one strip. */
export function isOppositeDirection(a: { designator: string; opposite?: string }, b: { designator: string; opposite?: string }): boolean {
  const same = (left: string | null | undefined, right: string) => left?.toLowerCase() === right.toLowerCase()
  return same(reciprocalDesignator(a.designator), b.designator) || same(a.opposite, b.designator) || same(b.opposite, a.designator)
}

const differs = (a: unknown, b: unknown): boolean => JSON.stringify(a ?? null) !== JSON.stringify(b ?? null)

/**
 * Carries the values a save changed (`before` to `after`) onto another direction of the same
 * aerodrome. Name, elevation and variation apply to every direction; surface and source only
 * to the opposite direction. Untouched values keep what the target stored.
 */
export function applySharedChanges(target: ManualRunway, before: ManualRunway, after: ManualRunway, sameStrip: boolean): ManualRunway {
  const next: Record<string, unknown> = { ...target }
  const carry = (keys: readonly (keyof ManualRunway)[]) => {
    if (!keys.some((key) => differs(before[key], after[key]))) return
    for (const key of keys) {
      if (after[key] === undefined) delete next[key]
      else next[key] = after[key]
    }
  }
  carry(['airportName'])
  carry(['fieldElevation'])
  carry(['magneticVariation'])
  if (sameStrip) {
    carry(['surface'])
    // Source and its dates describe one document, so they move together.
    carry(['source', 'effectiveDate', 'expiryDate'])
  }
  return next as ManualRunway
}

/**
 * Stores one direction. An existing direction is replaced; a new one joins the aerodrome of
 * `origin` (the direction it is the opposite of) or else one with identical ICAO, elevation
 * and variation. An `origin` of another identity is ignored: joining it would rename its
 * directions. Changes against the replaced or origin values are carried to the siblings.
 */
export function saveDirection(aerodromes: readonly Aerodrome[], entry: ManualRunwayRecord, from?: ManualRunway): Aerodrome[] {
  // A runway typed anew carries no station; the aerodrome keeps the one it has.
  const record = { ...entry, runway: withWeatherStation(entry.runway, entry.runway.weatherStation ?? weatherStationOf(aerodromes, entry.runway)) }
  const origin = from && isSameAerodromeIdentity(from, record.runway) ? from : undefined
  const existing = findDirection(aerodromes, record.runway)
  const key = aerodromeGroupKey(record.runway)
  const group = existing ? findAerodrome(aerodromes, record.runway)
    : (origin ? findAerodrome(aerodromes, origin) : undefined)
      ?? (key === null ? undefined : aerodromes.find((aerodrome) => groupKeyOf(aerodrome) === key))
  const previous = group?.runways.find((direction) => directionKey({ aerodrome: group.shared.aerodrome, designator: direction.runway.designator }) === directionKey(record.runway))
  const before = existing?.runway ?? (group ? origin : undefined)
  const opposite = previous?.opposite ?? (!existing && group ? origin?.designator : undefined)
  const saved = directionOf(record, opposite)
  const siblings = (group?.runways ?? []).filter((direction) => direction !== previous).map((direction) => {
    if (!before) return direction
    const current = recordOf(group!.shared, direction)
    const sameStrip = isOppositeDirection({ designator: record.runway.designator, opposite }, { designator: direction.runway.designator, opposite: direction.opposite })
    const runway = applySharedChanges(current.runway, before, record.runway, sameStrip)
    const surfaceChanged = differs(runway.surface, current.runway.surface)
    return directionOf({ ...current, runway, ...(surfaceChanged ? { weatherSurface: record.weatherSurface } : {}) }, direction.opposite)
  })
  return [{ shared: sharedOf(record.runway), runways: [saved, ...siblings] }, ...aerodromes.filter((aerodrome) => aerodrome !== group)]
}

/** The aerodrome holding this direction first, the others in their previous order. */
export function promoteAerodrome(aerodromes: readonly Aerodrome[], runway: RunwayIdentity): Aerodrome[] {
  const used = findAerodrome(aerodromes, runway)
  return used ? [used, ...aerodromes.filter((aerodrome) => aerodrome !== used)] : [...aerodromes]
}

export function removeDirection(aerodromes: readonly Aerodrome[], runway: RunwayIdentity): Aerodrome[] {
  const key = directionKey(runway)
  return aerodromes
    .map((aerodrome) => ({ ...aerodrome, runways: aerodrome.runways.filter((direction) => directionKey({ aerodrome: aerodrome.shared.aerodrome, designator: direction.runway.designator }) !== key) }))
    .filter((aerodrome) => aerodrome.runways.length > 0)
}

export const AERODROME_LIBRARY_VERSION = 1 as const

const object = z.record(z.string(), z.unknown())
const LibrarySchema = z.object({
  version: z.literal(AERODROME_LIBRARY_VERSION),
  aerodromes: z.array(z.object({
    shared: object.refine((shared) => Object.keys(shared).every((key) => (SHARED_KEYS as readonly string[]).includes(key))),
    runways: z.array(z.object({
      schemaVersion: z.number().int(),
      savedAt: z.string(),
      weatherSurface: z.unknown().optional(),
      opposite: z.string().max(64).optional(),
      runway: object.refine((runway) => SHARED_KEYS.every((key) => !(key in runway))),
    }).strict()).min(1),
  }).strict()),
}).strict()

export function serializeAerodromes(aerodromes: readonly Aerodrome[]): string {
  return JSON.stringify({
    version: AERODROME_LIBRARY_VERSION,
    aerodromes: aerodromes.map((aerodrome) => ({
      shared: aerodrome.shared,
      runways: aerodrome.runways.map((direction) => ({ schemaVersion: MANUAL_RUNWAY_RECORD_VERSION, ...direction })),
    })),
  })
}

/**
 * Reads the stored library, migrating the former flat list of runway records. Returns null when
 * any part does not match its contract, so that damaged data is never partly used or overwritten.
 */
export function recoverAerodromes(raw: string | null): Aerodrome[] | null {
  if (raw === null) return []
  try {
    const value: unknown = JSON.parse(raw)
    const recover = (item: unknown): ManualRunwayRecord => {
      const result = recoverManualRunwayRecord(JSON.stringify(item))
      if (result.status !== 'loaded') throw new Error('unreadable runway')
      return result.record
    }
    if (Array.isArray(value)) return groupRunwayRecords(value.map(recover))
    const library = LibrarySchema.parse(value)
    const seen = new Set<string>()
    return library.aerodromes.map((aerodrome) => {
      const records = aerodrome.runways.map(({ opposite, runway, ...direction }) => {
        const record = recover({ ...direction, runway: { ...runway, ...aerodrome.shared } })
        const identity = directionKey(record.runway)
        if (seen.has(identity)) throw new Error('duplicate runway')
        seen.add(identity)
        return { record, opposite }
      })
      return { shared: sharedOf(records[0]!.record.runway), runways: records.map(({ record, opposite }) => directionOf(record, opposite)) }
    })
  } catch { return null }
}
