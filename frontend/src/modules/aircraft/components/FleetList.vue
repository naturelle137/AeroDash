<template>
  <div class="fleet-list">
    <div v-if="fleetStore.fleetLoadState === 'LOADING'" class="loading-state">{{ t('fleet.list.loading') }}</div>

    <div
      v-else-if="fleetStore.fleetLoadState === 'ERROR'"
      class="error-state"
      role="alert"
      aria-live="assertive"
    >
      <p>{{ t('fleet.list.loadError') }}</p>
      <p v-if="fleetStore.fleetLoadError" class="error-state__detail">{{ fleetStore.fleetLoadError }}</p>
      <button type="button" class="btn btn-retry" @click="fleetStore.loadAll()">{{ t('fleet.list.retry') }}</button>
    </div>

    <div v-else-if="fleetStore.profiles.length === 0" class="empty-state">
      {{ t('fleet.list.empty') }}
    </div>

    <div v-else>
    <p v-if="signError" class="field-error" role="alert">{{ signError }}</p>
    <div class="fleet-status-help">{{ t('fleet.list.profileStatus') }} <InfoPopover term="fleetProfileStatus" /></div>
    <ul class="profiles-list" role="list">
      <li
        v-for="profile in fleetStore.profiles"
        :key="profile.id"
        class="profile-item"
        :class="{ 'profile-item--active': activeStore.activeProfile?.id === profile.id }"
        role="listitem"
      >
        <div class="profile-item__info">
          <div class="profile-item__identity">
            <span class="profile-item__registration">{{ profile.registration }}</span>
            <span class="profile-item__model">{{ profile.manufacturer }} {{ profile.model }}</span>
            <ProfileStatusBadge
              :status="profile.status"
              :expired="freshnessFor(profile).requiresReverification"
            />
          </div>
          <p
            v-if="provenanceLine(profile)"
            class="profile-item__provenance"
            :class="{
              'profile-item__provenance--expired': freshnessFor(profile).requiresReverification,
            }"
          >
            {{ provenanceLine(profile) }}
          </p>
          <PerformanceTablesReview :profile="profile" />
        </div>

        <div class="profile-item__actions">
          <!-- Select as active aircraft -->
          <button
            type="button"
            class="icon-btn icon-btn--select btn-primary btn-select"
            :class="{ 'icon-btn--select-active': activeStore.activeProfile?.id === profile.id }"
            :disabled="activeStore.activeProfile?.id === profile.id"
            :aria-label="
              activeStore.activeProfile?.id === profile.id
                ? t('fleet.list.activeAria', { reg: profile.registration })
                : t('fleet.list.selectAria', { reg: profile.registration })
            "
            :aria-pressed="activeStore.activeProfile?.id === profile.id ? 'true' : 'false'"
            :title="
              activeStore.activeProfile?.id === profile.id
                ? t('fleet.list.activeTitle', { reg: profile.registration })
                : t('fleet.list.selectTitle', { reg: profile.registration })
            "
            @click="onSelectActive(profile)"
          >
            <!-- Active: filled check-circle.  Inactive: outline check-circle. -->
            <svg
              v-if="activeStore.activeProfile?.id === profile.id"
              class="icon-btn__icon"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
              focusable="false"
            >
              <path
                d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm4.7 8.3-5.4 5.4a1 1 0 0 1-1.4 0l-2.6-2.6a1 1 0 1 1 1.4-1.4l1.9 1.9 4.7-4.7a1 1 0 0 1 1.4 1.4Z"
              />
            </svg>
            <svg
              v-else
              class="icon-btn__icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
              focusable="false"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="m8 12 3 3 5-6" />
            </svg>
            <span class="sr-only">
              {{ activeStore.activeProfile?.id === profile.id ? t('fleet.list.active') : t('fleet.list.select') }}
            </span>
          </button>

          <!-- Verify draft profile, or re-verify a verified profile whose sign-off expired -->
          <button
            v-if="needsVerification(profile)"
            type="button"
            class="icon-btn icon-btn--verify btn-success btn-verify"
            :aria-label="verifyLabel(profile)"
            :title="verifyLabel(profile)"
            @click="onVerify(profile)"
          >
            <svg
              class="icon-btn__icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M12 2 4 5v6c0 5 3.4 9.3 8 11 4.6-1.7 8-6 8-11V5l-8-3Z" />
              <path d="m9 12 2 2 4-4" />
            </svg>
            <span class="sr-only">{{ t('fleet.list.verify') }}</span>
          </button>

          <!-- Download profile as exchange file (.aerodash.json) -->
          <button
            type="button"
            class="icon-btn icon-btn--download btn-download"
            :aria-label="t('fleet.list.downloadAria', { reg: profile.registration })"
            :title="t('fleet.list.downloadTitle', { reg: profile.registration })"
            @click="onDownload(profile)"
          >
            <svg
              class="icon-btn__icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M12 3v12" />
              <path d="m7 10 5 5 5-5" />
              <path d="M5 21h14" />
            </svg>
          </button>

                    <!-- Signed exchange file: only organization admins and fleet admins can sign -->
          <button
            type="button"
            v-if="signing.canSign"
            class="icon-btn icon-btn--download btn-download-signed"
            :aria-label="t('fleet.list.signedAria', { reg: profile.registration })"
            :title="t('fleet.list.signedTitle', { reg: profile.registration })"
            @click="onDownloadSigned(profile)"
          >
            <svg
              class="icon-btn__icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M12 3v9" />
              <path d="m7 10 5 5 5-5" />
              <path d="M5 21h14" />
            </svg>
          </button>

          <!-- Edit profile (draft: in-place save; verified: saving creates a new Draft) -->
          <button
            type="button"
            class="icon-btn icon-btn--edit btn-secondary"
            :aria-label="t('fleet.list.editAria', { reg: profile.registration })"
            :title="t('fleet.list.editAria', { reg: profile.registration })"
            @click="onEdit(profile.id)"
          >
            <svg
              class="icon-btn__icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5Z" />
            </svg>
          </button>

          <!-- Delete profile — disabled while this profile is the active
               aircraft so a stray tap can't destroy the airframe currently
               feeding the M&B Go/No-Go computation. -->
          <button
            type="button"
            class="icon-btn icon-btn--danger btn-danger"
            :disabled="activeStore.activeProfile?.id === profile.id"
            :aria-label="
              activeStore.activeProfile?.id === profile.id
                ? t('fleet.list.deleteBlockedAria', { reg: profile.registration })
                : t('fleet.list.deleteAria', { reg: profile.registration })
            "
            :title="
              activeStore.activeProfile?.id === profile.id
                ? t('fleet.list.deleteBlockedTitle')
                : t('fleet.list.deleteAria', { reg: profile.registration })
            "
            @click="onDelete(profile)"
          >
            <svg
              class="icon-btn__icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M3 6h18" />
              <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
              <path d="M10 11v6" />
              <path d="M14 11v6" />
            </svg>
          </button>
        </div>
      </li>
    </ul>
    </div>

    <!-- in-app delete confirmation (replaces native confirm) -->
    <ConfirmDialog
      :open="pendingDelete !== null"
      :title="t('fleet.list.deleteDialogTitle')"
      :message="
        pendingDelete
          ? t('fleet.list.deleteDialogMessage', { reg: pendingDelete.registration, type: `${pendingDelete.manufacturer} ${pendingDelete.model}` })
          : ''
      "
      :confirm-label="t('fleet.list.delete')"
      :cancel-label="t('fleet.list.keep')"
      variant="danger"
      @confirm="onConfirmDelete"
      @cancel="onCancelDelete"
    />

    <!-- post-delete undo toast (restores the profile if tapped) -->
    <UndoToast
      :open="recentlyDeleted !== null"
      :message="
        recentlyDeleted ? t('fleet.list.deleted', { reg: recentlyDeleted.registration }) : ''
      "
      :action-label="t('fleet.list.undo')"
      :duration="8000"
      @undo="onUndoDelete"
      @dismiss="onDismissUndo"
    />

    <!-- REQ-AC-007: verification sign-off capture (date + initials + POH revision) -->
    <VerifyProfileDialog
      :open="pendingVerify !== null"
      :registration="pendingVerify?.registration ?? ''"
      :busy="verifyBusy"
      :error="verifyError"
      :prefill="verifyPrefill"
      @confirm="onConfirmVerify"
      @cancel="onCancelVerify"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { formatWhen } from '@/shared/i18n/date-text'
