/**
 * The counterpart of the personal data copy: reads a saved file (also a fleet backup or a former
 * data copy), compares it with what is on this device, and writes what the pilot chose — all of it
 * or nothing. Every part is validated before the first write.
 */
import { z } from 'zod'
import type { AircraftProfile } from '@/core/adapters/aircraft.schema'
import { FlightPrepDraftSchema, FlightPrepDraftStoreSchema, type FlightPrepDraft } from '@/core/domain/flightprep-draft.schema'
import type { SessionPayload } from '@/core/domain/session.schema'
import { groupRunwayRecords, recoverAerodromes, serializeAerodromes, aerodromeRecords, type Aerodrome } from '@/core/logic/aerodrome-library'
import { recoverManualRunwayRecord, type ManualRunwayRecord } from '@/core/logic/manual-runway'
import { migrateProfileDocument } from '@/core/logic/profile-migrations'
import { migrateSessionPayload } from '@/core/logic/session-migrations'
import { canonicalJson } from '@/core/logic/training-review'
import { recoverUnitPreferences, type UnitPreferences } from '@/core/logic/unit-preferences'
import { fleetRepository } from '@/modules/aircraft/services/fleet.repository'
import { MAX_FLEET_IMPORT_PROFILES, previewFleetRestore } from '@/modules/aircraft/services/fleet.import'
import { ImportError, importProfileFromJson } from '@/modules/aircraft/services/profile.import'
import { validateIcaoRegistration } from '@/modules/aircraft/services/profile.validator'
import { RESTORED_SIGNOFF_KEY, RestoredSignoffSchema, loadRestoredSignoffs, type RestoredSignoff } from '@/modules/aircraft/services/restored-signoff'
import { MANUAL_RUNWAY_STORAGE_KEY } from '@/modules/airport/services/manual-runway.repository'
import { RECENT_AIRPORTS_KEY } from '@/modules/airport/services/recent-airports.repository'
import { STORAGE_KEY as NOTES_KEY, parseStored, type Annotation } from '@/modules/annotations/annotations'
import { FLIGHT_PLAN_KEY, FlightPlanSchema, emptyFlightPlan, type StoredFlightPlan } from '@/modules/flight-plan/services/flight-plan.repository'
import { RETURN_SLOT_KEY, ReturnSlotSchema, type ReturnSlot } from '@/modules/flight-plan/services/return-slot.repository'
import { UNIT_PREFERENCES_STORAGE_KEY } from '@/modules/performance/stores/unit-preferences.store'
import { inspect, seal } from '@/shared/storage/at-rest-integrity'
import { LocalizedError } from '@/shared/i18n/localized'
import { DATA_FORMAT, DATA_VERSION, dataDigest } from './personal-data-export'
import { writeAllOrNothing, type Writes } from './restore-journal'

export const MAX_DATA_FILE_BYTES = 8 * 1024 * 1024
const SESSION_KEY = 'aerodash:session:payload'
const STASH_KEY = 'aerodash:session:by-aircraft'
const DRAFT_KEY = 'aerodash:flightprep:draft'

interface Preparation {
  session?: SessionPayload
  draft?: FlightPrepDraft
}

interface Flight {
  plan: StoredFlightPlan | null
  runway: ManualRunwayRecord | null
  slot: ReturnSlot | null
  activeAircraftId: string | null
}

export interface IncomingData {
  aircraft: { profile: AircraftProfile; signoff: RestoredSignoff | null }[]
  aerodromes: Aerodrome[]
  preparations: Map<string, Preparation>
  flight: Flight | null
  /** The aircraft that was selected, also when no route was entered. */
  activeAircraftId: string | null
  units: UnitPreferences | null
  notes: Annotation[]
  /** What the file says it could not include. */
  omissions: string[]
}

