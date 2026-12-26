import { flightPrepUnits } from '@/modules/export/flight-prep-json'
import { exportAllProfiles } from '@/modules/aircraft/services/data-rights.service'
import { FlightPrepDraftSchema, FlightPrepDraftStoreSchema } from '@/core/domain/flightprep-draft.schema'
import { migrateSessionPayload } from '@/core/logic/session-migrations'
import { recoverManualRunwayRecord, type ManualRunwayRecord } from '@/core/logic/manual-runway'
import { aerodromeRecords, recoverAerodromes, serializeAerodromes } from '@/core/logic/aerodrome-library'
import { parseSourceUnit } from '@/core/logic/unit-normalization'
import { MANUAL_RUNWAY_STORAGE_KEY } from '@/modules/airport/services/manual-runway.repository'
import { RECENT_AIRPORTS_KEY } from '@/modules/airport/services/recent-airports.repository'
import { RETURN_SLOT_KEY, ReturnSlotSchema } from '@/modules/flight-plan/services/return-slot.repository'
import { TrainingStoreSchema } from '@/core/domain/training-review.schema'
import { TRAINING_STORAGE_KEY } from '@/modules/training/training.store'
import { STORAGE_KEY, parseStored } from '@/modules/annotations/annotations'
import { FLIGHT_PLAN_KEY, FlightPlanSchema, type StoredFlightPlan } from '@/modules/flight-plan/services/flight-plan.repository'
import { loadRestoredSignoffs } from '@/modules/aircraft/services/restored-signoff'
import { recoverUnitPreferences, type UnitPreferences } from '@/core/logic/unit-preferences'
import { UNIT_PREFERENCES_STORAGE_KEY } from '@/modules/performance/stores/unit-preferences.store'
import { canonicalJson } from '@/core/logic/training-review'
import { inspect } from '@/shared/storage/at-rest-integrity'
import { LocalizedError } from '@/shared/i18n/localized'
import type { SessionPayload } from '@/core/domain/session.schema'
import type { FlightPrepDraft } from '@/core/domain/flightprep-draft.schema'

export const DATA_FORMAT = 'aerodash-personal-data'
/** Version 2 adds what a restore needs (flight plan, aerodrome library, units) and a checksum. */
export const DATA_VERSION = 2

