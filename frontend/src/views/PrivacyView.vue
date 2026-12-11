<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { exportPersonalData } from '@/stores/personal-data-export'
import { RouterLink } from 'vue-router'
import {
  exportAllProfiles,
  serializeBulkExport,
  wipeAllLocalData,
  type WipeReport,
} from '@/modules/aircraft/services/data-rights.service'
import { useFleetStore } from '@/modules/aircraft/stores/fleet.store'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import { useSessionPersistenceStore } from '@/stores/session-persistence.store'
import { useFlightPrepDraftStore } from '@/stores/flightprep-draft.store'
import { useModalFocus } from '@/shared/composables/useModalFocus'
import { MIN_PASSCODE_LENGTH, useAppLockStore } from '@/stores/app-lock.store'
import { PRIVACY_PURPOSES, usePrivacyStore, type PrivacyPurpose } from '@/stores/privacy.store'

type Dialog = 'none' | 'wipe'

const fleetStore = useFleetStore()
const sessionStore = useSessionPersistenceStore()
const draftStore = useFlightPrepDraftStore()
const manualRunwayStore = useManualRunwayStore()

const lockStore = useAppLockStore()
const privacyStore = usePrivacyStore()
const PURPOSE_LABELS: Record<PrivacyPurpose, string> = {
  cloudSync: 'Cloud sync',
  analytics: 'Usage analytics',
}
const withdrawFailed = ref(false)

function onWithdraw(purpose: PrivacyPurpose): void {
  withdrawFailed.value = !privacyStore.setOptIn(purpose, false)
}
const lockPasscode = ref('')
const lockConfirm = ref('')
const lockMessage = ref<{ kind: 'ok' | 'error'; text: string } | null>(null)

async function onEnableLock(): Promise<void> {
  lockMessage.value = null
  if (lockPasscode.value !== lockConfirm.value) {
    lockMessage.value = { kind: 'error', text: 'The two passcodes do not match.' }
    return
  }
  busy.value = true
  try {
    const result = await lockStore.enable(lockPasscode.value)
    lockMessage.value =
      result === 'ok'
        ? { kind: 'ok', text: 'App lock enabled. Other open tabs are not locked until you lock them.' }
        : {
            kind: 'error',
            text:
              result === 'invalid-length'
                ? `Use a passcode of at least ${MIN_PASSCODE_LENGTH} characters.`
                : result === 'unsupported'
                  ? 'This browser cannot create the passcode check, so no lock was set.'
                  : 'The browser refused to save the lock; no lock was set.',
          }
    if (result === 'ok') {
      lockPasscode.value = ''
      lockConfirm.value = ''
    }
  } finally {
    busy.value = false
  }
}

async function onDisableLock(): Promise<void> {
  lockMessage.value = null
  busy.value = true
  try {
    const result = await lockStore.disable(lockPasscode.value)
    if (result === 'ok') {
      lockMessage.value = { kind: 'ok', text: 'App lock removed.' }
      lockPasscode.value = ''
    } else {
      lockMessage.value = {
        kind: 'error',
        text: result === 'wrong' ? 'Wrong passcode.' : 'The lock could not be removed in this browser.',
      }
    }
  } finally {
    busy.value = false
  }
}

const dialog = ref<Dialog>('none')
const busy = ref(false)
const lastError = ref<string | null>(null)
const lastWipe = ref<WipeReport | null>(null)
const lastExportAt = ref<string | null>(null)
const lastExportOmitted = ref(0)
const exportDetails = ref<string[]>([])

const profileCount = computed(() => fleetStore.profiles.length)
// A failed fleet load leaves `profiles` empty, which would otherwise read as
// "0 profiles" — dangerously misleading on the screen that controls erasure
// and export. Surface the failure so the pilot does not mistake a storage
// error for "no data to protect".
const fleetLoadFailed = computed(() => fleetStore.fleetLoadState === 'ERROR')
// Rows this build cannot read (future schemaVersion / corrupt). They are
// excluded from a bulk export but still destroyed by a wipe, so they must be
// surfaced independently of whether the pilot has exported (DES-ARCH-011 §4.1).
const unreadableCount = computed(() => fleetStore.unreadableProfileCount)