import { loadRestoredSignoffs } from '../services/restored-signoff'
import type { AircraftProfile } from '@/core/adapters/aircraft.schema'
import {
  evaluateVerificationFreshness,
  type VerificationFreshness,
} from '@/core/logic/profile-verification'
import {
  NoActiveWeighingReportError,
  useFleetStore,
  type VerificationSignoff,
} from '../stores/fleet.store'
import { useActiveAircraftStore } from '../stores/active-aircraft.store'
import { fleetErrorText } from '../services/fleet-error-text'
import { fleetRepository } from '../services/fleet.repository'
import { downloadProfileAsJson, exportSignedProfileToJson, buildExchangeFilename } from '../services/profile.import'
import { useSigningStore } from '@/modules/sync/signing.store'
import { useI18n } from '@/shared/i18n/translate'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import ProfileStatusBadge from './ProfileStatusBadge.vue'
import PerformanceTablesReview from './PerformanceTablesReview.vue'
import VerifyProfileDialog from './VerifyProfileDialog.vue'
import ConfirmDialog from '@/shared/components/ConfirmDialog.vue'
import UndoToast from '@/shared/components/UndoToast.vue'
import { useUtcClock } from '@/shared/composables/useUtcClock'
import { useWorded } from '@/shared/i18n/worded'