/** Detects a damaged or edited file; it says nothing about who wrote it. */
export async function dataDigest(body: Record<string, unknown>): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new LocalizedError('data.err.noCrypto')
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonicalJson(body)))
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function exportPersonalData() {
  const fleet = await exportAllProfiles()
  const omissions: string[] = fleet.omitted.map(() => 'Unreadable aircraft profile')
  const sessions: (Omit<SessionPayload, 'stations'> & { stations: (SessionPayload['stations'][number] & { unit: string | null })[] })[] = []
  const drafts: FlightPrepDraft[] = []
  function read(key: string): unknown {
    try {
      const raw = localStorage.getItem(key)
      return raw === null ? undefined : JSON.parse(raw) as unknown
    } catch {
      omissions.push(`${key}: unavailable or unreadable`)
      return undefined
    }
  }
  function session(value: unknown, key: string, id?: string) {
    const result = migrateSessionPayload(value)
    if (result.kind !== 'migrated' || (id !== undefined && result.payload.aircraftId !== id)) {
      omissions.push(`${key}: unreadable session`)
      return
    }
    const profile = fleet.envelope.profiles.find(p => p.id === result.payload.aircraftId)
    const stations = result.payload.stations.map(station => {
      const point = profile?.loadPoints[station.index]
      const unit = point?.unit || (point && profile ? parseSourceUnit(profile.sourceUnit)?.massUnit : null) || null
      if (!unit) omissions.push(`${key}: station ${station.index} unit unavailable`)
      return { ...station, unit }
    })
    sessions.push({ ...result.payload, stations })
  }
  const active = read('aerodash:session:payload')
  let activeAircraftId: string | null = null
  if (active !== undefined) {
    // An entry changed outside the app is never sealed again by a later restore.
    const { state, body } = await inspect(active)
    if (state === 'tampered') omissions.push('active session: unreadable session')
    else {
      const count = sessions.length
      session(body, 'active session')
      activeAircraftId = sessions[count]?.aircraftId ?? null
    }
  }
  const stash = read('aerodash:session:by-aircraft')
  if (stash !== undefined) {
    if (typeof stash === 'object' && stash !== null && !Array.isArray(stash)) {
      for (const [id, value] of Object.entries(stash)) session(value, `session ${id}`, id)
    } else omissions.push('Per-aircraft sessions: unreadable store')
  }
  const storedDrafts = read('aerodash:flightprep:draft')
  if (storedDrafts !== undefined) {
    const parsed = FlightPrepDraftStoreSchema.safeParse(storedDrafts)
    if (!parsed.success) omissions.push('Flight preparation drafts: unreadable store')
    else for (const [id, value] of Object.entries(parsed.data.drafts)) {
      const draft = FlightPrepDraftSchema.safeParse(value)
      if (draft.success && draft.data.aircraftId === id) drafts.push(draft.data)
      else omissions.push(`Flight preparation ${id}: unreadable draft`)
    }
  }
  const manual = read(MANUAL_RUNWAY_STORAGE_KEY)
  const recent = read(RECENT_AIRPORTS_KEY)
  function runway(value: unknown, key: string) {
    const result = recoverManualRunwayRecord(JSON.stringify(value))
    if (result.status === 'loaded') return result.record
    omissions.push(`${key}: unreadable runway`)
    return null
  }
  const manualRunway = manual === undefined ? null : runway(manual, 'Manual runway')
  const recentRunways: ManualRunwayRecord[] = []
  let aerodromeLibrary: unknown = null
  const library = recent === undefined ? null : recoverAerodromes(JSON.stringify(recent))
  if (library) aerodromeLibrary = JSON.parse(serializeAerodromes(library)) as unknown
  if (Array.isArray(recent)) {
    // Former flat list: every readable entry is exported, each unreadable one is reported.
    for (const item of recent) {
      const record = runway(item, 'Library runway')
      if (record) recentRunways.push(record)
    }
  } else if (recent !== undefined) {
    if (library === null) omissions.push('Aerodrome library: unreadable store')
    else recentRunways.push(...aerodromeRecords(library))
  }
  const storedNotes = read(STORAGE_KEY)
  let notes: ReturnType<typeof parseStored> = []
  if (storedNotes !== undefined) {
    if (!Array.isArray(storedNotes)) omissions.push('Notes: unreadable store')
    else {
      notes = parseStored(JSON.stringify(storedNotes))
      if (notes.length !== storedNotes.length) omissions.push('Notes: unreadable entries')
    }
  }
  const storedTraining = read(TRAINING_STORAGE_KEY)
  let training = null
  if (storedTraining !== undefined) {
    const parsed = TrainingStoreSchema.safeParse(storedTraining)
    // The record holds no private key; that one is a non-extractable key outside it.
    if (parsed.success) training = parsed.data
    else omissions.push('Training record: unreadable store')
  }
  const storedSlot = read(RETURN_SLOT_KEY)
  let otherDirection = null
  if (storedSlot !== undefined) {
    const parsed = ReturnSlotSchema.safeParse(storedSlot)
    if (parsed.success) otherDirection = parsed.data
    else omissions.push('Stored other flight direction: unreadable')
  }
  const storedPlan = read(FLIGHT_PLAN_KEY)
  let flightPlan: StoredFlightPlan | null = null
  if (storedPlan !== undefined) {
    const parsed = FlightPlanSchema.safeParse(storedPlan)
    if (parsed.success) flightPlan = parsed.data
    else omissions.push('Flight plan: unreadable')
  }
  const storedUnits = read(UNIT_PREFERENCES_STORAGE_KEY)
  let unitPreferences: UnitPreferences | null = null
  if (storedUnits !== undefined) {
    const recovered = recoverUnitPreferences(JSON.stringify(storedUnits))
    if (recovered.status === 'loaded') unitPreferences = recovered.preferences
    else omissions.push('Unit preferences: unreadable')
  }
  const units = flightPrepUnits
  const body = { format: DATA_FORMAT, version: DATA_VERSION, exportedAt: fleet.envelope.exportedAt, fleet: fleet.envelope, sessions, activeAircraftId, drafts, flightPlan, units, unitPreferences, manualRunway, aerodromeLibrary, recentRunways, notes, training, otherDirection, restoredSignoffs: loadRestoredSignoffs(), omissions, complete: omissions.length === 0 }
  // Hash what the file will hold: serialising drops undefined members.
  return { ...body, digest: await dataDigest(JSON.parse(JSON.stringify(body)) as Record<string, unknown>) }
}
