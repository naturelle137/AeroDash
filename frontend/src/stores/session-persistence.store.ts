/**
 * Session Persistence Store — P3 App Shell.
 *
 * Watches the Mass & Balance store and serialises the pilot's entered preflight
 * data to `localStorage` on each change (debounced).  On app start the saved
 * payload is validated and returned to the caller for restoration.
 *
 * Key: `aerodash:session:payload`
 *
 * Invariants:
 *  - An invalid or missing payload → clean session (no pre-population).
 *  - Aircraft switch → prior payload moved to a per-aircraft stash and
 *    restored (validated again) when that aircraft is loaded next.
 *  - Saves are debounced to avoid writing on every keystroke.
 *  - Restored payloads are routed through the P1 migration registry. Payloads
 *    from a *future* build (PWA-cache rollback) are dropped with an INFO
 *    notification rather than silently truncated. Outright
 *    corruption clears storage and starts a clean session.
 *
 * @see docs/architecture/frontend_state_machine.md
 */

import { defineStore } from 'pinia'
import { onScopeDispose, ref, watch } from 'vue'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import {
  CURRENT_SESSION_PAYLOAD_VERSION,
  type SessionPayload,
} from '@/core/domain/session.schema'
import { migrateSessionPayload } from '@/core/logic/session-migrations'
import { useNotificationsStore } from '@/stores/notifications.store'
import { keyed } from '@/shared/i18n/notification-text'
import type { MessageKey, MessageParams } from '@/shared/i18n/catalogue'
import { INTEGRITY_FIELD, inspect, seal } from '@/shared/storage/at-rest-integrity'


const STORAGE_KEY = 'aerodash:session:payload' as const
/** Payloads of aircraft the pilot switched away from, by aircraft id, so switching back restores them. */
const STASH_KEY = 'aerodash:session:by-aircraft' as const
const DEBOUNCE_MS = 300

/** Why a persisted session payload was discarded during `restoreSession()`. */
export type SessionDropReason =
  | 'unsupported-future-version'
  | 'corrupt'
  | 'tampered'

/**
 * One-shot notification emitted when the persisted session payload could not
 * be restored. Severity is always INFO — the user has not *lost* anything
 * they expected to keep (the auto-save is an aid, not a primary store), but
 * they should know the restore was attempted and skipped.
 */
export interface SessionDropNotification {
  readonly severity: 'INFO'
  readonly code: 'INFO-SYS-001'
  readonly reason: SessionDropReason
  readonly message: string
  readonly messageKey: MessageKey
  readonly params?: MessageParams
  readonly storedVersion: number
}

function buildDropNotification(
  reason: SessionDropReason,
  storedVersion: number,
): SessionDropNotification {
  const text =
    reason === 'unsupported-future-version'
      ? keyed('notif.session.futureVersion', { stored: storedVersion, current: CURRENT_SESSION_PAYLOAD_VERSION })
      : reason === 'tampered'
        ? keyed('notif.session.tampered')
        : keyed('notif.session.corrupt')
  return { severity: 'INFO', code: 'INFO-SYS-001', reason, ...text, storedVersion }
}

function sameContent(stored: string, next: SessionPayload): boolean {
  try {
    const { savedAt: _a, [INTEGRITY_FIELD]: _i, ...old } = JSON.parse(stored) as SessionPayload & { integrity?: string }
    const { savedAt: _b, ...fresh } = next
    return JSON.stringify(old) === JSON.stringify(fresh)
  } catch {
    return false
  }
}

