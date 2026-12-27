/**
 * Fleet Repository — native IndexedDB persistence layer for AircraftProfile documents.
 * P2 Feature Module — may use browser APIs, no Vue/Pinia framework imports.
 *
 * Database: aerodash-fleet, version 2 (status normalization migration)
 * Object store: aircraft_profiles, keyPath: id
 *
 * Each document read out of IndexedDB is routed through the P1 migration
 * registry (`@/core/logic/profile-migrations`). Documents whose stored
 * `schemaVersion` is from a future build (PWA-cache rollback) or whose
 * contents fail to migrate are *dropped* from the in-memory fleet. The
 * drop reason is returned to the caller alongside the data via the
 * {@link findAllWithDiagnostics} / {@link findByIdWithDiagnostics} variants
 * so the UI / store layer can surface an INFO notification per dropped
 * record.
 *
 * @see docs/architecture/adr/006-indexeddb-fleet-persistence.md
 */

import {
  migrateProfileDocument,
  type ProfileMigrationOutcome,
} from '@/core/logic/profile-migrations'
import type { AircraftProfile } from '@/core/adapters/aircraft.schema'
import { AircraftProfileSchema, StoredAircraftProfileSchema } from '@/core/adapters/aircraft.schema'
import { inspect, seal } from '@/shared/storage/at-rest-integrity'
import { assertNoRegistrationConflicts, MAX_FLEET_IMPORT_PROFILES } from './fleet.import'
import { LocalizedError } from '@/shared/i18n/localized'
import { textOf, type Localized } from '@/shared/i18n/localized'


/** Canonical IndexedDB database name — the single source of truth for the fleet store. */
export const DB_NAME = 'aerodash-fleet'
/** Bumped to 2: normalize legacy `Draft`/`Verified` status strings to lowercase (REQ-AC-005). */
const DB_VERSION = 2
const STORE_NAME = 'aircraft_profiles'

function normalizeLegacyProfileStatus(raw: unknown): unknown {
  if (raw === null || typeof raw !== 'object') return raw
  const doc = raw as Record<string, unknown>
  const s = doc.status
  if (s === 'Draft') doc.status = 'draft'
  else if (s === 'Verified') doc.status = 'verified'
  return doc
}

// ─── Singleton handle ──────────────────────────────────────────────────────────
// Each fleet operation previously opened a fresh `IDBDatabase` and closed it
// on `tx.oncomplete`. Under typical preflight workload (load fleet + open
// profile + save) that meant 3+ open/close roundtrips before the first weight
// could be entered. We now cache the handle in a module-level promise so a
// burst of concurrent calls share one open request, and the handle stays
// resident until `onversionchange` (another tab needs an upgrade), `onclose`
// (browser eviction), or an explicit teardown.
//
// `onversionchange` is the safety net: if a sibling tab on a newer build
// triggers a schema upgrade we MUST close our handle, otherwise their
// `open(DB_NAME, newer)` blocks indefinitely and the other tab silently
// breaks. The cached promise is cleared so the next call here reopens at
// the (possibly migrated) current version.

let dbHandlePromise: Promise<IDBDatabase> | null = null

function openDBOnce(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result
      const oldVersion = event.oldVersion

      // Create the object store if it doesn't exist
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' })
        // Retained for database compatibility; null owners are not indexed.
        // Current local queries use the object store, never this legacy index.
        store.createIndex('ownerId', 'ownerId', { unique: false })
        // Index by registration for duplicate detection
        store.createIndex('registration', 'registration', { unique: false })
      }

      // v1 → v2: rewrite status field to canonical lowercase
      if (oldVersion < 2 && db.objectStoreNames.contains(STORE_NAME)) {
        const tx = (event.target as IDBOpenDBRequest).transaction!
        const store = tx.objectStore(STORE_NAME)
        const cursorReq = store.openCursor()
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result
          if (!cursor) return
          const normalized = normalizeLegacyProfileStatus(cursor.value)
          // Best-effort write: if the doc is corrupt at this point we skip it;
          // the on-read migration registry will catch and surface it later.
          const parsed = StoredAircraftProfileSchema.safeParse(normalized)
          if (parsed.success) {
            cursor.update(parsed.data)
          }
          cursor.continue()
        }
      }
    }

    request.onsuccess = (event) => {
      const db = (event.target as IDBOpenDBRequest).result
      // Another tab on a newer build triggers an upgrade → release the handle
      // so they aren't blocked, and force a re-open on the next call.
      db.onversionchange = (): void => {
        db.close()
        dbHandlePromise = null
      }
      // The browser can evict the connection (Safari heuristic eviction,
      // sandbox tear-down). Invalidate the cache so the next call opens fresh.
      db.onclose = (): void => {
        dbHandlePromise = null
      }
      resolve(db)
    }

    request.onerror = (event) => {
      reject(
        new LocalizedError('svc.fleet.openFailed', { detail: (event.target as IDBOpenDBRequest).error?.message ?? 'unknown' }),
      )
    }
  })
}