export type ItemKind = 'aircraft' | 'aerodrome' | 'preparation' | 'flight' | 'units' | 'notes'
export interface RestoreItem {
  key: string
  kind: ItemKind
  /** Registration, aerodrome or route; empty where the kind says it all. */
  name: string
  state: 'new' | 'same' | 'conflict'
  /** The load stations of the file's preparation do not fit the aircraft that results from the choices. */
  misfit?: boolean
  /** The file holds a preparation for an aircraft that is neither in it nor here. */
  orphan?: boolean
  /** The file's flight is taken, but its return flight does not fit the resulting aircraft. */
  returnDropped?: boolean
  /** Replacing this aircraft removes loads stored here for other stations. */
  loadsDropped?: boolean
}
export type Choices = Readonly<Record<string, 'mine' | 'file'>>

export interface RestorePlan {
  items: RestoreItem[]
  writes: Writes
  /** Fingerprint of the device data the plan was made from. */
  basis: string
}

const invalid = () => new LocalizedError('data.err.damaged')
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

function check<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value)
  if (!parsed.success) throw invalid()
  return parsed.data
}

function sessionOf(value: unknown): SessionPayload {
  const result = migrateSessionPayload(value)
  if (result.kind === 'unsupported-future-version') throw new LocalizedError('data.err.newer')
  if (result.kind !== 'migrated') throw invalid()
  return result.payload
}

function runwayOf(value: unknown): ManualRunwayRecord {
  const result = recoverManualRunwayRecord(JSON.stringify(value))
  if (result.status === 'unsupported-version') throw new LocalizedError('data.err.newer')
  if (result.status !== 'loaded') throw invalid()
  const { verification: _verification, verifiedFields: _fields, ...record } = result.record
  return record
}

function incomingProfile(value: unknown): AircraftProfile {
  const restored = importProfileFromJson(JSON.stringify(value), { keepUnsupportedSourceUnit: true })
  if (!validateIcaoRegistration(restored.registration)) throw new ImportError('fleet.err.restore.invalidRegistration', { registration: restored.registration })
  const id = isObject(value) && typeof value.id === 'string' && value.id ? value.id : restored.id
  return { ...restored, id }
}

const Records = z.array(z.unknown()).max(500)

/** Throws the reason when the file cannot be restored as a whole. */
export async function parseDataFile(text: string): Promise<IncomingData> {
  if (new TextEncoder().encode(text).byteLength > MAX_DATA_FILE_BYTES) throw new LocalizedError('data.err.tooLarge')
  let doc: unknown
  try { doc = JSON.parse(text) } catch { throw invalid() }
  if (!isObject(doc)) throw new LocalizedError('data.err.foreign')
  const empty: IncomingData = { aircraft: [], aerodromes: [], preparations: new Map(), flight: null, activeAircraftId: null, units: null, notes: [], omissions: [] }

  if ('exportSchemaVersion' in doc) {
    if (typeof doc.exportSchemaVersion === 'number' && doc.exportSchemaVersion > 1) throw new LocalizedError('data.err.newer')
    const signoffs = Array.isArray(doc.profiles) ? doc.profiles.map(signoffOf) : []
    return { ...empty, aircraft: previewFleetRestore(text).map((profile, index) => ({ profile, signoff: signoffs[index] ?? null })) }
  }
  if (doc.format !== DATA_FORMAT) throw new LocalizedError('data.err.foreign')
  if (typeof doc.version !== 'number') throw invalid()
  if (doc.version > DATA_VERSION) throw new LocalizedError('data.err.newer')
  if (doc.version === DATA_VERSION) {
    const { digest, ...body } = doc
    if (digest !== await dataDigest(body)) throw new LocalizedError('data.err.edited')
  } else if (doc.version !== 1 || 'digest' in doc || 'flightPlan' in doc) {
    throw invalid()
  }

  const fleet = doc.fleet
  if (!isObject(fleet) || !Array.isArray(fleet.profiles) || fleet.profiles.length > MAX_FLEET_IMPORT_PROFILES) throw invalid()
  if (fleet.exportSchemaVersion !== 1) throw new LocalizedError('data.err.newer')
  const signoffs = check(z.record(z.string(), RestoredSignoffSchema), doc.restoredSignoffs ?? {})
  const aircraft = fleet.profiles.map((value: unknown) => {
    const profile = incomingProfile(value)
    return { profile, signoff: signoffOf(value) ?? signoffs[profile.id] ?? null }
  })
  if (new Set(aircraft.map(({ profile }) => profile.id)).size !== aircraft.length) throw invalid()

  let aerodromes: Aerodrome[] | null = []
  if (doc.aerodromeLibrary) aerodromes = recoverAerodromes(JSON.stringify(doc.aerodromeLibrary))
  else aerodromes = groupRunwayRecords(check(Records, doc.recentRunways ?? []).map(runwayOf))
  if (!aerodromes) throw invalid()

  const preparations = new Map<string, Preparation>()
  // A former copy does not name the selected aircraft; it lists that one's session first.
  let selected = typeof doc.activeAircraftId === 'string' ? doc.activeAircraftId : null
  const prep = (id: string) => preparations.get(id) ?? preparations.set(id, {}).get(id)!
  for (const value of check(Records, doc.sessions ?? [])) {
    const session = sessionOf(value)
    // The first entry of an aircraft is the active one.
    prep(session.aircraftId).session ??= session
    if (doc.version === 1) selected ??= session.aircraftId
  }
  for (const value of check(Records, doc.drafts ?? [])) {
    const draft = check(FlightPrepDraftSchema, value)
    prep(draft.aircraftId).draft = draft
  }

  const flight: Flight = {
    plan: doc.flightPlan ? check(FlightPlanSchema, doc.flightPlan) : null,
    runway: doc.manualRunway ? runwayOf(doc.manualRunway) : null,
    slot: doc.otherDirection ? check(ReturnSlotSchema, doc.otherDirection) : null,
    activeAircraftId: selected,
  }
  let units: UnitPreferences | null = null
  if (doc.unitPreferences) {
    const recovered = recoverUnitPreferences(JSON.stringify(doc.unitPreferences))
    if (recovered.status !== 'loaded') throw invalid()
    units = recovered.preferences
  }
  const stored = check(Records, doc.notes ?? [])
  const notes = parseStored(JSON.stringify(stored))
  if (notes.length !== stored.length) throw invalid()
  const omissions = check(z.array(z.string().max(500)).max(500), doc.omissions ?? [])
  return { aircraft, aerodromes, preparations, flight: isEmptyFlight(flight) ? null : flight, activeAircraftId: flight.activeAircraftId, units, notes, omissions }
}