const { t } = useI18n()
const router = useRouter()
const route = useRoute()
const fleetStore = useFleetStore()
const activeStore = useActiveAircraftStore()
const now = useUtcClock()
const signing = useSigningStore()
const [signError, saySignError] = useWorded()

// ─── REQ-AC-007: verification provenance + expiry display ──────────────────

/** Freshness of a profile's verification, evaluated against the current date. */
function freshnessFor(profile: AircraftProfile): VerificationFreshness {
  return evaluateVerificationFreshness(profile, now.value)
}

/** Human one-line provenance summary, or null when there is nothing to show. */
function provenanceLine(profile: AircraftProfile): string | null {
  const f = freshnessFor(profile)
  if (f.state === 'expired-source-changed') {
    return t('fleet.list.prov.sourceChanged')
  }
  if (f.state === 'expired-aged' && f.provenance) {
    return t('fleet.list.prov.aged', { date: formatWhen(f.provenance.verifiedOn), by: f.provenance.verifiedBy })
  }
  if (f.state === 'fresh' && f.provenance) {
    return t('fleet.list.prov.fresh', { by: f.provenance.verifiedBy, date: formatWhen(f.provenance.verifiedOn), rev: f.provenance.pohRevision })
  }
  if (f.state === 'verified-unattributed') {
    return t('fleet.list.prov.unattributed')
  }
  return null
}

function verifyLabel(profile: AircraftProfile): string {
  return t(profile.status === 'verified' ? 'fleet.list.reverifyAria' : 'fleet.list.verifyAria', { reg: profile.registration })
}

/** A draft, or a verified profile whose sign-off has expired, needs (re-)verification. */
function needsVerification(profile: AircraftProfile): boolean {
  return profile.status === 'draft' || freshnessFor(profile).requiresReverification
}

const pendingVerify = ref<AircraftProfile | null>(null)
const verifyBusy = ref(false)
/** Only a restored aircraft has one; it is gone once the pilot verified it. */
const verifyPrefill = computed(() => (pendingVerify.value ? loadRestoredSignoffs()[pendingVerify.value.id] ?? null : null))
const [verifyError, sayVerifyError] = useWorded()

function onVerify(profile: AircraftProfile): void {
  if (verifyBusy.value) return
  sayVerifyError(null)
  pendingVerify.value = profile
}

// Deep-link hand-off from the wizard's "Verify now" post-save action: arriving
// with ?verify=<id> opens the sign-off dialog for that profile as soon as it is
// present in the fleet, then strips the query so a reload doesn't re-trigger.
watch(
  () => [route.query.verify, fleetStore.profiles.length] as const,
  ([verifyId]) => {
    if (typeof verifyId !== 'string' || !verifyId) return
    const profile = fleetStore.profiles.find((p) => p.id === verifyId)
    if (!profile) return
    pendingVerify.value = profile
    void router.replace({ name: 'fleet', query: {} })
  },
  { immediate: true },
)

async function onConfirmVerify(signoff: VerificationSignoff): Promise<void> {
  const profile = pendingVerify.value
  if (!profile || verifyBusy.value) return
  verifyBusy.value = true
  sayVerifyError(null)
  try {
    // Keep the dialog open through persistence and store publication.
    if (profile.status === 'verified') {
      await fleetStore.reverifyProfile(profile.id, signoff)
    } else {
      await fleetStore.verifyProfile(profile.id, signoff)
    }
    pendingVerify.value = null
  } catch (error) {
    sayVerifyError(() =>
      error instanceof NoActiveWeighingReportError
        ? t('fleet.list.verifyRefused', { detail: fleetErrorText(error) })
        : t('fleet.list.verifyFailed'))
  } finally {
    verifyBusy.value = false
  }
}

