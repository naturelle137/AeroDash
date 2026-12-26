/**
 * Fleet Store — Pinia store for aircraft fleet CRUD and Draft/Verified FSM.
 * P2 Feature Module — orchestrates fleetRepository + profileValidator.
 *
 * Draft/Verified FSM contract:
 * - All new profiles start as Draft.
 * - verifyProfile(): creates a new immutable Verified snapshot (new UUID), deletes the Draft.
 * - editVerifiedProfile(): creates a new Draft copy (new UUID) with the provided changes.
 * - In-place mutation of a Verified profile is BLOCKED (throws VerifiedMutationError).
 * - Any computation using a `draft` profile emits WARN-AC-002 (Mass & Balance gate).
 *
 * @see docs/requirements/aircraft_management.md REQ-AC-001 – REQ-AC-006
 * @see docs/architecture/aircraft-fleet-module.md
 */

import { rekeyPreparations } from '../services/rekey-preparations'
import { removeRestoredSignoff } from '../services/restored-signoff'
import { useNotificationsStore } from '@/stores/notifications.store'
import { keyed } from '@/shared/i18n/notification-text'
import type { Notification } from '@/core/domain/notification.schema'
import { CURRENT_PROFILE_SCHEMA_VERSION } from '@/core/logic/profile-migrations'
import { isVerificationDateValid } from '@/core/logic/profile-verification'
import {
  selectActiveWeighingReport,
  weighingSelectionReason,
} from '@/core/logic/weighing-report-selection'
import { defineStore } from 'pinia'
import { computed, ref, shallowRef, watch } from 'vue'
import { v4 as uuidv4 } from 'uuid'
import { AircraftProfileSchema, StoredAircraftProfileSchema } from '@/core/adapters/aircraft.schema'
import type { AircraftProfile } from '@/core/adapters/aircraft.schema'
import { fleetRepository, type MigrationDiagnostic } from '../services/fleet.repository'
import { validateIcaoRegistration, hasDuplicateRegistration } from '../services/profile.validator'
import { useActiveAircraftStore } from './active-aircraft.store'
import { requestPersistenceOnce } from '@/shared/composables/useStorageState'
import { LocalizedError, errorText } from '@/shared/i18n/localized'


/** Thrown when attempting to mutate a Verified profile in-place. */
export class VerifiedMutationError extends LocalizedError {
  constructor(id: string) {
    super('fleet.err.verifiedMutation', { id })
    this.name = 'VerifiedMutationError'
  }
}

/** Thrown when ICAO registration validation fails. */
export class InvalidRegistrationError extends LocalizedError {
  constructor(registration: string) {
    super('fleet.err.invalidRegistration', { registration })
    this.name = 'InvalidRegistrationError'
  }
}

/** Thrown when a verification sign-off is missing its mandatory provenance. */
export class IncompleteSignoffError extends LocalizedError {
  constructor() {
    super('fleet.err.incompleteSignoff')
    this.name = 'IncompleteSignoffError'
  }
}

/**
 * Sign-off provenance the pilot must supply to verify a profile (REQ-AC-007).
 * `verifiedOn` defaults to today's calendar date when omitted; `sourceWeighingDate`
 * is derived by the store from the profile's active weighing report.
 */
export interface VerificationSignoff {
  verifiedBy: string
  pohRevision: string
  verifiedOn?: string
}

export class InvalidVerificationDateError extends LocalizedError {
  constructor() {
    super('fleet.err.invalidVerificationDate')
    this.name = 'InvalidVerificationDateError'
  }
}

function resolveVerificationDate(date: string | undefined): string {
  const now = new Date()
  const verifiedOn = date?.trim() || now.toISOString().slice(0, 10)
  if (!isVerificationDateValid(verifiedOn, now)) throw new InvalidVerificationDateError()
  return verifiedOn
}

/** Thrown when no weighing report is valid today, so there is no source to sign off against. */
export class NoActiveWeighingReportError extends LocalizedError {
  constructor(reason: string) {
    super('fleet.err.noWeighingReport', { reason })
    this.name = 'NoActiveWeighingReportError'
  }
}

