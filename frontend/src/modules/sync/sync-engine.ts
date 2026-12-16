import { AircraftProfileSchema, type AircraftProfile } from '@/core/adapters/aircraft.schema'
import { jsonEqual, resolveConflict, type SyncScope } from '@/core/adapters/sync-conflict'

type Json = Record<string, unknown>

export interface RemoteRecord {
  id: string
  version: number
  deleted: boolean
  profile: unknown
}
export interface PullPage {
  cursor: number
  hasMore: boolean
  records: RemoteRecord[]
}
export interface PushChange {
  id: string
  baseVersion: number
  deleted?: true
  profile?: Json
}
export type PushResult =
  | { id: string; status: 'applied'; version: number }
  | { id: string; status: 'conflict'; rule: string; version: number; deleted: boolean; profile: unknown }
  | { id: string; status: 'rejected'; reason: string }

export interface SyncTransport {
  pull(since: number): Promise<PullPage>
  push(changes: PushChange[]): Promise<PushResult[]>
}

/** The device's copy of one workspace's fleet. */
export interface LocalFleet {
  list(): readonly AircraftProfile[]
  put(profile: AircraftProfile): Promise<void>
  remove(id: string): Promise<void>
}

export interface SyncPrefs {
  includePassengers: boolean
  includeCosts: boolean
  /** Records that existed before sync was switched on; never uploaded until the pilot releases them. */
  heldLocalIds: readonly string[]
}

export interface RecordState {
  version: number
  /** What the server holds, as a sync view; null for a deletion marker. */
  profile: Json | null
}
export interface WorkspaceSyncState {
  cursor: number
  records: Record<string, RecordState>
  /** Local views the server refused; not offered again until the record changes. */
  blocked: Record<string, string>
}
export const emptySyncState = (): WorkspaceSyncState => ({ cursor: 0, records: {}, blocked: {} })

export type SyncEvent =
  | { kind: 'conflict'; id: string; label: string; rule: string; fields: readonly string[] }
  | { kind: 'rejected'; id: string; label: string; side: 'remote' | 'merge' | 'server'; reason: string }

export interface SyncOutcome {
  state: WorkspaceSyncState
  events: SyncEvent[]
  /** Records now consistent again; earlier problems for them are obsolete. */
  clearedIds: string[]
  uploaded: number
}

/** A push or pull page that overlaps the previous one, so a change committed late is not skipped. */
export const CURSOR_OVERLAP = 100
const MAX_ROUNDS = 3
const PUSH_BATCH = 50

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

/** Organization records never carry passenger names or costs, whatever the preferences say. */
function effective(scope: SyncScope, prefs: SyncPrefs): Pick<SyncPrefs, 'includePassengers' | 'includeCosts'> {
  return scope === 'organization' ? { includePassengers: false, includeCosts: false } : prefs
}

/** The part of a profile that travels: no owner, and no passenger names or costs without opt-in. */
export function syncView(profile: unknown, scope: SyncScope, prefs: SyncPrefs): Json {
  const { ownerId: _owner, ...rest } = clone(profile) as Json
  const eff = effective(scope, prefs)
  if (!eff.includePassengers) rest['passengerProfiles'] = []
  if (!eff.includeCosts) {
    delete rest['costPerHour']
    delete rest['fuelCostIncluded']
  }
  return rest
}

const labelOf = (p: unknown, id: string): string => {
  const reg = (p as { registration?: unknown } | null)?.registration
  return typeof reg === 'string' && reg ? reg : id
}

/** Fields excluded from the upload stay as they are on the device. */
function materialize(view: Json, local: AircraftProfile | undefined, remoteOwner: unknown, scope: SyncScope, prefs: SyncPrefs) {
  const eff = effective(scope, prefs)
  const doc: Json = { ...view, ownerId: remoteOwner ?? local?.ownerId ?? null }
  if (!eff.includePassengers) doc['passengerProfiles'] = local?.passengerProfiles ?? []
  if (!eff.includeCosts) {
    if (local?.costPerHour !== undefined) doc['costPerHour'] = local.costPerHour
    if (local?.fuelCostIncluded !== undefined) doc['fuelCostIncluded'] = local.fuelCostIncluded
  }
  return AircraftProfileSchema.safeParse(doc)
}

export interface SyncRun {
  scope: SyncScope
  prefs: SyncPrefs
  state: WorkspaceSyncState
  local: LocalFleet
  transport: SyncTransport
  /** False when the device could not read every stored record: absence is then no proof of deletion. */
  allowDeletes: boolean
  /** Organization copies are read-only on the device; nothing is uploaded from them. */
  readOnly?: boolean
}

/**
 * One synchronisation pass over one workspace: pull, resolve against local edits, push what is
 * left. Every incoming record is revalidated with the canonical schema; a record that fails leaves
 * the local copy untouched and is reported. All outcomes are returned, none thrown, so a partial
 * pass can still be saved.
 */