function openDB(): Promise<IDBDatabase> {
  if (dbHandlePromise === null) {
    const opening = openDBOnce().catch((err: unknown) => {
      // Failure must NOT poison the cache — clear it so the next caller can retry.
      dbHandlePromise = null
      throw err
    })
    dbHandlePromise = opening
  }
  return dbHandlePromise
}

/** Test/teardown hook: drop the cached handle so the next `openDB()` reopens. */
export function _resetFleetDbHandleForTest(): void {
  dbHandlePromise = null
}

function withStore<T>(
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDB().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, mode)
        const store = tx.objectStore(STORE_NAME)
        const request = fn(store)

        request.onsuccess = (event) => {
          resolve((event.target as IDBRequest<T>).result)
        }

        request.onerror = (event) => {
          reject(
            new LocalizedError('svc.fleet.operationFailed', { detail: (event.target as IDBRequest<T>).error?.message ?? 'unknown' }),
          )
        }

        tx.onerror = (event) => {
          reject(
            new LocalizedError('svc.fleet.transactionFailed', { detail: (event.target as IDBTransaction).error?.message ?? 'unknown' }),
          )
        }
      }),
  )
}

// ─── Migration diagnostics ──────────────────────────────────────────────────────
// Each load call carries its own diagnostics list back to the caller. We do not
// keep a module-level buffer: callers that interleave `findAll` and `findById`
// across `await` boundaries would otherwise see each other's diagnostics. The
// per-call return value is the only authoritative drain.

/** Why a stored document was excluded from the in-memory fleet. */
export type MigrationDropReason = 'unsupported-future-version' | 'corrupt'

export interface MigrationDiagnostic {
  /** IndexedDB key of the dropped document, when retrievable. */
  readonly id: string | undefined
  /** Why the document was dropped. */
  readonly reason: MigrationDropReason
  /** `schemaVersion` actually stored on the document (0 when missing / corrupt). */
  readonly storedVersion: number
  /** Human-readable detail for logging / UI tooltips. */
  readonly detail: string
  /** The same detail as catalogue key and values, for the notice in the pilot's language. */
  readonly text?: Localized
}

function toDiagnostic(rawId: unknown, outcome: ProfileMigrationOutcome): MigrationDiagnostic | null {
  if (outcome.kind === 'migrated') return null
  const id = typeof rawId === 'string' ? rawId : undefined
  const text: Localized = outcome.kind === 'unsupported-future-version'
    ? { key: 'svc.fleet.droppedFuture', params: { version: outcome.storedVersion, suffix: '' } }
    : { key: 'svc.fleet.droppedCorrupt', params: { detail: outcome.reason, suffix: '' } }
  return { id, reason: outcome.kind, storedVersion: outcome.storedVersion, detail: textOf(text, 'en'), text }
}

/**
 * Apply the schemaVersion migration registry to a single IndexedDB document.
 *
 * Returns the migrated profile when the document is accepted, or `undefined`
 * when the document is dropped (future version / corrupt). When dropped, a
 * diagnostic is appended to the caller-supplied `diagnostics` buffer.
 */
function applyMigration(raw: unknown, diagnostics: MigrationDiagnostic[]): AircraftProfile | undefined {
  const outcome = migrateProfileDocument(raw, { keepUnsupportedSourceUnit: true })
  if (outcome.kind === 'migrated') {
    return outcome.profile
  }
  const rawId = raw !== null && typeof raw === 'object' ? (raw as Record<string, unknown>).id : undefined
  const diag = toDiagnostic(rawId, outcome)
  if (diag !== null) diagnostics.push(diag)
  return undefined
}