const wipeNotice = computed(() => {
  const r = lastWipe.value
  if (r === null) return ''
  if (r.profilesDeleted === null) {
    return `Local data cleared at ${r.clearedAt} (profiles removed: count unavailable).`
  }
  const n = r.profilesDeleted
  return `Local data cleared at ${r.clearedAt} — ${n} aircraft profile${n === 1 ? '' : 's'} removed.`
})

const wipeConfirmText = ref('')
const wipeDialogEl = ref<HTMLElement | null>(null)
const wipeCancelBtn = ref<HTMLButtonElement | null>(null)
// Focus starts on Cancel; Escape cancels (never deletes).
useModalFocus(wipeDialogEl, { initialFocus: () => wipeCancelBtn.value, onEscape: () => { if (!busy.value) onCancelWipe() } })
const WIPE_CONFIRM_PHRASE = 'DELETE ALL DATA'
const wipeConfirmReady = computed(() => wipeConfirmText.value.trim() === WIPE_CONFIRM_PHRASE)

onMounted(() => {
  void fleetStore.loadAll()
})

function clearError(): void {
  lastError.value = null
}

async function refreshFleet(): Promise<void> {
  await fleetStore.loadAll()
}

// ─── Bulk export ─────────────────────────────────────────────────────────
async function onExportAll(): Promise<void> {
  clearError()
  lastWipe.value = null
  lastExportAt.value = null
  lastExportOmitted.value = 0
  busy.value = true
  try {
    const copy = await exportPersonalData()
    const json = JSON.stringify(copy, null, 2)
    const downloaded = triggerJsonDownload(json, copy.exportedAt)
    if (!downloaded) return
    lastExportAt.value = copy.exportedAt
    exportDetails.value = copy.omissions
    lastExportOmitted.value = copy.omissions.length
  } catch (err) {
    lastError.value = err instanceof Error ? err.message : 'Export failed: unknown error'
  } finally {
    busy.value = false
  }
}

async function onFleetBackup(): Promise<void> {
  clearError()
  busy.value = true
  try {
    const { envelope, omitted } = await exportAllProfiles()
    triggerJsonDownload(serializeBulkExport(envelope), envelope.exportedAt, 'fleet')
    lastExportAt.value = envelope.exportedAt
    exportDetails.value = omitted.map(() => 'Unreadable aircraft profile')
    lastExportOmitted.value = omitted.length
  } catch (err) {
    lastError.value = err instanceof Error ? err.message : 'Export failed'
  } finally {
    busy.value = false
  }
}