export async function runSync(run: SyncRun): Promise<SyncOutcome> {
  const { scope, prefs, transport } = run
  const state: WorkspaceSyncState = clone(run.state)
  const events: SyncEvent[] = []
  const clearedIds = new Set<string>()
  let uploaded = 0

  const localById = () => new Map(run.local.list().map((p) => [p.id, p]))

  /** Merges one server record into the device; used for pulled records and for push conflicts. */
  async function receive(rec: RemoteRecord): Promise<boolean> {
    const known = state.records[rec.id]
    if (known && rec.version <= known.version) return true
    const local = localById().get(rec.id)
    let remoteDoc: AircraftProfile | null = null
    if (!rec.deleted) {
      const parsed = AircraftProfileSchema.safeParse(rec.profile)
      if (!parsed.success) {
        events.push({ kind: 'rejected', id: rec.id, label: labelOf(rec.profile, rec.id), side: 'remote', reason: 'invalid_profile' })
        return false
      }
      remoteDoc = parsed.data
    }
    const remoteView = remoteDoc ? syncView(remoteDoc, scope, prefs) : null
    const localView = local ? syncView(local, scope, prefs) : null
    const baseView = known ? known.profile : null
    const dirty = known ? !jsonEqual(localView, baseView) : local !== undefined
    const label = labelOf(remoteDoc ?? local, rec.id)

    let finalView = remoteView
    if (dirty && !jsonEqual(localView, remoteView)) {
      const res = resolveConflict({ scope, base: baseView, local: localView, remote: remoteView })
      finalView = res.result as Json | null
      if (res.conflict) events.push({ kind: 'conflict', id: rec.id, label, rule: res.rule, fields: res.conflictingFields })
    }

    if (finalView === null) {
      if (local) await run.local.remove(rec.id)
    } else {
      const merged = materialize(finalView, local, remoteDoc?.ownerId, scope, prefs)
      if (!merged.success) {
        events.push({ kind: 'rejected', id: rec.id, label, side: 'merge', reason: 'invalid_merge' })
        return false
      }
      if (!local || !jsonEqual(merged.data, local)) await run.local.put(merged.data)
    }
    if (known || local || remoteDoc) state.records[rec.id] = { version: rec.version, profile: remoteView }
    clearedIds.add(rec.id)
    return true
  }

  async function pull(): Promise<void> {
    let since = Math.max(0, state.cursor - CURSOR_OVERLAP)
    for (;;) {
      const page = await transport.pull(since)
      for (const rec of page.records) await receive(rec)
      state.cursor = Math.max(state.cursor, page.cursor)
      if (!page.hasMore || page.cursor <= since) return
      since = page.cursor
    }
  }

  function outgoing(): PushChange[] {
    const held = new Set(prefs.heldLocalIds)
    const local = localById()
    const changes: PushChange[] = []
    for (const p of local.values()) {
      if (held.has(p.id) || !AircraftProfileSchema.safeParse(p).success) continue
      const view = syncView(p, scope, prefs)
      const known = state.records[p.id]
      if (state.blocked[p.id] === JSON.stringify(view)) continue
      if (!known) changes.push({ id: p.id, baseVersion: 0, profile: view })
      else if (known.profile === null || !jsonEqual(view, known.profile)) changes.push({ id: p.id, baseVersion: known.version, profile: view })
    }
    if (run.allowDeletes) {
      for (const [id, known] of Object.entries(state.records)) {
        if (known.profile !== null && !local.has(id) && !held.has(id) && state.blocked[id] !== 'delete') {
          changes.push({ id, baseVersion: known.version, deleted: true })
        }
      }
    }
    return changes
  }

  async function push(): Promise<boolean> {
    const changes = outgoing()
    if (changes.length === 0) return false
    let retry = false
    for (let i = 0; i < changes.length; i += PUSH_BATCH) {
      const batch = changes.slice(i, i + PUSH_BATCH)
      const results = await transport.push(batch)
      for (const res of results) {
        const sent = batch.find((c) => c.id === res.id)
        if (!sent) continue
        if (res.status === 'applied') {
          state.records[res.id] = { version: res.version, profile: sent.deleted ? null : (sent.profile ?? null) }
          delete state.blocked[res.id]
          clearedIds.add(res.id)
          uploaded++
        } else if (res.status === 'conflict') {
          const ok = await receive({ id: res.id, version: res.version, deleted: res.deleted, profile: res.profile })
          // A merged or surviving local edit goes out again next round, on the new version.
          retry = retry || ok
        } else if (res.reason === 'unknown_record') {
          delete state.records[res.id]
          retry = true
        } else {
          state.blocked[res.id] = sent.deleted ? 'delete' : JSON.stringify(sent.profile ?? {})
          events.push({ kind: 'rejected', id: res.id, label: labelOf(sent.profile, res.id), side: 'server', reason: res.reason })
        }
      }
    }
    return retry
  }

  await pull()
  if (!run.readOnly) {
    for (let round = 0; round < MAX_ROUNDS; round++) {
      if (!(await push())) break
    }
  }
  return { state, events, clearedIds: [...clearedIds], uploaded }
}