/** The `validFrom` of the weighing report in force today (UTC); fails closed otherwise. */
function activeWeighingDate(profile: AircraftProfile): string {
  const selection = selectActiveWeighingReport(
    profile.weighingReports,
    new Date().toISOString().slice(0, 10),
  )
  if (selection.status === 'active') return selection.validFrom
  throw new NoActiveWeighingReportError(weighingSelectionReason(selection))
}

/** IndexedDB fleet hydration lifecycle for UI feedback. */
export type FleetLoadState = 'LOADING' | 'READY' | 'ERROR'

export const useFleetStore = defineStore('fleet', () => {
  // ─── State ────────────────────────────────────────────────────────────────

  const profiles = ref<AircraftProfile[]>([])
  // Once an aircraft is saved there is something to lose, however it got here.
  watch(() => profiles.value.length > 0, (saved) => { if (saved) void requestPersistenceOnce() }, { immediate: true })
  /**
   * Count of stored rows the last `loadAll()` could **not** read (future
   * `schemaVersion` / corrupt). These rows still occupy IndexedDB and are
   * destroyed by a Delete-All-Data wipe, so the data-rights view must surface
   * them — they are excluded from a bulk export (DES-ARCH-011 §4.1).
   */
  const unreadableProfileCount = ref(0)
  /** Start LOADING so fleet UI never shows an empty list before the first `loadAll()`. */
  const fleetLoadState = ref<FleetLoadState>('LOADING')
  const loadFailure = shallowRef<{ error: unknown } | null>(null)
  const fleetLoadError = computed({
    get: () => loadFailure.value ? errorText(loadFailure.value.error, 'fleet.list.loadError') : null,
    set: (message: string | null) => { loadFailure.value = message === null ? null : { error: new Error(message) } },
  })
  const notificationsStore = useNotificationsStore()

  /** @deprecated Prefer `fleetLoadState === 'LOADING'` for new code. */
  const isLoading = computed(() => fleetLoadState.value === 'LOADING')

  // ─── Internal helpers ─────────────────────────────────────────────────────

  /** Entry ids read `<code>` or `<code>:<subject>`; the banner shows the code part. */
  function publish(entries: readonly Notification[], replaceCode?: string): void {
    const kept = notificationsStore.forModules(['fleet']).filter(
      (n) => !entries.some((e) => e.id === n.id) && (!replaceCode || !n.id.startsWith(`${replaceCode}:`)),
    )
    notificationsStore.replace('fleet', [...kept, ...entries])
  }

  function emitDraftWarning(profile: AircraftProfile): void {
    publish([
      {
        id: `WARN-AC-002:${profile.id}`,
        severity: 'WARNING',
        ...keyed('notif.fleet.draftActive', { registration: profile.registration }),
        persistent: false,
        dismissible: true,
      },
    ])
  }

  function emitDuplicateWarning(registration: string): void {
    publish([
      {
        id: `WARN-AC-001:${registration}`,
        severity: 'WARNING',
        ...keyed('notif.fleet.duplicate', { registration }),
        persistent: false,
        dismissible: true,
      },
    ])
  }

  /**
   * Surface one INFO notification per profile dropped by the schemaVersion
   * migration registry on load. Each diagnostic corresponds to a
   * profile that was either (a) stamped with a `schemaVersion` newer than this
   * build can read (PWA-cache rollback) or (b) structurally corrupt at the
   * storage layer. Without this, dropped profiles would silently disappear
   * from the pilot's fleet view — they need to know the aircraft was not
   * deleted, only skipped for this load. Each load recomputes the set, so a
   * profile that now loads no longer shows its notice.
   */
  function emitMigrationDiagnostics(diagnostics: readonly MigrationDiagnostic[]): void {
    publish(
      diagnostics.map((d, i) => ({
        id: `INFO-AC-001:${d.id ?? `row-${i}`}`,
        severity: 'INFO' as const,
        ...(d.text
          ? keyed(d.text.key, { ...d.text.params, suffix: d.id ? ` (id: ${d.id})` : '' })
          : { message: d.id ? `${d.detail} (id: ${d.id})` : d.detail }),
        persistent: false,
        dismissible: true,
      })),
      'INFO-AC-001',
    )
  }

  /** Records changed outside the app are shown as drafts; the pilot must review and verify them again. */
  function emitIntegrityNotices(loaded: readonly AircraftProfile[], tampered: readonly string[]): void {
    publish(
      tampered.map((id) => {
        const registration = loaded.find((p) => p.id === id)?.registration ?? id
        return {
          id: `WARN-AC-INTEGRITY:${id}`,
          severity: 'WARNING' as const,
          ...keyed('notif.fleet.integrity', { registration }),
          persistent: true,
          dismissible: true,
        }
      }),
      'WARN-AC-INTEGRITY',
    )
  }

  function clearNotifications(): void {
    notificationsStore.clear('fleet')
  }

  // ─── Actions ──────────────────────────────────────────────────────────────

  /** Load all profiles from IndexedDB into the store. */
  async function loadAll(): Promise<void> {
    fleetLoadState.value = 'LOADING'
    fleetLoadError.value = null
    try {
      const { profiles: loaded, diagnostics, tampered = [] } = await fleetRepository.findAllWithDiagnostics()
      profiles.value = loaded
      unreadableProfileCount.value = diagnostics.length
      emitMigrationDiagnostics(diagnostics)
      emitIntegrityNotices(loaded, tampered)
      fleetLoadState.value = 'READY'
    } catch (err) {
      fleetLoadState.value = 'ERROR'
      // The read failed, so the prior count is unknowable — clear it rather than
      // leave a stale "N unreadable profiles" warning rendering next to the
      // load-error banner (e.g. a failing reload after a wipe).
      unreadableProfileCount.value = 0
      loadFailure.value = { error: err }
    }
  }

  /**
   * Create a new aircraft profile (always starts as Draft).
   * Validates ICAO registration format and emits duplicate warning if needed.
   * An omitted owner stays null until an actual identity/sync design exists.
   */
  async function createProfile(
    data: Omit<AircraftProfile, 'id' | 'status' | 'schemaVersion' | 'ownerId'> & {
      ownerId?: string | null
    },
  ): Promise<AircraftProfile> {
    if (!validateIcaoRegistration(data.registration)) {
      throw new InvalidRegistrationError(data.registration)
    }

    if (hasDuplicateRegistration(data.registration, profiles.value)) {
      emitDuplicateWarning(data.registration)
    }

    const newProfile: AircraftProfile = AircraftProfileSchema.parse({
      ...data,
      id: uuidv4(),
      status: 'draft',
      schemaVersion: CURRENT_PROFILE_SCHEMA_VERSION,
    })

    await fleetRepository.create(newProfile)
    profiles.value.push(newProfile)
    return newProfile
  }

  async function restoreProfiles(batch: readonly AircraftProfile[]): Promise<void> {
    // Snapshot before yielding so the reviewed records cannot change during persistence.
    const restored = batch.map((p) => StoredAircraftProfileSchema.parse(p))
    await fleetRepository.restoreBatch(restored)
    profiles.value.push(...restored)
  }

  /**
   * Update an existing Draft profile.
   * BLOCKS updates to Verified profiles — use editVerifiedProfile() instead.
   */
  async function updateProfile(
    id: string,
    changes: Partial<AircraftProfile>,
  ): Promise<AircraftProfile> {
    const existing = profiles.value.find((p) => p.id === id)
    if (!existing) {
      throw new LocalizedError('svc.fleet.profileNotFound', { id })
    }

    if (existing.status === 'verified') {
      throw new VerifiedMutationError(id)
    }

    if (changes.registration && changes.registration !== existing.registration) {
      if (!validateIcaoRegistration(changes.registration)) {
        throw new InvalidRegistrationError(changes.registration)
      }
      if (hasDuplicateRegistration(changes.registration, profiles.value, id)) {
        emitDuplicateWarning(changes.registration)
      }
    }

    const updated: AircraftProfile = AircraftProfileSchema.parse({
      ...existing,
      ...changes,
      id,
      status: 'draft',
      // A Draft is by definition unverified — never carry a stale sign-off (REQ-AC-007).
      verification: undefined,
    })

    await fleetRepository.update(updated)
    const idx = profiles.value.findIndex((p) => p.id === id)
    if (idx !== -1) {
      profiles.value[idx] = updated
    }
    return updated
  }

  /**
   * Stores a record received by synchronisation as it is, including its status and sign-off: the
   * record was validated and merged by the sync engine, so the edit rules for pilots do not apply.
   */
  async function applySyncedProfile(profile: AircraftProfile): Promise<void> {
    const parsed = AircraftProfileSchema.parse(profile)
    await fleetRepository.update(parsed)
    const idx = profiles.value.findIndex((p) => p.id === parsed.id)
    if (idx === -1) profiles.value.push(parsed)
    else profiles.value[idx] = parsed
  }

  /** Removes a record that was deleted on another device. */
  async function removeSyncedProfile(id: string): Promise<void> {
    await fleetRepository.deleteById(id)
    profiles.value = profiles.value.filter((p) => p.id !== id)
  }

  /**
   * Delete a profile by id.
   */
  async function deleteProfile(id: string): Promise<void> {
    await fleetRepository.deleteById(id)
    profiles.value = profiles.value.filter((p) => p.id !== id)
  }

  /**
   * Verify a Draft profile:
   * Creates a new immutable verified snapshot (new UUID, same data, status='verified').
   * Deletes the original Draft.
   *
   * A verification sign-off (REQ-AC-007) is mandatory: the pilot must supply
   * their initials and the POH revision checked against. The store stamps the
   * provenance with the sign-off date (defaulting to today) and binds it to the
   * profile's active weighing report, so a later source edit or an aged sign-off
   * is detectable by {@link evaluateVerificationFreshness}.
   *
   * SAFETY: The new Verified snapshot is written to IndexedDB before the Draft is removed.
   * If any step fails the fleet remains consistent.
   */
  async function verifyProfile(id: string, signoff: VerificationSignoff): Promise<AircraftProfile> {
    const draft = profiles.value.find((p) => p.id === id)
    if (!draft) {
      throw new LocalizedError('svc.fleet.profileNotFound', { id })
    }
    if (draft.status === 'verified') {
      throw new LocalizedError('svc.fleet.alreadyVerified', { id })
    }

    const verifiedOn = resolveVerificationDate(signoff.verifiedOn)
    const verifiedBy = signoff.verifiedBy.trim()
    const pohRevision = signoff.pohRevision.trim()
    if (verifiedBy === '' || pohRevision === '') {
      throw new IncompleteSignoffError()
    }

    const snapshot: AircraftProfile = AircraftProfileSchema.parse({
      ...draft,
      id: uuidv4(),
      status: 'verified',
      verification: {
        verifiedOn,
        verifiedBy,
        pohRevision,
        sourceWeighingDate: activeWeighingDate(draft),
      },
    })

    // Write the Verified snapshot first, then delete the Draft
    await fleetRepository.create(snapshot)
    await fleetRepository.deleteById(id)
    await rekeyPreparations(id, snapshot.id)
    removeRestoredSignoff(id)

    profiles.value = profiles.value.filter((p) => p.id !== id)
    profiles.value.push(snapshot)

    // If the verified Draft was the active aircraft, update to the new Verified snapshot
    const activeStore = useActiveAircraftStore()
    if (activeStore.activeProfile?.id === id) {
      activeStore.setActiveProfile(snapshot)
    }

    return snapshot
  }

  /**
   * Re-attest an already-Verified profile (REQ-AC-007).
   *
   * Used to refresh an *expired* or *source-changed* verification without
   * touching the safety data: it re-stamps the provenance (new sign-off date,
   * initials, POH revision) and re-binds it to the profile's current active
   * weighing report, keeping the same id and `verified` status. This is a
   * re-attestation, not a data mutation — the envelope/MTOM/weighing values are
   * untouched, so it does not breach the Verified-data immutability contract.
   */
  async function reverifyProfile(
    id: string,
    signoff: VerificationSignoff,
  ): Promise<AircraftProfile> {
    const existing = profiles.value.find((p) => p.id === id)
    if (!existing) {
      throw new LocalizedError('svc.fleet.profileNotFound', { id })
    }
    if (existing.status !== 'verified') {
      throw new LocalizedError('svc.fleet.notVerifiedUseVerify', { id })
    }

    const verifiedOn = resolveVerificationDate(signoff.verifiedOn)
    const verifiedBy = signoff.verifiedBy.trim()
    const pohRevision = signoff.pohRevision.trim()
    if (verifiedBy === '' || pohRevision === '') {
      throw new IncompleteSignoffError()
    }

    const reattested: AircraftProfile = AircraftProfileSchema.parse({
      ...existing,
      id,
      status: 'verified',
      verification: {
        verifiedOn,
        verifiedBy,
        pohRevision,
        sourceWeighingDate: activeWeighingDate(existing),
      },
    })

    await fleetRepository.update(reattested)
    const idx = profiles.value.findIndex((p) => p.id === id)
    if (idx !== -1) {
      profiles.value[idx] = reattested
    }

    const activeStore = useActiveAircraftStore()
    if (activeStore.activeProfile?.id === id) {
      activeStore.setActiveProfile(reattested)
    }

    return reattested
  }

  /**
   * Begin editing a Verified profile:
   * Replaces the Verified record with a new Draft at the **same `id`**, merging
   * the provided changes. The Verified → Draft transition is the only way to
   * mutate a Verified record — direct `updateProfile()` on a Verified profile
   * is still blocked by {@link VerifiedMutationError}.
   *
   * Rationale: REQ-AC-005 requires Verified records to be immutable at the store
   * layer, which this contract preserves (we never write a mutation to a record
   * that is still Verified). It does not require retaining the old Verified row
   * as an audit trail — keeping duplicate rows around confuses the pilot's fleet
   * view and was the source of perceived "new entry on every edit" behaviour.
   */
  async function editVerifiedProfile(
    id: string,
    changes: Partial<AircraftProfile>,
  ): Promise<AircraftProfile> {
    const verified = profiles.value.find((p) => p.id === id)
    if (!verified) {
      throw new LocalizedError('svc.fleet.profileNotFound', { id })
    }
    if (verified.status !== 'verified') {
      throw new LocalizedError('svc.fleet.notVerifiedUseUpdate', { id })
    }

    const draftCopy: AircraftProfile = AircraftProfileSchema.parse({
      ...verified,
      ...changes,
      id,
      status: 'draft',
      // Editing a Verified record invalidates its sign-off — drop the provenance
      // so the new Draft cannot misrepresent stale verification (REQ-AC-007).
      verification: undefined,
    })

    await fleetRepository.update(draftCopy)
    const idx = profiles.value.findIndex((p) => p.id === id)
    if (idx !== -1) {
      profiles.value[idx] = draftCopy
    }

    // If the edited Verified was the active aircraft, the reference needs to
    // track the new Draft so the rest of the app sees the updated data.
    const activeStore = useActiveAircraftStore()
    if (activeStore.activeProfile?.id === id) {
      activeStore.setActiveProfile(draftCopy)
    }

    return draftCopy
  }

  /**
   * Emit a warning notification if the given profile is a Draft.
   * Call this before using a profile for calculations (REQ-AC-005).
   */
  function checkDraftWarning(profile: AircraftProfile): void {
    if (profile.status === 'draft') {
      emitDraftWarning(profile)
    }
  }

  return {
    // State
    profiles,
    unreadableProfileCount,
    fleetLoadState,
    fleetLoadError,
    isLoading,
    // Actions
    loadAll,
    createProfile,
    restoreProfiles,
    updateProfile,
    applySyncedProfile,
    removeSyncedProfile,
    deleteProfile,
    verifyProfile,
    reverifyProfile,
    editVerifiedProfile,
    checkDraftWarning,
    clearNotifications,
  }
})
