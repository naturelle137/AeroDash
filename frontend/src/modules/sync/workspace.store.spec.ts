import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { syntheticProfile } from './workspace.fixtures'
import { useAuthStore } from './auth.store'
import { useWorkspaceStore, type WorkspaceSummary } from './workspace.store'

const ORG: WorkspaceSummary = { id: 'org-ws', kind: 'organization', name: 'Syn Flying Club', role: 'member' }
const PERSONAL: WorkspaceSummary = { id: 'p-ws', kind: 'personal', name: 'Personal workspace', role: 'owner' }
const A1 = '11111111-1111-4111-a111-111111111111'

function apiDouble(over: { aircraft?: () => unknown[] | Promise<unknown[]> } = {}) {
  return vi.fn<(path: string) => Promise<unknown>>(async (path) => {
    if (path === '/workspaces') return [PERSONAL, ORG]
    if (path === `/workspaces/${ORG.id}/aircraft`)
      return over.aircraft ? over.aircraft() : [syntheticProfile('D-EAAA', A1), { not: 'a profile' }]
    throw new Error(`unexpected ${path}`)
  })
}

function signedIn(api: ReturnType<typeof apiDouble>) {
  const auth = useAuthStore()
  auth.status = 'signed-in'
  auth.apiGet = api as unknown as typeof auth.apiGet
  return auth
}

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