export const useSessionPersistenceStore = defineStore('sessionPersistence', () => {
  // ── Private state ─────────────────────────────────────────────────────────

  let _debounceTimer: ReturnType<typeof setTimeout> | null = null
  let _watching = false

  /** Most-recent drop notification, drained by callers after `restoreSession()`. */
  const lastDropNotification = ref<SessionDropNotification | null>(null)

  /** Publish (or, with `null`, remove) the restore notice on the shared interface. */
  function publishDrop(n: SessionDropNotification | null): void {
    const shared = useNotificationsStore()
    if (!n) return shared.clear('session')
    shared.replace('session', [
      { id: n.code, severity: 'INFO', message: n.message, messageKey: n.messageKey, ...(n.params ? { params: n.params } : {}), context: n.reason, persistent: false, dismissible: true },
    ])
  }

  // ── Actions ───────────────────────────────────────────────────────────────

  /**
   * Immediately serialise the current M&B store state to `localStorage`.
   * No-op when no aircraft profile is loaded.
   */
  function buildPayload(): SessionPayload | null {
    const mbStore = useMassBalanceStore()
    if (!mbStore.aircraft || !mbStore.activeCategory) return null
    // A demo copy must never overwrite the saved plan.
    if (mbStore.isDemoActive) return null
    return {
      version: CURRENT_SESSION_PAYLOAD_VERSION,
      aircraftId: mbStore.aircraft.id,
      activeCategory: mbStore.activeCategory,
      stations: mbStore.stations.map((s) => ({
        index: s.index,
        weight: s.weight,
        touched: s.touched,
        verified: s.verified,
        ...(s.imported ? { imported: true } : {}),
        ...(s.estimated ? { estimated: true } : {}),
      })),
      savedAt: new Date().toISOString(),
    }
  }

  function saveSession(): void {
    const payload = buildPayload()
    if (!payload) return

    try {
      // Skip identical content so restoring an unchanged plan (e.g. leaving a
      // demo) keeps the stored bytes, including `savedAt`, untouched.
      const stored = localStorage.getItem(STORAGE_KEY)
      if (stored !== null && sameContent(stored, payload)) return
      const text = JSON.stringify(payload)
      localStorage.setItem(STORAGE_KEY, text)
      // Written first so a page-hide flush cannot lose it; the seal follows once WebCrypto answers.
      void sealStored(text)
    } catch {
      // Storage quota exceeded or unavailable — fail silently; the pilot can
      // still operate, they just lose auto-save for this session.
    }
  }

  /** Adds the integrity seal unless a newer save replaced the text meanwhile. */
  async function sealStored(written: string): Promise<void> {
    try {
      const sealed = await seal(JSON.parse(written) as object)
      if (localStorage.getItem(STORAGE_KEY) === written) localStorage.setItem(STORAGE_KEY, JSON.stringify(sealed))
    } catch {
      // Unsealed payloads still restore; sealing is best-effort like the save itself.
    }
  }

  function readStash(): Record<string, unknown> {
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem(STASH_KEY) ?? '{}')
      if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) return parsed as Record<string, unknown>
    } catch {
      // Unreadable stash: start without one.
    }
    return {}
  }

  function writeStash(stash: Record<string, unknown>): void {
    try {
      if (Object.keys(stash).length === 0) localStorage.removeItem(STASH_KEY)
      else localStorage.setItem(STASH_KEY, JSON.stringify(stash))
    } catch {
      // Quota or unavailable storage: only the switch-back restore is lost.
    }
  }

  /**
   * Keep the loaded aircraft's entries before another aircraft replaces them.
   * Call before loading the other profile. During a demo the saved plan is
   * the stored payload, not the edited copy on screen.
   */
  function stashCurrent(): void {
    const mbStore = useMassBalanceStore()
    const id = mbStore.aircraft?.id
    if (!id) return
    let payload: unknown = buildPayload()
    if (!payload && mbStore.isDemoActive) {
      try {
        const raw = localStorage.getItem(STORAGE_KEY)
        payload = raw === null ? null : JSON.parse(raw)
      } catch {
        payload = null
      }
    }
    if (!payload) return
    // Entries equal to the reset baseline (e.g. just cleared) are nothing to bring back.
    const loadPoints = mbStore.aircraft?.loadPoints ?? []
    const baseline = (index: number): number =>
      Math.max(loadPoints[index]?.defaultQuantity ?? 0, loadPoints[index]?.fuelTank?.unusableFuel ?? 0)
    const stations = (payload as SessionPayload).stations
    if (stations && stations.every((st) => st.weight === baseline(st.index))) return
    cancelPendingSave()
    writeStash({ ...readStash(), [id]: payload })
  }

  /**
   * The stashed payload of one aircraft, removed from the stash. It passes the
   * same migration and validation as a reloaded session; anything invalid is dropped.
   */
  function takeStashed(aircraftId: string): SessionPayload | null {
    const stash = readStash()
    if (!(aircraftId in stash)) return null
    const entry = stash[aircraftId]
    delete stash[aircraftId]
    writeStash(stash)
    const outcome = migrateSessionPayload(entry)
    return outcome.kind === 'migrated' && outcome.payload.aircraftId === aircraftId ? outcome.payload : null
  }

  /** Drop every stashed aircraft payload (explicit "clear entries" action). */
  function clearStash(): void {
    try {
      localStorage.removeItem(STASH_KEY)
    } catch {
      // Best-effort, like clearSession().
    }
  }

  /**
   * Schedule a debounced save.  Clears any pending timer before setting a new one.
   */
  function _scheduleSave(): void {
    if (_debounceTimer !== null) {
      clearTimeout(_debounceTimer)
    }
    _debounceTimer = setTimeout(() => {
      _debounceTimer = null
      saveSession()
    }, DEBOUNCE_MS)
  }

  function flushPendingSave(): void {
    if (_debounceTimer === null) return
    cancelPendingSave()
    saveSession()
  }

  // A reload or close inside the debounce window must not bring back the superseded entry.
  window.addEventListener('pagehide', flushPendingSave)
  onScopeDispose(() => window.removeEventListener('pagehide', flushPendingSave))

  /**
   * Cancel any pending debounced save **without** removing the persisted
   * payload. Unlike {@link clearSession}, the stored key is left in place.
   *
   * Used ahead of a Delete-All-Data wipe (REQ-SYS-014): the wipe's own storage
   * sweep removes and *reports* the session key, so the only coordination
   * needed here is to stop a queued autosave from re-writing the key after the
   * wipe — leaving the key present means the sweep still counts it.
   */
  function cancelPendingSave(): void {
    if (_debounceTimer !== null) {
      clearTimeout(_debounceTimer)
      _debounceTimer = null
    }
  }

  /**
   * Remove any persisted payload from `localStorage`.
   * Called on aircraft switch or explicit session reset.
   */
  function clearSession(): void {
    if (_debounceTimer !== null) {
      clearTimeout(_debounceTimer)
      _debounceTimer = null
    }
    try {
      localStorage.removeItem(STORAGE_KEY)
    } catch {
      // Ignore storage errors — clearing is best-effort.
    }
  }

  /**
   * Read, migrate, validate, and return the persisted session payload.
   *
   * Returns `null` when:
   *  - `localStorage` is empty or the key is absent (no notification — there
   *    was nothing to restore in the first place).
   *  - JSON parse fails: storage is cleared and a `corrupt`
   *    {@link SessionDropNotification} is emitted so the pilot learns the
   *    saved session could not be restored.
   *  - The stored payload's version is *newer* than this build can read
   *    (PWA-cache rollback). The payload is dropped, storage is cleared,
   *    and an `unsupported-future-version` drop notification is emitted on
   *    {@link lastDropNotification}.
   *  - The stored payload fails migration / Zod validation. Storage is
   *    cleared and a `corrupt` drop notification is emitted.
   */
  async function restoreSession(): Promise<SessionPayload | null> {
    lastDropNotification.value = null
    publishDrop(null)

    let raw: string | null = null
    try {
      raw = localStorage.getItem(STORAGE_KEY)
    } catch {
      return null
    }

    if (raw === null) {
      return null
    }

    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      // Storage held a string that was not valid JSON — treat the same as a
      // corrupt migration outcome (clear + notify) so the pilot sees one
      // unified INFO message rather than the silent-clear behaviour.
      clearSession()
      lastDropNotification.value = buildDropNotification('corrupt', 0)
      publishDrop(lastDropNotification.value)
      return null
    }

    const { state, body } = await inspect(parsed)
    if (state === 'tampered') {
      clearSession()
      lastDropNotification.value = buildDropNotification('tampered', 0)
      publishDrop(lastDropNotification.value)
      return null
    }
    const outcome = migrateSessionPayload(body)

    if (outcome.kind === 'migrated') {
      return outcome.payload
    }

    // Drop path — either unsupported-future-version (PWA cache rollback) or
    // corrupt (Zod / migration failure). In both cases we clear storage so
    // the same drop is not re-emitted on every reload and surface a single
    // INFO notification for the UI to render. The pilot is not silently
    // deprived of context — they learn the saved session was not restored
    // and a fresh session was started.
    clearSession()
    lastDropNotification.value = buildDropNotification(outcome.kind, outcome.storedVersion)
    publishDrop(lastDropNotification.value)
    return null
  }

  /**
   * Consume and clear the most recent drop notification. Returns `null` when
   * the last `restoreSession()` did not drop a payload. Callers that surface
   * INFO toasts should invoke this once after restoring.
   */
  function consumeDropNotification(): SessionDropNotification | null {
    const n = lastDropNotification.value
    lastDropNotification.value = null
    return n
  }

  /** The pilot dismissed the restore notice: remove it from the shared interface. */
  function dismissDropNotification(): void {
    lastDropNotification.value = null
    publishDrop(null)
  }

  // ── Watchers ──────────────────────────────────────────────────────────────

  /**
   * Watch station weights and active category; schedule a debounced save on
   * any change.  Uses a lazy watch so the initial state is not saved before
   * the aircraft profile has been fully loaded.
   *
   * Idempotent — calling a second time (e.g. on view remount) is a no-op so
   * watchers do not stack and trigger duplicate saves on every mutation.
   */
  function startWatching(): void {
    if (_watching) return
    _watching = true
    const mbStore = useMassBalanceStore()

    // Watch for aircraft switch → clear prior session data.
    watch(
      () => mbStore.aircraft?.id,
      (newId, oldId) => {
        if (oldId !== undefined && newId !== oldId) {
          clearSession()
        }
      },
    )

    // Watch station weights and category → debounced save.
    //
    // The getter projects only the four station fields the payload needs
    // (`index`, `weight`, `touched`, `verified`, `imported`) plus `activeCategory`.
    // Because `.map(...)` returns a fresh array reference on every reactive
    // tick, Vue compares old vs new by reference and fires whenever any
    // tracked property changes — `deep: true` adds a redundant per-tick
    // traversal of that already-shallow projection. On low-end iPads we
    // measured the deep traversal accounting for ~30% of the watcher's
    // per-keystroke cost in a 6-station setup, with no observable correctness
    // improvement. The flat projection plus the default reference comparison
    // covers every change path the previous deep watch did.
    //
    // INVARIANT: the getter body MUST remain an inline `.map()` call — do NOT
    // replace it with a `computed()` or any other memoised form. The correctness
    // of omitting `deep: true` depends on a *new* object reference being
    // produced on every reactive tick. A memoised getter returns the same
    // reference when its inputs are unchanged, so Vue's default equality check
    // would suppress the watcher callback and autosave would silently stop
    // firing on station mutations. There is no type error or test failure that
    // catches this — only the inline form is safe here.
    //
    // Re-profile if the station count grows (>20) or fields are added to the payload.
    watch(
      () => ({
        stations: mbStore.stations.map((s) => ({ index: s.index, weight: s.weight, touched: s.touched, verified: s.verified, imported: s.imported, estimated: s.estimated })),
        activeCategory: mbStore.activeCategory,
      }),
      () => {
        if (mbStore.aircraft) {
          _scheduleSave()
        }
      },
    )
  }

  return {
    saveSession,
    stashCurrent,
    takeStashed,
    clearStash,
    cancelPendingSave,
    flushPendingSave,
    clearSession,
    restoreSession,
    consumeDropNotification,
    dismissDropNotification,
    lastDropNotification,
    startWatching,
  }
})