function signoffOf(value: unknown): RestoredSignoff | null {
  const parsed = RestoredSignoffSchema.safeParse(isObject(value) ? value.verification : undefined)
  return parsed.success ? parsed.data : null
}

// ─── What is on this device ──────────────────────────────────────────────────

/** A stored value this build cannot read is never written over. */
function readKey(key: string): unknown {
  const raw = localStorage.getItem(key)
  if (raw === null) return undefined
  try { return JSON.parse(raw) as unknown } catch { throw new LocalizedError('data.err.localUnreadable', { key }) }
}

function readAs<T>(key: string, parse: (value: unknown) => T): T | undefined {
  const value = readKey(key)
  if (value === undefined) return undefined
  try { return parse(value) } catch { throw new LocalizedError('data.err.localUnreadable', { key }) }
}

async function readDevice() {
  const rows = await fleetRepository.readRawRows()
  const profiles = (await fleetRepository.findAllWithDiagnostics()).profiles
  const activeRaw = readKey(SESSION_KEY)
  const inspected = activeRaw === undefined ? null : await inspect(activeRaw)
  const migrated = inspected && inspected.state !== 'tampered' ? migrateSessionPayload(inspected.body) : null
  // A rejected active entry is dropped by the app as well; it does not block a restore.
  const active = migrated?.kind === 'migrated' ? migrated.payload : null
  const stash = readAs(STASH_KEY, (value) => check(z.record(z.string(), z.unknown()), value)) ?? {}
  const drafts = readAs(DRAFT_KEY, (value) => check(FlightPrepDraftStoreSchema, value).drafts) ?? {}
  const aerodromes = readAs(RECENT_AIRPORTS_KEY, (value) => recoverAerodromes(JSON.stringify(value)) ?? check(z.never(), value)) ?? []
  const flight: Flight = {
    plan: readAs(FLIGHT_PLAN_KEY, (value) => check(FlightPlanSchema, value)) ?? null,
    runway: readAs(MANUAL_RUNWAY_STORAGE_KEY, runwayOf) ?? null,
    slot: readAs(RETURN_SLOT_KEY, (value) => check(ReturnSlotSchema, value)) ?? null,
    activeAircraftId: active?.aircraftId ?? null,
  }
  const units = readAs(UNIT_PREFERENCES_STORAGE_KEY, (value) => {
    const recovered = recoverUnitPreferences(JSON.stringify(value))
    return recovered.status === 'loaded' ? recovered.preferences : check(z.never(), value)
  }) ?? null
  const notes = readAs(NOTES_KEY, (value) => {
    const parsed = parseStored(JSON.stringify(value))
    return Array.isArray(value) && value.length === parsed.length ? parsed : check(z.never(), value)
  }) ?? []
  return { rows, profiles, active, activeRaw, stash, drafts, aerodromes, flight: isEmptyFlight(flight) ? null : flight, activeAircraftId: flight.activeAircraftId, units, notes }
}

