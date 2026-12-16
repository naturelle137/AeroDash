/**
 * Tamper detection for records kept in IndexedDB and localStorage. Each record carries an HMAC
 * (SHA-256) computed with a non-extractable key that lives in its own IndexedDB database.
 *
 * Limits: this detects edits made outside the app (storage editors, copied or half-restored
 * browser files, corruption). It is not authentication: code running in this origin can use the
 * key to seal forged records, and removing the `integrity` member yields a record that reads as
 * written by an earlier build. Origin and authorship of shared data are proven only by the signed
 * exchange files.
 */
import { canonicalJson } from '@/core/logic/training-review'

export const INTEGRITY_FIELD = 'integrity'
export const INTEGRITY_DB_NAME = 'aerodash-integrity'
const STORE = 'keys'
const ID = 'hmac-sha256'
const ALGORITHM = { name: 'HMAC', hash: 'SHA-256' } as const

export type IntegrityState = 'ok' | 'unsealed' | 'tampered'

export interface InspectedRecord {
  readonly state: IntegrityState
  /** The record without its integrity member. */
  readonly body: unknown
}

let keyPromise: Promise<CryptoKey | null> | null = null

export function _resetIntegrityKeyForTest(): void {
  keyPromise = null
}

async function idb<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open(INTEGRITY_DB_NAME, 1)
    open.onupgradeneeded = () => { open.result.createObjectStore(STORE) }
    open.onsuccess = () => resolve(open.result)
    open.onerror = () => reject(new Error('Integrity key store unavailable.'))
  })
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode)
      const request = run(tx.objectStore(STORE))
      tx.oncomplete = () => resolve(request.result)
      tx.onerror = tx.onabort = () => reject(new Error('Integrity key store failed.'))
    })
  } finally {
    db.close()
  }
}

async function loadOrCreateKey(): Promise<CryptoKey | null> {
  if (typeof indexedDB === 'undefined' || typeof crypto === 'undefined' || !crypto.subtle) return null
  try {
    const existing = await idb<CryptoKey | undefined>('readonly', (s) => s.get(ID))
    if (existing) return existing
    const created = (await crypto.subtle.generateKey(ALGORITHM, false, ['sign', 'verify'])) as CryptoKey
    try {
      // `add` never overwrites: a key another tab stored first wins.
      await idb('readwrite', (s) => s.add(created, ID))
      return created
    } catch {
      return (await idb<CryptoKey | undefined>('readonly', (s) => s.get(ID))) ?? null
    }
  } catch {
    return null
  }
}

function key(): Promise<CryptoKey | null> {
  keyPromise ??= loadOrCreateKey()
  return keyPromise
}

const toHex = (buf: ArrayBuffer): string => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('')

async function macOf(body: unknown, k: CryptoKey): Promise<string> {
  return toHex(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(canonicalJson(body))))
}

/** Adds the integrity member. Without a usable key the record is returned unsealed. */
export async function seal<T extends object>(record: T): Promise<T & { integrity?: string }> {
  const k = await key()
  if (!k) return record
  const { [INTEGRITY_FIELD]: _old, ...body } = record as Record<string, unknown>
  return { ...(body as T), [INTEGRITY_FIELD]: await macOf(body, k) }
}

/** Fail-closed: a present but wrong, malformed or unverifiable seal is `tampered`. */
export async function inspect(doc: unknown): Promise<InspectedRecord> {
  if (doc === null || typeof doc !== 'object' || Array.isArray(doc) || !(INTEGRITY_FIELD in doc)) {
    return { state: 'unsealed', body: doc }
  }
  const { [INTEGRITY_FIELD]: stored, ...body } = doc as Record<string, unknown>
  const k = await key()
  if (typeof stored !== 'string' || !k) return { state: 'tampered', body }
  return { state: (await macOf(body, k)) === stored ? 'ok' : 'tampered', body }
}

export async function clearIntegrityKey(): Promise<void> {
  keyPromise = null
  if (typeof indexedDB === 'undefined') return
  await idb('readwrite', (s) => s.clear())
}