/** Returns `true` once the download has been kicked off, `false` outside a DOM. */
function triggerJsonDownload(json: string, exportedAt: string, kind = 'personal-data'): boolean {
  if (typeof document === 'undefined') return false
  const safeStamp = exportedAt.replace(/[:.]/g, '-')
  const blob = new Blob([json], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `aerodash-${kind}-${safeStamp}.json`
  document.body.appendChild(a)
  a.click()
  a.remove()
  // Defer revocation: some browsers drop the download if the object URL is
  // revoked synchronously in the same tick as click().
  setTimeout(() => URL.revokeObjectURL(url), 0)
  return true
}

// ─── Delete-All-Data (REQ-SYS-014) ────────────────────────────────────────
function onRequestWipe(): void {
  clearError()
  wipeConfirmText.value = ''
  dialog.value = 'wipe'
}

async function onConfirmWipe(): Promise<void> {
  clearError()
  if (!wipeConfirmReady.value) return
  lastWipe.value = null
  lastExportAt.value = null
  lastExportOmitted.value = 0
  busy.value = true
  try {
    // Cancel any pending debounced session autosave first, so a timer scheduled
    // just before this wipe cannot re-write the `aerodash:session:payload` key
    // after the fact (REQ-SYS-014 — erasure must be irrecoverable). The key
    // itself is left for wipeAllLocalData()'s sweep to remove and count.
    sessionStore.cancelPendingSave()
    draftStore.cancelPendingSave()
    const report = await wipeAllLocalData()
    dialog.value = 'none'
    wipeConfirmText.value = ''
    await refreshFleet()
    if (report.complete) {
      lastWipe.value = report
    } else {
      // REQ-SYS-014: report the failure; never signal a complete erasure while
      // any data remains. Show the CRITICAL banner, not the success notice.
      lastWipe.value = null
      lastError.value = formatIncompleteWipe(report)
    }
  } catch (err) {
    lastError.value = err instanceof Error ? err.message : 'Delete-All-Data failed: unknown error'
  } finally {
    // The live Pinia runway (saved record, draft, `loaded`) outlives the wipe in
    // this tab; re-read it from storage so Performance never shows an erased
    // runway as saved/current. Re-reading (not blanking) keeps a partial
    // failure accurate: a record whose key could not be removed is still shown.
    manualRunwayStore.load()
    lockStore.reload()
    privacyStore.reload()
    busy.value = false
  }
}

function formatIncompleteWipe(report: WipeReport): string {
  const n = report.failures.length
  return (
    `Erasure incomplete — ${n} item${n === 1 ? '' : 's'} could not be deleted and ` +
    `may remain on this device. Retry the deletion, then use your browser's ` +
    `“Clear site data” for this site if it still fails.`
  )
}

function onCancelWipe(): void {
  dialog.value = 'none'
  wipeConfirmText.value = ''
}
</script>

<template>
  <section class="privacy-view" aria-labelledby="privacy-heading">
    <header class="privacy-view__header">
      <h1 id="privacy-heading">Privacy &amp; Local Data</h1>
      <p class="privacy-view__intro">
        AeroDash stores your aircraft fleet and saved session entirely on this device.
        Use the actions below to exercise your data-subject rights — export or full
        deletion — without leaving the app.
      </p>
    </header>

    <p
      v-if="lastError"
      class="privacy-view__error"
      role="alert"
      data-testid="privacy-error"
    >
      {{ lastError }}
    </p>

    <p
      v-if="fleetLoadFailed"
      class="privacy-view__error"
      role="alert"
      data-testid="privacy-fleet-load-error"
    >
      Your saved fleet could not be read from this device's storage, so the
      profile count below is unavailable — it does not mean your data is gone.
      Reload AeroDash and try again before exporting or deleting.
    </p>

    <p
      v-if="unreadableCount > 0"
      class="privacy-view__notice privacy-view__notice--warn"
      role="alert"
      data-testid="privacy-unreadable-warning"
    >
      Warning: {{ unreadableCount }} profile{{ unreadableCount === 1 ? '' : 's' }} saved on this
      device cannot be read by this version of AeroDash and will NOT be included in an export.
      Update AeroDash to recover {{ unreadableCount === 1 ? 'it' : 'them' }} before deleting all
      data — a wipe erases {{ unreadableCount === 1 ? 'it' : 'them' }} permanently.
    </p>

    <p
      v-if="lastWipe"
      class="privacy-view__notice privacy-view__notice--ok"
      role="status"
      aria-live="polite"
      data-testid="privacy-wipe-notice"
    >
      {{ wipeNotice }}
    </p>

    <p
      v-if="lastExportAt"
      class="privacy-view__notice privacy-view__notice--ok"
      role="status"
      aria-live="polite"
      data-testid="privacy-export-notice"
    >
      Bulk JSON export generated at {{ lastExportAt }}.
    </p>

    <p
      v-if="lastExportAt && lastExportOmitted > 0"
      class="privacy-view__notice privacy-view__notice--warn"
      role="alert"
      data-testid="privacy-export-omitted"
    >
      The copy is incomplete: {{ exportDetails.join('; ') }}. Recover the unavailable data before deleting it.
    </p>

    <!-- ─── Export-all card ─────────────────────────────────────────── -->
    <section class="card" aria-labelledby="export-heading">
      <h2 id="export-heading">Bulk JSON Export (Art. 15 / Art. 20)</h2>
      <p>
        Download a local copy of aircraft profiles and saved flight preparations. The nested fleet envelope can be restored separately. Credentials and caches are excluded.
      </p>
      <p class="card__meta" data-testid="profile-count">
        Profiles available: {{ fleetLoadFailed ? 'unavailable' : profileCount }}
      </p>
      <button
        type="button"
        class="btn btn-primary"
        data-testid="export-all-btn"
        :disabled="busy || fleetLoadFailed"
        @click="onExportAll"
      >
        Download personal data as JSON
      </button>
      <button type="button" class="btn" data-testid="fleet-backup-btn" :disabled="busy || fleetLoadFailed" @click="onFleetBackup">
        Download fleet backup for restore
      </button>
    </section>

    <!-- ─── Optional app lock ───────────────────────────────────────── -->
    <section class="card" aria-labelledby="lock-heading">
      <h2 id="lock-heading">App Lock (optional)</h2>
      <p>
        Hides AeroDash behind a passcode on this device, also offline. It is
        <strong>not encryption</strong>: profiles stay readable in browser storage and in
        exports, and anyone with browser developer tools or copied browser files can read
        them. Use your device's own lock and disk encryption for real protection.
      </p>
      <ul class="privacy-view__limits">
        <li>Every new tab or reload asks for the passcode; “Lock AeroDash” locks all open tabs.</li>
        <li>Export and restore need an unlocked app. Export before locking if you may need a copy.</li>
        <li>
          A forgotten passcode cannot be recovered: there is no account or backup copy. The only
          way back is deleting all local data from the lock screen.
        </li>
      </ul>
      <p v-if="lockMessage" :class="['privacy-view__notice', lockMessage.kind === 'ok' ? 'privacy-view__notice--ok' : 'privacy-view__notice--warn']" role="status" data-testid="app-lock-message">
        {{ lockMessage.text }}
      </p>
      <form class="privacy-view__lock-form" @submit.prevent="lockStore.enabled ? onDisableLock() : onEnableLock()">
        <label>
          <span>{{ lockStore.enabled ? 'Current passcode' : 'New passcode' }}</span>
          <input v-model="lockPasscode" type="password" autocomplete="off" data-testid="lock-passcode" />
        </label>
        <label v-if="!lockStore.enabled">
          <span>Repeat passcode</span>
          <input v-model="lockConfirm" type="password" autocomplete="off" data-testid="lock-passcode-confirm" />
        </label>
        <button type="submit" class="btn btn-primary" :disabled="busy || lockPasscode === ''" data-testid="lock-submit">
          {{ lockStore.enabled ? 'Remove app lock' : 'Enable app lock' }}
        </button>
        <button v-if="lockStore.enabled" type="button" class="btn" data-testid="lock-now-btn" @click="lockStore.lock()">
          Lock now
        </button>
      </form>
    </section>

    <!-- ─── Optional processing (opt-in, REQ-SYS-062) ───────────────── -->
    <section class="card" aria-labelledby="optin-heading">
      <h2 id="optin-heading">Optional Data Processing</h2>
      <p>
        This version of AeroDash has no cloud sync and no usage analytics, so there is nothing to
        turn on yet. Each stays off unless you opt in.
      </p>
      <ul class="privacy-view__purposes">
        <li v-for="purpose in PRIVACY_PURPOSES" :key="purpose" :data-testid="`optin-${purpose}`">
          <span>{{ PURPOSE_LABELS[purpose] }}: <strong>{{ privacyStore.optIn[purpose] ? 'On' : 'Off' }}</strong></span>
          <button v-if="privacyStore.optIn[purpose]" type="button" class="btn" @click="onWithdraw(purpose)">
            Withdraw {{ PURPOSE_LABELS[purpose].toLowerCase() }} consent
          </button>
        </li>
      </ul>
      <p v-if="withdrawFailed" class="privacy-view__notice privacy-view__notice--warn" role="alert">
        The browser refused to save the withdrawal. Retry, or use your browser's “Clear site data”.
      </p>
    </section>

    <!-- ─── Delete-All-Data card ────────────────────────────────────── -->
    <section class="card card--danger" aria-labelledby="wipe-heading">
      <h2 id="wipe-heading">Delete All Local Data (Art. 17)</h2>
      <p>
        Permanently clear every aircraft profile, the saved Mass &amp; Balance
        session payload, and all AeroDash storage keys (IndexedDB, localStorage,
        sessionStorage). This action cannot be undone — export first if you may
        still need the data.
      </p>
      <button
        type="button"
        class="btn btn-danger"
        data-testid="wipe-request-btn"
        :disabled="busy"
        @click="onRequestWipe"
      >
        Delete all local data…
      </button>
    </section>

    <!-- ─── Contribution link (REQ-SYS-017) ────────────────────────── -->
    <p class="privacy-view__contribute" data-testid="privacy-contribute-link">
      <RouterLink to="/contribute">
        Report a problem or suggest an improvement →
      </RouterLink>
    </p>

    <!-- ─── Confirmation dialog: wipe ───────────────────────────────── -->
    <div
      v-if="dialog === 'wipe'"
      ref="wipeDialogEl"
      class="dialog-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wipe-dialog-heading"
      data-testid="wipe-dialog"
    >
      <div class="dialog">
        <h2 id="wipe-dialog-heading">Confirm: delete all local data</h2>
        <p>
          You are about to delete every aircraft profile and clear all AeroDash
          storage on this device. This action cannot be undone.
        </p>
        <p
          v-if="fleetLoadFailed"
          class="dialog__warn"
          role="alert"
          data-testid="wipe-load-error-warning"
        >
          Your saved fleet could not be read from this device's storage, so it could not be
          exported and its contents are unknown here. Deleting now still erases whatever
          remains — permanently and with no backup. Reload AeroDash and export first if you
          may still need the data.
        </p>
        <p
          v-if="unreadableCount > 0"
          class="dialog__warn"
          role="alert"
          data-testid="wipe-unreadable-warning"
        >
          {{ unreadableCount }} profile{{ unreadableCount === 1 ? '' : 's' }} on this device
          cannot be read by this version and {{ unreadableCount === 1 ? 'is' : 'are' }} not
          included in any export. Deleting now destroys
          {{ unreadableCount === 1 ? 'it' : 'them' }} permanently — update AeroDash first to
          recover {{ unreadableCount === 1 ? 'it' : 'them' }}.
        </p>
        <p>
          To confirm, type
          <code>{{ WIPE_CONFIRM_PHRASE }}</code> exactly into the field below.
        </p>
        <label class="dialog__field">
          <span>Confirmation phrase</span>
          <input
            v-model="wipeConfirmText"
            type="text"
            data-testid="wipe-confirm-input"
            autocomplete="off"
            spellcheck="false"
            aria-label="Type the confirmation phrase to enable the delete button"
          />
        </label>
        <div class="dialog__actions">
          <button
            type="button"
            class="btn"
            ref="wipeCancelBtn"
            data-testid="wipe-cancel-btn"
            :disabled="busy"
            @click="onCancelWipe"
          >
            Cancel
          </button>
          <button
            type="button"
            class="btn btn-danger"
            data-testid="wipe-confirm-btn"
            :disabled="busy || !wipeConfirmReady"
            @click="onConfirmWipe"
          >
            Delete everything
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.privacy-view__purposes {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  list-style: none;
  margin: 0;
  padding: 0;
}
.privacy-view__purposes li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  min-height: 44px;
}