// ─── Comparison ──────────────────────────────────────────────────────────────

/** Whether two values hold the same data: serialised first, so an absent and an undefined member agree. */
const same = (a: unknown, b: unknown) => canonicalJson(JSON.parse(JSON.stringify(a ?? null))) === canonicalJson(JSON.parse(JSON.stringify(b ?? null)))

/** A plan nobody typed into: a new device stores one at the first start. */
function isEmptyFlight(flight: Flight): boolean {
  const plan = flight.plan && { ...flight.plan, local: false }
  return !flight.runway && !flight.slot && (!plan || same(plan, emptyFlightPlan()))
}

/** The aircraft data without what differs between devices holding the same aircraft. */
function aircraftData(profile: AircraftProfile) {
  const result = migrateProfileDocument(profile, { keepUnsupportedSourceUnit: true })
  const { id: _id, status: _status, verification: _verification, ownerId: _owner, ...data } = result.kind === 'migrated' ? result.profile : profile
  return data
}

const stationNames = (profile: AircraftProfile) => profile.loadPoints.map((point) => point.name)

const aerodromeName = (aerodrome: Aerodrome) => aerodrome.shared.aerodrome.toLowerCase()

const directions = (list: readonly Aerodrome[]) => aerodromeRecords(list)
  .map(({ savedAt: _savedAt, weatherSurface: _surface, ...record }) => record.runway)
  .sort((a, b) => a.designator.localeCompare(b.designator))

function sessionData(session: SessionPayload | undefined) {
  if (!session) return null
  return { activeCategory: session.activeCategory, stations: session.stations.map(({ index, weight, touched, verified }) => ({ index, weight, touched, verified })) }
}

function draftData(draft: FlightPrepDraft | undefined) {
  if (!draft) return null
  const { aircraftId: _id, savedAt: _savedAt, ...data } = draft
  return data
}

function flightData(flight: Flight, idOf: (id: string) => string) {
  const slot = flight.slot && { holds: flight.slot.holds, departure: flight.slot.departure, plan: flight.slot.plan, wind: flight.slot.wind, session: sessionData(flight.slot.session), entries: draftData(flight.slot.entries), aircraft: idOf(flight.slot.session.aircraftId) }
  const runway = flight.runway && flight.runway.runway
  return { plan: flight.plan, runway, slot }
}

function routeName(flight: Flight): string {
  const from = flight.runway?.runway.aerodrome ?? ''
  const to = flight.plan && !flight.plan.local ? flight.plan.destination?.aerodrome ?? '' : ''
  return to ? `${from} → ${to}` : from
}

// ─── Change since the last copy ──────────────────────────────────────────────

/**
 * Whether a preparation holds more than what the app sets by itself. Selecting an aircraft already
 * marks stations as touched, so the loads and the category are compared with their initial values.
 */
function hasEntries(session: SessionPayload, profile: AircraftProfile | undefined): boolean {
  if (profile && session.activeCategory !== (profile.certificationCategories[0]?.category ?? null)) return true
  return session.stations.some(({ index, weight, estimated }) => {
    const point = profile?.loadPoints[index]
    const initial = point?.defaultQuantity ?? 0
    // The second value is what "reset loads" leaves in a fuel tank.
    return estimated || (weight !== initial && weight !== Math.max(initial, point?.fuelTank?.unusableFuel ?? 0))
  })
}

