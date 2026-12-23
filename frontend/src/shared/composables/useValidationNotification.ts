import { computed, onScopeDispose, ref, watch, type MaybeRefOrGetter, toValue } from 'vue'
import { useNotificationsStore, type NotificationModule } from '@/stores/notifications.store'
import { useActiveAircraftStore } from '@/modules/aircraft/stores/active-aircraft.store'
import type { InputValidationCode } from '@/core/logic/input-validation-code'
import type { Notification } from '@/core/domain/notification.schema'
import { keyed } from '@/shared/i18n/notification-text'

export interface RejectedField { field: string; code: InputValidationCode }

/**
 * Publishes one ERR-SYS-001 for the module while `rejected` is non-empty, naming each field and
 * code but never the entered value. It disappears when the entry is corrected or cleared, when
 * the module unmounts, and on an aircraft switch until the rejected set changes again.
 * `others` are the module's remaining notices, so that one owner publishes the whole module.
 */
export function useValidationNotification(module: NotificationModule, context: string, rejected: MaybeRefOrGetter<readonly RejectedField[]>, others: () => readonly Notification[] = () => []): void {
  const shared = useNotificationsStore()
  const active = useActiveAircraftStore()
  const key = computed(() => toValue(rejected).map(r => `${r.field}:${r.code}`).join('|'))
  const suppressed = ref<string | null>(null)
  watch(() => active.activeProfile?.registration, () => { suppressed.value = key.value }, { flush: 'sync' })
  watch(key, () => { if (key.value !== suppressed.value) suppressed.value = null }, { flush: 'sync' })
  watch([key, suppressed, others], () => {
    const list = toValue(rejected)
    if (!list.length || suppressed.value === key.value) return shared.replace(module, others())
    shared.replace(module, [...others(), {
      id: 'ERR-SYS-001',
      severity: 'ERROR',
      ...keyed('notif.validation.invalidInput', { list: list.map(r => `${r.field} (${r.code})`).join(', ') }),
      context,
      persistent: false,
      dismissible: true,
    }])
  }, { immediate: true, flush: 'sync' })
  onScopeDispose(() => shared.clear(module))
}
