import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { jsonEqual } from '@/core/adapters/sync-conflict'
import { fleetRepository } from '@/modules/aircraft/services/fleet.repository'
import { useFleetStore } from '@/modules/aircraft/stores/fleet.store'
import { createLogger } from '@/shared/utils/logger'
import { useAuthStore } from './auth.store'
import { emptySyncState, runSync, type LocalFleet, type SyncOutcome, type WorkspaceSyncState } from './sync-engine'
import { apiTransport } from './sync-transport'
import { publishSyncOutcome } from './sync-notices'
import { useSyncPrivacyStore } from './sync-privacy.store'

const logger = createLogger('Sync')
const STATE_KEY = 'aerodash:sync:state:v1'
/** Polling, not push: a pilot on a ramp tablet gets changes within a minute and the server stays simple. */
export const POLL_INTERVAL_MS = 60_000

export type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error'

type StateMap = Record<string, WorkspaceSyncState>

function readState(): StateMap {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(STATE_KEY) ?? '{}')
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as StateMap) : {}
  } catch {
    return {}
  }
}

/**
 * Synchronises the personal fleet with the personal workspace once the pilot has switched it on.
 * Local edits are found by comparing the fleet with the last agreed state, so edits made offline,
 * signed out or across restarts queue up without a separate journal.
 */
export const useSyncStore = defineStore('sync', () => {
  const auth = useAuthStore()
  const fleet = useFleetStore()
  const privacy = useSyncPrivacyStore()

  const states = ref<StateMap>(readState())
  const status = ref<SyncStatus>('idle')
  const lastSyncedAt = ref<string | null>(null)
  const lastUploaded = ref(0)
  let running: Promise<void> | null = null
  let timer: ReturnType<typeof setInterval> | undefined

  const personalId = computed(() => (auth.status === 'signed-in' ? (auth.account?.workspace.id ?? null) : null))
  const enabled = computed(() => personalId.value !== null && privacy.prefsFor(personalId.value).enabled)
  /** Counted from storage, not from the fleet store's list, which may not be loaded on this screen. */
  const heldCount = ref(0)
  async function refreshHeld(): Promise<void> {
    const id = personalId.value
    if (!id) {
      heldCount.value = 0
      return
    }
    const held = new Set(privacy.prefsFor(id).heldLocalIds)
    if (held.size === 0) {
      heldCount.value = 0
      return
    }
    try {
      const { profiles } = await fleetRepository.findAllWithDiagnostics()
      heldCount.value = profiles.filter((p) => held.has(p.id)).length
    } catch {
      heldCount.value = held.size
    }
  }

  function persist(): void {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(states.value))
    } catch (err) {
      // The next pass falls back to a merge against an older base; nothing is lost.
      logger.warn('Sync state not written', { code: 'SYNC_STATE_WRITE_FAILED', reason: String(err) })
    }
  }

  async function post<T>(path: string, body: unknown): Promise<T> {
    return auth.apiPost<T>(path, body)
  }

  /**
   * Works on a fresh read of the stored fleet, not on the store's list, which a view may be
   * reloading. A record the pilot edits while the pass is under way is left for the next pass.
   */
  async function pass(id: string): Promise<SyncOutcome> {
    const { profiles, diagnostics } = await fleetRepository.findAllWithDiagnostics()
    const snapshot = new Map(profiles.map((p) => [p.id, p]))
    const stillSame = async (recordId: string) => jsonEqual(await fleetRepository.findById(recordId) ?? null, snapshot.get(recordId) ?? null)
    const local: LocalFleet = {
      list: () => [...snapshot.values()],
      put: async (p) => {
        if (!(await stillSame(p.id))) return
        await fleet.applySyncedProfile(p)
        snapshot.set(p.id, p)
      },
      remove: async (recordId) => {
        if (!(await stillSame(recordId))) return
        await fleet.removeSyncedProfile(recordId)
        snapshot.delete(recordId)
      },
    }
    const out = await runSync({
      scope: 'personal',
      prefs: privacy.prefsFor(id),
      state: states.value[id] ?? emptySyncState(),
      local,
      transport: apiTransport(id, (p) => auth.apiGet(p), post),
      // Unreadable stored records are missing from the list, which is no proof they were deleted.
      allowDeletes: diagnostics.length === 0,
    })
    states.value = { ...states.value, [id]: out.state }
    persist()
    privacy.pruneHeld(id, new Set(snapshot.keys()))
    return out
  }

  /** One pass; concurrent calls share it. Never throws: offline is a normal state. */
  function syncNow(): Promise<void> {
    if (running) return running
    const id = personalId.value
    if (!id || !enabled.value) return Promise.resolve()
    status.value = 'syncing'
    running = (async () => {
      try {
        const out = await pass(id)
        publishSyncOutcome(out.events, out.clearedIds)
        lastSyncedAt.value = new Date().toISOString()
        lastUploaded.value = out.uploaded
        await refreshHeld()
        status.value = 'idle'
      } catch (err) {
        status.value = typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'error'
        logger.warn('Sync pass failed', { code: 'SYNC_FAILED', reason: err instanceof Error ? err.message : String(err) })
      } finally {
        running = null
      }
    })()
    return running
  }

  async function enable(): Promise<void> {
    const id = personalId.value
    if (!id) return
    const { profiles } = await fleetRepository.findAllWithDiagnostics()
    privacy.enable(id, profiles.map((p) => p.id))
    await refreshHeld()
    await syncNow()
  }
  function disable(): void {
    const id = personalId.value
    if (id) privacy.disable(id)
  }
  /** The explicit action that uploads the records that were already on the device. */
  function uploadExisting(): void {
    const id = personalId.value
    if (!id) return
    privacy.releaseHeld(id)
    heldCount.value = 0
    void syncNow()
  }
  function setIncludePassengers(value: boolean): void {
    const id = personalId.value
    if (!id) return
    privacy.setIncludePassengers(id, value)
    void syncNow()
  }
  function setIncludeCosts(value: boolean): void {
    const id = personalId.value
    if (!id) return
    privacy.setIncludeCosts(id, value)
    void syncNow()
  }

  const onOnline = (): void => void syncNow()
  function start(): void {
    stop()
    timer = setInterval(() => void syncNow(), POLL_INTERVAL_MS)
    window.addEventListener('online', onOnline)
  }
  function stop(): void {
    clearInterval(timer)
    timer = undefined
    window.removeEventListener('online', onOnline)
  }

  // Sync runs only while signed in and switched on; signing out or switching off stops the polling.
  watch(
    enabled,
    (on) => {
      if (on) {
        start()
        void syncNow()
      } else stop()
    },
    { immediate: true },
  )

  return { states, status, lastSyncedAt, lastUploaded, enabled, personalId, heldCount, syncNow, refreshHeld, enable, disable, uploadExisting, setIncludePassengers, setIncludeCosts, start, stop }
})