/**
 * Checks the at-rest seal, then migrates. A record whose seal does not match was changed outside
 * the app: it still loads, but only as an unverified draft, and its id is reported in `tampered`.
 */
async function readDocument(
  raw: unknown,
  diagnostics: MigrationDiagnostic[],
  tampered: string[],
): Promise<AircraftProfile | undefined> {
  const { state, body } = await inspect(raw)
  const profile = applyMigration(body, diagnostics)
  if (!profile || state !== 'tampered') return profile
  tampered.push(profile.id)
  return { ...profile, status: 'draft', verification: undefined }
}

// ─── CRUD API ──────────────────────────────────────────────────────────────────

/**
 * Create a new AircraftProfile document in IndexedDB.
 * Validates cross-field invariants (powertrain ↔ fuel tank ↔ battery pack)
 * via the Zod schema before writing. Throws if invalid or if a profile with
 * the same id already exists.
 */
export async function create(profile: AircraftProfile): Promise<void> {
  const parsed = AircraftProfileSchema.parse(profile)
  const sealed = await seal(parsed)
  await withStore<IDBValidKey>('readwrite', (store) => store.add(sealed))
}

/** Resolve only after commit; conflicts and any failed add abort the whole batch. */
export async function restoreBatch(profiles: readonly AircraftProfile[]): Promise<void> {
  if (profiles.length < 1 || profiles.length > MAX_FLEET_IMPORT_PROFILES) {
    throw new LocalizedError('svc.fleet.restoreCount')
  }
  // Backups keep records with an unsupported unit; they load flagged, never as kg/m.
  const parsed = profiles.map((p) => StoredAircraftProfileSchema.parse(p))
  if (parsed.some((p) => p.status !== 'draft' || p.verification !== undefined)) {
    throw new LocalizedError('svc.fleet.restoreDrafts')
  }
  assertNoRegistrationConflicts(parsed, [])
  const sealed = await Promise.all(parsed.map((p) => seal(p)))
  const db = await openDB()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    const store = tx.objectStore(STORE_NAME)
    let failure: unknown
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(failure ?? new LocalizedError('svc.fleet.restoreAborted', { name: tx.error?.name ?? 'AbortError' }))
    const request = store.getAll()
    request.onsuccess = () => {
      try {
        // Reading raw rows prevents overwriting registrations hidden by migration diagnostics.
        assertNoRegistrationConflicts(parsed, request.result)
        for (const profile of sealed) store.add(profile)
      } catch (err) {
        failure = err
        tx.abort()
      }
    }
  })
}

/** Stored rows exactly as written, including ones this build cannot read. */
export function readRawRows(): Promise<Record<string, unknown>[]> {
  return withStore<Record<string, unknown>[]>('readonly', (store) => store.getAll())
}

/** Writes and deletes rows as given, in one transaction: all of them or none. */
export async function writeRawRows(puts: readonly unknown[], deletes: readonly string[] = []): Promise<void> {
  if (puts.length === 0 && deletes.length === 0) return
  const db = await openDB()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    const store = tx.objectStore(STORE_NAME)
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(new LocalizedError('svc.fleet.restoreAborted', { name: tx.error?.name ?? 'AbortError' }))
    try {
      for (const id of deletes) store.delete(id)
      for (const row of puts) store.put(row)
    } catch (err) {
      tx.abort()
      reject(err as Error)
    }
  })
}

/**
 * Retrieve a single AircraftProfile by id alongside any migration diagnostic.
 *
 * Returns `{ profile: undefined, diagnostics: [...] }` when the stored
 * document fails the schemaVersion migration (future version / corrupt) so
 * the caller can surface an INFO notification. `profile` is `undefined` if
 * the key is absent and `diagnostics` is empty in that case.
 *
 * Prefer this race-free variant over the back-compat {@link findById}, which
 * silently discards diagnostics.
 */
