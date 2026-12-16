import { defineStore } from 'pinia'
import { ref } from 'vue'
import { createLogger } from '@/shared/utils/logger'
import type { SyncPrefs } from './sync-engine'

const logger = createLogger('SyncPrivacy')
const KEY = 'aerodash:sync:privacy:v1'

export interface WorkspacePrivacy extends SyncPrefs {
  /** Synchronisation of this workspace is switched on. Off by default. */
  enabled: boolean
}

const DEFAULTS: WorkspacePrivacy = { enabled: false, includePassengers: false, includeCosts: false, heldLocalIds: [] }

function read(): Record<string, WorkspacePrivacy> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
    const out: Record<string, WorkspacePrivacy> = {}
    for (const [id, v] of Object.entries(raw as Record<string, Partial<WorkspacePrivacy>>)) {
      out[id] = {
        enabled: v.enabled === true,
        includePassengers: v.includePassengers === true,
        includeCosts: v.includeCosts === true,
        heldLocalIds: Array.isArray(v.heldLocalIds) ? v.heldLocalIds.filter((x): x is string => typeof x === 'string') : [],
      }
    }
    return out
  } catch {
    return {}
  }
}

/**
 * Per-workspace privacy choices for synchronisation. Everything is off until the pilot switches it
 * on: sync itself, passenger names and operating costs. Records that existed on the device when
 * sync was switched on are held back until the pilot releases them with a separate action.
 */
export const useSyncPrivacyStore = defineStore('syncPrivacy', () => {
  const byWorkspace = ref<Record<string, WorkspacePrivacy>>(read())

  const prefsFor = (id: string): WorkspacePrivacy => byWorkspace.value[id] ?? DEFAULTS

  function save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(byWorkspace.value))
    } catch (err) {
      logger.warn('Sync preferences not written', { code: 'SYNC_PRIVACY_WRITE_FAILED', reason: String(err) })
    }
  }

  function update(id: string, change: Partial<WorkspacePrivacy>): void {
    byWorkspace.value = { ...byWorkspace.value, [id]: { ...prefsFor(id), ...change } }
    save()
  }

  /** Switching sync on uploads nothing that is already on the device. */
  function enable(id: string, existingLocalIds: readonly string[]): void {
    update(id, { enabled: true, heldLocalIds: [...existingLocalIds] })
  }
  function disable(id: string): void {
    update(id, { enabled: false })
  }
  function setIncludePassengers(id: string, value: boolean): void {
    update(id, { includePassengers: value })
  }
  function setIncludeCosts(id: string, value: boolean): void {
    update(id, { includeCosts: value })
  }
  /** The explicit action that lets existing local records be uploaded. */
  function releaseHeld(id: string): void {
    update(id, { heldLocalIds: [] })
  }
  /** Ids that no longer exist locally need no hold. */
  function pruneHeld(id: string, localIds: ReadonlySet<string>): void {
    const held = prefsFor(id).heldLocalIds
    const kept = held.filter((x) => localIds.has(x))
    if (kept.length !== held.length) update(id, { heldLocalIds: kept })
  }

  return { byWorkspace, prefsFor, enable, disable, setIncludePassengers, setIncludeCosts, releaseHeld, pruneHeld }
})