describe('workspace store', () => {
  it('lists organizations after sign-in and loads the selected fleet, dropping invalid profiles', async () => {
    const api = apiDouble()
    signedIn(api)
    const store = useWorkspaceStore()
    await store.refresh()
    expect(store.organizations.map((w) => w.name)).toEqual(['Syn Flying Club'])
    store.select(ORG.id)
    await vi.waitFor(() => expect(store.source).toBe('live'))
    expect(store.orgProfiles.map((p) => p.registration)).toEqual(['D-EAAA'])
    expect(store.rejected).toBe(1)
    expect(store.orgActive).toBe(true)
    expect(store.canEditFleet).toBe(false)
  })

  it('serves the last copy offline, also after a reload without a session', async () => {
    signedIn(apiDouble())
    const first = useWorkspaceStore()
    await first.refresh()
    first.select(ORG.id)
    await vi.waitFor(() => expect(first.source).toBe('live'))

    // Same device later: new app instance, no tokens, no network.
    setActivePinia(createPinia())
    const reloaded = useWorkspaceStore()
    expect(reloaded.orgActive).toBe(true)
    expect(reloaded.source).toBe('cached')
    expect(reloaded.orgProfiles.map((p) => p.registration)).toEqual(['D-EAAA'])
  })

  it('keeps the cached fleet when the API fails', async () => {
    const api = apiDouble()
    signedIn(api)
    const store = useWorkspaceStore()
    await store.refresh()
    store.select(ORG.id)
    await vi.waitFor(() => expect(store.source).toBe('live'))
    api.mockRejectedValue(new Error('offline'))
    await store.refresh()
    expect(store.source).toBe('cached')
    expect(store.loadError).toBe('offline')
    expect(store.orgProfiles).toHaveLength(1)
  })

  it('does not trust a tampered cache entry', async () => {
    localStorage.setItem(
      'aerodash:orgFleet:v1',
      JSON.stringify({ [ORG.id]: { workspace: ORG, profiles: [{ registration: 'D-EBAD' }], savedAt: '2026-01-01T00:00:00Z' } }),
    )
    localStorage.setItem('aerodash:activeWorkspace', ORG.id)
    const store = useWorkspaceStore()
    expect(store.orgProfiles).toEqual([])
    expect(store.rejected).toBe(1)
  })

  it('removes the device copy on explicit sign-out', async () => {
    signedIn(apiDouble())
    const store = useWorkspaceStore()
    await store.refresh()
    store.select(ORG.id)
    await vi.waitFor(() => expect(store.source).toBe('live'))
    store.forgetOrganizationData()
    await nextTick()
    expect(localStorage.getItem('aerodash:orgFleet:v1')).toBeNull()
    expect(localStorage.getItem('aerodash:activeWorkspace')).toBeNull()
    expect(store.orgActive).toBe(false)
    expect(store.orgProfiles).toEqual([])
  })

  it('falls back to the personal workspace when the selected organization is gone', async () => {
    localStorage.setItem('aerodash:activeWorkspace', 'removed-org')
    signedIn(apiDouble())
    const store = useWorkspaceStore()
    await store.refresh()
    expect(store.activeId).toBeNull()
    expect(localStorage.getItem('aerodash:activeWorkspace')).toBeNull()
  })

  it('makes no network call while signed out', async () => {
    const api = apiDouble()
    const auth = useAuthStore()
    auth.apiGet = api as unknown as typeof auth.apiGet
    const store = useWorkspaceStore()
    await store.refresh()
    expect(api).not.toHaveBeenCalled()
  })

  describe('stale responses', () => {
    const ORG2: WorkspaceSummary = { id: 'org-2', kind: 'organization', name: 'Other Club', role: 'member' }
    const B1 = '22222222-2222-4222-a222-222222222222'
    function deferred<T>() {
      let resolve!: (v: T) => void
      const promise = new Promise<T>((r) => (resolve = r))
      return { promise, resolve }
    }

    it('drops a late answer of the previously selected organization', async () => {
      const slow = deferred<unknown[]>()
      const api = vi.fn<(path: string) => Promise<unknown>>(async (path) => {
        if (path === '/workspaces') return [PERSONAL, ORG, ORG2]
        if (path === `/workspaces/${ORG.id}/aircraft`) return slow.promise
        if (path === `/workspaces/${ORG2.id}/aircraft`) return [syntheticProfile('D-EBBB', B1)]
        throw new Error(`unexpected ${path}`)
      })
      signedIn(api as unknown as ReturnType<typeof apiDouble>)
      const store = useWorkspaceStore()
      await store.refresh()
      store.select(ORG.id)
      await vi.waitFor(() => expect(api).toHaveBeenCalledWith(`/workspaces/${ORG.id}/aircraft`))
      store.select(ORG2.id)
      await vi.waitFor(() => expect(store.orgProfiles.map((p) => p.registration)).toEqual(['D-EBBB']))
      slow.resolve([syntheticProfile('D-EAAA', A1)])
      await new Promise((r) => setTimeout(r, 0))
      expect(store.activeId).toBe(ORG2.id)
      expect(store.orgProfiles.map((p) => p.registration)).toEqual(['D-EBBB'])
      expect(store.loading).toBe(false)
      expect(JSON.parse(localStorage.getItem('aerodash:orgFleet:v1') ?? '{}')[ORG.id]).toBeUndefined()
    })

    it('drops a late answer after switching to the personal fleet', async () => {
      const slow = deferred<unknown[]>()
      signedIn(apiDouble({ aircraft: () => slow.promise }))
      const store = useWorkspaceStore()
      await store.refresh()
      store.select(ORG.id)
      store.select(null)
      slow.resolve([syntheticProfile('D-EAAA', A1)])
      await new Promise((r) => setTimeout(r, 0))
      expect(store.orgProfiles).toEqual([])
      expect(store.source).toBe('none')
    })

    it('does not restore the cache when sign-out happens during a request', async () => {
      const slow = deferred<unknown[]>()
      const auth = signedIn(apiDouble({ aircraft: () => slow.promise }))
      const store = useWorkspaceStore()
      await store.refresh()
      store.select(ORG.id)
      await vi.waitFor(() => expect(store.loading).toBe(true))
      auth.signOut()
      store.forgetOrganizationData()
      slow.resolve([syntheticProfile('D-EAAA', A1)])
      await new Promise((r) => setTimeout(r, 0))
      expect(localStorage.getItem('aerodash:orgFleet:v1')).toBeNull()
      expect(store.orgProfiles).toEqual([])
      expect(store.orgActive).toBe(false)
      expect(store.loading).toBe(false)
    })

    it('drops a late answer of an older refresh of the same workspace', async () => {
      const first = deferred<unknown[]>()
      let calls = 0
      localStorage.setItem('aerodash:activeWorkspace', ORG.id)
      signedIn(apiDouble({ aircraft: () => (++calls === 1 ? first.promise : [syntheticProfile('D-ENEW', A1)]) }))
      const store = useWorkspaceStore() // sign-in already started the first (slow) refresh
      await vi.waitFor(() => expect(calls).toBe(1))
      await store.refresh()
      expect(store.orgProfiles.map((p) => p.registration)).toEqual(['D-ENEW'])
      first.resolve([syntheticProfile('D-EOLD', A1)])
      await new Promise((r) => setTimeout(r, 0))
      expect(store.orgProfiles.map((p) => p.registration)).toEqual(['D-ENEW'])
    })
  })
})
