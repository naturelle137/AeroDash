import type { Notification } from '@/core/domain/notification.schema'
import { useNotificationsStore } from '@/stores/notifications.store'
import type { SyncEvent } from './sync-engine'

const REJECTED = 'SYNC_RECORD_REJECTED'
const CONFLICT = 'SYNC_CONFLICT'

const REASON: Record<string, string> = {
  invalid_profile: 'it does not pass the aircraft schema',
  invalid_merge: 'merging the two versions gives an invalid aircraft',
  aircraft_in_use: 'flight plans still use it',
  invalid_change: 'the change is not valid',
  server_error: 'the server could not store it',
}

function describe(e: SyncEvent): Notification {
  if (e.kind === 'rejected') {
    const reason = REASON[e.reason] ?? e.reason
    const where =
      e.side === 'remote'
        ? `Received aircraft ${e.label} was rejected and ignored; your copy is unchanged`
        : e.side === 'merge'
          ? `Aircraft ${e.label} was not merged; your copy is unchanged`
          : `Aircraft ${e.label} was refused by the server and stays on this device only`
    return { id: `${REJECTED}:${e.id}`, severity: 'ERROR', message: `${where}: ${reason}.`, persistent: true, dismissible: true }
  }
  const message =
    e.rule === 'organization-wins'
      ? `Aircraft ${e.label} was changed in the organization. The organization version replaced your local change.`
      : e.rule === 'delete-vs-edit-keeps-edit'
        ? `Aircraft ${e.label} was deleted on another device but edited here. Your edit was kept.`
        : `Aircraft ${e.label} was edited on two devices${e.fields.length ? ` (${e.fields.join(', ')})` : ''}. The server value was kept for conflicting fields.`
  return { id: `${CONFLICT}:${e.id}`, severity: 'WARNING', message, persistent: false, dismissible: true }
}

/**
 * Shows what needs the pilot's attention and nothing else: conflicts and rejections. A rejection
 * stays until the record is consistent again; a conflict stays until dismissed.
 */
export function publishSyncOutcome(events: readonly SyncEvent[], clearedIds: readonly string[]): void {
  const store = useNotificationsStore()
  const fresh = events.map(describe)
  const cleared = new Set(clearedIds.map((id) => `${REJECTED}:${id}`))
  const kept = store.forModules(['sync']).filter((n) => !cleared.has(n.id) && !fresh.some((f) => f.id === n.id))
  store.replace('sync', [...kept, ...fresh])
}

const WRITE = 'ORG_WRITE_FAILED'

/** An organization edit that did not go through; stays until dismissed or the record is saved again. */
export function publishOrgWriteFailure(id: string, label: string, reason: string): void {
  const store = useNotificationsStore()
  const entry: Notification = { id: `${WRITE}:${id}`, severity: 'ERROR', message: `Aircraft ${label} was not saved to the organization: ${reason}`, persistent: true, dismissible: true }
  store.replace('sync', [...store.forModules(['sync']).filter((n) => n.id !== entry.id), entry])
}

export function clearOrgWriteFailure(id: string): void {
  const store = useNotificationsStore()
  store.replace('sync', store.forModules(['sync']).filter((n) => n.id !== `${WRITE}:${id}`))
}
