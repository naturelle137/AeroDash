import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuthStore } from './auth.store'
import { useSigningStore } from './signing.store'
import { useWorkspaceStore, type WorkspaceSummary } from './workspace.store'
import { exportPublicKey, generateSigningKeyPair, keyIdOf } from './signed-exchange'

const ADMIN_ORG: WorkspaceSummary = { id: 'org-a', kind: 'organization', name: 'Club A', role: 'fleet_admin' }
const MEMBER_ORG: WorkspaceSummary = { id: 'org-b', kind: 'organization', name: 'Club B', role: 'member' }

async function served() {
  const publicKey = await exportPublicKey((await generateSigningKeyPair()).publicKey)
  return { keyId: (await keyIdOf(publicKey))!, publicKey, signer: 'Pat Admin' }
}

function setup(workspaces: WorkspaceSummary[], keys: Record<string, unknown[]>) {
  const auth = useAuthStore()
  auth.status = 'signed-in'
  const get = vi.fn<(path: string) => Promise<unknown>>(async (path) => {
    if (path === '/workspaces') return workspaces
    const m = /^\/workspaces\/([^/]+)\/signing-keys$/.exec(path)
    if (m?.[1] && m[1] in keys) return keys[m[1]]
    return []
  })
  const send = vi.fn<() => Promise<number>>(async () => 201)
  auth.apiGet = get as unknown as typeof auth.apiGet
  auth.apiSend = send as unknown as typeof auth.apiSend
  return { get, send }
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory()
  localStorage.clear()
  setActivePinia(createPinia())
})

describe('signing store', () => {
  it('trusts the keys of every organization the user belongs to and keeps them for offline use', async () => {
    const key = await served()
    setup([ADMIN_ORG, MEMBER_ORG], { 'org-a': [key], 'org-b': [] })
    await useWorkspaceStore().refresh()
    const store = useSigningStore()
    await store.refresh()
    expect(store.trusted).toEqual([{ ...key, organization: 'Club A' }])
    expect(store.hasTrustAnchor).toBe(true)

    // New instance after a reload: no session, the cached trust list still verifies.
    setActivePinia(createPinia())
    expect(useSigningStore().trusted).toEqual([{ ...key, organization: 'Club A' }])
  })

  it('ignores cached entries of the wrong shape and forgets on explicit sign-out', async () => {
    localStorage.setItem('aerodash:signingKeys:v1', JSON.stringify([{ keyId: 1 }, 'x']))
    const store = useSigningStore()
    expect(store.trusted).toEqual([])
    store.trusted = [{ keyId: 'k', publicKey: 'p', signer: 's', organization: 'o' }]
    store.forget()
    expect(store.trusted).toEqual([])
    expect(localStorage.getItem('aerodash:signingKeys:v1')).toBeNull()
  })

  it('lets only admins and fleet admins sign, registers one non-extractable key and reuses it', async () => {
    const { send } = setup([ADMIN_ORG, MEMBER_ORG], {})
    await useWorkspaceStore().refresh()
    const store = useSigningStore()
    expect(store.canSign).toBe(true)
    const first = await store.ensureSigner()
    expect(first.privateKey.extractable).toBe(false)
    expect(send).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledWith('POST', '/workspaces/org-a/signing-keys', { publicKey: first.publicKey })
    expect((await store.ensureSigner()).publicKey).toBe(first.publicKey)
  })

  it('refuses to sign as a plain member', async () => {
    setup([MEMBER_ORG], {})
    await useWorkspaceStore().refresh()
    const store = useSigningStore()
    expect(store.canSign).toBe(false)
    await expect(store.ensureSigner()).rejects.toThrow(/admin or fleet admin/)
  })

  it('fails when the server refuses the key', async () => {
    const { send } = setup([ADMIN_ORG], {})
    send.mockResolvedValue(403)
    await useWorkspaceStore().refresh()
    await expect(useSigningStore().ensureSigner()).rejects.toThrow(/not accepted/)
  })
})
