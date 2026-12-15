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
})