function onCancelVerify(): void {
  if (verifyBusy.value) return
  pendingVerify.value = null
  sayVerifyError(null)
}

// ─── confirm-then-undo destructive delete ─────────────────────────────────
//
// `pendingDelete` drives the confirmation modal; once confirmed the profile is
// removed and stashed in `recentlyDeleted` so the undo toast can re-create the
// exact record (same id) via the repository, then rehydrate the store. The
// active aircraft can never reach this flow — its delete control is disabled.

const pendingDelete = ref<AircraftProfile | null>(null)
const recentlyDeleted = ref<AircraftProfile | null>(null)

function onSelectActive(profile: AircraftProfile): void {
  // Emit draft warning if profile is a Draft (REQ-AC-005)
  fleetStore.checkDraftWarning(profile)
  activeStore.setActiveProfile(profile)
}

function onEdit(id: string): void {
  router.push({ name: 'fleet-edit', params: { id } })
}

function onDownload(profile: AircraftProfile): void {
  downloadProfileAsJson(profile)
}

async function onDownloadSigned(profile: AircraftProfile): Promise<void> {
  saySignError(null)
  try {
    const signer = await signing.ensureSigner()
    const json = await exportSignedProfileToJson(profile, signer.privateKey, signer.publicKey)
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = buildExchangeFilename(profile.registration)
    anchor.rel = 'noopener'
    document.body.appendChild(anchor)
    anchor.click()
    document.body.removeChild(anchor)
    URL.revokeObjectURL(url)
  } catch (err) {
    saySignError(() => err instanceof Error ? t('fleet.list.signFailedDetail', { detail: fleetErrorText(err) }) : t('fleet.list.signFailed'))
  }
}

function onDelete(profile: AircraftProfile): void {
  // Active aircraft is guarded by the disabled control; defend in depth.
  if (activeStore.activeProfile?.id === profile.id) return
  pendingDelete.value = profile
}

function onCancelDelete(): void {
  pendingDelete.value = null
}

async function onConfirmDelete(): Promise<void> {
  const profile = pendingDelete.value
  pendingDelete.value = null
  if (!profile) return
  await fleetStore.deleteProfile(profile.id)
  // Open the undo window with the full profile snapshot.
  recentlyDeleted.value = profile
}

async function onUndoDelete(): Promise<void> {
  const profile = recentlyDeleted.value
  recentlyDeleted.value = null
  if (!profile) return
  // Re-create the exact record (same id, envelope, reports) and rehydrate the
  // store. We restore through the repository because the fleet store owns no
  // restore action; loadAll() resyncs the in-memory list from persistence.
  await fleetRepository.create(profile)
  await fleetStore.loadAll()
}

function onDismissUndo(): void {
  recentlyDeleted.value = null
}
</script>

