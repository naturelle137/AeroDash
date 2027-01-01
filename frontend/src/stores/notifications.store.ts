/**
 * Shared notification interface — P3 App Shell.
 * Each emitting module owns one key and replaces it wholesale on every
 * recalculation; clearing it on reset, aircraft switch or invalidation removes
 * its entries. `session` and `appUpdate` carry INFO notices only, `fleet` carries aircraft-profile notices shown on the fleet page only; `sync` carries synchronisation conflicts (WARNING) and rejected records (ERROR) shown on the fleet and settings pages only; consumers that
 * summarise warnings, gate export or print select their modules explicitly and
 * never include them. Consumers read all current notifications without knowing the
 * emitting modules' own stores.
 */

import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { Notification } from '@/core/domain/notification.schema'

export const NOTIFICATION_MODULES = ['massBalance', 'fuelEnergy', 'performance', 'wind', 'windLegs', 'windInput', 'runwayInput', 'fleet', 'sync', 'session', 'appUpdate'] as const
export type NotificationModule = (typeof NOTIFICATION_MODULES)[number]

type Entries = Readonly<Record<NotificationModule, readonly Readonly<Notification>[]>>

const EMPTY: Entries = Object.freeze({ massBalance: [], fuelEnergy: [], performance: [], wind: [], windLegs: [], windInput: [], runwayInput: [], fleet: [], sync: [], session: [], appUpdate: [] })

/** Detached, deeply frozen copy so a consumer can neither mutate nor alias a module's entries. */
function freezeCopy(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value
  for (const child of Object.values(value)) freezeCopy(child)
  return Object.freeze(value)
}

export const useNotificationsStore = defineStore('notifications', () => {
  const byModule = ref<Entries>(EMPTY)

  function replace(module: NotificationModule, notifications: readonly Notification[]): void {
    byModule.value = { ...byModule.value, [module]: freezeCopy(JSON.parse(JSON.stringify(notifications))) as Notification[] }
  }
  function clear(module: NotificationModule): void {
    replace(module, [])
  }
  /** Current notifications of the named modules, in the order the modules are named. */
  function forModules(modules: readonly NotificationModule[]): readonly Readonly<Notification>[] {
    return modules.flatMap(module => byModule.value[module])
  }
  const all = computed(() => forModules(NOTIFICATION_MODULES))

  return { byModule, all, replace, clear, forModules }
})