/**
 * Fingerprint of what a copy is for: aircraft, aerodromes and preparations. Save times, the selected
 * aircraft and preparations that hold only initial values do not count.
 */
export async function deviceDigest(): Promise<string> {
  const device = await readDevice()
  const sessions = new Map<string, unknown>(Object.entries(device.stash))
  if (device.active) sessions.set(device.active.aircraftId, device.active)
  const loads = [...sessions].flatMap(([id, value]) => {
    const result = migrateSessionPayload(value)
    const profile = device.profiles.find((p) => p.id === id)
    return result.kind === 'migrated' && hasEntries(result.payload, profile) ? [[id, sessionData(result.payload)]] : []
  })
  const body = {
    aircraft: Object.fromEntries(device.profiles.map((profile) => [profile.id, { ...aircraftData(profile), status: profile.status, verification: profile.verification }])),
    aerodromes: aerodromeRecords(device.aerodromes).map(({ savedAt: _savedAt, weatherSurface: _surface, ...record }) => record)
      .sort((a, b) => `${a.runway.aerodrome} ${a.runway.designator}`.localeCompare(`${b.runway.aerodrome} ${b.runway.designator}`)),
    loads: Object.fromEntries(loads),
    drafts: Object.fromEntries(Object.entries(device.drafts).map(([id, value]) => [id, draftData(FlightPrepDraftSchema.safeParse(value).data)])),
    flight: device.flight && flightData(device.flight, (id) => id),
  }
  return dataDigest(JSON.parse(JSON.stringify(body)) as Record<string, unknown>)
}

// ─── Plan ────────────────────────────────────────────────────────────────────

