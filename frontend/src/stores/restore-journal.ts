/**
 * All-or-nothing writing across localStorage and the fleet database, which share no transaction.
 * The previous values are journalled first; the journal is removed only after every write
 * succeeded. A journal found later means a restore was interrupted and is undone.
 */
import { ref } from 'vue'
import { fleetRepository } from '@/modules/aircraft/services/fleet.repository'
import { LocalizedError } from '@/shared/i18n/localized'

export const RESTORE_DB_NAME = 'aerodash-restore'
const STORE = 'journal'
const ID = 'pending'
const LOCK = 'aerodash-restore'
/** Readable without waiting: only a start after an unfinished restore has to open the journal. */
const PENDING_KEY = 'aerodash:restore-pending'

interface Journal {
  local: Record<string, string | null>
  /** Previous fleet row by id; null when the row did not exist. */
  fleet: [string, unknown][]
}

const DONE_KEY = 'aerodash.restore-done'

/** What the shell tells the pilot about the last restore. */
export const restoreNotice = ref<'data.done' | 'data.undone' | null>(null)

/** Carries the success notice over the reload that follows a restore. */
export function keepRestoreNotice(): void {
  try { sessionStorage.setItem(DONE_KEY, '1') } catch { /* The notice is lost, the data is not. */ }
}

export function takeRestoreNotice(): void {
  try {
    if (sessionStorage.getItem(DONE_KEY)) restoreNotice.value = 'data.done'
    sessionStorage.removeItem(DONE_KEY)
  } catch { /* As above. */ }
}

async function journal<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open(RESTORE_DB_NAME, 1)
    open.onupgradeneeded = () => { open.result.createObjectStore(STORE) }
    open.onsuccess = () => resolve(open.result)
    open.onerror = () => reject(open.error)
  })
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode)
      const request = run(tx.objectStore(STORE))
      tx.oncomplete = () => resolve(request.result)
      tx.onerror = tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

/** One restore or recovery at a time across tabs. */
function exclusive<T>(run: () => Promise<T>): Promise<T> {
  return typeof navigator !== 'undefined' && navigator.locks ? navigator.locks.request(LOCK, run) : run()
}

/** Removals first: the previous values fit again once the new ones are gone. */
function writeLocal(values: Record<string, string | null>): void {
  for (const [key, value] of Object.entries(values)) if (value === null) localStorage.removeItem(key)
  for (const [key, value] of Object.entries(values)) if (value !== null) localStorage.setItem(key, value)
}

async function rollBack(previous: Journal): Promise<void> {
  writeLocal(Object.fromEntries(Object.keys(previous.local).map((key) => [key, null])))
  writeLocal(previous.local)
  await fleetRepository.writeRawRows(
    previous.fleet.flatMap(([, row]) => (row === null ? [] : [row])),
    previous.fleet.flatMap(([id, row]) => (row === null ? [id] : [])),
  )
  await finish()
}

async function finish(): Promise<void> {
  await journal('readwrite', (store) => store.delete(ID))
  localStorage.removeItem(PENDING_KEY)
}

// By name: a DOMException is not an Error everywhere.
const isFull = (err: unknown) => /quota/i.test(String((err as { name?: unknown } | null)?.name))

export interface Writes {
  local: Record<string, string | null>
  fleet: readonly { id: string }[]
}

/** Applies every write or none; throws the reason. */
export function writeAllOrNothing(writes: Writes): Promise<void> {
  return exclusive(async () => {
    let previous: Journal
    try {
      const rows = new Map((await fleetRepository.readRawRows()).map((row) => [row.id as string, row]))
      previous = {
        local: Object.fromEntries(Object.keys(writes.local).map((key) => [key, localStorage.getItem(key)])),
        fleet: writes.fleet.map(({ id }) => [id, rows.get(id) ?? null]),
      }
      await journal('readwrite', (store) => store.put(previous, ID))
      localStorage.setItem(PENDING_KEY, '1')
    } catch (err) {
      throw new LocalizedError(isFull(err) ? 'data.err.full' : 'data.err.write')
    }
    try {
      writeLocal(writes.local)
      await fleetRepository.writeRawRows(writes.fleet)
      await finish()
    } catch (err) {
      try {
        await rollBack(previous)
      } catch {
        // The journal stays: the next start undoes the rest.
        throw new LocalizedError('data.err.rollback')
      }
      throw new LocalizedError(isFull(err) ? 'data.err.full' : 'data.err.write')
    }
  })
}

export function restoreIsPending(): boolean {
  try { return localStorage.getItem(PENDING_KEY) !== null } catch { return false }
}

/** Runs before anything reads stored data. Throws when a half-written state could not be undone. */
export async function recoverInterruptedRestore(): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  await exclusive(async () => {
    let previous: Journal | undefined
    try {
      previous = await journal<Journal | undefined>('readonly', (store) => store.get(ID))
    } catch {
      return // Without the database no restore could have started.
    }
    if (!previous) return localStorage.removeItem(PENDING_KEY)
    await rollBack(previous)
    restoreNotice.value = 'data.undone'
  })
}

export async function clearRestoreJournal(): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  await journal('readwrite', (store) => store.clear())
}
