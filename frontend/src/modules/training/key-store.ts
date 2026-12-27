/**
 * This device's signing key. IndexedDB keeps the non-extractable CryptoKey
 * itself, so the private key never exists as readable or exportable data.
 */
import { createSigningKey, type SigningKey } from './signing'
import { LocalizedError } from '@/shared/i18n/localized'

const DB_NAME = 'aerodash-training-keys'
const STORE = 'keys'
const ID = 'signing'

async function request<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open(DB_NAME, 1)
    open.onupgradeneeded = () => { open.result.createObjectStore(STORE) }
    open.onsuccess = () => resolve(open.result)
    open.onerror = () => reject(new LocalizedError('svc.training.keyStoreOpen'))
  })
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode)
      const result = run(transaction.objectStore(STORE))
      transaction.oncomplete = () => resolve(result.result)
      transaction.onerror = transaction.onabort = () => reject(new LocalizedError('svc.training.keyStoreAccess'))
    })
  } finally {
    db.close()
  }
}

export async function loadSigningKey(): Promise<SigningKey | null> {
  // Without IndexedDB no key can have been stored.
  if (typeof indexedDB === 'undefined') return null
  return await request<SigningKey | undefined>('readonly', (store) => store.get(ID)) ?? null
}

export async function loadOrCreateSigningKey(): Promise<SigningKey> {
  const existing = await loadSigningKey()
  if (existing) return existing
  const created = await createSigningKey()
  try {
    // `add` never overwrites: a key another tab stored in the meantime wins.
    await request('readwrite', (store) => store.add(created, ID))
  } catch (error) {
    const other = await loadSigningKey()
    if (other) return other
    throw error
  }
  return created
}

export async function clearSigningKey(): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  await request('readwrite', (store) => store.clear())
}