<style scoped>
.fleet-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.loading-state,
.empty-state,
.error-state {
  padding: 1rem;
  text-align: center;
  color: var(--color-text-secondary, #6b7280);
}

.error-state {
  border: 1px solid var(--color-critical, #fecaca);
  border-radius: 6px;
  background: var(--color-critical-bg, #fef2f2);
  color: var(--color-critical, #991b1b);
}

.error-state__detail {
  font-size: 0.8rem;
  margin: 0.5rem 0 0 0;
  word-break: break-word;
}

.btn-retry {
  margin-top: 0.75rem;
  padding: 0.375rem 0.75rem;
  border: none;
  border-radius: 4px;
  font-size: 0.875rem;
  cursor: pointer;
  font-weight: 500;
  background: var(--color-critical, #dc2626);
  color: var(--color-on-critical, #ffffff);
}

.profiles-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.profile-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.75rem 1rem;
  border: 1px solid var(--color-border, #e5e7eb);
  border-radius: 10px;
  background: var(--color-surface, #ffffff);
  color: var(--color-text-primary, #212121);
  gap: 1rem;
  transition: border-color var(--transition-fast, 150ms ease),
    box-shadow var(--transition-fast, 150ms ease);
}

.profile-item:hover {
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.06);
}

.profile-item--active {
  border-color: var(--color-primary, #3b82f6);
  background: var(--color-primary-bg, #eff6ff);
}

.profile-item__info {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  flex: 1;
  min-width: 0;
}

.profile-item__identity {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
}

.profile-item__provenance {
  margin: 0;
  font-size: 0.75rem;
  line-height: 1.35;
  color: var(--color-text-secondary, #6b7280);
}

.profile-item__provenance--expired {
  color: var(--color-critical, #991b1b);
  font-weight: 600;
}

.profile-item__registration {
  font-weight: 700;
  font-size: 1rem;
  white-space: nowrap;
  color: var(--color-text-primary, #212121);
}

.profile-item__model {
  color: var(--color-text-secondary, #6b7280);
  font-size: 0.875rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.profile-item__actions {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex-shrink: 0;
  flex-wrap: wrap;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.75rem;
  height: 2.75rem;
  padding: 0;
  border: 1px solid var(--color-border, #e5e7eb);
  border-radius: 10px;
  background: var(--color-surface, #ffffff);
  color: var(--color-text-secondary, #6b7280);
  cursor: pointer;
  transition: background var(--transition-fast, 150ms ease),
    color var(--transition-fast, 150ms ease),
    border-color var(--transition-fast, 150ms ease),
    box-shadow var(--transition-fast, 150ms ease),
    transform var(--transition-fast, 150ms ease);
}

.icon-btn__icon {
  width: 1.375rem; /* 22px — readable from arm's length */
  height: 1.375rem;
}

.icon-btn:hover:not(:disabled) {
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
}

.icon-btn:focus-visible {
  outline: 2px solid var(--color-focus, var(--color-primary, #3b82f6));
  outline-offset: 2px;
}

.icon-btn:active:not(:disabled) {
  transform: translateY(1px);
}

.icon-btn:disabled {
  cursor: not-allowed;
}

/* Select / Active — primary colour circle-check */
.icon-btn--select {
  color: var(--color-primary, #3b82f6);
}

.icon-btn--select:hover:not(:disabled) {
  color: var(--color-primary-hover, var(--color-primary, #2563eb));
  border-color: var(--color-primary, #3b82f6);
  background: var(--color-primary-bg, #eff6ff);
}

/* "Active" resting state: filled primary, no hover colour change needed. */
.icon-btn--select-active {
  background: var(--color-primary, #3b82f6);
  border-color: var(--color-primary, #3b82f6);
  color: var(--color-primary-text, #ffffff);
  opacity: 1; /* override :disabled dim — active is a positive signal, not a blocked affordance */
}

.icon-btn--select-active:disabled {
  opacity: 1;
}

/* Verify — success colour shield-check */
.icon-btn--verify {
  color: var(--color-success, #10b981);
}

.icon-btn--verify:hover:not(:disabled) {
  color: var(--color-on-success, #ffffff);
  background: var(--color-success, #10b981);
  border-color: var(--color-success, #10b981);
}

.icon-btn--download:hover:not(:disabled) {
  color: var(--color-primary, #3b82f6);
  border-color: var(--color-primary, #3b82f6);
  background: var(--color-primary-bg, #eff6ff);
}

.icon-btn--edit:hover:not(:disabled) {
  color: var(--color-text-primary, #1f2937);
  border-color: var(--color-text-primary, #1f2937);
  background: var(--color-surface-hover, #f3f4f6);
}

.icon-btn--danger {
  color: var(--color-critical, #dc2626);
  border-color: var(--color-border, #e5e7eb);
}

.icon-btn--danger:hover:not(:disabled) {
  color: var(--color-on-critical, #ffffff);
  background: var(--color-critical, #dc2626);
  border-color: var(--color-critical, #dc2626);
}

/* Legacy .btn-* selectors preserved for existing test selectors — visuals
   inherit from .icon-btn / .icon-btn--* above. */
.btn-primary,
.btn-success,
.btn-secondary,
.btn-danger {
  /* intentionally empty — class exists only as a stable selector */
}

/* ─── Mobile: stack identity above actions so buttons don't overlap the registration ─── */
@media (max-width: 600px) {
  .profile-item {
    flex-direction: column;
    align-items: stretch;
    gap: 0.75rem;
  }

  .profile-item__info {
    flex-wrap: wrap;
  }

  .profile-item__identity {
    flex-wrap: wrap;
  }

  .profile-item__actions {
    justify-content: space-between;
    gap: 0.75rem;
  }

  .profile-item__actions .icon-btn {
    width: 3rem;
    height: 3rem;
    flex: 0 0 auto;
  }

  .profile-item__actions .icon-btn__icon {
    width: 1.5rem;
    height: 1.5rem;
  }
}
</style>
