/**
 * PWA Update Store — P3 App Shell.
 * Detects Service Worker updates and exposes update state to the UI.
 * Ensures INFO-SYS-001 notification is emitted when an update is available.
 *
 * ## Silent-update exception (REQ-SYS-005 / H-019)
 * REQ-SYS-005 forbids silently swapping calculation logic while a session is
 * active, because in-flight M&B / Performance calculations could be invalidated
 * by the update. That hazard does NOT exist on a cold start (fresh tab with no
 * prior calculation state). Cold-start silent updates are therefore handled by
 * `applyColdStartUpdate()` and are explicitly exempt from the banner path.
 * See ADR-007 §Cold-start silent update exception.
 */

import { defineStore } from 'pinia'
import { ref } from 'vue'
import { useNotificationsStore } from '@/stores/notifications.store'
import { keyed } from '@/shared/i18n/notification-text'

export const usePwaUpdateStore = defineStore('pwaUpdate', () => {
  const needsUpdate = ref(false)
  const offlineReady = ref(false)
  /**
   * When sessionStorage is unreachable at bootstrap (Safari private mode,
   * sandboxed iframe, storage disabled), the in-tab session classifier
   * fails-safe to the in-session banner path for every subsequent SW update
   * notice. That degradation has no pilot-visible explanation; this flag drives
   * a one-time advisory in `App.vue` so the pilot knows the silent cold-start
   * path is unavailable until storage is restored. Raised exactly once per tab
   * lifetime and dismissible via `dismissSessionStorageAdvisory()`; the
   * dismissal latch below (`sessionStorageAdvisoryDismissed`) enforces the
   * one-time-per-tab invariant so a re-raise after dismissal cannot re-surface
   * the banner.
   */
  const sessionStorageAdvisory = ref(false)
  const sessionStorageAdvisoryDismissed = ref(false)
  let _updateSW: ((reloadPage?: boolean) => Promise<void>) | null = null

  function onOfflineReady(): void {
    offlineReady.value = true
  }

  /**
   * Called by the Service Worker registration when a new version is available
   * AND a prior session was already active in this browser tab lineage
   * (in-session update path). Sets `needsUpdate = true`, which causes `App.vue`
   * to render the PWA update banner (REQ-SYS-005, INFO-SYS-001).
   *
   * ## INFO-SYS-001 — Notification Strategy
   * The notice is published as INFO to the shared notification interface
   * (module `appUpdate`, REQ-SYS-007); `App.vue` still renders the banner at
   * app-shell level from `needsUpdate`. It cannot be dismissed: an outdated build keeps running until the pilot reloads, so the prompt stays visible until the update is applied.
   */
  function onNeedsRefresh(): void {
    needsUpdate.value = true
    useNotificationsStore().replace('appUpdate', [
      {
        id: 'INFO-SYS-001',
        severity: 'INFO',
        ...keyed('notif.pwa.available'),
        persistent: true,
        dismissible: false,
        action: { label: 'Reload to update', labelKey: 'notif.pwa.reload', event: 'pwa-update-apply' },
      },
    ])
  }

  function setUpdateSW(fn: (reloadPage?: boolean) => Promise<void>): void {
    _updateSW = fn
  }

  async function applyUpdate(): Promise<void> {
    useNotificationsStore().clear('appUpdate')
    if (_updateSW) {
      await _updateSW(true)
    } else {
      window.location.reload()
    }
  }

  /**
   * Called on cold-start when the Service Worker reports a new version AND no
   * prior session was active in the current browser tab lineage. Applies the
   * update silently without user consent, because no in-flight calculation can
   * be invalidated by the swap (REQ-SYS-005 / H-019 mitigation only applies to
   * the in-session case). See ADR-007 §Cold-start silent update exception.
   */
  async function applyColdStartUpdate(): Promise<void> {
    if (_updateSW) {
      await _updateSW(true)
    } else {
      window.location.reload()
    }
  }

  /**
   * Idempotent — repeated calls leave the advisory raised exactly once. Once
   * the pilot has dismissed the advisory this call is a no-op for the rest of
   * the tab lifetime; the `App.vue` comment "Dismissible; not auto-recovered"
   * is now enforced by the store rather than relying on `main.ts` call-site
   * discipline. The caller in `main.ts` invokes this after a sessionStorage
   * exception so `App.vue` can render the one-time pilot-facing banner.
   */
  function raiseSessionStorageAdvisory(): void {
    if (sessionStorageAdvisoryDismissed.value) return
    sessionStorageAdvisory.value = true
  }

  function dismissSessionStorageAdvisory(): void {
    sessionStorageAdvisory.value = false
    sessionStorageAdvisoryDismissed.value = true
  }

  return {
    needsUpdate,
    offlineReady,
    sessionStorageAdvisory,
    sessionStorageAdvisoryDismissed,
    onOfflineReady,
    onNeedsRefresh,
    setUpdateSW,
    applyUpdate,
    applyColdStartUpdate,
    raiseSessionStorageAdvisory,
    dismissSessionStorageAdvisory,
  }
})
