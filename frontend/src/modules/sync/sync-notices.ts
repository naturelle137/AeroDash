import type { Notification } from '@/core/domain/notification.schema'
import { useNotificationsStore } from '@/stores/notifications.store'
import type { SyncEvent } from './sync-engine'
import { keyed } from '@/shared/i18n/notification-text'
import type { MessageKey } from '@/shared/i18n/catalogue'
import type { LocalizedError } from '@/shared/i18n/localized'

const REJECTED = 'SYNC_RECORD_REJECTED'
const CONFLICT = 'SYNC_CONFLICT'

const KNOWN_REASONS = ['invalid_profile', 'invalid_merge', 'aircraft_in_use', 'invalid_change', 'server_error'] as const

function rejection(e: Extract<SyncEvent, { kind: 'rejected' }>) {
  const known = (KNOWN_REASONS as readonly string[]).includes(e.reason)
  const key = `notif.sync.rejected.${e.side === 'remote' ? 'remote' : e.side === 'merge' ? 'merge' : 'local'}.${known ? e.reason : 'other'}` as MessageKey
  return keyed(key, known ? { label: e.label } : { label: e.label, reason: e.reason })
}

function conflict(e: Extract<SyncEvent, { kind: 'conflict' }>) {
  if (e.rule === 'organization-wins') return keyed('notif.sync.conflict.organization', { label: e.label })
  if (e.rule === 'delete-vs-edit-keeps-edit') return keyed('notif.sync.conflict.deleteVsEdit', { label: e.label })
  return e.fields.length
    ? keyed('notif.sync.conflict.twoDevicesFields', { label: e.label, fields: e.fields.join(', ') })
    : keyed('notif.sync.conflict.twoDevices', { label: e.label })
}

function describe(e: SyncEvent): Notification {
  if (e.kind === 'rejected') return { id: `${REJECTED}:${e.id}`, severity: 'ERROR', ...rejection(e), persistent: true, dismissible: true }
  return { id: `${CONFLICT}:${e.id}`, severity: 'WARNING', ...conflict(e), persistent: false, dismissible: true }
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
export function publishOrgWriteFailure(id: string, label: string, failure: LocalizedError): void {
  const store = useNotificationsStore()
  const entry: Notification = { id: `${WRITE}:${id}`, severity: 'ERROR', ...keyed('notif.sync.writeFailed', { ...failure.params, label, reasonKey: failure.key }), persistent: true, dismissible: true }
  store.replace('sync', [...store.forModules(['sync']).filter((n) => n.id !== entry.id), entry])
}

export function clearOrgWriteFailure(id: string): void {
  const store = useNotificationsStore()
  store.replace('sync', store.forModules(['sync']).filter((n) => n.id !== `${WRITE}:${id}`))
}