/** What the file holds against this device, and the writes the choices lead to. */
export async function planRestore(incoming: IncomingData, choices: Choices = {}): Promise<RestorePlan> {
  const device = await readDevice()
  const basis = canonicalJson(JSON.parse(JSON.stringify({ ...device, activeRaw: null, rows: device.rows.map((row) => [row.id, row.integrity ?? row]) })))
  const items: RestoreItem[] = []
  /** Adds the item and says whether the file's value is to be written. */
  const item = (kind: ItemKind, id: string, name: string, here: boolean, equal: boolean): boolean => {
    const key = `${kind}:${id}`
    const state = !here ? 'new' : equal ? 'same' : 'conflict'
    items.push({ key, kind, name, state })
    return state === 'new' || (state === 'conflict' && choices[key] === 'file')
  }
  const local: Record<string, string | null> = {}
  const set = (key: string, value: string | null) => { if (localStorage.getItem(key) !== value) local[key] = value }

  // Aircraft. A replaced aircraft keeps its local id, so everything stored for it stays attached.
  const matched = new Set<string>()
  const idMap = new Map<string, string>()
  const resulting = new Map(device.profiles.map((profile) => [profile.id, profile]))
  const puts: AircraftProfile[] = []
  const signoffs = loadRestoredSignoffs()
  const registration = (value: unknown) => (typeof value === 'string' ? value.trim().toUpperCase() : '')
  for (const { profile, signoff } of incoming.aircraft) {
    const free = device.rows.filter((row) => !matched.has(row.id as string))
    const row = free.find((r) => r.id === profile.id) ?? free.find((r) => registration(r.registration) === registration(profile.registration))
    const id = row ? (row.id as string) : profile.id
    matched.add(id)
    idMap.set(profile.id, id)
    const here = device.profiles.find((p) => p.id === id)
    // A stored record this build cannot read is never replaced.
    if (row && !here) throw new LocalizedError('data.err.localUnreadable', { key: String(row.registration ?? id) })
    if (item('aircraft', profile.id, profile.registration, !!here, !!here && same(aircraftData(here), aircraftData(profile)))) {
      const next = { ...profile, id }
      puts.push(next)
      resulting.set(id, next)
      if (signoff) signoffs[id] = signoff
      else delete signoffs[id]
    }
  }
  const idOf = (id: string) => idMap.get(id) ?? id
  const fits = (fileId: string) => {
    const source = incoming.aircraft.find(({ profile }) => profile.id === fileId)?.profile
    const target = resulting.get(idOf(fileId))
    return !!target && (!source || same(stationNames(source), stationNames(target)))
  }

  // Aerodromes, compared and replaced as a whole.
  let aerodromes = [...device.aerodromes]
  const replaced = new Set<string>()
  for (const name of new Set(incoming.aerodromes.map(aerodromeName))) {
    const theirs = incoming.aerodromes.filter((a) => aerodromeName(a) === name)
    const mine = aerodromes.filter((a) => aerodromeName(a) === name)
    if (!item('aerodrome', name, theirs[0]!.shared.aerodrome, mine.length > 0, same(directions(mine), directions(theirs)))) continue
    const at = aerodromes.findIndex((a) => aerodromeName(a) === name)
    const rest = aerodromes.filter((a) => aerodromeName(a) !== name)
    rest.splice(at < 0 ? rest.length : at, 0, ...theirs)
    aerodromes = rest
    replaced.add(name)
  }
  if (!same(aerodromes, device.aerodromes)) set(RECENT_AIRPORTS_KEY, serializeAerodromes(aerodromes))

  // Preparations per aircraft.
  const sessions = new Map<string, unknown>(Object.entries(device.stash))
  if (device.active) sessions.set(device.active.aircraftId, device.active)
  const drafts = new Map<string, unknown>(Object.entries(device.drafts))
  const changed = new Set<string>()
  for (const [fileId, preparation] of incoming.preparations) {
    const id = idOf(fileId)
    const name = resulting.get(id)?.registration
    if (name === undefined) {
      items.push({ key: `preparation:${fileId}`, kind: 'preparation', name: '', state: 'new', orphan: true })
      continue
    }
    const stored = sessions.has(id) ? migrateSessionPayload(sessions.get(id)) : null
    const mine = stored?.kind === 'migrated' ? stored.payload : undefined
    const mineDraft = FlightPrepDraftSchema.safeParse(drafts.get(id)).data
    const equal = same(sessionData(mine), sessionData(preparation.session)) && same(draftData(mineDraft), draftData(preparation.draft))
    const take = item('preparation', fileId, name, !!mine || !!mineDraft, equal)
    const misfit = !!preparation.session && !fits(fileId)
    if (misfit) items[items.length - 1]!.misfit = true
    if (!take || misfit) continue
    if (preparation.session) sessions.set(id, { ...preparation.session, aircraftId: id })
    else sessions.delete(id)
    if (preparation.draft) drafts.set(id, { ...preparation.draft, aircraftId: id })
    else drafts.delete(id)
    changed.add(id)
  }
  // Loads stored for other stations than the replaced aircraft now has would land in the wrong ones.
  for (const profile of puts) {
    const before = device.profiles.find((p) => p.id === profile.id)
    if (before && !changed.has(profile.id) && !same(stationNames(before), stationNames(profile)) && sessions.has(profile.id)) {
      const stored = migrateSessionPayload(sessions.get(profile.id))
      sessions.delete(profile.id)
      changed.add(profile.id)
      if (stored.kind !== 'migrated' || !hasEntries(stored.payload, before)) continue
      const fileId = [...idMap].find(([, id]) => id === profile.id)![0]
      items.find((entry) => entry.key === `aircraft:${fileId}`)!.loadsDropped = true
    }
  }

  // The current flight: route, conditions, departure runway, return flight and the selected aircraft.
  let activeId = device.active?.aircraftId ?? null
  let flight = device.flight
  let takesFlight = false
  if (incoming.flight) {
    const theirs = incoming.flight
    const equal = !!device.flight && same(flightData(device.flight, (id) => id), flightData(theirs, idOf))
    if (item('flight', 'current', routeName(theirs), !!device.flight, equal)) {
      const slot = theirs.slot && fits(theirs.slot.session.aircraftId)
        ? { ...theirs.slot, session: { ...theirs.slot.session, aircraftId: idOf(theirs.slot.session.aircraftId) }, entries: { ...theirs.slot.entries, aircraftId: idOf(theirs.slot.entries.aircraftId) } }
        : null
      flight = { ...theirs, slot }
      if (theirs.slot && !slot) items[items.length - 1]!.returnDropped = true
      takesFlight = true
      if (theirs.activeAircraftId) activeId = idOf(theirs.activeAircraftId)
      // A former copy holds no flight plan: the one here stays.
      if (theirs.plan) set(FLIGHT_PLAN_KEY, JSON.stringify(theirs.plan))
      set(RETURN_SLOT_KEY, slot ? JSON.stringify(slot) : null)
    }
  }

  // A device without a selection takes over the file's, so it opens on the same preparation.
  const selected = incoming.activeAircraftId && idOf(incoming.activeAircraftId)
  if (!activeId && selected && sessions.has(selected)) activeId = selected

  // A departure that is restored, or whose aerodrome is, shows what the resulting library says about it.
  const departure = flight?.runway
  const touched = !!departure && (takesFlight || replaced.has(departure.runway.aerodrome.toLowerCase()))
  const inLibrary = touched && aerodromeRecords(aerodromes).find(({ runway }) => runway.aerodrome === departure.runway.aerodrome && runway.designator === departure.runway.designator)
  const wanted = inLibrary && !same(inLibrary.runway, departure.runway) ? inLibrary : departure
  if (!device.flight?.runway || !wanted || !same(wanted.runway, device.flight.runway.runway)) set(MANUAL_RUNWAY_STORAGE_KEY, wanted ? JSON.stringify(wanted) : null)

  const activeChanged = activeId !== (device.active?.aircraftId ?? null) || (activeId !== null && changed.has(activeId))
  if (activeChanged) {
    const next = activeId ? sessions.get(activeId) : undefined
    set(SESSION_KEY, next ? JSON.stringify(await seal(next as SessionPayload)) : null)
  }
  if (activeChanged || changed.size) {
    const stash = Object.fromEntries([...sessions].filter(([id]) => id !== activeId))
    if (!same(stash, device.stash)) set(STASH_KEY, Object.keys(stash).length ? JSON.stringify(stash) : null)
  }
  if (!same(Object.fromEntries(drafts), device.drafts)) set(DRAFT_KEY, drafts.size ? JSON.stringify({ version: 1, drafts: Object.fromEntries(drafts) }) : null)

  if (incoming.units && item('units', 'units', '', !!device.units, same(device.units, incoming.units))) set(UNIT_PREFERENCES_STORAGE_KEY, JSON.stringify(incoming.units))

  if (incoming.notes.length) {
    const theirs = incoming.notes.map((note) => ({ ...note, aircraftId: idOf(note.aircraftId) }))
    const known = new Map(device.notes.map((note) => [note.id, note]))
    const differing = theirs.filter((note) => known.has(note.id) && !same(known.get(note.id), note))
    const added = theirs.filter((note) => !known.has(note.id))
    const state = differing.length ? 'conflict' : added.length ? 'new' : 'same'
    items.push({ key: 'notes:notes', kind: 'notes', name: String(theirs.length), state })
    const replace = choices['notes:notes'] === 'file'
    const next = [...device.notes.map((note) => (replace ? differing.find((n) => n.id === note.id) ?? note : note)), ...added]
    if (!same(next, device.notes)) set(NOTES_KEY, JSON.stringify(next))
  }

  if (!same(signoffs, loadRestoredSignoffs())) set(RESTORED_SIGNOFF_KEY, Object.keys(signoffs).length ? JSON.stringify(signoffs) : null)

  return { items, basis, writes: { local, fleet: await Promise.all(puts.map((profile) => seal(profile))) } }
}

/** Writes what was chosen. Refuses when the device data changed since the pilot saw the list. */
export async function applyRestore(incoming: IncomingData, choices: Choices, seen: string): Promise<void> {
  const plan = await planRestore(incoming, choices)
  if (plan.basis !== seen) throw new LocalizedError('data.err.changed')
  await writeAllOrNothing(plan.writes)
}
