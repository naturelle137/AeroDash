import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { createLogger } from '@/shared/utils/logger'
import { useAuthStore } from './auth.store'
import { exportPublicKey, generateSigningKeyPair, isSigningSupported, type TrustedSigningKey } from './signed-exchange'
import { useWorkspaceStore } from './workspace.store'
import { LocalizedError } from '@/shared/i18n/localized'

const logger = createLogger('Signing')

/** Last trust list served by the API, kept so verification still works offline; an explicit sign-out removes it. */
const CACHE_KEY = 'aerodash:signingKeys:v1'
const KEY_DB = 'aerodash-signing'
const KEY_STORE = 'keys'
const KEY_NAME = 'device-signer'

interface ServedKey {
  keyId: string
  publicKey: string
  signer: string
}

function isTrustedKey(v: unknown): v is TrustedSigningKey {
  if (v === null || typeof v !== 'object') return false
  const k = v as Record<string, unknown>
  return ['keyId', 'publicKey', 'signer', 'organization'].every((f) => typeof k[f] === 'string')
}

function readCache(): TrustedSigningKey[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(CACHE_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter(isTrustedKey) : []
  } catch {
    return []
  }
}

function writeCache(keys: readonly TrustedSigningKey[]): void {
  try {
    if (keys.length === 0) localStorage.removeItem(CACHE_KEY)
    else localStorage.setItem(CACHE_KEY, JSON.stringify(keys))
  } catch (err) {
    logger.warn('Signing key cache not written', { code: 'SIGNING_CACHE_WRITE_FAILED', reason: String(err) })
  }
}

function openKeyDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(KEY_DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(KEY_STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new LocalizedError('svc.sign.storeUnavailable'))
  })
}

async function dbRun<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openKeyDb()
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(KEY_STORE, mode).objectStore(KEY_STORE))
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error ?? new LocalizedError('svc.sign.storeFailed'))
    })
  } finally {
    db.close()
  }
}

/** Part of the full local-data wipe: the device signer must not outlive the erased data. */
export async function clearDeviceSigner(): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  await dbRun('readwrite', (s) => s.clear())
}

interface StoredSigner {
  privateKey: CryptoKey
  publicKey: string
}

/**
 * Trust anchor and signing identity. Trusted keys come from the organizations the signed-in user
 * belongs to; the server lists only keys of current admins and fleet admins. The device's own
 * signing key is non-extractable and is published to every organization where the user may sign.
 */
export const useSigningStore = defineStore('signing', () => {
  const auth = useAuthStore()
  const workspaces = useWorkspaceStore()
  const trusted = ref<TrustedSigningKey[]>(readCache())
  const error = ref<string | null>(null)
  let generation = 0

  const signerOrganizations = computed(() =>
    workspaces.organizations.filter((w) => w.role === 'admin' || w.role === 'fleet_admin'),
  )
  const canSign = computed(() => auth.status === 'signed-in' && signerOrganizations.value.length > 0 && isSigningSupported())
  /** A verified-flow import needs at least one organization key to check against. */
  const hasTrustAnchor = computed(() => trusted.value.length > 0)

  async function refresh(): Promise<void> {
    const gen = ++generation
    if (auth.status !== 'signed-in') return
    try {
      const lists = await Promise.all(
        workspaces.organizations.map(async (org) => {
          const served = await auth.apiGet<ServedKey[]>(`/workspaces/${org.id}/signing-keys`)
          return served.map((k) => ({ keyId: k.keyId, publicKey: k.publicKey, signer: k.signer, organization: org.name }))
        }),
      )
      if (gen !== generation) return
      trusted.value = lists.flat().filter(isTrustedKey)
      writeCache(trusted.value)
      error.value = null
    } catch (err) {
      if (gen !== generation) return
      error.value = err instanceof Error ? err.message : 'request failed'
    }
  }

  async function loadOrCreateSigner(): Promise<StoredSigner> {
    const existing = await dbRun<StoredSigner | undefined>('readonly', (s) => s.get(KEY_NAME))
    if (existing) return existing
    const pair = await generateSigningKeyPair()
    const created = { privateKey: pair.privateKey, publicKey: await exportPublicKey(pair.publicKey) }
    await dbRun('readwrite', (s) => s.put(created, KEY_NAME))
    return created
  }

  /** The signer for this device, registered with every organization where the user may sign. */
  async function ensureSigner(): Promise<StoredSigner> {
    if (!canSign.value) throw new LocalizedError('svc.sign.needsRole')
    const signer = await loadOrCreateSigner()
    for (const org of signerOrganizations.value) {
      const status = await auth.apiSend('POST', `/workspaces/${org.id}/signing-keys`, { publicKey: signer.publicKey })
      if (status !== 201 && status !== 409) throw new LocalizedError('svc.sign.keyRejected', { status })
    }
    await refresh()
    return signer
  }

  function forget(): void {
    generation++
    trusted.value = []
    writeCache([])
  }

  watch(
    () => auth.status,
    (status) => {
      if (status === 'signed-in') void refresh()
    },
    { immediate: true },
  )
  // A switch of the organization list (join, removal, role change) changes who is trusted.
  watch(
    () => workspaces.organizations.map((o) => `${o.id}:${o.role}`).join(','),
    () => void refresh(),
  )

  return { trusted, error, canSign, hasTrustAnchor, refresh, ensureSigner, forget }
})
