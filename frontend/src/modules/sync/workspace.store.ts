import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { AircraftProfileSchema, type AircraftProfile } from '@/core/adapters/aircraft.schema'
import { createLogger } from '@/shared/utils/logger'
import { useAuthStore } from './auth.store'
import { v4 as uuidv4 } from 'uuid'
import { CURRENT_PROFILE_SCHEMA_VERSION } from '@/core/logic/profile-migrations'
import { useActiveAircraftStore } from '@/modules/aircraft/stores/active-aircraft.store'
import { validateIcaoRegistration } from '@/modules/aircraft/services/profile.validator'
import { emptySyncState, runSync, syncView, type LocalFleet, type PushChange, type PushResult, type WorkspaceSyncState } from './sync-engine'
import { apiTransport } from './sync-transport'
import { clearOrgWriteFailure, publishOrgWriteFailure, publishSyncOutcome } from './sync-notices'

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

/** Why an organization edit did not reach the server; the local copy is unchanged in every case. */
export type OrgWriteFailure = 'forbidden' | 'offline' | 'stale' | 'invalid' | 'in_use' | 'failed'

export class OrgWriteError extends Error {
  constructor(
    readonly failure: OrgWriteFailure,
    message: string,
  ) {
    super(message)
    this.name = 'OrgWriteError'
  }
}

const NO_PREFS = { includePassengers: false, includeCosts: false, heldLocalIds: [] as string[] }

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

  /**
   * Sends one change to the organization and, only after the server applied it, mirrors it into the
   * device copy. Any other answer (refusal, schema error, newer version, network failure) leaves the
   * device copy as it was and raises an ERROR notice. The client role check is a convenience; the
   * server decides.
   */
  async function writeOrg(id: string, label: string, make: (ws: WorkspaceSummary, known: AircraftProfile | undefined, version: number) => { change: PushChange; saved: AircraftProfile | null }): Promise<AircraftProfile | null> {
    const ws = active.value
    if (!ws || !canEditFleet.value) throw fail(id, label, new OrgWriteError('forbidden', 'Your role cannot change organization aircraft.'))
    const entry = cache.value[ws.id]
    const known = entry ? parseProfiles(entry.profiles).profiles.find((p) => p.id === id) : undefined
    const version = entry?.sync?.records[id]?.version ?? 0
    let change: PushChange
    let saved: AircraftProfile | null
    try {
      ;({ change, saved } = make(ws, known, version))
    } catch (err) {
      throw fail(id, label, new OrgWriteError('invalid', err instanceof Error ? err.message : 'The aircraft is not valid.'))
    }
    let result: PushResult | undefined
    try {
      const res = await auth.apiPost<{ results: PushResult[] }>(`/workspaces/${ws.id}/sync`, { changes: [change] })
      result = res.results?.find((r) => r.id === id)
    } catch (err) {
      const code = err instanceof Error ? /request failed: (\d+)/.exec(err.message)?.[1] : undefined
      throw fail(
        id,
        label,
        code === '403' || code === '404'
          ? new OrgWriteError('forbidden', 'The server refused the change: your role cannot change organization aircraft.')
          : new OrgWriteError('offline', 'The change could not be sent. Check the connection; nothing was changed.'),
      )
    }
    if (!result) throw fail(id, label, new OrgWriteError('failed', 'The server gave no answer for this change; nothing was changed.'))
    if (result.status === 'conflict') {
      void refresh()
      throw fail(id, label, new OrgWriteError('stale', 'Someone changed this aircraft in the organization first. Your change was not applied; the current version is loaded.'))
    }
    if (result.status === 'rejected') {
      const inUse = result.reason === 'aircraft_in_use'
      throw fail(
        id,
        label,
        new OrgWriteError(
          inUse ? 'in_use' : result.reason === 'invalid_profile' ? 'invalid' : 'failed',
          inUse ? 'Flight plans still use this aircraft, so it cannot be deleted.' : `The server rejected the change (${result.reason}); nothing was changed.`,
        ),
      )
    }

    const profiles = (entry ? parseProfiles(entry.profiles).profiles : []).filter((p) => p.id !== id)
    if (saved) profiles.push(saved)
    const records = { ...(entry?.sync ?? emptySyncState()).records, [id]: { version: result.version, profile: saved ? syncView(saved, 'organization', NO_PREFS) : null } }
    cache.value = {
      ...cache.value,
      [ws.id]: { workspace: ws, profiles, savedAt: new Date().toISOString(), sync: { ...(entry?.sync ?? emptySyncState()), records }, ...(entry?.rejectedIds ? { rejectedIds: entry.rejectedIds } : {}) },
    }
    writeCache(cache.value)
    if (activeId.value === ws.id) orgProfiles.value = profiles
    const activeStore = useActiveAircraftStore()
    if (activeStore.activeProfile?.id === id) {
      if (saved) activeStore.setActiveProfile(saved)
      else activeStore.clearActive()
    }
    clearOrgWriteFailure(id)
    return saved
  }

  function fail(id: string, label: string, err: OrgWriteError): OrgWriteError {
    publishOrgWriteFailure(id, label, err.message)
    return err
  }

  /** The record as the organization stores it: no owner of its own, no passenger names, no costs. */
  function orgShape(profile: AircraftProfile, wsId: string): AircraftProfile {
    const { costPerHour: _c, fuelCostIncluded: _f, ...rest } = profile
    return AircraftProfileSchema.parse({ ...rest, passengerProfiles: [], ownerId: wsId })
  }

  async function createOrgAircraft(data: Omit<AircraftProfile, 'id' | 'status' | 'schemaVersion' | 'ownerId'>): Promise<AircraftProfile> {
    const id = uuidv4()
    const saved = await writeOrg(id, data.registration, (ws) => {
      if (!validateIcaoRegistration(data.registration)) throw new Error(`Invalid ICAO registration: "${data.registration}".`)
      const profile = orgShape({ ...data, id, status: 'draft', schemaVersion: CURRENT_PROFILE_SCHEMA_VERSION, ownerId: ws.id } as AircraftProfile, ws.id)
      return { change: { id, baseVersion: 0, profile: syncView(profile, 'organization', NO_PREFS) }, saved: profile }
    })
    return saved as AircraftProfile
  }

  /** Same rules as a personal edit: saving a Verified aircraft makes it a Draft again. */
  async function updateOrgAircraft(id: string, changes: Partial<AircraftProfile>): Promise<AircraftProfile> {
    const saved = await writeOrg(id, changes.registration ?? orgProfiles.value.find((p) => p.id === id)?.registration ?? id, (ws, known, version) => {
      if (!known || version === 0) throw new Error('This aircraft is not on the device; reload the organization fleet.')
      if (changes.registration && !validateIcaoRegistration(changes.registration)) throw new Error(`Invalid ICAO registration: "${changes.registration}".`)
      const profile = orgShape({ ...known, ...changes, id, status: 'draft', verification: undefined, ownerId: ws.id } as AircraftProfile, ws.id)
      return { change: { id, baseVersion: version, profile: syncView(profile, 'organization', NO_PREFS) }, saved: profile }
    })
    return saved as AircraftProfile
  }

  async function deleteOrgAircraft(id: string): Promise<void> {
    await writeOrg(id, orgProfiles.value.find((p) => p.id === id)?.registration ?? id, (_ws, known, version) => {
      if (!known || version === 0) throw new Error('This aircraft is not on the device; reload the organization fleet.')
      return { change: { id, baseVersion: version, deleted: true }, saved: null }
    })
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
    createOrgAircraft,
    updateOrgAircraft,
    deleteOrgAircraft,
    forgetOrganizationData,
  }
})