.privacy-view__lock-form {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  max-width: 24rem;
}
.privacy-view__lock-form label {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}
.privacy-view__lock-form input {
  min-height: 44px;
  padding: 0.5rem;
}
.privacy-view {
  max-width: 760px;
  margin: 0 auto;
  padding: 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  color: var(--color-text, #212121);
}

.privacy-view__header h1 {
  margin: 0 0 0.5rem;
  font-size: 1.75rem;
  font-weight: 700;
}

.privacy-view__intro {
  margin: 0;
  color: var(--color-text-secondary, #4b5563);
}

.privacy-view__error {
  color: var(--color-critical, #b91c1c);
  background: var(--color-critical-bg, #fee2e2);
  border: 1px solid var(--color-critical, #b91c1c);
  padding: 0.75rem 1rem;
  border-radius: 6px;
}

.privacy-view__notice {
  padding: 0.75rem 1rem;
  border-radius: 6px;
  font-size: 0.95rem;
}

.privacy-view__notice--ok {
  color: var(--color-success, #166534);
  background: var(--color-success-bg, #dcfce7);
  border: 1px solid var(--color-success, #166534);
}

.privacy-view__notice--warn {
  color: var(--color-warning, #92400e);
  background: var(--color-warning-bg, #fef3c7);
  border: 1px solid var(--color-warning, #92400e);
}

.privacy-view__contribute {
  margin: 0;
  font-size: 0.95rem;
}

.privacy-view__contribute a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  color: var(--color-primary, #1d4ed8);
  text-decoration: none;
  font-weight: 600;
}

.privacy-view__contribute a:hover,
.privacy-view__contribute a:focus-visible {
  text-decoration: underline;
}

.card {
  border: 1px solid var(--color-border, #e5e7eb);
  background: var(--color-surface-card, #f9fafb);
  border-radius: 8px;
  padding: 1.25rem 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.card--danger {
  border-color: var(--color-critical, #b91c1c);
}

.card h2 {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 600;
}

.card__meta {
  color: var(--color-text-secondary, #6b7280);
  font-size: 0.875rem;
  margin: 0;
}

.btn {
  align-self: flex-start;
  min-height: 44px;
  padding: 0.5rem 1rem;
  border-radius: 6px;
  font-weight: 600;
  border: 1px solid var(--color-border, #d1d5db);
  background: var(--color-surface, #ffffff);
  cursor: pointer;
  font-size: 0.95rem;
}

.btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.btn-primary {
  background: var(--color-primary, #3b82f6);
  border-color: var(--color-primary, #3b82f6);
  color: var(--color-primary-text, #ffffff);
}

.btn-danger {
  background: var(--color-critical, #b91c1c);
  border-color: var(--color-critical, #b91c1c);
  color: var(--color-on-critical, #ffffff);
}

.dialog-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  z-index: 1000;
}

.dialog {
  background: var(--color-surface, #ffffff);
  color: var(--color-text, #111827);
  max-width: 480px;
  width: 100%;
  padding: 1.5rem;
  border-radius: 8px;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.25);
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.dialog h2 {
  margin: 0;
  font-size: 1.125rem;
}

.dialog__warn {
  margin: 0;
  padding: 0.625rem 0.875rem;
  border-radius: 6px;
  color: var(--color-warning, #92400e);
  background: var(--color-warning-bg, #fef3c7);
  border: 1px solid var(--color-warning, #92400e);
  font-size: 0.9rem;
}

.dialog__field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.dialog__field input {
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--color-border, #d1d5db);
  border-radius: 6px;
  font-size: 1rem;
}

.dialog__actions {
  display: flex;
  gap: 0.75rem;
  justify-content: flex-end;
  margin-top: 0.5rem;
}
</style>