export function findByIdWithDiagnostics(
  id: string,
): Promise<{ profile: AircraftProfile | undefined; diagnostics: readonly MigrationDiagnostic[]; tampered?: readonly string[] }> {
  return withStore<AircraftProfile | undefined>('readonly', (store) => store.get(id)).then(async (doc) => {
    const diagnostics: MigrationDiagnostic[] = []
    const tampered: string[] = []
    const profile = doc ? await readDocument(doc, diagnostics, tampered) : undefined
    return { profile, diagnostics, tampered }
  })
}

/**
 * Retrieve a single AircraftProfile by id.
 *
 * Back-compat shim: returns the migrated profile (or `undefined` when the
 * document is absent / dropped) and silently discards any drop diagnostic.
 * For new code that needs to surface drop notifications, call
 * {@link findByIdWithDiagnostics} instead.
 */
export function findById(id: string): Promise<AircraftProfile | undefined> {
  return findByIdWithDiagnostics(id).then((result) => result.profile)
}

/**
 * Retrieve all AircraftProfile documents alongside migration diagnostics.
 *
 * Documents whose stored `schemaVersion` is newer than this build can read
 * (PWA-cache rollback) — or whose contents are otherwise structurally
 * unmigratable — are *omitted* from `profiles` and a `MigrationDiagnostic`
 * is appended to `diagnostics` per dropped record. This is the documented
 * partial-load recovery path: the fleet UI keeps working with the readable
 * subset rather than failing the entire load on a single corrupt record.
 *
 * Prefer this race-free variant over the back-compat {@link findAll}, which
 * silently discards diagnostics.
 */
export function findAllWithDiagnostics(): Promise<{
  profiles: AircraftProfile[]
  diagnostics: readonly MigrationDiagnostic[]
  /** Ids of records whose at-rest seal failed; they are included, demoted to draft. */
  tampered?: readonly string[]
}> {
  return withStore<AircraftProfile[]>('readonly', (store) => store.getAll()).then(async (docs) => {
    const diagnostics: MigrationDiagnostic[] = []
    const tampered: string[] = []
    const profiles: AircraftProfile[] = []
    for (const doc of docs) {
      const m = await readDocument(doc, diagnostics, tampered)
      if (m !== undefined) profiles.push(m)
    }
    return { profiles, diagnostics, tampered }
  })
}

/**
 * Retrieve all AircraftProfile documents.
 *
 * Back-compat shim: returns only the migrated profiles and silently discards
 * any drop diagnostics. For new code that needs to surface drop notifications,
 * call {@link findAllWithDiagnostics} instead.
 */
export function findAll(): Promise<AircraftProfile[]> {
  return findAllWithDiagnostics().then((result) => result.profiles)
}

/**
 * Replace an existing AircraftProfile document.
 * Validates cross-field invariants before writing. Uses put() which inserts
 * or replaces by keyPath.
 */
export async function update(profile: AircraftProfile): Promise<void> {
  const parsed = AircraftProfileSchema.parse(profile)
  const sealed = await seal(parsed)
  await withStore<IDBValidKey>('readwrite', (store) => store.put(sealed))
}

/**
 * Delete an AircraftProfile document by id.
 */
export function deleteById(id: string): Promise<void> {
  return withStore<undefined>('readwrite', (store) => store.delete(id)).then(() => undefined)
}

/**
 * Delete every AircraftProfile document in the store in a single transaction.
 *
 * Underpins REQ-SYS-014 (Repository-Wide Wipe / Delete-All-Data). Resolves
 * once the `clear()` request succeeds (matching `create`/`update`/`deleteById`);
 * a subsequent read opens a fresh transaction that IndexedDB serialises after
 * the clear commits. The store itself is left present (only the row contents
 * are cleared) so subsequent writes continue to hit the same object store
 * without a re-`onupgradeneeded`.
 */
export function deleteAll(): Promise<void> {
  return withStore<undefined>('readwrite', (store) => store.clear()).then(() => undefined)
}

export const fleetRepository = {
  openDB,
  restoreBatch,
  readRawRows,
  writeRawRows,
  create,
  findById,
  findByIdWithDiagnostics,
  findAll,
  findAllWithDiagnostics,
  update,
  deleteById,
  deleteAll,
}
