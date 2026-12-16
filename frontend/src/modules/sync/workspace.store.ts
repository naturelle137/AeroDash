import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { AircraftProfileSchema, type AircraftProfile } from '@/core/adapters/aircraft.schema'
import { createLogger } from '@/shared/utils/logger'
import { useAuthStore } from './auth.store'
import { emptySyncState, runSync, type LocalFleet, type WorkspaceSyncState } from './sync-engine'
import { apiTransport } from './sync-transport'
import { publishSyncOutcome } from './sync-notices'

const logger = createLogger('Workspace')

export type WorkspaceRole = 'owner' | 'admin' | 'fleet_admin' | 'member'

export interface WorkspaceSummary {
  id: string
  kind: 'personal' | 'organization'
  name: string
  role: WorkspaceRole
}

export const ROLE_LABEL: Record<WorkspaceRole, string> = {
  owner: 'Owner',
  admin: 'Admin',
  fleet_admin: 'Fleet Admin',
  member: 'Member',
}

/** Only the organization fleet is cached for offline use; personal data stays in the local fleet. */
const CACHE_KEY = 'aerodash:orgFleet:v1'
const ACTIVE_KEY = 'aerodash:activeWorkspace'

interface CachedOrg {
  workspace: WorkspaceSummary
  profiles: unknown[]
  savedAt: string
  /** Versions and cursor of the last pass; absent in caches written before versioned sync. */
  sync?: WorkspaceSyncState
  /** Records the server sent that failed validation and are still unusable. */
  rejectedIds?: string[]
}
type Cache = Record<string, CachedOrg>

function readCache(): Cache {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}')
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Cache) : {}
  } catch {
    return {}
  }
}

function writeCache(cache: Cache): void {
  try {
    if (Object.keys(cache).length === 0) localStorage.removeItem(CACHE_KEY)
    else localStorage.setItem(CACHE_KEY, JSON.stringify(cache))
  } catch (err) {
    logger.warn('Organization fleet cache not written', { code: 'WORKSPACE_CACHE_WRITE_FAILED', reason: String(err) })
  }
}

/** Profiles that fail the shared schema are dropped, never shown or used for calculation. */
function parseProfiles(raw: unknown[]): { profiles: AircraftProfile[]; rejected: number } {
  const profiles: AircraftProfile[] = []
  for (const item of raw) {
    const parsed = AircraftProfileSchema.safeParse(item)
    if (parsed.success) profiles.push(parsed.data)
  }
  return { profiles, rejected: raw.length - profiles.length }
}

/**
 * Workspace selection and the read-only organization fleet. The server decides every permission;
 * the role here only drives what the UI offers. The last successful copy of an organization fleet
 * stays on the device so M&B keeps working offline; signing out removes it.
 */
export const useWorkspaceStore = defineStore('workspace', () => {
  const auth = useAuthStore()
  const cache = ref<Cache>(readCache())
  const live = ref<WorkspaceSummary[] | null>(null)
  const activeId = ref<string | null>(localStorage.getItem(ACTIVE_KEY))
  const orgProfiles = ref<AircraftProfile[]>([])
  const source = ref<'none' | 'live' | 'cached'>('none')
  const rejected = ref(0)
  const loadError = ref<string | null>(null)
  const loading = ref(false)
  /** Bumped on every refresh, selection, sign-out and session change; answers of older generations are dropped. */
  let generation = 0

  const organizations = computed<WorkspaceSummary[]>(() =>
    (live.value ?? Object.values(cache.value).map((c) => c.workspace)).filter((w) => w.kind === 'organization'),
  )
  const active = computed(() => organizations.value.find((w) => w.id === activeId.value) ?? null)
  /** True while an organization workspace is selected; null selects the local personal fleet. */
  const orgActive = computed(() => active.value !== null)
  const canEditFleet = computed(() => active.value?.role === 'admin' || active.value?.role === 'fleet_admin')

  function showCached(id: string | null): void {
    const entry = id ? cache.value[id] : undefined
    const parsed = parseProfiles(entry?.profiles ?? [])
    orgProfiles.value = parsed.profiles
    rejected.value = parsed.rejected + (entry?.rejectedIds?.length ?? 0)
    source.value = entry ? 'cached' : 'none'
  }

  async function refresh(): Promise<void> {
    const gen = ++generation
    if (auth.status !== 'signed-in') {
      loading.value = false
      return
    }
    loading.value = true
    loadError.value = null
    try {
      const list = await auth.apiGet<WorkspaceSummary[]>('/workspaces')
      if (gen !== generation) return
      live.value = list
      const ws = active.value
      if (!ws) {
        if (activeId.value) select(null)
        return
      }
      const prior = cache.value[ws.id]
      // A cache without versions starts from nothing, so the first versioned pass rebuilds it from the server.
      const mirror = new Map<string, AircraftProfile>(prior?.sync ? parseProfiles(prior.profiles).profiles.map((p) => [p.id, p]) : [])
      const local: LocalFleet = {
        list: () => [...mirror.values()],
        put: async (p) => void mirror.set(p.id, p),
        remove: async (id) => void mirror.delete(id),
      }
      const out = await runSync({
        scope: 'organization',
        prefs: { includePassengers: false, includeCosts: false, heldLocalIds: [] },
        state: prior?.sync ?? emptySyncState(),
        local,
        // Organization copies are read-only on the device, so the upload path is never taken.
        transport: apiTransport(ws.id, (p) => auth.apiGet(p), () => Promise.reject(new Error('read-only'))),
        allowDeletes: false,
        readOnly: true,
      })
      if (gen !== generation || ws.id !== activeId.value) return
      const bad = new Set(prior?.rejectedIds ?? [])
      for (const id of out.clearedIds) bad.delete(id)
      for (const e of out.events) if (e.kind === 'rejected') bad.add(e.id)
      publishSyncOutcome(out.events, out.clearedIds)
      const profiles = [...mirror.values()]
      orgProfiles.value = profiles
      rejected.value = bad.size
      source.value = 'live'
      cache.value = {
        ...cache.value,
        [ws.id]: { workspace: ws, profiles, savedAt: new Date().toISOString(), sync: out.state, rejectedIds: [...bad] },
      }
      writeCache(cache.value)
    } catch (err) {
      if (gen !== generation) return
      // Offline or API down: keep whatever the device already holds.
      loadError.value = err instanceof Error ? err.message : 'request failed'
      showCached(activeId.value)
    } finally {
      if (gen === generation) loading.value = false
    }
  }

  function select(id: string | null): void {
    activeId.value = id
    if (id) localStorage.setItem(ACTIVE_KEY, id)
    else localStorage.removeItem(ACTIVE_KEY)
    showCached(id)
    void refresh()
  }

  /** Removes the device copy of organization data (explicit sign-out). */
  function forgetOrganizationData(): void {
    generation++
    loading.value = false
    cache.value = {}
    writeCache(cache.value)
    localStorage.removeItem(ACTIVE_KEY)
    live.value = null
    activeId.value = null
    orgProfiles.value = []
    source.value = 'none'
  }

  showCached(active.value?.id ?? null)
  watch(
    () => auth.status,
    (status) => {
      if (status === 'signed-in') void refresh()
      else {
        generation++
        loading.value = false
      }
    },
    { immediate: true },
  )

  return {
    organizations,
    active,
    activeId,
    orgActive,
    canEditFleet,
    orgProfiles,
    source,
    rejected,
    loadError,
    loading,
    select,
    refresh,
    forgetOrganizationData,
  }
})
