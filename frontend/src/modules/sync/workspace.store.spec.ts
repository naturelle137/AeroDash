import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { syntheticProfile } from './workspace.fixtures'
import { useNotificationsStore } from '@/stores/notifications.store'
import { useAuthStore } from './auth.store'
import { useWorkspaceStore, type WorkspaceSummary } from './workspace.store'

const ORG: WorkspaceSummary = { id: 'org-ws', kind: 'organization', name: 'Syn Flying Club', role: 'member' }
const PERSONAL: WorkspaceSummary = { id: 'p-ws', kind: 'personal', name: 'Personal workspace', role: 'owner' }
const A1 = '11111111-1111-4111-a111-111111111111'

/** The server's change feed for a list of records; entries without an id get a placeholder one. */
const feed = (items: unknown[]) => ({
  cursor: items.length,
  hasMore: false,
  records: items.map((p, i) => ({ id: (p as { id?: string }).id ?? `bad-${i}`, version: 1, deleted: false, profile: p })),
})
const syncPath = (id: string) => expect.stringContaining(`/workspaces/${id}/sync?since=`) as unknown as string
const isSync = (path: string, id: string) => path.startsWith(`/workspaces/${id}/sync?since=`)

function apiDouble(over: { aircraft?: () => unknown[] | Promise<unknown[]> } = {}) {
  return vi.fn<(path: string) => Promise<unknown>>(async (path) => {
    if (path === '/workspaces') return [PERSONAL, ORG]
    if (isSync(path, ORG.id)) return feed(await (over.aircraft ? over.aircraft() : [syntheticProfile('D-EAAA', A1), { not: 'a profile' }]))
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

describe('organization fleet sync', () => {
  /** A server double that keeps the records and answers the change feed after a cursor. */
  function server() {
    const rows = new Map<string, { version: number; deleted: boolean; profile: unknown; seq: number }>()
    let seq = 0
    const set = (id: string, profile: unknown, deleted = false) =>
      rows.set(id, { version: (rows.get(id)?.version ?? 0) + 1, deleted, profile: deleted ? null : profile, seq: ++seq })
    const api = vi.fn<(path: string) => Promise<unknown>>(async (path) => {
      if (path === '/workspaces') return [PERSONAL, ORG]
      const since = Number(new URL(`http://x${path}`).searchParams.get('since'))
      const records = [...rows.entries()].filter(([, r]) => r.seq > since).map(([id, r]) => ({ id, ...r }))
      return { cursor: Math.max(since, ...records.map((r) => r.seq)), hasMore: false, records }
    })
    return { api, set }
  }

  it('applies a deletion marker and a new version on the next pass', async () => {
    const s = server()
    s.set(A1, syntheticProfile('D-EAAA', A1))
    signedIn(s.api)
    const store = useWorkspaceStore()
    await store.refresh()
    store.select(ORG.id)
    await vi.waitFor(() => expect(store.orgProfiles.map((p) => p.registration)).toEqual(['D-EAAA']))
    s.set(A1, { ...syntheticProfile('D-EAAA', A1), model: 'Rev B' })
    await store.refresh()
    expect(store.orgProfiles[0]!.model).toBe('Rev B')
    s.set(A1, null, true)
    await store.refresh()
    expect(store.orgProfiles).toEqual([])
    const saved = JSON.parse(localStorage.getItem('aerodash:orgFleet:v1') ?? '{}')[ORG.id]
    expect(saved.profiles).toEqual([])
  })

  it('keeps a rejected record flagged with an ERROR notice until a valid version arrives', async () => {
    const s = server()
    s.set(A1, { ...syntheticProfile('D-EAAA', A1), loadPoints: 'corrupt' })
    signedIn(s.api)
    const store = useWorkspaceStore()
    await store.refresh()
    store.select(ORG.id)
    await vi.waitFor(() => expect(store.rejected).toBe(1))
    const notices = useNotificationsStore().forModules(['sync'])
    expect(notices.map((n) => [n.id, n.severity])).toEqual([[`SYNC_RECORD_REJECTED:${A1}`, 'ERROR']])
    expect(store.orgProfiles).toEqual([])
    // Later passes no longer see the record in their page, but it stays flagged.
    await store.refresh()
    expect(store.rejected).toBe(1)
    s.set(A1, syntheticProfile('D-EAAA', A1))
    await store.refresh()
    expect(store.rejected).toBe(0)
    expect(useNotificationsStore().forModules(['sync'])).toEqual([])
    expect(store.orgProfiles.map((p) => p.registration)).toEqual(['D-EAAA'])
  })

  it('keeps the previous valid copy when a newer version is corrupted', async () => {
    const s = server()
    s.set(A1, syntheticProfile('D-EAAA', A1))
    signedIn(s.api)
    const store = useWorkspaceStore()
    await store.refresh()
    store.select(ORG.id)
    await vi.waitFor(() => expect(store.orgProfiles).toHaveLength(1))
    s.set(A1, { ...syntheticProfile('D-EAAA', A1), loadPoints: 'corrupt' })
    await store.refresh()
    expect(store.orgProfiles.map((p) => p.registration)).toEqual(['D-EAAA'])
    expect(store.rejected).toBe(1)
  })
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
        if (isSync(path, ORG.id)) return feed(await slow.promise)
        if (isSync(path, ORG2.id)) return feed([syntheticProfile('D-EBBB', B1)])
        throw new Error(`unexpected ${path}`)
      })
      signedIn(api as unknown as ReturnType<typeof apiDouble>)
      const store = useWorkspaceStore()
      await store.refresh()
      store.select(ORG.id)
      await vi.waitFor(() => expect(api).toHaveBeenCalledWith(syncPath(ORG.id)))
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
