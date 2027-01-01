<script setup lang="ts">
import { rangeText } from '@/modules/weather/range-text'
import { formatWhen } from '@/shared/i18n/date-text'
import { useWeatherInputsStore } from '@/modules/weather/stores/weather-inputs.store'
import { resolveWind } from '@/core/logic/weather-inputs'
import WeatherPanel from '@/modules/weather/WeatherPanel.vue'
import FlightSection from '@/modules/flight-plan/FlightSection.vue'
import { useFlightPlanStore } from '@/modules/flight-plan/stores/flight-plan.store'
import { useAlternateWeatherStore, useDestinationWeatherStore } from '@/modules/weather/stores/weather-inputs.store'
import AdvancedSection from '@/shared/components/AdvancedSection.vue'
import AnswerLine from '../components/AnswerLine.vue'
import DecisionView from '../components/DecisionView.vue'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import { hasManualRunwayDraftContent, MANUAL_RUNWAY_RECORD_VERSION, type ManualRunway } from '@/core/logic/manual-runway'
import { requiresOccupancy, resolveStationKind } from '@/core/logic/station-kind'
import { normalizeMassToKg, parseSourceUnit } from '@/core/logic/unit-normalization'
import { computed, nextTick, onBeforeUnmount, onMounted, onScopeDispose, ref, watch, shallowRef } from 'vue'
import { useRouter } from 'vue-router'
import { formatNumber, translate, useI18n } from '@/shared/i18n/translate'
import type { MessageKey } from '@/shared/i18n/catalogue'
import type { ManualRunwayRecord } from '@/core/logic/manual-runway'
import { localizeNumberText } from '@/shared/i18n/number-text'
import { notificationText } from '@/shared/i18n/notification-text'
import { useLoadedUnitPreferences } from '@/modules/performance/stores/unit-preferences.store'
import { stationPayload, useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import { AircraftContextSchema } from '@/modules/mass-balance/data/aircraft-context.schema'
import {
  OCCUPANT_PRESET_MASSES_KG,
  OCCUPANT_PRESET_MASSES_LB,
} from '@/modules/mass-balance/data/occupant-presets'
import { mapFleetProfileToContext } from '@/modules/mass-balance/services/fleet-profile.mapper'
import { useFleetStore } from '@/modules/aircraft/stores/fleet.store'
import { useWorkspaceStore } from '@/modules/sync/workspace.store'
import { useAuthStore } from '@/modules/sync/auth.store'
import { getSyncApiUrl } from '@/shared/sync/sync-config'
import FlightPlansPanel, { type OpenOutcome } from '@/modules/sync/FlightPlansPanel.vue'
import { buildPlanData, checkReopen, type FlightPlanRecord } from '@/modules/sync/flight-plan.service'
import { useActiveAircraftStore } from '@/modules/aircraft/stores/active-aircraft.store'
import { useSessionPersistenceStore } from '@/stores/session-persistence.store'
import { useFlightPrepDraftStore } from '@/stores/flightprep-draft.store'
import { useFlightPrepDraft } from '@/shared/composables/useFlightPrepDraft'
import type { AircraftProfile } from '@/core/adapters/aircraft.schema'
import type { SessionDropNotification } from '@/stores/session-persistence.store'
import {
  VERIFICATION_VALIDITY_DAYS,
  evaluateVerificationFreshness,
  type VerificationFreshness,
} from '@/core/logic/profile-verification'
import { FUEL_UNIT_LABELS, useFuelPlanning } from '@/modules/fuel-endurance/services/use-fuel-planning'
import { ENERGY_WARNING_IDS, useElectricPlanning } from '@/modules/fuel-endurance/services/use-electric-planning'
import { useNotificationsStore } from '@/stores/notifications.store'
import ElectricEnergyCard from '@/modules/fuel-endurance/components/ElectricEnergyCard.vue'
import FuelEnduranceCard from '@/modules/fuel-endurance/components/FuelEnduranceCard.vue'
import InputGroupCard from '@/modules/mass-balance/components/InputGroupCard.vue'
import MassStationInput from '@/modules/mass-balance/components/MassStationInput.vue'
import CGEnvelopeChart from '@/modules/mass-balance/components/CGEnvelopeChart.vue'
import MbPrintPreview from '@/modules/export/MbPrintPreview.vue'
import { aerodromeAppendix, fuelAppendix } from '@/modules/export/briefing-appendix'
import { obstacleMethod } from '@/modules/performance/services/obstacle-constraint'
import { localDecimal } from '@/modules/weather/weather-text'
import { decisionView } from '@/core/logic/decision-view'
import { massToDisplay } from '@/core/logic/mb-display-units'
import { formatNumberUp } from '@/modules/performance/services/performance-presentation'
import { buildDecisionViewInput, runwayDraftMissing, WITHIN_LIMITS, type LandingContext, type DecisionContext, type RunwayContext } from '../services/decision-view-input'
import { captionLine, describeDecisionBlocks, markEstimatedFuelRows, markEstimatedRunwayRows, type DisplayBlock, type DisplayRow } from '../services/decision-view-format'
import { useReturnFlight } from '../composables/use-return-flight'
import ReturnFlightPanel from '../components/ReturnFlightPanel.vue'
import CarriedConditionsNote from '../components/CarriedConditionsNote.vue'
import HandoverExchange from '@/modules/export/HandoverExchange.vue'
import CorrectionSourcePanel from '@/modules/performance/components/CorrectionSourcePanel.vue'
import { buildFlightPrepJson, downloadFlightPrepJson } from '@/modules/export/flight-prep-json'
import UnverifiedExportGate from '@/modules/export/UnverifiedExportGate.vue'
import { exportUnverifiedGate, unverifiedEntries } from '@/modules/export/export-gate'
import { downloadHandoverFile } from '@/modules/export/handover-file'
import { buildHandoverFile, handoverMismatch, parseHandoverFile } from '@/core/logic/handover'
import TrainingReview from '@/modules/training/TrainingReview.vue'
import ReviewBadge from '@/modules/training/ReviewBadge.vue'
import { useReviewStatus } from '@/modules/training/use-review-status'
import { manualPlanInputs } from '@/modules/training/plan-inputs'
import { OPERATIONS } from '@/core/logic/performance.correction-sources'
import { useTrainingStore } from '@/modules/training/training.store'
import { canonicalJson, reviewedProfile } from '@/core/logic/training-review'
import { TrainingPlanSchema, type TrainingPlan } from '@/core/domain/training-review.schema'
import AnnotationPanel from '@/modules/annotations/AnnotationPanel.vue'
import { useAnnotationStore } from '@/modules/annotations/annotation.store'
import ResultSummary from '@/modules/mass-balance/components/ResultSummary.vue'
import { useConnectivityStore } from '@/modules/connectivity/connectivity.store'
import WindLimitsSummary from '@/modules/aircraft/components/WindLimitsSummary.vue'
import ForecastSelection from '@/modules/weather/components/ForecastSelection.vue'
import FlightTimes from '@/modules/flight-plan/components/FlightTimes.vue'
import { plannedTimes } from '@/modules/flight-plan/services/planned-times'
import { describeSource, observationMisfit, weatherMarkLine } from '@/modules/weather/plan-time'
import { stationNote } from '@/modules/weather/station-note'
import { withWeatherStation } from '@/core/logic/aerodrome-library'
import { parseDecimalNumber } from '@/core/logic/decimal-text'
import ConfirmDialog from '@/shared/components/ConfirmDialog.vue'
import UndoToast from '@/shared/components/UndoToast.vue'
import NewPreparationAction from '@/shared/components/NewPreparationAction.vue'
import { assessLegWindLimits } from '@/core/logic/wind-limits'
import { computeWindComponents, correctionWindComponents, runwayWindReferences, type WindComponentInput } from '@/core/logic/wind-components'
import FlightPrepPerformance from '@/modules/performance/components/FlightPrepPerformance.vue'
import { usePerformanceStep, type PerformanceStepContext } from '@/modules/performance/composables/performance-step'
import { flightPrepMassSources } from '@/modules/performance/services/flight-prep-masses'
import { coreMessageText, errorText } from '@/shared/i18n/localized'


const { t, n, locale } = useI18n()
const resultUnits = useLoadedUnitPreferences()
const catalogueError = ref<string | null>(null)

/**
 * One-shot INFO banner shown when a persisted session payload could not be
 * restored on the most recent full reload (PWA-cache rollback / corrupt
 * payload). Drained from `sessionPersistenceStore.consumeDropNotification()`
 * after `restoreSession()` runs. The pilot dismisses it to acknowledge that
 * a fresh session was started. Refs #259, #353 review feedback.
 */
const sessionDropBanner = ref<SessionDropNotification | null>(null)

function dismissSessionDropBanner(): void {
  sessionDropBanner.value = null
  sessionPersistenceStore.dismissDropNotification()
}

// ---------------------------------------------------------------------------
// Store connection (single source of truth)
// ---------------------------------------------------------------------------

const store = useMassBalanceStore()
const fuelPlanning = useFuelPlanning()
const electricPlanning = useElectricPlanning()
const annotationStore = useAnnotationStore()
const fleetStore = useFleetStore()
const workspaces = useWorkspaceStore()
/** The aircraft the pilot can pick: the selected organization's fleet, else the local fleet. */
const fleetProfiles = computed<AircraftProfile[]>(() =>
  workspaces.orgActive ? workspaces.orgProfiles : fleetStore.profiles,
)
const activeAircraftStore = useActiveAircraftStore()
const sessionPersistenceStore = useSessionPersistenceStore()
function isOccupantStation(index: number): boolean {
  const lp = store.aircraft?.loadPoints[index]
  return !!lp && resolveStationKind(lp) === 'occupant'
}
function isOptionalOccupant(index: number): boolean {
  const lp = store.aircraft?.loadPoints[index]
  return !!lp && resolveStationKind(lp) === 'occupant' && !requiresOccupancy(lp)
}

const mbSource = computed(() => ({
      state: store.uiState,
      ready: fleetStore.fleetLoadState === 'READY' && !pendingSelection.value,
      aircraft: store.aircraft,
      profile: fleetProfiles.value.find(p => p.id === store.aircraft?.id) ?? null,
      category: store.activeCategoryDef,
      stations: store.availableStations,
      result: store.lastResult,
      chartEnvelope: store.activeEnvelopeSI,
      tripArrival: store.aircraft?.powertrain === 'electric' ? null : fuelPlanning.tripArrivalPoint.value,
      notifications: store.notifications,
      fuel: store.aircraft?.powertrain === 'electric' ? undefined : fuelPlanning.presentation.value,
      energy: store.aircraft?.powertrain === 'electric' ? electricPlanning.presentation.value : undefined,
    }))

const router = useRouter()

// ---------------------------------------------------------------------------
// Fleet projections
// ---------------------------------------------------------------------------

const isFleetLoading = computed(() => fleetStore.fleetLoadState === 'LOADING')
const isFleetError = computed(() => fleetStore.fleetLoadState === 'ERROR')
const hasFleet = computed(
  () => fleetStore.fleetLoadState === 'READY' && fleetProfiles.value.length > 0,
)
const isFleetEmpty = computed(
  () => fleetStore.fleetLoadState === 'READY' && fleetProfiles.value.length === 0,
)

// Draft-aware aircraft picker. The legacy alphabetical-only
// list let a pilot pick an unverified Draft envelope with no grouping or guard.
// The picker now: groups options into Verified / Draft <optgroup>s, surfaces the
// last-used airframe in its own group at the top for quick re-selection, marks
// Drafts with a destructive `[Draft]` tag, and routes a Draft selection through
// an inline WARN-AC-002 acknowledgement before the profile is loaded for
// computation (H-011 mitigation).
//
// A Verified profile whose sign-off has *expired* — aged past the validity
// window or bound to a weighing report that has since changed — is treated as
// unverified at this Go/No-Go entry point (REQ-AC-007): it is marked `[Expired]`
// destructively and routed through the same inline acknowledgement before load,
// so an expired envelope can never reach the M&B store silently. The same gate
// guards the on-mount auto-load / session-restore path below.

function byRegistration(a: AircraftProfile, b: AircraftProfile): number {
  return a.registration.localeCompare(b.registration)
}

/** Freshness of a profile's verification, evaluated against the current date. */
function freshnessFor(profile: AircraftProfile): VerificationFreshness {
  return evaluateVerificationFreshness(profile, new Date())
}

/** A Verified profile whose sign-off is expired/stale and must be re-verified before use. */
function isExpiredVerified(profile: AircraftProfile): boolean {
  return profile.status === 'verified' && freshnessFor(profile).requiresReverification
}

/** The last-used airframe (the active aircraft), pinned at the top of the picker. */
const lastUsedProfile = computed<AircraftProfile | null>(() => {
  const id = activeAircraftStore.activeProfile?.id
  if (!id) return null
  return fleetProfiles.value.find((p) => p.id === id) ?? null
})

/** Verified fleet profiles, alphabetical by registration. */
const verifiedProfiles = computed(() =>
  fleetProfiles.value.filter((p) => p.status === 'verified').sort(byRegistration),
)

/** Draft fleet profiles, alphabetical by registration. */
const draftProfiles = computed(() =>
  fleetProfiles.value.filter((p) => p.status === 'draft').sort(byRegistration),
)

/** Option label — keeps the `[Draft]` suffix the E2E suite asserts on; an expired Verified profile is marked `[Expired]`. */
function optionLabel(aircraft: AircraftProfile): string {
  const base = `${aircraft.registration} — ${aircraft.manufacturer} ${aircraft.model}`
  if (aircraft.status === 'draft') return `${base} [${t('mb.aircraft.tagDraft')}]`
  if (isExpiredVerified(aircraft)) return `${base} [${t('mb.aircraft.tagExpired')}]`
  return base
}

/**
 * Why a selection must be acknowledged before it loads into the M&B store:
 * `draft` (unverified) or an expired Verified sign-off (aged / source-changed),
 * which REQ-AC-007 requires be surfaced as unverified for safety-critical use.
 */
type PendingReason = 'draft' | 'expired-aged' | 'expired-source-changed'

interface PendingSelection {
  readonly profile: AircraftProfile
  readonly reason: PendingReason
}

/** A selection awaiting the pilot's inline acknowledgement before load (H-011, REQ-AC-005/007). */
const pendingSelection = ref<PendingSelection | null>(null)

// The <select> normally mirrors the loaded aircraft and snaps back to it while
// a draft/expired pick is awaiting acknowledgement (so a stray tap can't appear
// to silently switch the airframe). But when arriving from the wizard's
// "Start flight prep" with no aircraft yet loaded, falling back to the pending
// profile keeps the dropdown in lockstep with the ack banner — the pilot sees
// the registration they just saved, instead of a blank "— choose aircraft —".
const selectedAircraftId = computed<string>(() => {
  if (store.aircraft?.id) return store.aircraft.id
  return pendingSelection.value?.profile.id ?? ''
})

/**
 * A restored session payload held back until its (expired/draft) profile is
 * acknowledged. Applied on confirm; discarded — with the stale session — on cancel.
 */
const pendingRestoredPayload = ref<Awaited<ReturnType<
  typeof sessionPersistenceStore.restoreSession
>> | null>(null)

/** Reason a profile must be gated before load, or null when it may load directly. */
function guardReasonFor(profile: AircraftProfile): PendingReason | null {
  if (profile.status === 'draft') return 'draft'
  const f = freshnessFor(profile)
  if (f.state === 'expired-aged' || f.state === 'expired-source-changed') return f.state
  return null
}

/** Heading + body for the inline acknowledgement, derived from the pending reason. */
const pendingAck = computed(() => {
  const p = pendingSelection.value
  if (!p) return null
  const reg = p.profile.registration
  if (p.reason === 'draft') {
    return {
      heading: t('mb.ack.draftHeading'),
      body: t('mb.ack.draftBody', { reg }),
    }
  }
  if (p.reason === 'expired-source-changed') {
    return {
      heading: t('mb.ack.expiredHeading'),
      body: t('mb.ack.changedBody', { reg }),
    }
  }
  return {
    heading: t('mb.ack.expiredHeading'),
    body: t('mb.ack.agedBody', { reg, days: n(VERIFICATION_VALIDITY_DAYS) }),
  }
})

// ---------------------------------------------------------------------------
// Stacking sticky strips (REQ-UI-SCROLL)
// ---------------------------------------------------------------------------
//
// Why a single fixed-position stack instead of per-card `position: sticky`?
// - `position: sticky` is bounded by the nearest scrolling ancestor's content
//   area. As soon as the pilot scrolls past the bottom of a card, that card's
//   sticky header un-pins and disappears. So once you're deep inside card 02,
//   card 01's strip is gone — the breadcrumb of past widgets evaporates.
// - iOS Safari adds a known stacking-context defect when stacking multiple
//   `position: sticky` siblings with custom z-index — the wrong header paints
//   on top mid-scroll, looking like a title is "weirdly floating in front".
//
// The fix: render ONE fixed stack at the top of the viewport that mirrors the
// title + badge of every card the pilot has scrolled past. Each card keeps
// its own in-flow (non-sticky) header for the full-height rendering when
// it's in view. Tapping a strip smooth-scrolls the page back to that card
// with a custom eased animation so it feels natural — not the snap-fast
// `scrollIntoView({behavior: 'smooth'})` that Safari produces.
//
// The stack is one `--prep-sticky-h` row pinned below the app header
// (`--nav-header-height`); every card docks at `navHeader + STRIP_HEIGHT_PX`.

interface CardMeta {
  id: string
  badge: string
  title: string
}

function shortCardTitle(id: string): string {
  switch (id) {
    case 'flight': return t('mb.card.short.flight')
    case 'aircraft': return t('mb.card.short.aircraft')
    case 'mb': return t('mb.card.short.mb')
    case 'fuel': return isElectric.value ? t('mb.card.short.energy') : t('mb.card.short.fuel')
    case 'weather': return t('mb.card.short.weather')
    case 'summary': return t('mb.card.short.summary')
    default: return t('mb.card.short.performance')
  }
}

const CARD_ORDER = computed<readonly CardMeta[]>(() => [
  { id: 'flight', badge: '01', title: t('mb.card.flight') },
  { id: 'aircraft', badge: '02', title: t('mb.card.aircraft') },
  { id: 'mb', badge: '03', title: t('mb.card.mb') },
  { id: 'fuel', badge: '04', title: energySectionTitle.value },
  { id: 'weather', badge: '05', title: t('mb.card.weather') },
  { id: 'performance', badge: '06', title: t('mb.card.performance') },
  { id: 'summary', badge: '07', title: t('mb.card.summary') },
  // `title` follows the electric/combustion discriminator so the sticky
  // strip chip reads "Energy & Endurance" on a Velis Electro profile.
])

/** Section links in the pilot's order; the sticky strip and the link row share it. */
const sectionLinks = computed(() => CARD_ORDER.value.filter(card => card.id !== 'summary' || store.aircraft).map(card => ({ id: `prep-card-${card.id}`, label: card.title })))

/** Scrolls so a card sits just under the pinned strip; instant, so a reload lands on it. */
function jumpToCard(id: string, target = `prep-card-${id}`): void {
  const el = document.getElementById(target)
  if (!el) return
  const covered = isPhone() ? PHONE_JUMP_GAP_PX : getNavHeaderHeightPx() + STRIP_HEIGHT_PX
  window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - covered)
}

function editFlight(): void {
  jumpToCard('flight')
}

// A complete flight opens on the answers; an incomplete one stays on the Flight step. Only the
// opening counts: once the pilot touches the page, later completion never moves it.
let answerOpeningArmed = false
let answerOpeningTimer: ReturnType<typeof setTimeout> | null = null
const OPENING_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const
function disarmAnswerOpening(): void {
  answerOpeningArmed = false
  if (answerOpeningTimer !== null) clearTimeout(answerOpeningTimer)
  answerOpeningTimer = null
  // The timer can outlive the document when a view is torn down without unmounting.
  if (typeof window === 'undefined') return
  for (const name of OPENING_EVENTS) window.removeEventListener(name, disarmAnswerOpening)
}
function armAnswerOpening(): void {
  if (typeof window === 'undefined') return
  answerOpeningArmed = true
  for (const name of OPENING_EVENTS) window.addEventListener(name, disarmAnswerOpening, { passive: true })
  answerOpeningTimer = setTimeout(disarmAnswerOpening, 5000)
}

/** Strip height in px — kept in sync with --prep-sticky-h (2.75rem @16px). */
const STRIP_HEIGHT_PX = 44

// On phones the header, and its connectivity status, scroll away; the bar then says when the browser is offline.
const { online } = useConnectivityStore()

/** Phones have no fixed top chrome: steps, Summary and Briefing Pack share one bar above the navigation. */
const PHONE_QUERY = '(max-width: 767.98px)'
/** Breathing room above a card that a phone jump lands on. */
const PHONE_JUMP_GAP_PX = 8

function isPhone(): boolean {
  return window.matchMedia?.(PHONE_QUERY).matches ?? false
}

/** Per-card sticky flag, keyed by `CardMeta.id`. */
const stuckMap = ref<Record<string, boolean>>({})

/**
 * Cards the pilot has scrolled past, derived from `stuckMap` and presented
 * in CARD_ORDER. Computed so a single map update on any card re-renders
 * the strip stack deterministically.
 */
const stuckCards = computed<readonly CardMeta[]>(() =>
  CARD_ORDER.value.filter((c) => stuckMap.value[c.id] === true),
)

function getNavHeaderHeightPx(): number {
  if (typeof document === 'undefined') return 56
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--nav-header-height')
  const n = Number.parseFloat(raw)
  return Number.isFinite(n) ? n : 56
}

let stickyCleanup: (() => void) | null = null

function setupStickyStackObserver(): void {
  if (typeof window === 'undefined') return
  void nextTick(() => {
    const cards = CARD_ORDER.value.map((meta) => ({
      id: meta.id,
      el: document.getElementById(`prep-card-${meta.id}`),
      offset: STRIP_HEIGHT_PX,
    }))
    let frame = 0
    const update = (): void => {
      frame = 0
      const navHeader = getNavHeaderHeightPx()
      const next: Record<string, boolean> = {}
      for (const card of cards) {
        next[card.id] = !!card.el && card.el.getBoundingClientRect().top < navHeader + card.offset
      }
      if (cards.some(card => next[card.id] !== stuckMap.value[card.id])) stuckMap.value = next
    }
    // Intersection thresholds miss tall cards and jumps across the whole viewport.
    const schedule = (): void => {
      if (!frame) frame = window.requestAnimationFrame(update)
    }
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule, { passive: true })
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule)
    for (const card of cards) if (card.el) resize?.observe(card.el)
    update()
    stickyCleanup = (): void => {
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      resize?.disconnect()
      window.cancelAnimationFrame(frame)
      stuckMap.value = {}
    }
  })
}

/**
 * Custom-duration eased scroll. The browser's
 * `scrollIntoView({behavior:'smooth'})` runs in well under 200ms on iOS
 * which the pilot perceives as a hard snap; 500ms with easeInOutCubic
 * feels natural and clearly conveys the page motion. Falls back to native
 * smooth scroll when prefers-reduced-motion is set.
 */
function smoothScrollTo(targetY: number, duration = 500): void {
  if (typeof window === 'undefined') return

  const reduceMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches

  if (reduceMotion) {
    window.scrollTo({ top: targetY, behavior: 'smooth' })
    return
  }

  const startY = window.scrollY
  const dy = targetY - startY
  if (Math.abs(dy) < 1) return
  const t0 = performance.now()

  const step = (now: number): void => {
    const t = Math.min(1, (now - t0) / duration)
    // easeInOutCubic
    const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
    window.scrollTo(0, startY + dy * eased)
    if (t < 1) window.requestAnimationFrame(step)
  }

  window.requestAnimationFrame(step)
}

/**
 * Whether a strip should carry the green left-accent border, mirroring
 * the in-flow card. Every card is accented except 02 while it is locked.
 */
function stripIsAccented(meta: CardMeta): boolean {
  if (meta.id === 'mb') return !viewModel.value.mbLocked
  return true
}

/** Tap a strip → smooth-scroll the page back to its owning card. */
function onStripTap(meta: CardMeta): void {
  const el = document.getElementById(`prep-card-${meta.id}`)
  if (!el) return

  if (isPhone()) {
    jumpOnPhone(el)
    return
  }

  // Cards above the tapped one keep the single strip row pinned.
  const idxInStack = stuckCards.value.findIndex((c) => c.id === meta.id)
  const navHeader = getNavHeaderHeightPx()
  const offsetFromTop = navHeader + (idxInStack > 0 ? STRIP_HEIGHT_PX : 0)

  const absTop = el.getBoundingClientRect().top + window.scrollY
  smoothScrollTo(absTop - offsetFromTop)
}

function jumpOnPhone(el: HTMLElement): void {
  smoothScrollTo(el.getBoundingClientRect().top + window.scrollY - PHONE_JUMP_GAP_PX)
}

function onSummaryTap(): void {
  const el = document.getElementById('prep-card-summary')
  if (el) jumpOnPhone(el)
}

// The newest step chip stays in view; earlier ones are a sideways swipe away.
const stepChips = ref<HTMLElement | null>(null)
watch(stuckMap, async () => {
  await nextTick()
  if (stepChips.value) stepChips.value.scrollLeft = stepChips.value.scrollWidth
})

/**
 * Map + validate a fleet profile into an AircraftContext and load it into the
 * M&B store. Returns true when the store was populated, false on validation
 * failure (a corrupt profile leaves the store in INITIAL).
 */
function loadProfileIntoStore(profile: AircraftProfile): boolean {
  const mapped = mapFleetProfileToContext(profile)
  const validation = AircraftContextSchema.safeParse(mapped)
  if (!validation.success) return false
  store.loadProfile(validation.data)
  return true
}

// ─── Fleet-load timeout escalation ───────────────────────────────────────────
//
// `fleetStore.loadAll()` reads IndexedDB, which can stall indefinitely (storage
// blocked by another tab, a quota prompt, a wedged transaction). Without a
// watchdog the pilot is left staring at a spinner with no recovery. After
// FLEET_LOAD_TIMEOUT_MS still in LOADING we flip `loadTimedOut`, which swaps the
// spinner for an actionable inline error offering Retry or a jump to the Fleet
// page. The flag is reset whenever a (re)load is kicked off or completes.

const FLEET_LOAD_TIMEOUT_MS = 10_000
const loadTimedOut = ref(false)
let loadWatchdog: ReturnType<typeof setTimeout> | null = null

function clearLoadWatchdog(): void {
  if (loadWatchdog !== null) {
    clearTimeout(loadWatchdog)
    loadWatchdog = null
  }
}

async function runFleetLoad(): Promise<void> {
  loadTimedOut.value = false
  clearLoadWatchdog()
  loadWatchdog = setTimeout(() => {
    if (fleetStore.fleetLoadState === 'LOADING') loadTimedOut.value = true
  }, FLEET_LOAD_TIMEOUT_MS)
  try {
    await fleetStore.loadAll()
  } catch {
    /* fleetLoadState surfaces the error */
  } finally {
    clearLoadWatchdog()
    loadTimedOut.value = false
  }
}

onMounted(async () => {
  armAnswerOpening()
  // Only auto-load on the first mount (initial LOADING state). If a previous
  // attempt errored, let the pilot retry explicitly via the Retry button.
  if (fleetStore.fleetLoadState === 'LOADING' && fleetProfiles.value.length === 0) {
    await runFleetLoad()
  }

  if (!store.aircraft) {
    // In-memory active aircraft survives SPA navigation but not a full reload.
    const active = activeAircraftStore.activeProfile
    if (active) {
      // An expired/draft active aircraft must be re-acknowledged as unverified
      // before it silently reloads into the Go/No-Go view (REQ-AC-007, H-011).
      const reason = guardReasonFor(active)
      if (reason) {
        pendingSelection.value = { profile: active, reason }
      } else {
        loadProfileIntoStore(active)
      }
    } else {
      // Full-reload path: attempt to restore the pilot's last session from
      // localStorage. An invalid/stale payload has already been cleared by
      // `restoreSession()`, so a null result means "start clean".
      const payload = await sessionPersistenceStore.restoreSession()
      if (payload) {
        const fleetProfile = fleetProfiles.value.find((p) => p.id === payload.aircraftId)
        if (!fleetProfile) {
          // Aircraft no longer in the fleet (deleted between sessions) —
          // discard the payload so it doesn't haunt future reloads.
          sessionPersistenceStore.clearSession()
        } else {
          const reason = guardReasonFor(fleetProfile)
          if (reason) {
            // Defer the restore behind the acknowledgement: an expired/draft
            // profile must not silently reload into the Go/No-Go view.
            pendingSelection.value = { profile: fleetProfile, reason }
            pendingRestoredPayload.value = payload
          } else if (loadProfileIntoStore(fleetProfile)) {
            activeAircraftStore.setActiveProfile(fleetProfile)
            { store.applyRestoredSession(payload); massBalanceRestored.value = true }
          } else {
            sessionPersistenceStore.clearSession()
          }
        }
      }
      // Drain any drop notification produced by `restoreSession()` and surface
      // it as a dismissible INFO banner. Without this, a dropped session would
      // silently disappear with no recovery hint for the pilot.
      sessionDropBanner.value = sessionPersistenceStore.consumeDropNotification()
    }
  }

  // Start the debounced auto-save watcher. Must run after any restoration is
  // finished so the initial default-state mutation doesn't overwrite the
  // payload we just applied. `startWatching()` is idempotent for remounts.
  sessionPersistenceStore.startWatching()

  setupStickyStackObserver()
})

// An open view must not keep presenting the superseded weighing report after
// midnight UTC; the store recalculates when the UTC day changed.
let utcDayTimer: ReturnType<typeof setTimeout> | null = null
function scheduleUtcDayRefresh(): void {
  const now = Date.now()
  const nextMidnight = (Math.floor(now / 86_400_000) + 1) * 86_400_000
  utcDayTimer = setTimeout(() => {
    store.refreshForUtcDay()
    scheduleUtcDayRefresh()
  }, nextMidnight - now + 1000)
}
function onVisibilityChange(): void {
  if (document.visibilityState === 'visible') store.refreshForUtcDay()
}
onMounted(() => {
  scheduleUtcDayRefresh()
  document.addEventListener('visibilitychange', onVisibilityChange)
})

onBeforeUnmount(() => {
  if (utcDayTimer !== null) clearTimeout(utcDayTimer)
  document.removeEventListener('visibilitychange', onVisibilityChange)
  stickyCleanup?.()
  stickyCleanup = null
  disarmAnswerOpening()
  clearLoadWatchdog()
})

function onAddAircraft(): void {
  if (router.hasRoute('fleet-new')) {
    void router.push({ name: 'fleet-new' })
  } else {
    void router.push('/fleet')
  }
}

function onRetry(): void {
  void runFleetLoad()
}

/** Escape hatch from a stalled fleet load — go manage/select aircraft directly. */
function onGoToFleet(): void {
  void router.push({ name: 'fleet' })
}

// ---------------------------------------------------------------------------
// Data bindings — direct store projections for child component props
// ---------------------------------------------------------------------------

const stations = computed(() => store.availableStations)
const firstIncompleteStation = computed(() =>
  stations.value.find((station) => station.hasError) ??
  (['UNCONFIGURED', 'UNVERIFIED'].includes(store.uiState)
    ? stations.value.find((station) => station.mandatory && (!station.touched || !station.verified))
    : undefined),
)

function focusFirstIncompleteStation(): void {
  const station = firstIncompleteStation.value
  if (station) document.getElementById(`station-${station.index}`)?.focus()
}
const notifications = computed(() => store.notifications)

// Dismissal is view-local and never persisted. It hides only the status banner
// and only while the notification set (id + message) is unchanged; any change,
// including resolution, makes the next occurrence show again.
const notificationsKey = computed(() => notifications.value.map(n => `${n.id}\u0000${n.message}`).join('\n'))
const dismissedWarningKey = ref<string | null>(null)
watch(notificationsKey, (key) => {
  if (key !== dismissedWarningKey.value) dismissedWarningKey.value = null
})
const warningBannerDismissed = computed(() => (
  store.uiState === 'WARNING' && dismissedWarningKey.value === notificationsKey.value
))
function dismissWarningBanner(): void {
  dismissedWarningKey.value = notificationsKey.value
}
const lastResult = computed(() => store.lastResult)

// one-tap preset weights for occupant (non-fuel) stations. Fuel tanks
// are scrubbed via their slider, so they get no presets. Presets are unit-aware
// so an imperial profile sees pound figures. The preset values are source-cited
// in docs/data_constants/registry.json (occupant-preset-masses-*).
function presetsForStation(stationIndex: number): readonly number[] {
  const lp = store.aircraft?.loadPoints[stationIndex]
  if (!lp || resolveStationKind(lp) !== 'occupant') return []
  const isImperial = lp.unit?.toLowerCase() === 'lb'
  return isImperial ? OCCUPANT_PRESET_MASSES_LB : OCCUPANT_PRESET_MASSES_KG
}

function passengerProfilesForStation(stationIndex: number) {
  const lp = store.aircraft?.loadPoints[stationIndex]
  const profile = activeAircraftStore.activeProfile
  return lp && profile && resolveStationKind(lp) === 'occupant' && profile.id === store.aircraft?.id
    ? profile.passengerProfiles
    : []
}

const aircraftLabel = computed(() => {
  if (!store.aircraft) return ''
  return `${store.aircraft.registration} — ${store.aircraft.manufacturer} ${store.aircraft.model}`
})

// Wind limits ride on the full active profile, not the reduced M&B
// AircraftContext — the context deliberately omits them, so read straight from
// the active-aircraft store, which is set in lockstep with the loaded profile.
const activeWindLimits = computed(() => activeAircraftStore.activeProfile?.windLimits ?? [])

const isElectric = computed(() => store.aircraft?.powertrain === 'electric')

const energySectionTitle = computed(() => (isElectric.value ? t('mb.card.energy') : t('mb.card.fuel')))


const categories = computed(
  () => store.aircraft?.certificationCategories.map((c) => c.category) ?? [],
)
const activeCategory = computed(() => store.activeCategory)

// Same SI envelope the math core uses; the raw profile envelope stays in its
// source unit (e.g. lb/in) and would not share the result points' axes.
const envelope = computed(() => store.activeEnvelopeSI)
const graphType = computed(() => store.activeCategoryDef?.graphType ?? 'arm')

// Profile limits stay in the profile's source unit (e.g. lb for `lb-in`);
// results are SI kg, so normalize here exactly as the store does before the
// calculation. Comparing kg against raw lb would misstate the limit relation.
const categoryLimits = computed(() => {
  const def = store.activeCategoryDef
  const aircraft = store.aircraft
  if (!def || !aircraft) return null
  const massUnit = parseSourceUnit(aircraft.sourceUnit)?.massUnit
  if (!massUnit) return null
  return {
    maxTakeoffMass: normalizeMassToKg(def.maxTakeoffMass, massUnit),
    maxZeroFuelMass:
      def.maxZeroFuelMass != null ? normalizeMassToKg(def.maxZeroFuelMass, massUnit) : null,
    maxLandingMass:
      def.maxLandingMass != null ? normalizeMassToKg(def.maxLandingMass, massUnit) : null,
  }
})

// Performance reuses the selected profile/category and the current masses; it
// never asks for a second aircraft or mass entry.
const flightPlan = useFlightPlanStore()
const weatherInputs = useWeatherInputsStore()
const destinationWeather = useDestinationWeatherStore()
const alternateWeather = useAlternateWeatherStore()
/** The trip time of the fuel or energy plan, from which the arrival follows. */
const tripMinutes = computed(() => {
  const raw = isElectric.value ? electricPlanning.minutes.value : fuelPlanning.method.value === 'duration' ? fuelPlanning.trip.value : ''
  const minutes = parseDecimalNumber(raw)
  return minutes !== null && minutes > 0 ? minutes : null
})
const flightTimes = computed(() => plannedTimes(flightPlan.dateTime, flightPlan.arrivalTime, tripMinutes.value,
  !isElectric.value && fuelPlanning.method.value === 'duration' ? parseDecimalNumber(flightPlan.alternateMinutes) : null))
const performanceContext = computed<PerformanceStepContext>(() => ({
  revision: JSON.stringify([store.stations, fuelPlanning.presentation.value.inputKey]),
  ready: fleetStore.fleetLoadState === 'READY' && !pendingSelection.value,
  notReadyReason: pendingSelection.value
    ? t('mb.error.pendingSelection')
    : t('mb.error.fleetNotLoaded'),
  profile: mbSource.value.profile,
  category: store.activeCategory,
  ...flightPrepMassSources({
    hasAircraft: !!store.aircraft,
    uiState: store.uiState,
    lastResult: store.lastResult,
    hasErrorNotification: store.hasErrorNotification,
    electric: isElectric.value,
    arrival: fuelPlanning.arrival.value,
    fuelReason: fuelPlanning.presentation.value.reason,
    ...(flightPlan.alternateRef ? { alternate: { fuelKg: fuelPlanning.alternateFuel({ minutes: flightPlan.alternateMinutes, fuel: flightPlan.alternateFuel, unit: flightPlan.alternateFuelUnit })?.kg ?? null } } : {}),
  }),
}))
const windInput = ref<WindComponentInput>({ runwayHeading: '', windDirection: '', windSpeed: '', unit: 'kt', gustSpeed: '', runwayReference: 'not-stated', windReference: 'not-stated', variation: '' })
const componentWind = computed(() => {
  const runway = runwayStore.current?.record.runway
  const entered = resolveWind({ ...windInput.value, gustSpeed: windInput.value.gustSpeed ?? '' }, weatherInputs.wind)
  const metar = weatherInputs.currentMetarWind
  const fallback = entered.source === 'none' && metar && runway?.icao === metar.station ? metar : null
  const retrieved = fallback !== null || (entered.source === 'weather' && weatherInputs.windFieldSource('windDirection') !== null)
  return { runway, entered, metar, fallback, windReference: retrieved ? 'true' as const : weatherInputs.windReference }
})
const performanceStep = usePerformanceStep(() => performanceContext.value, undefined, () => windInput.value, { destinationLeg: true })
// Reported by the forecast tool, which lives inside the closed area but keeps its own entries.
const forecastToolActive = ref(false)
const moreToolsActive = computed(() => forecastToolActive.value || !!performanceStep.manualConfiguration.value || !!handoverNotice.value)
// Each module replaces its own key on every recalculation; an emptied list clears it, so reset,
// aircraft switch and invalidation need no separate path.
const sharedNotifications = useNotificationsStore()
watch(() => store.notifications, (list) => {
  sharedNotifications.replace('massBalance', list.filter(n => !ENERGY_WARNING_IDS.includes(n.id)))
}, { immediate: true, flush: 'sync' })
// Input-validation errors are derived from the entries and published beside the energy warnings,
// for the active planner only; they are not stored in the Mass & Balance list.
watch(
  () => [store.notifications, isElectric.value ? electricPlanning.validationNotifications.value : fuelPlanning.validationNotifications.value] as const,
  ([list, validation]) => sharedNotifications.replace('fuelEnergy', [...list.filter(n => ENERGY_WARNING_IDS.includes(n.id)), ...validation]),
  { immediate: true, flush: 'sync' },
)
onScopeDispose(() => (['massBalance', 'fuelEnergy'] as const).forEach(m => sharedNotifications.clear(m)))
const windCompared = ref(false)
const unavailableAssessments = computed(() => [
  // The Briefing Pack is an English document; these names stay English whatever the app language.
  ...(!store.lastResult || store.hasErrorNotification || !performanceContext.value.ready ? [translate('mb.card.mb', undefined, 'en')] : []),
  ...((isElectric.value ? electricPlanning.presentation.value.reason : fuelPlanning.presentation.value.reason) ? [translate(isElectric.value ? 'mb.card.energy' : 'mb.card.fuel', undefined, 'en')] : []),
  ...performanceStep.presentation.value.groups.filter(group => group.status !== 'success').map(group => `${group.title} performance`),
  ...(performanceContext.value.profile?.windLimits?.length && (!windCompared.value
    || performanceStep.windLimitLegs.value.some(leg => assessLegWindLimits(leg, performanceContext.value.profile?.windLimits).notChecked)) ? ['Wind limits'] : []),
])
const draftStore = useFlightPrepDraftStore()
const flightPrepDraft = useFlightPrepDraft(fuelPlanning, performanceStep, electricPlanning)
/** True when the Mass & Balance loading came back from the stored session. */
const massBalanceRestored = ref(false)
const showDraftBanner = computed(() => draftStore.restored !== null || massBalanceRestored.value)
const showClearDraftConfirm = ref(false)

async function onConfirmClearDraft(): Promise<void> {
  showClearDraftConfirm.value = false
  flightPrepDraft.clearDraft()
  returnFlight.discard()
  sessionPersistenceStore.clearStash()
  store.resetPayload()
  massBalanceRestored.value = false
  // After the autosave watcher has seen the reset, so it cannot store the session again.
  await nextTick()
  sessionPersistenceStore.clearSession()
}

const runwayStore = useManualRunwayStore()

/** Conditions whose full label would break the one-line note. */
const NOTE_CONDITIONS: Readonly<Record<string, MessageKey>> = {
  'standing-water': 'mb.note.standingWater', 'dry-short-grass': 'mb.note.shortGrassDry', 'long-grass': 'mb.note.longGrass',
  'wet-grass': 'mb.note.wet', 'soft-ground': 'mb.note.softGround', 'damaged-turf': 'mb.note.damagedTurf',
  slush: 'mb.note.slush', 'snow-ice': 'mb.note.snowIce', 'wet-unpaved': 'mb.note.wet', 'wet-soft-ground': 'mb.note.wetSoft',
}

/** The one-line condition note of a leg: runway, wind component along it, temperature and surface; unknown parts are left out. */
function legNote(place: string | null, headwindKt: number | null, temperature: string | null, runway: ManualRunwayRecord['runway'] | undefined): string {
  const wind = headwindKt === null ? null
    : t(headwindKt < 0 ? 'mb.note.tailwind' : 'mb.note.headwind', { kt: localizeNumberText(String(Math.abs(headwindKt))) })
  let surface: string | null = null
  if (runway) {
    const { type, condition } = runway.surface
    const short = NOTE_CONDITIONS[condition]
    surface = `${t(type === 'paved' ? 'mb.decision.surfacePaved' : type === 'grass' ? 'mb.decision.surfaceGrass' : 'mb.decision.surfaceOther')}, ${
      short ? t(short) : locale.value === 'de' ? t(`apt.cond.${condition}` as MessageKey) : condition}`
  }
  return [place, wind, temperature ? localDecimal(temperature.replace(/[.,]0(?= )/, '')) : null, surface].filter(Boolean).join(' · ')
}

/** The same station limit the store warns about, in the unit the station is entered in. */
const stationOverloads = computed(() => store.availableStations.flatMap((station) => {
  const point = store.aircraft?.loadPoints[station.index]
  return point?.operationalLimit != null && station.weight > point.operationalLimit
    ? [{ index: station.index, name: station.name, value: station.weight, limit: point.operationalLimit, unit: point.unit || parseSourceUnit(store.aircraft?.sourceUnit ?? '')?.massUnit || '' }]
    : []
}))

/** The first station whose entry is empty or was rejected; the decision view names it. */
const emptyStation = computed(() => store.availableStations.find((station) => !Number.isFinite(station.weight)))

/** Where the input that keeps taxi fuel from being assigned to the tanks is entered. */
const taxiBlocker = computed(() => store.taxiBlocker === null ? null
  : store.taxiBlocker === 'burn sequence' ? { label: 'burn sequence', anchor: 'fe-sequence' }
  : store.taxiBlocker === 'taxi fuel' ? { label: 'taxi fuel', anchor: 'fe-taxi' }
  : { label: 'fuel on board', anchor: firstIncompleteStation.value ? `station-${firstIncompleteStation.value.index}` : 'prep-card-mb' })

const decisionBlocks = computed(() => {
  const step = performanceStep
  const presentation = step.presentation.value
  const category = store.activeCategoryDef
  const limits = categoryLimits.value
  const entries = {
    directTrip: fuelPlanning.directTripFuel.value, consumption: fuelPlanning.consumption.value,
    trip: fuelPlanning.trip.value, reserve: fuelPlanning.reserve.value,
  }
  const arrival = fuelPlanning.arrival.value
  const fuelOk = fuelPlanning.fuel.value
  const need = fuelPlanning.need.value
  const alternateFuel = fuelPlanning.alternateFuel({ minutes: flightPlan.alternateMinutes, fuel: flightPlan.alternateFuel, unit: flightPlan.alternateFuelUnit })
  const declared = runwayStore.current?.record.runway
  const runwayLabel = presentation.runway.status === 'declared' ? presentation.runway.label : null
  const destination = step.destinationLeg.value
  const departureRecord = runwayStore.saved
  // Indicator and designator, as for the landing: the aerodrome's full name is in the appendix.
  const runwayName = runwayLabel && declared ? `${declared.aerodrome} ${declared.designator}` : runwayLabel
  const massLine = (id: 'takeoff' | 'landing') => presentation.groups.find(g => g.id === id)?.mass?.split(' — ')[0]
  const factor = (op: 'takeoff' | 'landing') => {
    const item = presentation.corrected.find(c => c.operation === op)
    return item?.status === 'applied' ? item.safetyFactor.split(' ')[0] : null
  }
  const conditions = presentation.conditions
  const surfaceOf = (runway: { surface: { type: string; condition: string } } | undefined) => {
    if (!runway) return null
    const type = runway.surface.type === 'paved' ? t('mb.decision.surfacePaved') : runway.surface.type === 'grass' ? t('mb.decision.surfaceGrass') : t('mb.decision.surfaceOther')
    // English shows the core's condition code; German uses the runway form's wording.
    return `${type}, ${locale.value === 'de' ? t(`apt.cond.${runway.surface.condition}` as MessageKey) : runway.surface.condition}`
  }
  const conditionsLine = (pa: string, temperature: string, surface: string | null) => [
    t('mb.decision.pressureAltitude', { value: pa }), t('mb.decision.temperature', { value: temperature }), ...(surface ? [t('mb.decision.surface', { value: surface })] : []),
  ]
  // Only the value: how the pressure altitude was derived belongs to the Briefing appendix.
  const resolved = step.pa.resolution.value
  const paValue = resolved.status === 'blocked' ? null : resolved.method === 'direct' ? resolved.entered : `${formatNumber(resolved.displayFt)} ft`
  // With a destination each group names its own conditions; the shared line keeps only what all rows have in common.
  const departureLine = conditions && paValue ? conditionsLine(paValue, conditions.temperature, surfaceOf(declared)) : []
  const temperatureNow = step.temperatureResolved.value
  const departureNote = legNote(declared ? `${declared.aerodrome} ${declared.designator}` : null, step.takeoffHeadwindKt.value,
    conditions?.temperature ?? (temperatureNow.value.trim() ? `${temperatureNow.value.trim()} ${temperatureNow.unit}` : null), declared)
  const destinationNote = destination ? legNote(destination.place, step.landingHeadwindKt.value,
    destination.temperature.status === 'ready' ? destination.temperature.text : null, destination.record.runway) : null
  const caption = [
    ...(massLine('takeoff') ? [t('mb.decision.takeoffMass', { value: massLine('takeoff') ?? '' })] : []),
    ...(massLine('landing') ? [t('mb.decision.landingMass', { value: massLine('landing') ?? '' })] : []),
    ...(destination ? [] : departureLine),
    ...(factor('takeoff') || factor('landing') ? [t('mb.decision.safetyFactor', { takeoff: factor('takeoff') ?? '–', landing: factor('landing') ?? '–' })] : []),
  ]
  /** Says per aerodrome which retrieved values are forecast and which only observed. */
  const markLines = (runway: { aerodrome: string; icao?: string } | undefined, weather: typeof destinationWeather, time: number | null, fallback?: Parameters<typeof weatherMarkLine>[2]) => {
    if (!runway) return []
    const marks = weatherMarkLine(weather, time, fallback)
    const station = stationNote(weather, runway)
    return [...(marks ? [t('mb.decision.weatherMarks', { place: runway.aerodrome, marks })] : []), ...(station ? [station] : [])]
  }
  // What Performance takes from the current METAR while nothing is entered is an observation too.
  const oat = step.temperatureResolved.value
  const altimeter = step.pa.qnhResolved.value
  const windFallback = componentWind.value.fallback
  const departureFallback = {
    ...(oat.source === 'metar' ? { temperature: oat.time } : {}),
    ...(altimeter.source === 'metar' ? { qnh: altimeter.time } : {}),
    ...(windFallback ? { wind: windFallback.time } : {}),
  }
  const weatherLines = [
    ...markLines(declared, weatherInputs, flightTimes.value.departure, departureFallback),
    ...(destination && !flightPlan.local ? markLines(flightPlan.destination?.runway, destinationWeather, flightTimes.value.arrival) : []),
  ]
  const assumed = (['takeoff', 'landing'] as const).flatMap((op) => {
    const text = step.assumedConditions.value[op]
    return text ? [t('mb.decision.assumes', { op: `${t(op === 'takeoff' ? 'mb.decision.opTakeoff' : 'mb.decision.opLanding')}${op === 'landing' && destination ? ` ${destination.place}` : ''}`, text })] : []
  })
  type Landing = NonNullable<typeof step.alternateLanding.value>
  /** One landing group of a destination or alternate direction, with the conditions and facts it was calculated for. */
  const landingContext = (id: string, role: 'destination' | 'alternate', landing: Landing | null, leg: typeof step.alternateLeg.value): LandingContext => {
    const ref = flightPlan.alternateRef
    const place = landing?.place ?? (ref ? `${ref.aerodrome} ${ref.designator}` : '')
    const mass = role === 'destination' ? performanceContext.value.landing : performanceContext.value.alternateLanding
    const massText = (kg: number) => `${formatNumberUp(massToDisplay(kg, resultUnits.preferences.resultMass))} ${resultUnits.preferences.resultMass}`
    const corrected = landing?.corrected
    const conditionLine = leg
      ? legNote(null, landing?.headwindKt ?? null, leg.temperature.status === 'ready' ? leg.temperature.text : null, leg.record.runway) : null
    const lines = [
      ...(landing?.conditions ? [role === 'destination' ? t('mb.decision.assumes', { op: `${t('mb.decision.opLanding')} ${place}`, text: landing.conditions }) : t('mb.decision.alternateAssumes', { text: landing.conditions })] : []),
      ...(mass?.status === 'ready' ? [t(role === 'destination' ? 'mb.decision.landingMass' : 'mb.decision.alternateMass', role === 'destination' ? { value: massText(mass.massKg) } : { mass: massText(mass.massKg) })] : []),
      ...(corrected?.status === 'applied' ? [t('mb.decision.alternateFactor', { value: corrected.safetyFactor.split(' ')[0] ?? '' })] : []),
    ]
    const marks = id === 'alternate-landing' ? markLines(flightPlan.alternate?.runway, alternateWeather, flightTimes.value.alternate) : []
    return {
      id, role, place,
      ldaM: landing?.ldaM ?? null,
      missing: landing ? landing.missing : { label: 'alternate runway', anchor: 'flight-alternate' },
      massMissing: landing?.massMissing ?? false,
      corrected: corrected ?? null,
      ...(conditionLine ? { conditions: conditionLine } : {}),
      caption: [...(lines.length ? [lines.join(' · ')] : []), ...marks],
    }
  }
  const landings: LandingContext[] = [
    ...step.otherDestinationLandings.value.map((landing, i) => landingContext(`destination-landing-${i + 2}`, 'destination', landing, step.otherDestinationLegs.value[i] ?? null)),
    ...(flightPlan.alternateRef ? [landingContext('alternate-landing', 'alternate', step.alternateLanding.value, step.alternateLeg.value)] : []),
    ...step.otherAlternateLandings.value.map((landing, i) => landingContext(`alternate-landing-${i + 2}`, 'alternate', landing, step.otherAlternateLegs.value[i] ?? null)),
  ]
  const runways: RunwayContext[] = [{
    id: 'runway',
    // With a destination each group's note names its runway, so the title does not repeat them.
    title: destination && declared ? t('mb.decision.runway')
      : `${runwayName ? t('mb.decision.runwayNamed', { label: runwayName }) : t('mb.decision.runway')}${destination ? t('mb.decision.landingAt', { place: destination.place }) : ''}`,
    caption: runwayLabel ? [caption.join(' · '), ...assumed, ...weatherLines].filter(Boolean) : [],
    saved: !!declared && !runwayStore.storageError,
    draftMissing: declared ? null : runwayDraftMissing(runwayStore.errors),
    availableM: step.availableM.value,
    ...(destination ? { destination: { ldaM: step.landingAvailableM.value?.lda ?? null } } : step.destinationUnset.value ? { destination: { ldaM: null, unset: true } } : {}),
    corrected: presentation.corrected,
    entries: {
      pressureAltitudeReady: step.pa.resolution.value.status === 'ready',
      temperature: step.temperatureResolved.value.value,
      // The values the calculation uses, typed or derived, so a row names only what is really absent.
      headwind: { takeoff: step.effectiveHeadwind('takeoff'), landing: step.effectiveHeadwind('landing') },
      slope: { takeoff: step.effectiveSlope('takeoff'), landing: step.effectiveSlope('landing') },
    },
    ...(departureRecord ? { departureRunway: departureRecord } : {}),
    ...(destination ? { landingRunway: destination.record } : {}),
    missingVariation: {
      takeoff: step.missingVariationOf('takeoff') ? { aerodrome: step.missingVariationOf('takeoff')!, ...(departureRecord ? { runway: departureRecord } : {}) } : null,
      landing: step.missingVariationOf('landing') ? { aerodrome: step.missingVariationOf('landing')!, ...(destination ? { runway: destination.record } : departureRecord ? { runway: departureRecord } : {}) } : null,
    },
    ...(destination && declared ? { takeoffConditions: departureNote, landingConditions: destinationNote! } : {}),
    masses: { takeoff: performanceContext.value.takeoff, landing: performanceContext.value.landing },
    ...(declared?.obstacles?.length ? {
      climb: {
        obstacles: declared.obstacles, fieldElevation: declared.fieldElevation, profile: performanceContext.value.profile,
        ...(performanceContext.value.profile ? { profileId: performanceContext.value.profile.id } : {}), conditions: step.takeoffClimbConditions.value,
      },
    } : {}),
  }]
  step.otherDepartureTakeoffs.value.forEach((takeoff, i) => {
    const { record, place, missing, corrected, headwindKt, available } = takeoff
    const { runway } = record
    const temperature = step.temperatureResolved.value.value.trim() ? `${step.temperatureResolved.value.value.trim()} ${step.temperatureResolved.value.unit}` : null
    const factorValue = corrected?.status === 'applied' ? corrected.safetyFactor.split(' ')[0] : null
    runways.push({
      id: `takeoff-${i + 2}`,
      title: t('mb.decision.runwayNamed', { label: place }),
      takeoffAlternative: runway.designator,
      missing,
      caption: [...(takeoff.conditions ? [t('mb.decision.assumes', { op: `${t('mb.decision.opTakeoff')} ${place}`, text: takeoff.conditions })] : []), ...(factorValue ? [t('mb.decision.alternateFactor', { value: factorValue }).replace(/^./, c => c.toUpperCase())] : [])],
      saved: true,
      availableM: available,
      corrected: corrected ? [corrected] : [],
      entries: {
        pressureAltitudeReady: step.pa.resolution.value.status === 'ready',
        temperature: step.temperatureResolved.value.value,
        headwind: { takeoff: headwindKt === null ? '' : String(headwindKt), landing: '' },
        slope: { takeoff: runway.slope ? String(runway.slope.percent) : '', landing: '' },
      },
      takeoffConditions: legNote(null, headwindKt, temperature, runway),
      masses: { takeoff: performanceContext.value.takeoff, landing: performanceContext.value.landing },
      ...(runway.obstacles?.length ? {
        climb: {
          obstacles: runway.obstacles, fieldElevation: runway.fieldElevation, profile: performanceContext.value.profile,
          ...(performanceContext.value.profile ? { profileId: performanceContext.value.profile.id } : {}), conditions: takeoff.climbConditions,
        },
      } : {}),
    })
  })
  const ctx: DecisionContext = {
    hasAircraft: !!store.aircraft,
    profileId: step.aircraftId.value,
    electric: isElectric.value,
    result: store.lastResult,
    // ERROR_CRITICAL is only reached with all mandatory fields filled; error notifications mean invalid input.
    loadRejected: store.uiState === 'ERROR_CRITICAL' && !store.hasErrorNotification,
    takeoffSource: performanceContext.value.takeoff,
    landingSource: performanceContext.value.landing,
    tripArrival: fuelPlanning.tripArrivalPoint.value
      ? { massKg: fuelPlanning.tripArrivalPoint.value.mass, armM: fuelPlanning.tripArrivalPoint.value.arm, momentKgM: fuelPlanning.tripArrivalPoint.value.moment }
      : null,
    arrivalMissing: !fuelPlanning.method.value
      ? { label: t('mb.decision.missingMethod'), anchor: 'fe-method' }
      : arrival && !arrival.ok || !arrival
        ? { label: fuelPlanning.method.value === 'direct' ? t('mb.decision.missingTripFuel') : t('mb.decision.missingTripDuration'), anchor: fuelPlanning.method.value === 'direct' ? 'fe-direct-trip' : 'fe-trip' }
        : { label: t('mb.decision.missingSequence'), anchor: 'fe-sequence' },
    limits: limits ? { mtomKg: limits.maxTakeoffMass, mlmKg: limits.maxLandingMass, mzfmKg: limits.maxZeroFuelMass } : null,
    stationOverloads: stationOverloads.value,
    ramp: store.rampCheck,
    taxiBlocker: taxiBlocker.value,
    ...(emptyStation.value ? { emptyStation: emptyStation.value } : {}),
    loadingComplete: store.uiState !== 'UNCONFIGURED',
    envelope: envelope.value,
    graphType: category?.graphType ?? 'arm',
    fuel: {
      usableKg: fuelOk.ok ? fuelOk.usableFuelKg : null,
      method: fuelPlanning.method.value ?? '',
      requiredKg: need?.requiredKg ?? null,
      taxiKg: need?.taxiKg ?? null,
      taxi: fuelPlanning.taxiAddend.value.status,
      tripKg: need?.tripKg ?? null,
      reserveKg: need?.reserveKg ?? null,
      reserveMinutes: need?.reserveMinutes ?? null,
      extraKg: need?.extraKg ?? null,
      extraMinutes: need?.extraMinutes ?? null,
      reserve: fuelPlanning.reserveAddend.value.status,
      extra: fuelPlanning.extraAddend.value.status,
      alternate: flightPlan.alternateRef
        ? { ...(alternateFuel ? { kg: alternateFuel.kg, minutes: alternateFuel.minutes } : { kg: null, minutes: null }), missingRunway: flightPlan.alternateMissing, entry: fuelPlanning.method.value === 'direct' ? flightPlan.alternateFuel : flightPlan.alternateMinutes }
        : null,
      entries,
      arrivalOk: !!arrival?.ok,
      arrivalCgReason: fuelPlanning.arrivalCg.value && !fuelPlanning.arrivalCg.value.ok ? fuelPlanning.arrivalCg.value.reason : null,
    },
    runways,
    landings,
    stationAnchor: firstIncompleteStation.value ? `station-${firstIncompleteStation.value.index}` : 'prep-card-mb',
  }
  const density = fuelPlanning.density.value
  const enteredUnit = fuelPlanning.method.value === 'direct' ? fuelPlanning.directTripFuelUnit.value : fuelPlanning.consumptionUnit.value
  const blocks = markEstimatedRunwayRows(describeDecisionBlocks(decisionView(buildDecisionViewInput(ctx)).blocks, {
    mass: resultUnits.preferences.resultMass,
    arm: resultUnits.preferences.resultArm,
    runwayDistance: resultUnits.preferences.runwayDistance,
    fuel: density?.ok && (enteredUnit === 'L' || enteredUnit === 'USG') ? { unit: enteredUnit, densityKgPerL: density.densityKgPerL } : { unit: enteredUnit === 'lb' ? 'lb' : 'kg' },
  }), presentation.corrected, Object.fromEntries([
    ...landings.map(leg => [leg.id, leg.corrected] as const),
    ...step.otherDepartureTakeoffs.value.map((takeoff, i) => [`takeoff-${i + 2}`, takeoff.corrected] as const),
  ]))
  return hasEstimatedLoad.value ? markEstimatedFuelRows(blocks) : blocks
})
/** Plans with another saved direction of the departure: its stored values are used, nothing is typed again. */
async function planDeparture(id: string): Promise<void> {
  const record = performanceStep.otherDepartureTakeoffs.value[Number(id.slice('takeoff-'.length)) - 2]?.record
  if (!record) return
  flightPlan.selectDeparture(record)
  const planned = runwayStore.current?.record.runway
  if (planned?.designator !== record.runway.designator || planned.aerodrome !== record.runway.aerodrome) {
    runwayChangeFailed.value = true
    return
  }
  runwayChangeFailed.value = false
  performanceStep.clearDirectionEntries()
  windInput.value = { ...windInput.value, runwayHeading: '', runwayReference: 'not-stated' }
}
const runwayChangeFailed = ref(false)
const hasEstimatedLoad = computed(() => store.stations.some(s => s.estimated))
const estimatedStationIndex = computed(() => store.stations.find(s => s.estimated)?.index)
/** A limit is exceeded but the Load answer shows no takeoff mass, so the results panel states the loading. */
const loadAnswerWithheld = computed(() => !!store.lastResult?.success && store.lastResult.violations.length > 0
  && decisionBlocks.value.find((block) => block.id === 'load')?.rows.find((row) => row.id === 'tom')?.state === 'missing')
/**
 * Each step's answer is the Summary's own block; like the Summary it needs an aircraft. An
 * untouched step shows none: it would only repeat that every input is still missing.
 */
const answerBlocks = computed(() => {
  // While another profile waits for confirmation, the previous aircraft's figures are not shown as an answer.
  const blocks = store.aircraft && !pendingSelection.value ? decisionBlocks.value : []
  const answered = (block: (typeof blocks)[number]) => block.rows.some((row) => row.state !== 'missing')
  const started = (entered: boolean, list: typeof blocks) => (entered || list.some(answered) ? list : [])
  const { directTripFuel, consumption, trip, reserve, extra, taxi } = fuelPlanning
  return {
    load: started(store.stations.some((station) => station.weight > 0), blocks.filter((block) => block.id === 'load')),
    fuel: started([directTripFuel, consumption, trip, reserve, extra, taxi].some((field) => field.value.trim() !== ''), blocks.filter((block) => block.id === 'fuel')),
    runways: started(!!runwayStore.current, blocks.filter((block) => block.id !== 'load' && block.id !== 'fuel')),
  }
})

/** A runway pair or obstacle of this flight does not fit; the fuel maximum says that it ignores runways. */
const runwayFails = computed(() => answerBlocks.value.runways.some((block) => block.rows.some((row) => row.state === 'failing' || row.state === 'statement-failing')))

/**
 * Takeoff & landing ends with the runway rows of the Summary. Their notes name runway and wind component only: temperature and
 * surface are entered right there. Caption lines that restate the entered conditions or the masses are left to the Briefing
 * appendix; the step keeps the safety factor choice.
 * Every other landing direction names its own factor and what it did not credit beyond the departure's notes.
 */
const stepRunwayBlocks = computed(() => {
  const entered = (['takeoff', 'landing'] as const).flatMap(op => performanceStep.assumedConditions.value[op] ?? [])
  const { alternateLanding, otherDestinationLandings, otherAlternateLandings } = performanceStep
  const landings: Record<string, typeof alternateLanding.value> = {
    'alternate-landing': alternateLanding.value,
    ...Object.fromEntries(otherDestinationLandings.value.map((landing, i) => [`destination-landing-${i + 2}`, landing])),
    ...Object.fromEntries(otherAlternateLandings.value.map((landing, i) => [`alternate-landing-${i + 2}`, landing])),
  }
  /** A note the departure block already names is not repeated. */
  const landingNotes = (id: string, named: ReadonlySet<string>): string[] => {
    const item = landings[id]?.corrected
    if (item?.status !== 'applied') return []
    const factor = t('mb.decision.alternateFactor', { value: item.safetyFactor.split(' ')[0] ?? '' }).replace(/^./, c => c.toUpperCase())
    const uncredited = item.comparison.uncredited.map(captionLine).filter(note => !named.has(note))
    return [[factor, ...(uncredited.length ? [uncredited.join(', ')] : [])].join(' · ')]
  }
  const departureRunway = runwayStore.current?.record.runway
  const destination = performanceStep.destinationLeg.value
  const stepNotes = (block: DisplayBlock): DisplayBlock['groupNotes'] => {
    if (block.alternative) return block.groupNotes
    if (block.id !== 'runway') {
      const wind = legNote(null, landings[block.id]?.headwindKt ?? null, null, undefined)
      return wind ? { ld: wind } : undefined
    }
    return block.groupNotes && departureRunway && destination ? {
      tor: legNote(`${departureRunway.aerodrome} ${departureRunway.designator}`, performanceStep.takeoffHeadwindKt.value, null, undefined),
      ld: legNote(destination.place, performanceStep.landingHeadwindKt.value, null, undefined),
    } : undefined
  }
  const departure = (block: DisplayBlock): string[] => {
    const lines = block.caption.filter(line => !entered.some(text => line.includes(text)))
    const factors = (['takeoff', 'landing'] as const).map(op => performanceStep.presentation.value.corrected.find(item => item.operation === op))
      .map(item => (item?.status === 'applied' ? item.safetyFactor.split(' ')[0] ?? null : null))
    const safety = factors[0] || factors[1] ? t('mb.decision.safetyFactor', { takeoff: factors[0] ?? '–', landing: factors[1] ?? '–' }).replace(/^./, c => c.toUpperCase()) : null
    return !lines.length ? lines : [...(safety ? [safety] : []), ...lines.slice(1)]
  }
  const blocks = answerBlocks.value.runways.map(block => ({ ...block, groupNotes: stepNotes(block), caption: block.id === 'runway' ? departure(block) : block.caption }))
  const named = new Set(blocks.find(block => block.id === 'runway')?.caption.flatMap(line => line.split(/, | · /)))
  return blocks.map(block => (block.id === 'runway' || block.alternative ? block : { ...block, caption: landingNotes(block.id, named) }))
})

/** A pair withheld for a correction the aircraft profile lacks is no open input of this flight. */
const lacksProfileCorrection = (block: DisplayBlock, row: DisplayRow): boolean => {
  if (row.state !== 'missing' || !row.input.profileCorrection) return false
  // An obstacle row waiting for the takeoff distance names the same correction.
  return ['tor', 'tod', 'ld', 'lr'].includes(row.id)
    || block.rows.some((other) => other.id === 'tod' && other.state === 'missing' && other.input.label === row.input.label)
}

/**
 * Complete = every answer is computed, apart from pairs the aircraft profile cannot supply and, for a loading
 * that fails a Load row, what that loading withholds while no runway or weather entry is open.
 */
const flightComplete = computed(() => {
  const blocks = decisionBlocks.value
  const overLimit = blocks.some(block => block.id === 'load' && block.rows.some(row => row.state === 'failing'))
    && !performanceStep.conditionsOpen.value
  // A mass above or below the envelope has no CG limits; a CG row missing a pilot input names that input instead.
  const cgWithheldByMass = (row: DisplayRow) => row.state === 'missing' && (row.id === 'cg-takeoff' || row.id === 'cg-landing')
    && row.input.label === 'mass within the envelope range'
  const withheldByLoad = (block: DisplayBlock, row: DisplayRow) =>
    overLimit && (row.id === 'burn-path' || cgWithheldByMass(row) || (row.state === 'missing' && row.input.label === WITHIN_LIMITS) || (block.id !== 'load' && block.id !== 'fuel'))
  // An input another departure direction lacks does not keep the flight from opening on the answers.
  return !!store.aircraft && blocks.length > 0 && blocks.every(block => !!block.alternative || block.rows.every(row =>
    row.state !== 'missing' || lacksProfileCorrection(block, row) || withheldByLoad(block, row)))
})
watch(flightComplete, async (complete) => {
  if (!complete || !answerOpeningArmed) return
  disarmAnswerOpening()
  await nextTick()
  jumpToCard('summary', 'decision-view-blocks')
}, { flush: 'post' })

/** The text is worded when shown, so a language switch re-words a visible notice. */
const handoverState = shallowRef<{ kind: 'error' | 'imported'; text: () => string } | null>(null)
const handoverNotice = computed(() => handoverState.value && { kind: handoverState.value.kind, text: handoverState.value.text() })


/** Wind that feeds the components: entered or shared wind, else the matching METAR. */
// Save and Export proceed only after the pilot acknowledges CRIT-UI-001 for unverified data.
const pendingExport = ref<{ run: () => void; label: string } | null>(null)
const pilotEntries = computed(() => unverifiedEntries({
  corrections: performanceStep.corrections,
  safetyFactors: performanceStep.safetyFactors,
  pressureAltitude: {
    method: performanceStep.pa.effectiveMethod.value,
    direct: performanceStep.pa.direct.value,
    directUnit: performanceStep.pa.directUnit.value,
    elevation: performanceStep.pa.effectiveDraft.value.elevation,
    elevationUnit: performanceStep.pa.effectiveDraft.value.elevationUnit,
    // The departure's elevation is part of the saved runway declaration, which the runway entry of the gate already covers.
    elevationVerified: performanceStep.pa.fromDeparture.value || (performanceStep.pa.copiedFromRunway.value && runwayStore.isFieldVerified('fieldElevation')),
  },
  obstacle: performanceStep.obstacle,
  runwayObstacles: performanceStep.runwayObstacles.value.map(item => ({ row: item.label, description: item.description, height: item.raw.height, distance: item.raw.distance })),
  // The variation is saved with the runway, which the runway entry of this gate already covers.
  wind: { runwayHeading: windInput.value.runwayHeading, variation: '' },
  fuel: isElectric.value ? null : {
    method: fuelPlanning.method.value,
    directTripFuel: fuelPlanning.directTripFuel.value,
    directTripFuelUnit: FUEL_UNIT_LABELS[fuelPlanning.directTripFuelUnit.value],
    consumption: fuelPlanning.consumption.value,
    consumptionUnit: FUEL_UNIT_LABELS[fuelPlanning.consumptionUnit.value],
    trip: fuelPlanning.trip.value,
    reserve: fuelPlanning.reserve.value,
    reserveUnit: fuelPlanning.method.value === 'duration' || fuelPlanning.reserveKind.value === 'time' ? 'min' : FUEL_UNIT_LABELS[fuelPlanning.reserveUnit.value],
    taxi: fuelPlanning.taxi.value,
    taxiUnit: FUEL_UNIT_LABELS[fuelPlanning.taxiUnit.value],
    extra: fuelPlanning.extra.value,
    extraUnit: fuelPlanning.extraKind.value === 'time' ? 'min' : FUEL_UNIT_LABELS[fuelPlanning.extraUnit.value],
    needsConsumption: fuelPlanning.needsConsumption.value,
    distance: fuelPlanning.tripHelper.applied.value ? fuelPlanning.tripHelper.distance.value : '',
    distanceUnit: fuelPlanning.tripHelper.distanceUnit.value,
    speed: fuelPlanning.tripHelper.applied.value ? fuelPlanning.tripHelper.speed.value : '',
    speedUnit: fuelPlanning.tripHelper.speedUnit.value,
  },
}))
function currentExportGate() {
  return exportUnverifiedGate(mbSource.value.profile, new Date(), {
    loading: store.stations.some(s => s.imported || s.estimated),
    runway: hasManualRunwayDraftContent(runwayStore.draft) && runwayStore.verification.state !== 'verified',
    // Same markers as the Briefing Pack, so the two gates agree on weather.
    weather: printSource.value.weather.some(row => row.value.includes('[UNVERIFIED]')),
    energy: isElectric.value && [electricPlanning.available, electricPlanning.power, electricPlanning.minutes, electricPlanning.reserveMinutes].some(field => field.value.trim() !== ''),
    entries: pilotEntries.value,
  })
}
const exportGate = computed(() => pendingExport.value ? currentExportGate() : null)
function gateExport(run: () => void, label: string): void {
  if (currentExportGate()) pendingExport.value = { run, label }
  else run()
}
function acknowledgeExport(): void {
  const pending = pendingExport.value
  pendingExport.value = null
  pending?.run()
}

function onExportHandover(): void {
  const aircraft = store.aircraft
  if (!aircraft || !store.activeCategory) {
    handoverState.value = { kind: 'error', text: () => t('mb.error.loadAircraft') }
    return
  }
  downloadHandoverFile(buildHandoverFile({
    aircraft: { registration: aircraft.registration },
    massBalance: {
      activeCategory: store.activeCategory,
      stations: store.stations.map((s) => ({ name: s.name, unit: aircraft.loadPoints[s.index]?.unit || aircraft.sourceUnit, weight: s.weight, touched: s.touched })),
    },
    entries: flightPrepDraft.snapshotEntries(),
  }, new Date()), aircraft.registration)
  handoverState.value = null
}

/** Applies a received file to the loaded aircraft only; every value stays unverified. */
function onImportHandover(text: string): void {
  const aircraft = store.aircraft
  if (!aircraft || store.isDemoActive) {
    handoverState.value = { kind: 'error', text: () => t('mb.error.loadFileAircraft') }
    return
  }
  const parsed = parseHandoverFile(text)
  if (!parsed.ok) {
    handoverState.value = { kind: 'error', text: () => t('mb.handover.nothingImported', { error: coreMessageText(parsed.error) }) }
    return
  }
  const mismatch = handoverMismatch(parsed.file, {
    registration: aircraft.registration,
    stations: store.stations.map((s) => ({ name: s.name, unit: aircraft.loadPoints[s.index]?.unit || aircraft.sourceUnit })),
    categories: aircraft.certificationCategories.map((c) => c.category),
  })
  if (mismatch) {
    handoverState.value = { kind: 'error', text: () => coreMessageText(mismatch) }
    return
  }
  store.applyRestoredSession({
    version: 1,
    aircraftId: aircraft.id,
    activeCategory: parsed.file.massBalance.activeCategory,
    stations: parsed.file.massBalance.stations.map((st, index) => ({ index, weight: st.weight, touched: st.touched, verified: false, imported: st.touched || st.weight > 0 })),
    savedAt: new Date().toISOString(),
  })
  flightPrepDraft.applyEntries(parsed.file.entries)
  newPreparation.value?.dismiss()
  handoverState.value = {
    kind: 'imported',
    text: () => t('mb.handover.imported', { when: parsed.file.exportedAt }),
  }
}
// ─── Own flight plans in the organization workspace ────────────────────────
const authStore = useAuthStore()
/** Plans exist only with sync built in, a signed-in session and an organization selected. */
const plansAvailable = computed(() => getSyncApiUrl() !== null && authStore.status === 'signed-in' && workspaces.orgActive && !store.isDemoActive)

function planAircraftLabel(aircraftId: string): string | null {
  return fleetProfiles.value.find((p) => p.id === aircraftId)?.registration ?? null
}

function loadedLayout() {
  const aircraft = store.aircraft!
  return {
    registration: aircraft.registration,
    stations: store.stations.map((s) => ({ name: s.name, unit: aircraft.loadPoints[s.index]?.unit || aircraft.sourceUnit })),
    categories: aircraft.certificationCategories.map((c) => c.category),
  }
}

async function buildFlightPlan() {
  const aircraft = store.aircraft
  const profile = mbSource.value.profile
  if (!aircraft || !store.activeCategory || !profile) return { error: () => t('mb.error.loadOrgAircraft') }
  try {
    const data = await buildPlanData({
      aircraft: { registration: aircraft.registration },
      massBalance: {
        activeCategory: store.activeCategory,
        stations: store.stations.map((s) => ({ name: s.name, unit: aircraft.loadPoints[s.index]?.unit || aircraft.sourceUnit, weight: s.weight, touched: s.touched })),
      },
      entries: flightPrepDraft.snapshotEntries(),
    }, profile)
    return { aircraftId: aircraft.id, data }
  } catch (err) {
    return { error: () => errorText(err, 'mb.error.entriesNotSaved') }
  }
}

/** Opens a stored plan: entries only, then everything is calculated again from the aircraft data held now. */
async function openFlightPlan(record: FlightPlanRecord): Promise<OpenOutcome> {
  const blocked = (message: () => string): OpenOutcome => ({ kind: 'blocked', message })
  if (store.isDemoActive) return blocked(() => t('mb.plan.leaveDemo'))
  const profile = fleetProfiles.value.find((p) => p.id === record.aircraftId) ?? null
  if (!profile) {
    const missing = await checkReopen(record, null)
    return blocked(missing.kind === 'blocked' ? missing.message : () => t('mb.plan.notInFleet'))
  }
  if (store.aircraft?.id !== profile.id) {
    // A draft or expired profile needs the pilot's own acknowledgement, which a plan must not bypass.
    if (guardReasonFor(profile)) return blocked(() => t('mb.plan.acknowledgeFirst', { reg: profile.registration }))
    loadSelectedProfile(profile)
    await nextTick()
    await nextTick()
  }
  if (!store.aircraft || store.aircraft.id !== profile.id || !store.activeCategory) return blocked(() => t('mb.plan.notLoaded', { reg: profile.registration }))
  const check = await checkReopen(record, { ...loadedLayout(), profile })
  if (check.kind === 'blocked') return blocked(check.message)
  const { data } = check
  store.applyRestoredSession({
    version: 1,
    aircraftId: profile.id,
    activeCategory: data.massBalance.activeCategory,
    stations: data.massBalance.stations.map((st, index) => ({ index, weight: st.weight, touched: st.touched, verified: false, imported: st.touched || st.weight > 0 })),
    savedAt: new Date().toISOString(),
  })
  flightPrepDraft.applyEntries(data.entries)
  newPreparation.value?.dismiss()
  const common = () => t('mb.plan.common')
  return check.kind === 'changed'
    ? { kind: 'changed', message: () => t('mb.plan.changed', { reg: profile.registration, common: common() }) }
    : { kind: 'opened', message: () => t('mb.plan.opened', { reg: profile.registration, common: common() }) }
}

// ─── Instructor counter-sign ───────────────────────────────────────────────
const trainingStore = useTrainingStore()
const planBlocker = computed(() => {
  if (!store.aircraft || !store.activeCategory || !mbSource.value.profile) return t('mb.error.loadAircraft')
  if (store.isDemoActive) return t('mb.error.leaveDemo')
  if (hasEstimatedLoad.value) return t('mbp.return.estimateNote')
  if (hasManualRunwayDraftContent(runwayStore.draft) && !runwayStore.current) return t('mb.error.saveRunway')
  // A value taken straight from a retrieved METAR is not part of the entries, so no decision could cover it.
  const fromMetar = [
    ...(performanceStep.temperatureResolved.value.source === 'metar' ? [t('mb.review.temperature')] : []),
    ...(performanceStep.pa.effectiveMethod.value === 'qnh-elevation' && performanceStep.pa.qnhResolved.value.source === 'metar' ? ['QNH'] : []),
    ...(componentWind.value.fallback ? [t('mb.review.wind')] : []),
  ]
  if (fromMetar.length) return t('mb.review.fromMetar', { items: fromMetar.join(', ') })
  return null
})
const trainingPlan = computed<TrainingPlan | null>(() => {
  const aircraft = store.aircraft
  const profile = mbSource.value.profile
  if (planBlocker.value || !aircraft || !profile || !store.activeCategory) return null
  const entries = flightPrepDraft.snapshotEntries()
  return {
    aircraft: { registration: aircraft.registration },
    massBalance: {
      activeCategory: store.activeCategory,
      stations: store.stations.map((s) => ({ name: s.name, unit: aircraft.loadPoints[s.index]?.unit || aircraft.sourceUnit, weight: s.weight, touched: s.touched })),
    },
    entries,
    // Verification ticks are each pilot's own statement and are not part of the plan.
    weatherDetails: { wind: { ...weatherInputs.wind }, qnh: { ...weatherInputs.qnh }, sources: { ...(weatherInputs.sourceOf('wind') ? { wind: weatherInputs.sources.wind } : {}), ...(weatherInputs.sourceOf('qnh') ? { qnh: weatherInputs.sources.qnh } : {}) }, verified: {} },
    windPanel: { ...windInput.value },
    // The weather station is the pilot's own library entry, not part of the plan.
    runway: runwayStore.current ? withWeatherStation(runwayStore.current.record.runway, undefined) : null,
    manual: manualPlanInputs(performanceStep.corrections, performanceStep.manualConfiguration.value),
    profile: reviewedProfile(profile),
  }
})
const review = useReviewStatus(() => trainingPlan.value, () => store.aircraft?.registration ?? null)
const showReviewState = computed(() => !!store.aircraft && !store.isDemoActive && (trainingStore.data.role !== 'none' || review.record.value !== null))
const reviewWarnings = computed(() => notifications.value.filter((n) => n.severity !== 'INFO').map((n) => `${n.id} · ${notificationText(n)}`))

async function applyTrainingPlan(plan: TrainingPlan): Promise<(() => string) | null> {
  const aircraft = store.aircraft
  const profile = mbSource.value.profile
  if (!aircraft || !profile || store.isDemoActive) return () => t('mb.error.loadFileAircraft')
  const mismatch = handoverMismatch(plan, {
    registration: aircraft.registration,
    stations: store.stations.map((s) => ({ name: s.name, unit: aircraft.loadPoints[s.index]?.unit || aircraft.sourceUnit })),
    categories: aircraft.certificationCategories.map((c) => c.category),
  })
  if (mismatch) return () => coreMessageText(mismatch)
  // A decision about different aircraft data would be meaningless for the student.
  if (canonicalJson(reviewedProfile(profile)) !== canonicalJson(plan.profile)) {
    return () => t('mb.review.profileDiffers', { reg: aircraft.registration })
  }
  store.applyRestoredSession({
    version: 1,
    aircraftId: aircraft.id,
    activeCategory: plan.massBalance.activeCategory,
    stations: plan.massBalance.stations.map((st, index) => ({ index, weight: st.weight, touched: st.touched, verified: false, imported: st.touched || st.weight > 0 })),
    savedAt: new Date().toISOString(),
  })
  if (plan.runway) runwayStore.selectRecent({ schemaVersion: MANUAL_RUNWAY_RECORD_VERSION, savedAt: new Date().toISOString(), runway: plan.runway as ManualRunway })
  else runwayStore.clear()
  flightPrepDraft.applyEntries({ ...plan.entries, weatherDetails: plan.weatherDetails })
  newPreparation.value?.dismiss()
  windInput.value = { ...plan.windPanel }
  // Last: changing any condition above withdraws the pilot-entered factors.
  performanceStep.manualConfiguration.value = plan.manual.configuration
  await nextTick()
  for (const operation of OPERATIONS) Object.assign(performanceStep.corrections[operation], plan.manual.corrections[operation])
  return null
}

// The wind panel is not part of the saved draft. Bring back the submitted one after a reload,
// so an unchanged plan still matches the instructor's decision.
const emptyWindPanel = JSON.stringify(windInput.value)
watch(() => store.aircraft?.id, () => {
  const planText = review.record.value?.planText
  if (!planText || JSON.stringify(windInput.value) !== emptyWindPanel) return
  const submitted = TrainingPlanSchema.shape.windPanel.safeParse((JSON.parse(planText) as { windPanel?: unknown }).windPanel)
  if (submitted.success) windInput.value = { ...submitted.data }
}, { immediate: true, flush: 'post' })

const weatherStation = ref('')
type ConditionsPanel = InstanceType<typeof WeatherPanel> | null
const departurePanel = ref<ConditionsPanel>(null)
const destinationPanel = ref<ConditionsPanel>(null)
const alternatePanel = ref<ConditionsPanel>(null)
/** Whether the flight has an aerodrome to fetch weather for. */
const flightAerodromes = computed(() => [flightPlan.departure, flightPlan.local ? null : flightPlan.destination, flightPlan.alternate].some(Boolean))
function pickWeatherStation(record: typeof flightPlan.departure, station: string): void {
  if (record) runwayStore.setWeatherStation(record.runway, station)
}
function fetchAllWeather(): void {
  if (flightPlan.departure) departurePanel.value?.fetchStation()
  if (!flightPlan.local && flightPlan.destination) destinationPanel.value?.fetchStation()
  if (flightPlan.alternate) alternatePanel.value?.fetchStation()
}
const toolPlaces = computed(() => ({
  departure: { station: flightPlan.departure?.runway.icao, time: flightTimes.value.departure },
  arrival: { station: flightPlan.destination?.runway.icao, time: flightTimes.value.arrival },
}))

// ─── New preparation ───────────────────────────────────────────────────────
/** Remounts the Weather lookups and the Briefing Pack, discarding what they hold in memory. */
const preparationRevision = ref(0)
const newPreparation = ref<InstanceType<typeof NewPreparationAction> | null>(null)

const emptyWind = (): WindComponentInput => ({ ...JSON.parse(emptyWindPanel) as WindComponentInput, unit: resultUnits.preferences.windSpeed })

/** Drops notices, acknowledgements and retrieved reports that belong to the entries being replaced. */
function resetTransientEntries(): void {
  resetSnapshot.value = null
  newPreparation.value?.dismiss()
  pendingExport.value = null
  handoverState.value = null
  dismissedWarningKey.value = null
  massBalanceRestored.value = false
  draftStore.restored = null
  performanceStep.manualConfiguration.value = ''
  performanceStep.extrapolationAcknowledged.value = false
  performanceStep.temperatureConfirmation.clear()
  performanceStep.pa.qnhConfirmation.clear()
  performanceStep.pa.notice.value = null
  // The saved runway declaration stays; only what retrieved weather suggested for it goes.
  runwayStore.updateForecast(null)
  runwayStore.updateWeather(null)
  weatherStation.value = ''
  preparationRevision.value++
}

const returnFlight = useReturnFlight({
  fuelPlanning,
  collectEntries: flightPrepDraft.collectEntries,
  applyEntries: flightPrepDraft.applyEntries,
  windInput,
  emptyWind,
  resetTransient: resetTransientEntries,
})

const replacedRoute = computed(() => {
  const stored = returnFlight.replacing.value
  if (!stored) return null
  return [stored.departure, stored.plan.destination].flatMap((leg) => leg ? [`${leg.aerodrome} ${leg.designator}`] : []).join(' → ')
})

/** Clears the loaded aircraft's entries and returns the function that puts them back. */
function startNewPreparation(): () => Promise<void> {
  const aircraftId = store.aircraft!.id
  const stations = store.stations.map(stationPayload)
  const restoreEntries = flightPrepDraft.capture()
  const restoreFlightPlan = flightPlan.snapshot()
  const wind = { ...windInput.value }

  massBalanceRestored.value = false
  store.resetPayload()
  flightPrepDraft.clearDraft()
  flightPlan.clear()
  const restoreOtherDirection = returnFlight.discard()
  resetTransientEntries()
  windInput.value = emptyWind()

  return async () => {
    if (store.aircraft?.id !== aircraftId || !store.activeCategory) return
    restoreOtherDirection()
    flightPlan.restore(restoreFlightPlan)
    store.applyRestoredSession({ version: 1, aircraftId, activeCategory: store.activeCategory, stations, savedAt: new Date().toISOString() })
    await restoreEntries()
    windInput.value = { ...wind }
    await nextTick()
    // Changing direction or speed drops the gust, so it goes back last.
    windInput.value.gustSpeed = wind.gustSpeed
  }
}
const effectiveWind = computed(() => {
  const resolved = resolveWind({ ...windInput.value, gustSpeed: windInput.value.gustSpeed ?? '' }, weatherInputs.wind)
  const retrieved = resolved.source === 'weather' && weatherInputs.windFieldSource('windDirection') !== null
  const stored = runwayWindReferences(runwayStore.current?.record.runway ?? {})
  return { runwayHeading: windInput.value.runwayHeading, ...resolved.value, ...stored, runwayReference: windInput.value.runwayHeading.trim() ? 'not-stated' as const : stored.runwayReference ?? 'not-stated', windReference: retrieved ? 'true' as const : weatherInputs.windReference }
})

function exportFlightPreparation(): void {
  const aircraft = store.aircraft
  const profile = mbSource.value.profile
  const runway = useManualRunwayStore()
  downloadFlightPrepJson(buildFlightPrepJson({
    aircraft: aircraft ? { id: aircraft.id, registration: aircraft.registration, manufacturer: profile?.manufacturer ?? '', model: profile?.model ?? '' } : null,
    massBalance: {
      category: store.activeCategory,
      stations: store.stations.map(s => ({ name: s.name, unit: aircraft?.loadPoints[s.index]?.unit || (parseSourceUnit(aircraft?.sourceUnit ?? '')?.massUnit ?? ''), weight: s.weight, touched: s.touched, ...(s.estimated ? { estimated: true } : {}) })),
    },
    entries: flightPrepDraft.snapshotEntries(),
    electric: isElectric.value ? { available: electricPlanning.available.value, power: electricPlanning.power.value, minutes: electricPlanning.minutes.value, reserveMinutes: electricPlanning.reserveMinutes.value } : null,
    manualConfiguration: performanceStep.manualConfiguration.value,
    runway: { draft: { ...runway.draft }, saved: runway.current?.record ?? null, weatherSurface: runway.weatherSurface, assessmentDate: runway.assessmentDate, deviceDate: runway.today, automaticDate: runway.automaticDate },
    wind: { ...effectiveWind.value },
    weatherSources: { ...weatherInputs.sources },
  }, new Date()))
}

function markRunwayVerified(): string | null {
  return runwayStore.verifyCurrent() ? null : runwayStore.verifyError ?? t('mb.error.runwayNotVerifiable')
}

const printSource = computed(() => {
  const { runway, entered, metar, fallback, windReference } = componentWind.value
  const wind = fallback ? { windDirection: fallback.wind.direction, windSpeed: fallback.wind.speed, unit: fallback.wind.unit, gustSpeed: windInput.value.gustSpeed?.trim() ? windInput.value.gustSpeed : metar!.wind.gust ?? '', directionRange: fallback.wind.range } : entered.value
  // A pilot-typed gust always wins; otherwise a gust is retrieved exactly when its wind is.
  const gustSource: 'pilot' | 'retrieved' = !windInput.value.gustSpeed?.trim() && (fallback !== null || (entered.source === 'weather' && !!weatherInputs.windFieldSource('gustSpeed'))) ? 'retrieved' : 'pilot'
  const input: WindComponentInput = { ...wind, runwayHeading: windInput.value.runwayHeading.trim() || (runway?.heading === undefined ? '' : String(runway.heading)),
    ...runwayWindReferences(runway ?? {}), runwayReference: windInput.value.runwayHeading.trim() ? 'not-stated' : runwayWindReferences(runway ?? {}).runwayReference, windReference, ...(entered.source === 'weather' ? { otherWinds: weatherInputs.otherWinds } : {}) }
  const correction = correctionWindComponents(input)
  const windResult = correction.status === 'missing-variation' || (correction.status === 'valid' && correction.bounded)
    ? { status: 'invalid' as const, errors: { variation: 'Wind reference is uncertain; check magnetic variation.' } }
    : computeWindComponents(input)
  const windSource = fallback ? t('bp.src.metar', { station: fallback.station, time: formatWhen(fallback.time) }) + observationMisfit(fallback.time, flightTimes.value.departure) : entered.source === 'weather' ? describeSource(weatherInputs.sourceOf('wind'), flightTimes.value.departure) ?? t('bp.src.manualWeather') : entered.source === 'manual' ? t('bp.src.manualPerformance') : t('bp.unavailable')
  const temperature = performanceStep.temperatureResolved.value.value.trim()
  const qnh = performanceStep.pa.effectiveDraft.value
  const marker = (verified: boolean | undefined) => verified ? '' : ' [UNVERIFIED]'
  const copiedWind = entered.source === 'weather' && !!weatherInputs.sourceOf('wind')
  const step = performanceStep
  const runwayDates = { selected: runwayStore.assessmentDate, device: runwayStore.today }
  const operation = (name: 'takeoff' | 'landing') => ({
    label: t(name === 'takeoff' ? 'perf.op.takeoff' : 'perf.op.landing'),
    wind: step.windDescription(name) === t('perf.common.notEntered') ? t('bp.notEnteredForDecision') : step.windDescription(name), slope: step.effectiveSlope(name),
  })
  // Every direction but the planned one uses the derived component and the declared slope of its saved runway.
  const legOperation = (leg: typeof step.alternateLeg.value) => {
    const wind = leg?.wind
    const slope = leg?.record.runway.slope
    return {
      label: t('perf.op.landing'),
      wind: wind?.status === 'valid' ? t('bp.altWind', { direction: t(wind.headwind >= 0 ? 'bp.headwind' : 'bp.tailwind'), headwind: formatNumber(Math.abs(wind.headwind), { maximumFractionDigits: 20 }), crosswind: formatNumber(wind.crosswind, { maximumFractionDigits: 20 }) }) + (wind.range ? ` (${rangeText(wind.range)})` : '') : t('bp.notEnteredForDecision'),
      slope: slope ? `${slope.direction === 'down' && slope.percent > 0 ? '-' : ''}${slope.percent}` : '',
    }
  }
  const basisOf = (leg: typeof step.alternateLeg.value) => (leg?.pressureAltitude.status === 'ready' ? leg.pressureAltitude.basis : undefined)
  const aerodromes = []
  if (flightPlan.departure && !runwayStore.storageError) {
    aerodromes.push(aerodromeAppendix('Departure', flightPlan.departure, {
      temperature, temperatureUnit: step.temperatureResolved.value.unit, qnh, verified: weatherInputs.verified,
      wind, windReference, source: [...new Set([windSource, step.temperatureProvenance.value, step.pa.qnhProvenance.value, stationNote(weatherInputs, flightPlan.departure.runway)].filter(Boolean))].join('; '),
    }, flightPlan.local ? [operation('takeoff'), operation('landing')] : [operation('takeoff')], runwayDates, step.presentation.value.conditions?.pressureAltitude))
  }
  if (!flightPlan.local && flightPlan.destination && step.destinationLeg.value) {
    aerodromes.push(aerodromeAppendix('Destination', flightPlan.destination, {
      temperature: destinationWeather.temperature, temperatureUnit: destinationWeather.temperatureUnit, qnh: destinationWeather.qnh, verified: destinationWeather.verified,
      wind: destinationWeather.wind, windReference: destinationWeather.effectiveWindReference, source: [...new Set([...['wind', 'temperature', 'qnh'].map(field => describeSource(destinationWeather.sourceOf(field as 'wind' | 'temperature' | 'qnh'), flightTimes.value.arrival) ?? t('bp.src.pilotWeather')), stationNote(destinationWeather, flightPlan.destination.runway)].filter(Boolean))].join('; '),
    }, [operation('landing')], runwayDates, basisOf(step.destinationLeg.value)))
  }
  const legAppendix = (role: 'Destination' | 'Alternate', weatherInput: typeof destinationWeather, record: NonNullable<typeof flightPlan.alternate>, leg: typeof step.alternateLeg.value) => aerodromeAppendix(role, record, {
    temperature: weatherInput.temperature, temperatureUnit: weatherInput.temperatureUnit, qnh: weatherInput.qnh, verified: weatherInput.verified,
    wind: weatherInput.wind, windReference: weatherInput.effectiveWindReference, source: [...new Set([...['wind', 'temperature', 'qnh'].map(field => describeSource(weatherInput.sourceOf(field as 'wind' | 'temperature' | 'qnh'), role === 'Destination' ? flightTimes.value.arrival : flightTimes.value.alternate) ?? t('bp.src.pilotWeather')), stationNote(weatherInput, record.runway)].filter(Boolean))].join('; '),
  }, [legOperation(leg)], runwayDates, basisOf(leg))
  if (!flightPlan.local) aerodromes.push(...step.otherDestinationLegs.value.map(leg => legAppendix('Destination', destinationWeather, leg.record, leg)))
  if (flightPlan.alternate) {
    aerodromes.push(legAppendix('Alternate', alternateWeather, flightPlan.alternate, step.alternateLeg.value))
    aerodromes.push(...step.otherAlternateLegs.value.map(leg => legAppendix('Alternate', alternateWeather, leg.record, leg)))
  }
  if (!flightPlan.departure || runwayStore.storageError) aerodromes.push({ title: t('bp.ap.runwayUnavailable', { role: t('bp.role.departure') }), rows: [
    { id: 'temperature', label: t('wx.field.Temperature'), value: temperature ? `${temperature} ${step.temperatureResolved.value.unit}` : t('bp.notEntered') },
    { id: 'qnh', label: t('wx.field.QNH'), value: qnh.qnh.trim() ? `${qnh.qnh} ${qnh.qnhUnit}` : t('bp.notEntered') },
    { id: 'wind', label: t('bp.ap.row.wind'), value: wind.windSpeed.trim() ? `${wind.windDirection ? `${wind.windDirection}°${wind.directionRange ? ` (${rangeText(wind.directionRange)})` : ''}` : Number(wind.windSpeed.replace(',', '.')) === 0 ? t('bp.ap.calm') : rangeText(wind.directionRange) || t('bp.ap.directionNotEntered')} ${t(windReference === 'true' ? 'bp.ref.true' : windReference === 'magnetic' ? 'bp.ref.magnetic' : 'bp.ref.notStated')}, ${wind.windSpeed} ${wind.unit}` : t('bp.notEntered') },
  ], source: `${t('bp.src.selectRunway', { role: t('bp.role.departureLower') })} ${windSource}; ${step.temperatureProvenance.value}` })
  if (!flightPlan.local && !flightPlan.destination) aerodromes.push({ title: t('bp.ap.runwayUnavailable', { role: t('bp.role.destination') }), rows: [], source: t('bp.src.selectRunway', { role: t('bp.role.destinationLower') }) })
  if (flightPlan.alternateRef && !flightPlan.alternate) aerodromes.push({ title: t('bp.ap.runwayUnavailable', { role: t('bp.role.alternate') }), rows: [], source: t('bp.src.selectRunway', { role: t('bp.role.alternateLower') }) })
  const density = fuelPlanning.density.value
  const plan = fuelPlanning.plan.value
  const arrival = fuelPlanning.arrival.value
  const available = fuelPlanning.fuel.value
  const alternate = flightPlan.alternateRef ? fuelPlanning.alternateFuel({ minutes: flightPlan.alternateMinutes, fuel: flightPlan.alternateFuel, unit: flightPlan.alternateFuelUnit })?.kg ?? null : undefined
  const reserveAdded = fuelPlanning.reserveAddend.value
  const extraAdded = fuelPlanning.extraAddend.value
  const fuelDetail = fuelAppendix({
    unit: fuelPlanning.method.value === 'direct' ? fuelPlanning.directTripFuelUnit.value : fuelPlanning.consumptionUnit.value,
    density: density?.ok ? density.densityKgPerL : null, ...(density?.ok ? { fuelType: density.fuelType } : {}),
    onBoard: available.ok ? available.usableFuelKg : null,
    consumption: fuelPlanning.needsConsumption.value ? fuelPlanning.consumption.value : '',
    trip: plan?.tripFuelKg ?? fuelPlanning.directTripFuelKg.value, reserve: reserveAdded.status === 'ok' ? reserveAdded.kg : null,
    ...(fuelPlanning.taxiAddend.value.status === 'none' ? {} : { taxi: fuelPlanning.taxiKg.value }),
    ...(extraAdded.status === 'none' ? {} : { extra: extraAdded.status === 'ok' ? extraAdded.kg : null }),
    alternate, arrival: arrival?.ok ? arrival.remainingFuelKg : null,
    unusable: available.ok ? available.excludedUnusableKg : null, endurance: plan?.enduranceMinutes ?? null,
  })
  const appendix = { aerodromes, fuel: fuelDetail.rows, fuelNote: fuelDetail.note,
    obstacleMethod: [flightPlan.departure, flightPlan.destination, flightPlan.alternate].some(record => record?.runway.obstacles?.length) ? obstacleMethod() : '',
    pressureBasis: step.pa.effectiveMethod.value === 'direct' ? t('bp.pressureUsed', { value: localDecimal(step.pa.direct.value) || t('bp.notEntered'), unit: step.pa.directUnit.value }) : '',
    fuelMethod: fuelPlanning.method.value === 'duration' ? t('bp.fuel.methodDuration') : fuelPlanning.method.value === 'direct' ? t('bp.fuel.methodDirect') : t('bp.fuel.methodNone'),
    aircraftSource: [store.aircraft?.registration ?? t('bp.aircraftProfile'), ...new Set(step.presentation.value.corrected.filter(item => item.status === 'applied').map(item => item.source))].join(' · ') }
  return { ...mbSource.value, appendix, decision: decisionBlocks.value.filter(block => !block.alternative), resultUnits: { mass: resultUnits.preferences.resultMass, arm: resultUnits.preferences.resultArm }, windSpeedUnit: resultUnits.preferences.windSpeed, performance: performanceStep.presentation.value,
    wind: { input, result: windResult, gustSource },
    legWinds: performanceStep.windLimitLegs.value,
    pilotEntries: pilotEntries.value,
    reports: { metar: weatherInputs.metarReport, taf: weatherInputs.tafReport },
    weather: [
      { label: t('wx.field.Temperature'), value: temperature ? `${temperature} ${performanceStep.temperatureResolved.value.unit}${marker(performanceStep.temperatureResolved.value.source === 'weather' && !!weatherInputs.sourceOf('temperature') && weatherInputs.verified.temperature)}` : t('bp.unavailable'), source: temperature ? `${performanceStep.temperatureProvenance.value} ${performanceStep.temperatureProvenance.value.match(/retrieved|abgerufen/) ? '' : t('bp.sourceTimeUnavailable')}` : t('bp.unavailable') },
      { label: t('wx.field.QNH'), value: performanceStep.pa.effectiveMethod.value === 'qnh-elevation' && qnh.qnh.trim() ? `${qnh.qnh} ${qnh.qnhUnit}${marker(!performanceStep.pa.draft.qnh.trim() && !!weatherInputs.sourceOf('qnh') && weatherInputs.verified.qnh)}` : t('bp.unavailableOrUnused'), source: performanceStep.pa.effectiveMethod.value === 'qnh-elevation' && qnh.qnh.trim() ? `${performanceStep.pa.qnhProvenance.value} ${performanceStep.pa.qnhProvenance.value.match(/retrieved|abgerufen/) ? '' : t('bp.sourceTimeUnavailable')}` : t('bp.unavailableOrUnused') },
      { label: t('wx.field.WindDirection'), value: wind.windSpeed.trim() ? wind.windDirection ? `${wind.windDirection}°${wind.directionRange ? ` (${rangeText(wind.directionRange)})` : ''}${marker(copiedWind && !!weatherInputs.windFieldSource('windDirection') && weatherInputs.verified.windDirection)}` : Number(wind.windSpeed.replace(',', '.')) === 0 ? `${t('bp.ap.calm')}${marker(copiedWind && !!weatherInputs.windFieldSource('windSpeed') && weatherInputs.verified.windSpeed)}` : wind.directionRange ? `${rangeText(wind.directionRange)}${marker(copiedWind && !!weatherInputs.windFieldSource('windSpeed') && weatherInputs.verified.windSpeed)}` : t('bp.directionUnavailable') : t('bp.unavailable'), source: fallback || (entered.source === 'weather' && weatherInputs.windFieldSource(wind.windDirection ? 'windDirection' : 'windSpeed')) ? windSource : t('bp.src.manualEntry') },
      { label: t('wx.field.WindSpeed'), value: wind.windSpeed.trim() ? `${wind.windSpeed} ${wind.unit}${marker(copiedWind && !!weatherInputs.windFieldSource('windSpeed') && weatherInputs.verified.windSpeed)}` : t('bp.unavailable'), source: fallback || (entered.source === 'weather' && weatherInputs.windFieldSource('windSpeed')) ? windSource : t('bp.src.manualEntry') },
      { label: t('fpx.wind.gust'), value: wind.gustSpeed.trim() ? `${wind.gustSpeed} ${wind.unit}${marker(copiedWind && gustSource === 'retrieved' && weatherInputs.verified.gustSpeed)}` : t('bp.unavailable'), source: wind.gustSpeed.trim() ? (gustSource === 'retrieved' ? t('bp.src.retrieved', { source: windSource }) : t('bp.src.manualEntry')) : t('bp.unavailable') },
    ] }
})

// ---------------------------------------------------------------------------
// ViewModel — single deterministic mapping of uiState → presentational flags
//
// Every UI rendering decision lives here. A test can set store.uiState to any
// value and snapshot the entire viewModel to verify correctness.
// ---------------------------------------------------------------------------

const viewModel = computed(() => {
  const state = store.uiState

  const bannerSeverity: 'success' | 'warning' | 'critical' | null =
    state === 'VERIFIED_SAFE'
      ? 'success'
      : state === 'WARNING'
        ? 'warning'
        : state === 'ERROR_CRITICAL'
          ? 'critical'
          : null

  return {
    stateClass: `state--${state}` as const,

    isInitial: state === 'INITIAL',
    isLoading: state === 'LOADING',
    isError: state === 'ERROR_CRITICAL',
    isWarning: state === 'WARNING',
    isSafe: state === 'VERIFIED_SAFE',

    /** M&B section is locked until an aircraft is loaded */
    mbLocked: state === 'INITIAL' || state === 'LOADING',

    inputsDisabled: state === 'INITIAL' || state === 'LOADING',

    statusHint:
      state === 'UNCONFIGURED'
        ? t('mb.hint.complete')
        : state === 'UNVERIFIED'
          ? t('mb.hint.verify')
          : null,

    bannerSeverity,

    canExport: state === 'VERIFIED_SAFE' || state === 'WARNING',
    exportRequiresConfirmation: state === 'UNVERIFIED',

    showChart: state !== 'INITIAL' && state !== 'LOADING',
    showResultSummary: store.lastResult !== null,
  }
})

// ---------------------------------------------------------------------------
// Event handlers — pure delegation to store actions
// ---------------------------------------------------------------------------

function onStationWeightChange(stationIndex: number, weight: number): void {
  store.updateStationWeight(stationIndex, weight)
}

function onCategoryChange(category: string): void {
  store.changeCertificationCategory(category)
}

// ─── confirm-then-undo Reset Payload ──────────────────────────────────────
//
// A single tap on Reset Payload wipes every station weight — catastrophic
// workload at a just-loaded, engine-running aircraft. Gate it behind a confirm
// carrying the discard count, then offer a short undo window that restores the
// captured pre-reset weights via the public updateStationWeight action.

const showResetConfirm = ref(false)
const resetSnapshot = ref<{ index: number; weight: number; imported?: boolean; estimated?: boolean }[] | null>(null)

/** Stations the pilot has actually entered a non-default weight for. */
const resetCandidateCount = computed(
  () => stations.value.filter((s) => s.touched && s.weight > 0).length,
)

const resetMessage = computed(() => {
  const count = resetCandidateCount.value
  if (count === 0) return t('mb.reset.messageNone')
  return t(count === 1 ? 'mb.reset.messageOne' : 'mb.reset.messageMany', { count: n(count) })
})

function onResetPayload(): void {
  showResetConfirm.value = true
}

function onCancelReset(): void {
  showResetConfirm.value = false
}

function onConfirmReset(): void {
  showResetConfirm.value = false
  newPreparation.value?.dismiss()
  // Snapshot before wiping so undo can restore the exact prior load.
  resetSnapshot.value = store.stations.map((s) => ({ index: s.index, weight: s.weight, imported: s.imported, estimated: s.estimated }))
  store.resetPayload()
}

function onUndoReset(): void {
  const snapshot = resetSnapshot.value
  resetSnapshot.value = null
  if (!snapshot) return
  for (const s of snapshot) {
    store.updateStationWeight(s.index, s.weight)
    if (s.imported) store.stations[s.index]!.imported = true
    if (s.estimated) store.stations[s.index]!.estimated = true
  }
}

function onDismissResetUndo(): void {
  resetSnapshot.value = null
}

function onAircraftSelected(event: Event): void {
  const select = event.target as HTMLSelectElement
  const id = select.value
  // The placeholder does not discard preparation; keep its displayed identity current.
  if (!id) {
    select.value = selectedAircraftId.value
    return
  }
  catalogueError.value = null

  const fleetProfile = fleetProfiles.value.find((a) => a.id === id)
  if (!fleetProfile) return

  // A Draft, or a Verified profile whose sign-off has expired, must not be
  // loaded for computation until the pilot explicitly acknowledges it inline
  // (REQ-AC-005/007, H-011). The controlled `:value` binding reverts the
  // <select> to the current aircraft until the acknowledgement resolves.
  const reason = guardReasonFor(fleetProfile)
  if (reason) {
    pendingSelection.value = { profile: fleetProfile, reason }
    return
  }

  loadSelectedProfile(fleetProfile)
}

/** Map → validate → load a selected fleet profile into the M&B store. */
function loadSelectedProfile(fleetProfile: AircraftProfile): void {
  // Loading a profile resolves any pending acknowledgement — clearing it here
  // also dismisses a stale banner if the pilot picks a clean profile while one
  // is still showing.
  pendingSelection.value = null

  const mapped = mapFleetProfileToContext(fleetProfile)
  const validation = AircraftContextSchema.safeParse(mapped)
  if (!validation.success) {
    catalogueError.value = t('mb.error.profileInvalid', { id: fleetProfile.id })
    return
  }

  // Entries belong to their aircraft: keep these, bring back the target's own.
  // Stash first — activating the new profile resets the loaded aircraft.
  sessionPersistenceStore.stashCurrent()
  activeAircraftStore.setActiveProfile(fleetProfile)
  store.loadProfile(validation.data)
  const stashed = sessionPersistenceStore.takeStashed(fleetProfile.id)
  if (stashed) store.applyRestoredSession(stashed)
  massBalanceRestored.value = !!stashed
}

/** Pilot confirmed the acknowledgement — load the gated (draft/expired) profile. */
function onConfirmSelection(): void {
  const pending = pendingSelection.value
  const payload = pendingRestoredPayload.value
  pendingSelection.value = null
  pendingRestoredPayload.value = null
  if (!pending) return
  loadSelectedProfile(pending.profile)
  // Restored station weights are re-applied only once the profile loads cleanly.
  if (payload && store.aircraft) { store.applyRestoredSession(payload); massBalanceRestored.value = true }
}

/** Pilot declined — leave the current aircraft loaded, drop the pending selection. */
function onCancelSelection(): void {
  pendingSelection.value = null
  // Declining a deferred restore discards the stale session so it doesn't
  // reload on the next mount.
  if (pendingRestoredPayload.value) {
    pendingRestoredPayload.value = null
    sessionPersistenceStore.clearSession()
  }
}

/** Flush the debounced autosave first: it is suspended once the demo starts. */
function onStartDemo(): void {
  sessionPersistenceStore.saveSession()
  store.enterDemo()
}
</script>

<template>
  <div class="fp-view" :class="[viewModel.stateClass, { 'fp-view--demo': store.isDemoActive }]">

    <!-- ═══ Sticky breadcrumb stack (REQ-UI-SCROLL) ════════════════════════ -->
    <!-- One row per card the pilot has scrolled past. Each strip mirrors  -->
    <!-- the in-flow card header — same badge, title, accent border, AND   -->
    <!-- the right-aligned trailing content (aircraft label / state badge  -->
    <!-- / locked badge). Tap a strip to return.                 -->
    <!-- Wide screens: the wrapper has no box and both parts keep their own place. Phones: one bar. -->
    <div class="prep-bar">
      <div class="prep-bar__steps">
        <div
          v-if="stuckCards.length > 0"
          ref="stepChips"
          class="prep-sticky-stack"
          role="navigation"
          :aria-label="t('mb.sticky.label')"
        >
          <button
            v-for="(card, index) in stuckCards"
            :key="card.id"
            type="button"
            class="prep-sticky-strip"
            :data-card="card.id"
            :aria-current="index === stuckCards.length - 1 ? 'step' : undefined"
            :class="{
              'prep-sticky-strip--accent': stripIsAccented(card),
              'prep-sticky-strip--compact': index < stuckCards.length - 1,
            }"
            @click="onStripTap(card)"
          >
            <span
              class="prep-sticky-strip__badge"
            >
              {{ card.badge }}
            </span>
            <span
              class="prep-sticky-strip__title"
            >{{ card.title }}</span>
            <span class="prep-sticky-strip__short-title" aria-hidden="true">{{ shortCardTitle(card.id) }}</span>

            <!-- Trailing content — same as the in-flow card header so the
                 pinned strip carries the card's identity (registration,
                 or verification state). -->
            <template v-if="card.id === 'aircraft'">
              <span v-if="aircraftLabel" class="prep-sticky-strip__aircraft-label">{{ aircraftLabel }}</span>
            </template>
            <template v-else-if="card.id === 'mb'">
              <span
                v-if="viewModel.mbLocked"
                class="prep-sticky-strip__locked"
              >
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                  <rect x="2" y="6" width="10" height="7" rx="1.5" stroke="currentColor" stroke-width="1.2" />
                  <path d="M4 6V4a3 3 0 016 0v2" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" />
                </svg>
                <span class="prep-sticky-strip__locked-text">{{ t('mb.locked.badge') }}</span>
              </span>
              <span
                v-else-if="viewModel.bannerSeverity"
                class="prep-sticky-strip__state-badge"
                :class="`prep-sticky-strip__state-badge--${viewModel.bannerSeverity}`"
              >
                {{ viewModel.isSafe ? t('mb.state.withinLimits') : viewModel.isWarning ? t('mb.state.warning') : t('mb.state.critical') }}
              </span>
            </template>
            <span class="sr-only">{{ t('mb.sticky.scrollTo') }}</span>
          </button>
        </div>
      </div>
      <span v-if="!online" class="prep-bar__offline" data-testid="prep-bar-offline"><span aria-hidden="true">○</span>{{ t('mb.bar.offline') }}</span>
      <button
        v-if="store.aircraft"
        type="button"
        class="prep-bar__summary"
        :aria-current="stuckMap.summary ? 'step' : undefined"
        data-testid="prep-bar-summary"
        @click="onSummaryTap"
      >{{ t('mb.bar.summary') }}</button>
      <!-- Hidden during a demo so a what-if copy is never printed as the real plan. -->
      <MbPrintPreview v-if="!store.isDemoActive" :key="preparationRevision" :source="printSource" :read-source="() => printSource" :annotations="annotationStore.forAircraft(store.aircraft?.id)" :can-mark-verified="runwayStore.canVerify" :mark-verified="markRunwayVerified" :review="showReviewState ? { label: review.label.value, approved: review.status.value === 'approved' } : null" />
    </div>

    <!-- ═══ Page header ════════════════════════════════════════════════════ -->
    <div class="fp-page-header">
      <h1 class="fp-page-title">{{ t('mb.page.title') }}</h1>
      <p class="fp-page-sub">{{ t('mb.page.sub', { energy: isElectric ? t('mb.page.subEnergy') : t('mb.page.subFuel') }) }}</p>
    </div>


    <ReviewBadge v-if="showReviewState" :status="review.status.value" :label="review.label.value" />

    <!-- Demo / what-if: edits run on a scratch copy; autosave is suspended and
         discarding restores the saved plan unchanged. Local only; no approval. -->
    <div v-if="store.isDemoActive" class="demo-banner" role="status" data-testid="demo-banner">
      <strong>{{ t('mb.demo.title') }}</strong>
      <span class="demo-banner__message">
        {{ t('mb.demo.message') }}
      </span>
      <button
        type="button"
        class="demo-banner__discard"
        data-testid="demo-discard"
        @click="store.exitDemo()"
      >
        {{ t('mb.demo.discard') }}
      </button>
    </div>
    <div v-else-if="store.aircraft" class="demo-start">
      <button type="button" class="demo-start__button" data-testid="demo-start" @click="onStartDemo">
        {{ t('mb.demo.start') }}
      </button>
      <NewPreparationAction ref="newPreparation" :key="store.aircraft.id" :registration="store.aircraft.registration" :clear="startNewPreparation" />
    </div>

    <div v-if="showDraftBanner" class="session-drop-banner" role="status" aria-live="polite" data-testid="restored-draft-banner">
      <strong>{{ t('mb.draft.title') }}</strong>
      <span class="session-drop-banner__message">
        {{ t('mb.draft.message', { saved: draftStore.restored ? t('mb.draft.savedAt', { when: formatWhen(draftStore.restored.savedAt) }) : '' }) }}
      </span>
      <button type="button" class="session-drop-banner__dismiss" @click="massBalanceRestored = false; draftStore.restored = null">{{ t('mb.action.dismiss') }}</button>
      <button v-if="!showClearDraftConfirm" type="button" class="session-drop-banner__dismiss" data-testid="clear-draft" @click="showClearDraftConfirm = true">{{ t('mb.draft.clear') }}</button>
      <span v-else role="alertdialog" :aria-label="t('mb.draft.clearLabel')">
        {{ t('mb.draft.clearQuestion') }}
        <button type="button" class="session-drop-banner__dismiss" data-testid="confirm-clear-draft" @click="onConfirmClearDraft">{{ t('mb.draft.clearConfirm') }}</button>
        <button type="button" class="session-drop-banner__dismiss" @click="showClearDraftConfirm = false">{{ t('mb.action.keep') }}</button>
      </span>
    </div>

    <FlightPlansPanel
      v-if="plansAvailable && workspaces.active && !store.isDemoActive"
      :workspace-id="workspaces.active.id"
      :workspace-name="workspaces.active.name"
      :aircraft-label="planAircraftLabel"
      :gate="gateExport"
      :build="buildFlightPlan"
      :open="openFlightPlan"
    />

    <UnverifiedExportGate v-if="pendingExport && exportGate" :gate="exportGate" :action="pendingExport.label" @acknowledge="acknowledgeExport" @cancel="pendingExport = null" />


    <!-- ═══ Session restore banner (INFO-SYS-001) ════════════════════════════
         Shown when the persisted preflight session could not be restored on
         this reload (PWA-cache rollback or corrupt payload). Dismissible —
         the pilot acknowledges that a fresh session was started.
         Refs #259, #353. -->
    <div
      v-if="sessionDropBanner"
      class="session-drop-banner"
      :data-reason="sessionDropBanner.reason"
      role="status"
      aria-live="polite"
    >
      <strong>{{ sessionDropBanner.code }}</strong>
      <span class="session-drop-banner__message">{{ sessionDropBanner.message }}</span>
      <button
        type="button"
        class="session-drop-banner__dismiss"
        :aria-label="t('mb.session.dismissLabel')"
        @click="dismissSessionDropBanner"
      >
        {{ t('mb.action.dismiss') }}
      </button>
    </div>

    <nav class="prep-nav" :aria-label="t('mb.nav.label')">
      <a v-for="link in sectionLinks" :key="link.id" :href="`#${link.id}`">{{ link.label }}</a>
    </nav>

    <section id="prep-card-flight" class="prep-card" aria-labelledby="prep-flight-title">
      <div class="prep-card__header">
        <span class="prep-card__badge">01</span>
        <h2 id="prep-flight-title" class="prep-card__title">{{ t('mb.card.flight') }}</h2>
      </div>
      <FlightSection />
    </section>

    <!-- ═══ AIRCRAFT SELECTION CARD (always visible) ══════════════════════ -->
    <section
      id="prep-card-aircraft"
      class="prep-card prep-card--aircraft"
      :aria-label="t('mb.aircraft.label')"
    >
      <div class="prep-card__header">
        <span class="prep-card__badge">02</span>
        <h2 class="prep-card__title">{{ t('mb.card.aircraft') }}</h2>
        <span v-if="aircraftLabel" class="aircraft-label">{{ aircraftLabel }}</span>
      </div>

      <!-- Catalogue validation error -->
      <div v-if="catalogueError" class="inline-alert inline-alert--critical" role="alert">
        {{ catalogueError }}
      </div>

      <!-- Fleet load timed out: escalate the spinner to an actionable error -->
      <div
        v-if="isFleetLoading && loadTimedOut"
        class="inline-alert inline-alert--critical fleet-error"
        role="alert"
      >
        <span>{{ t('mb.fleet.slow') }}</span>
        <div class="fleet-error__actions">
          <button type="button" class="retry-btn" @click="onRetry">{{ t('mb.action.retry') }}</button>
          <button type="button" class="retry-btn retry-btn--ghost" @click="onGoToFleet">
            {{ t('mb.fleet.goToFleet') }}
          </button>
        </div>
      </div>

      <!-- Fleet hydrating -->
      <div v-else-if="isFleetLoading" class="loading" aria-busy="true" aria-live="polite">
        <span class="loading-spinner" aria-hidden="true" />
        <span>{{ t('mb.fleet.loading') }}</span>
      </div>

      <!-- Fleet load error -->
      <div
        v-else-if="isFleetError"
        class="inline-alert inline-alert--critical fleet-error"
        role="alert"
      >
        <span>{{ fleetStore.fleetLoadError }}</span>
        <button type="button" class="retry-btn" @click="onRetry">{{ t('mb.action.retry') }}</button>
      </div>

      <!-- Empty fleet CTA (REQ-AC-001, UJ-F-002) -->
      <section
        v-else-if="isFleetEmpty"
        class="fleet-empty"
        :aria-label="t('mb.fleet.emptyLabel')"
      >
        <p v-if="workspaces.orgActive" class="fleet-empty__text">
          {{ t('mb.fleet.emptyOrg') }}
        </p>
        <p v-else class="fleet-empty__text">
          {{ t('mb.fleet.empty') }}
        </p>
        <button v-if="!workspaces.orgActive" type="button" class="fleet-empty__cta" @click="onAddAircraft">
          {{ t('mb.fleet.add') }}
        </button>
      </section>

      <!-- Populated fleet picker -->
      <div v-else-if="hasFleet" class="aircraft-selector-row">
        <div class="aircraft-selector-field">
          <!-- Label text changes so "Select aircraft" is absent from rendered text after an aircraft is loaded -->
          <div class="help-head">
            <label for="aircraft-select" class="field-label">
              {{ store.aircraft ? t('mb.aircraft.fieldLoaded') : t('mb.aircraft.fieldSelect') }}
            </label>
            <InfoPopover term="massBalanceAircraft" />
          </div>
          <select
            id="aircraft-select"
            :value="selectedAircraftId"
            :aria-label="t('mb.aircraft.fieldSelect')"
            class="aircraft-select"
            @change="onAircraftSelected"
          >
            <option value="">{{ t('mb.aircraft.choose') }}</option>
            <optgroup v-if="lastUsedProfile" :label="t('mb.aircraft.groupLastUsed')">
              <option
                :value="lastUsedProfile.id"
                :class="{
                  'opt-draft': lastUsedProfile.status === 'draft' || isExpiredVerified(lastUsedProfile),
                }"
              >
                {{ optionLabel(lastUsedProfile) }}
              </option>
            </optgroup>
            <optgroup v-if="verifiedProfiles.length > 0" :label="t('mb.aircraft.groupVerified')">
              <option
                v-for="aircraft in verifiedProfiles"
                :key="aircraft.id"
                :value="aircraft.id"
                :class="{ 'opt-draft': isExpiredVerified(aircraft) }"
              >
                {{ optionLabel(aircraft) }}
              </option>
            </optgroup>
            <optgroup v-if="draftProfiles.length > 0" :label="t('mb.aircraft.groupDraft')">
              <option
                v-for="aircraft in draftProfiles"
                :key="aircraft.id"
                :value="aircraft.id"
                class="opt-draft"
              >
                {{ optionLabel(aircraft) }}
              </option>
            </optgroup>
          </select>

          <!-- Inline acknowledgement before an unverified (draft) or expired
               Verified envelope loads — both are gated at this Go/No-Go entry
               point (REQ-AC-005/007, H-011). -->
          <div
            v-if="pendingAck"
            class="draft-ack"
            role="alertdialog"
            :aria-label="t('mb.ack.label')"
          >
            <p class="draft-ack__message">
              <strong>{{ pendingAck.heading }}</strong>
              {{ pendingAck.body }}
            </p>
            <div class="draft-ack__actions">
              <button type="button" class="draft-ack__btn draft-ack__btn--cancel" @click="onCancelSelection">
                {{ t('mb.action.cancel') }}
              </button>
              <button type="button" class="draft-ack__btn draft-ack__btn--continue" @click="onConfirmSelection">
                {{ t('mb.ack.continue') }}
              </button>
            </div>
          </div>
        </div>

        <div v-if="categories.length > 1" class="aircraft-selector-field">
          <div class="help-head">
            <label class="field-label" for="category-select">{{ t('mb.aircraft.category') }}</label>
            <InfoPopover term="massBalanceCategory" />
          </div>
          <select
            id="category-select"
            :value="activeCategory"
            :disabled="viewModel.inputsDisabled"
            :aria-label="t('mb.aircraft.categoryLabel')"
            class="aircraft-select"
            @change="onCategoryChange(($event.target as HTMLSelectElement).value)"
          >
            <option v-for="cat in categories" :key="cat" :value="cat">
              {{ cat }}
            </option>
          </select>
        </div>
      </div>

      <WindLimitsSummary
        v-if="store.aircraft"
        class="aircraft-wind-limits"
        :wind-limits="activeWindLimits"
      />

      <!-- Mass-balance profile-loading spinner (distinct from fleet hydration) -->
      <div v-if="viewModel.isLoading" class="loading" aria-busy="true" aria-live="polite">
        <span class="loading-spinner" aria-hidden="true" />
        <span>{{ t('mb.aircraft.loadingProfile') }}</span>
      </div>
    </section>

    <!-- ═══ MASS & BALANCE CARD ════════════════════════════════════════════ -->
    <section
      id="prep-card-mb"
      class="prep-card prep-card--mb"
      :class="{ 'prep-card--locked': viewModel.mbLocked }"
      :aria-label="t('mb.card.mbRegion')"
    >
      <div class="prep-card__header">
        <span class="prep-card__badge">03</span>
        <h2 class="prep-card__title">{{ t('mb.card.mb') }}</h2>
        <span v-if="viewModel.mbLocked" class="locked-badge" :aria-label="t('mb.locked.label')">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
            <rect x="2" y="6" width="10" height="7" rx="1.5" stroke="currentColor" stroke-width="1.2" />
            <path d="M4 6V4a3 3 0 016 0v2" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" />
          </svg>
          {{ t('mb.locked.badge') }}
        </span>
        <span v-else-if="viewModel.bannerSeverity" class="state-badge" :class="`state-badge--${viewModel.bannerSeverity}`">
          {{ viewModel.isSafe ? t('mb.state.withinLimits') : viewModel.isWarning ? t('mb.state.warning') : t('mb.state.critical') }}
        </span>
      </div>

      <!-- Locked overlay (INITIAL/LOADING with no aircraft) -->
      <div v-if="viewModel.mbLocked" class="locked-placeholder" aria-hidden="true">
        <svg width="40" height="40" viewBox="0 0 40 40" fill="none" class="locked-icon">
          <rect x="6" y="18" width="28" height="18" rx="4" stroke="currentColor" stroke-width="2" />
          <path d="M12 18V13a8 8 0 0116 0v5" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
          <circle cx="20" cy="27" r="2" fill="currentColor" />
        </svg>
        <p class="locked-hint">{{ t('mb.locked.hint') }}</p>
      </div>

      <!-- Active M&B content -->
      <template v-else>
        <!-- Status banner (WARNING / ERROR_CRITICAL / VERIFIED_SAFE) -->
        <div
          v-if="viewModel.bannerSeverity && !warningBannerDismissed"
          class="state-banner"
          :class="[`banner--${viewModel.bannerSeverity}`, { 'banner--flashing': store.hasCriticalNotification }]"
          role="alert"
          :aria-live="viewModel.isError ? 'assertive' : 'polite'"
          data-testid="state-banner"
        >
          <strong v-if="viewModel.isWarning || viewModel.isError" class="state-banner__label">
            {{ viewModel.isWarning ? t('mb.state.warning') : t('mb.state.critical') }}
          </strong>
          <button
            v-if="viewModel.isWarning"
            type="button"
            class="state-banner__dismiss"
            @click="dismissWarningBanner"
          >
            {{ t('mb.banner.dismissWarning') }}
          </button>
          <div
            v-for="n in notifications"
            :key="n.id"
            class="notification"
            :class="`notification--${n.severity.toLowerCase()}`"
          >
            {{ notificationText(n) }}
          </div>
          <div v-if="viewModel.isSafe" class="notification notification--success">
            {{ t('mb.banner.withinLimits') }}
          </div>
        </div>

        <!-- Status hint (UNCONFIGURED / UNVERIFIED) -->
        <p v-if="viewModel.statusHint || firstIncompleteStation" class="status-hint" role="status">
          {{ viewModel.statusHint || t('mb.hint.errors') }}
          <button
            v-if="firstIncompleteStation"
            type="button"
            class="review-input-btn"
            :aria-controls="`station-${firstIncompleteStation.index}`"
            @click="focusFirstIncompleteStation"
          >
            {{ t('mb.hint.review', { name: firstIncompleteStation.name }) }}
          </button>
        </p>

        <!-- Two-column (desktop) / stacked (mobile) layout -->
        <div class="mb-layout">
          <!-- Left column: station inputs -->
          <div class="mb-layout__column">
          <section class="mb-layout__inputs">
            <InputGroupCard>
              <MassStationInput
                v-for="station in stations"
                :key="station.index"
                :station="station"
                :unit="store.aircraft?.loadPoints[station.index]?.unit || parseSourceUnit(store.aircraft?.sourceUnit ?? '')?.massUnit"
                :unusable-fuel="store.aircraft?.loadPoints[station.index]?.fuelTank?.unusableFuel ?? 0"
                :max-capacity="store.aircraft?.loadPoints[station.index]?.fuelTank
                  ? (store.aircraft?.loadPoints[station.index]?.operationalLimit ?? null)
                  : null"
                :presets="presetsForStation(station.index)"
                :passenger-profiles="passengerProfilesForStation(station.index)"
                :optional-occupant="isOptionalOccupant(station.index)"
                :occupant-station="isOccupantStation(station.index)"
                :disabled="viewModel.inputsDisabled"
                @update:weight="onStationWeightChange(station.index, $event)"
                @confirm-estimate="store.confirmEstimatedLoad(station.index)"
              />
            </InputGroupCard>
          </section>
          <!-- Outside the scrolling inputs so it is never clipped, and ahead of the chart on a phone. -->
          <AnswerLine :blocks="answerBlocks.load" />
          <div class="input-actions">
            <!--
              Surface Reset-Payload semantics so the affordance is clear
              before the pilot taps. The button itself remains the primary
              control; the native `title` is the tooltip surface on pointer
              devices, and a sibling caption restates the intent for touch /
              screen-reader use where `title` is unreliable.
            -->
            <button
              class="reset-btn"
              :disabled="viewModel.inputsDisabled"
              aria-describedby="reset-payload-hint"
              :title="t('mb.reset.title')"
              @click="onResetPayload"
            >
              {{ t('mb.reset.button') }}
            </button>
            <p id="reset-payload-hint" class="reset-hint sr-only">
              {{ t('mb.reset.hint') }}
            </p>
          </div>
          </div>

          <!-- Right column: chart + result summary -->
          <aside class="mb-layout__results">
            <CGEnvelopeChart
              v-if="viewModel.showChart"
              :result="lastResult"
              :trip-arrival="isElectric ? null : fuelPlanning.tripArrivalPoint.value"
              :envelope="envelope"
              :graph-type="graphType"
              :severity="viewModel.bannerSeverity"
              :mass-unit="resultUnits.preferences.resultMass"
              :arm-unit="resultUnits.preferences.resultArm"
            />

            <ResultSummary
              v-if="viewModel.showResultSummary"
              :result="lastResult"
              :limits="categoryLimits"
              :can-export="viewModel.canExport"
              :mass-unit="resultUnits.preferences.resultMass"
              :arm-unit="resultUnits.preferences.resultArm"
              @update:mass-unit="resultUnits.set('resultMass', $event)"
              @update:arm-unit="resultUnits.set('resultArm', $event)"
              :show-limit-difference="!pendingSelection && !viewModel.isLoading"
              :answer-withheld="loadAnswerWithheld"
              :arrival="fuelPlanning.tripArrivalPoint.value"
              :export-requires-confirmation="viewModel.exportRequiresConfirmation"
            />
            <AnnotationPanel v-if="store.aircraft && !store.isDemoActive" :aircraft-id="store.aircraft.id" fold :warnings="notifications.filter(n => n.severity !== 'INFO').map(n => `${n.id} · ${notificationText(n)}`)" />
          </aside>
        </div>
      </template>
    </section>

    <!-- Fuel or electric energy planning -->
    <section
      id="prep-card-fuel"
      class="prep-card"
      :aria-label="energySectionTitle"
    >
      <div class="prep-card__header">
        <span class="prep-card__badge">04</span>
        <h2 class="prep-card__title">{{ energySectionTitle }}</h2>
      </div>
      <ElectricEnergyCard v-if="isElectric" :planning="electricPlanning" />
      <FuelEnduranceCard v-else :planning="fuelPlanning" :runway-fails="runwayFails">
        <template #answer><AnswerLine :blocks="answerBlocks.fuel" /></template>
      </FuelEnduranceCard>
    </section>

    <section id="prep-card-weather" class="prep-card" aria-labelledby="prep-weather-title">
      <div class="prep-card__header">
        <span class="prep-card__badge">05</span>
        <h2 id="prep-weather-title" class="prep-card__title">{{ t('mb.card.weather') }}</h2>
      </div>
      <p class="conditions-note" data-testid="conditions-note">{{ t('wx.panel.notOfficial') }}</p>
      <FlightTimes :times="flightTimes" :trip-minutes="tripMinutes" />
      <button v-if="flightAerodromes" type="button" class="weather-all" :disabled="!online" @click="fetchAllWeather">{{ t('wx.all.button') }}</button>
      <section v-if="flightPlan.departure && (!flightPlan.local || flightPlan.alternate)" class="leg-heading" data-testid="conditions-departure">
        <h3>{{ t('mb.weather.departure', { where: t('mb.weather.runwayOf', { aerodrome: flightPlan.departure.runway.aerodrome, designator: flightPlan.departure.runway.designator }) }) }}</h3>
      </section>
      <CarriedConditionsNote :entered-for="flightPlan.carriedFor('departure')" data-testid="carried-departure" />
      <WeatherPanel ref="departurePanel" :key="preparationRevision" :station="flightPlan.departure?.runway.icao" :aerodrome="flightPlan.departure?.runway.aerodrome" :picked-station="flightPlan.departure?.runway.weatherStation" @pick="pickWeatherStation(flightPlan.departure, $event)" :planned-time="flightTimes.departure" :return-time="flightPlan.local ? flightTimes.arrival : null" @station="weatherStation = $event" @forecast="useManualRunwayStore().updateForecast($event)" @observation="useManualRunwayStore().updateWeather($event)" @apply="weatherInputs.copyRetrieved" />
      <section v-if="!flightPlan.local" class="leg-conditions" data-testid="conditions-destination">
        <h3>{{ t('mb.weather.destination', { where: flightPlan.destination ? t('mb.weather.runwayOf', { aerodrome: flightPlan.destination.runway.aerodrome, designator: flightPlan.destination.runway.designator }) : t('mb.weather.selectDestination') }) }}</h3>
        <WeatherPanel ref="destinationPanel" :key="`destination-${preparationRevision}`" :station="flightPlan.destination?.runway.icao" :aerodrome="flightPlan.destination?.runway.aerodrome" :picked-station="flightPlan.destination?.runway.weatherStation" @pick="pickWeatherStation(flightPlan.destination, $event)" :planned-time="flightTimes.arrival" :store="destinationWeather" id-prefix="weather-destination" :title="t('mb.weather.destinationInputs')" @apply="destinationWeather.copyRetrieved" />
      </section>
      <section v-if="flightPlan.alternate" id="conditions-alternate" class="leg-conditions" data-testid="conditions-alternate">
        <h3>{{ t('mb.weather.alternate', { where: t('mb.weather.runwayOf', { aerodrome: flightPlan.alternate.runway.aerodrome, designator: flightPlan.alternate.runway.designator }) }) }}</h3>
        <CarriedConditionsNote :entered-for="flightPlan.carriedFor('alternate')" data-testid="carried-alternate" />
        <WeatherPanel ref="alternatePanel" :key="`alternate-${preparationRevision}`" :station="flightPlan.alternate?.runway.icao" :aerodrome="flightPlan.alternate?.runway.aerodrome" :picked-station="flightPlan.alternate?.runway.weatherStation" @pick="pickWeatherStation(flightPlan.alternate, $event)" :planned-time="flightTimes.alternate" :store="alternateWeather" id-prefix="weather-alternate" :title="t('mb.weather.alternateInputs')" @apply="alternateWeather.copyRetrieved" />
      </section>
    </section>

    <!-- ═══ Performance ═══════════════════════════════════════════════════ -->
    <section id="prep-card-performance" class="prep-card" aria-labelledby="prep-performance-title">
      <div class="prep-card__header">
        <span class="prep-card__badge">06</span>
        <h2 id="prep-performance-title" class="prep-card__title">{{ t('mb.card.performance') }}</h2>
      </div>
      <p v-if="unavailableAssessments.includes('Wind limits')" data-testid="wind-limits-unavailable">{{ t('mb.performance.windLimitsUnavailable') }}</p>
      <FlightPrepPerformance v-model:wind="windInput" :step="performanceStep" :context="performanceContext" @wind-compared="windCompared = $event" />
      <p v-if="runwayChangeFailed" role="alert">{{ t('mbp.decision.other.failed') }}</p>
      <AnswerLine :blocks="stepRunwayBlocks" :typed="performanceStep.takeoffTyped.value" @plan="planDeparture" />
    </section>

    <section v-if="store.aircraft" id="prep-card-summary" class="prep-card prep-card--summary" aria-labelledby="prep-summary-title">
      <div class="prep-card__header">
        <span class="prep-card__badge">07</span>
        <h2 id="prep-summary-title" class="prep-card__title">{{ t('mb.card.summary') }}</h2>
        <button type="button" class="prep-card__action" data-testid="edit-flight" @click="editFlight">{{ t('mb.summary.editFlight') }}</button>
      </div>
      <p v-if="hasEstimatedLoad" class="estimate-note" data-testid="estimated-fuel-note">{{ t('mbp.return.estimateNote') }} <a :href="`#station-${estimatedStationIndex}`">{{ t('mbp.return.fuelLink') }}</a></p>
      <p v-if="runwayChangeFailed" role="alert">{{ t('mbp.decision.other.failed') }}</p>
      <DecisionView :blocks="decisionBlocks" :typed="performanceStep.takeoffTyped.value" @plan="planDeparture" />
      <ReturnFlightPanel
        :offered="returnFlight.offered.value"
        :blocker="returnFlight.blocker.value"
        :holds="returnFlight.other.value?.holds ?? null"
        :status="returnFlight.status.value"
        :replaces="replacedRoute"
        @plan="returnFlight.planReturn()"
        @replace="returnFlight.planReturn(true)"
        @keep="returnFlight.keep()"
        @switch="returnFlight.switchDirection()"
      />
    </section>

    <!-- One closed area for trainer and rarely used tools; opens itself while a tool holds an entry or a notice. -->
    <AdvancedSection :summary="t('mb.moreTools')" :active="moreToolsActive" stack data-testid="more-tools">
    <section v-if="!store.isDemoActive" class="local-export" :aria-label="t('mb.export.label')">
      <button type="button" data-testid="flight-prep-export" @click="gateExport(exportFlightPreparation, t('mb.export.actionJson'))">{{ t('mb.export.button') }}</button>
      <p>{{ t('mb.export.note') }}</p>
    </section>
    <HandoverExchange
      v-if="store.aircraft && !store.isDemoActive"
      :notice="handoverNotice"
      @export="gateExport(onExportHandover, t('mb.export.actionHandover'))"
      @import="onImportHandover"
      @dismiss="handoverState = null"
    />
    <TrainingReview
      v-if="store.aircraft && !store.isDemoActive"
      :plan="trainingPlan"
      :blocker="planBlocker"
      :warnings="reviewWarnings"
      :review="review"
      :apply-plan="applyTrainingPlan"
      :gate-save="(run: () => void) => gateExport(run, t('mb.export.actionReview'))"
    />
      <ForecastSelection :key="preparationRevision" :station="weatherStation" :flight="toolPlaces" @active="forecastToolActive = $event" :current-qnh="weatherInputs.qnh.qnh" :current-qnh-unit="weatherInputs.qnh.qnhUnit" @apply="(field, values, source, phase) => (phase === 'arrival' ? flightPlan.weatherOf('destination') : weatherInputs).copyRetrieved(field, values, source)" />
      <AdvancedSection v-if="performanceContext.profile" :summary="t('perf.sources.heading')" :active="!!performanceStep.manualConfiguration.value">
        <CorrectionSourcePanel id="correction-sources" v-model:configuration="performanceStep.manualConfiguration.value" :profile="performanceContext.profile" :tables-complete="performanceStep.tables.value?.status === 'ready'" :ready="performanceContext.ready" :inputs-revision="performanceStep.inputKey.value" />
      </AdvancedSection>
      <AdvancedSection v-if="!store.isDemoActive && performanceContext.profile && performanceContext.ready" :summary="t('perf.instructorNotes')">
        <AnnotationPanel :key="performanceContext.profile.id" :aircraft-id="performanceContext.profile.id" :warnings="performanceStep.annotationWarnings.value" performance />
      </AdvancedSection>
    </AdvancedSection>

    <!-- ═══ Operational disclaimer (bottom, non-blocking) ═════════════════ -->
    <div class="disclaimer" role="note" :aria-label="t('mb.disclaimer.label')">
      <strong>{{ t('mb.disclaimer.lead') }}</strong> {{ t('mb.disclaimer.body') }}
    </div>

    <!-- Reset Payload confirmation + undo -->
    <ConfirmDialog
      :open="showResetConfirm"
      :title="t('mb.reset.dialogTitle')"
      :message="resetMessage"
      :confirm-label="t('mb.reset.confirm')"
      :cancel-label="t('mb.action.keep')"
      variant="danger"
      @confirm="onConfirmReset"
      @cancel="onCancelReset"
    />

    <UndoToast
      :open="resetSnapshot !== null"
      :message="t('mb.reset.toast')"
      :action-label="t('mb.reset.undo')"
      :duration="5000"
      @undo="onUndoReset"
      @dismiss="onDismissResetUndo"
    />

  </div>
</template>

<style scoped>
.local-export { margin: 0.75rem 0; padding: 0.75rem; border: 1px solid var(--color-border, #888); }
.local-export button { min-height: 44px; }
/* ─── Page shell ─────────────────────────────────────────────────────────── */

.fp-view {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-6);
  max-width: 1280px;
  margin: 0 auto;
  --prep-sticky-h: 2.75rem;
}

/* ─── Sticky breadcrumb stack (fixed-position, fills the gap below the
 *      app header with one strip per card the pilot has scrolled past) ── */

.prep-sticky-stack {
  position: fixed;
  top: var(--nav-header-height);
  left: 0;
  right: 0;
  z-index: 150; /* below app header (200) + PWA banner (150), above main content */
  display: flex;
  flex-direction: row;
  gap: var(--space-2);
  background: var(--color-surface-card);
  border-bottom: 1px solid var(--color-divider);
  pointer-events: none; /* let the underlying scroll show through gaps */
}

.prep-sticky-strip {
  margin: 0;
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: var(--space-3);
  width: 100%;
  min-height: var(--prep-sticky-h);
  padding: 0 var(--space-6);
  background: var(--color-surface-card);
  border: 0;
  border-bottom: 1px solid var(--color-divider);
  /* Mirror the in-flow card's left accent. The in-flow `.prep-card` uses
   * `border-left: 3px solid var(--color-primary)` when active; we use a
   * box-shadow inset instead so the strip still reaches edge-to-edge of
   * the viewport. */
  box-shadow: none;
  color: var(--color-text-primary);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
  text-align: left;
  /* iOS Safari: avoid double-tap zoom + the 300ms tap delay */
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  transition:
    background var(--transition-fast, 120ms) ease,
    color var(--transition-fast, 120ms) ease;
}

/* One row: passed cards collapse to their badge, the current card keeps its title. */
.prep-sticky-strip { position: relative; flex: 1 1 auto; min-width: 44px; }
.prep-sticky-strip--compact { flex: 0 0 auto; width: auto; min-width: 44px; justify-content: center; padding: 0 var(--space-2); }
/* Visually hidden, not removed: title and state stay in the button's accessible name. */
.prep-sticky-strip--compact > :not(.prep-sticky-strip__badge) {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: 0;
  padding: 0;
  border: 0;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}

.prep-sticky-strip--accent {
  box-shadow: inset 3px 0 0 0 var(--color-primary);
}

.prep-sticky-strip:hover,
.prep-sticky-strip:focus-visible {
  background: var(--color-surface-hover, var(--color-surface-card));
}

.prep-sticky-strip:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: -2px;
}

.prep-sticky-strip__badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  background: var(--color-primary-bg);
  color: var(--color-primary);
  border-radius: var(--radius-full);
  font-size: 0.6875rem;
  font-weight: 700;
  flex-shrink: 0;
}

.prep-sticky-strip__title {
  font-size: var(--text-base);
  line-height: 1.2;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex-shrink: 1;
  min-width: 0;
}

.prep-sticky-strip__short-title { display: none; }

/* ── Trailing content (mirrors the in-flow card header) ──────────────── */

.prep-sticky-strip__aircraft-label {
  flex: 1;
  text-align: right;
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--color-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}

.prep-sticky-strip__locked {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  margin-left: auto;
  font-size: var(--text-xs);
  font-weight: 500;
  color: var(--color-text-secondary);
  white-space: nowrap;
}

/* On narrow viewports the icon is enough; the text would push the title
 * off-screen. */
@media (max-width: 479.98px) {
  .prep-sticky-strip__locked-text {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }
}

.prep-sticky-strip__state-badge {
  display: inline-flex;
  align-items: center;
  margin-left: auto;
  font-size: var(--text-xs);
  font-weight: 700;
  letter-spacing: 0.05em;
  padding: 0.2em 0.6em;
  border-radius: var(--radius-full);
  white-space: nowrap;
}

/* Within entered limits is a calculated state, not a clearance: neutral, no green. */
.prep-sticky-strip__state-badge--success {
  background: var(--color-surface-alt);
  color: var(--color-text-primary);
  box-shadow: inset 0 0 0 1px var(--color-text-secondary);
}

.prep-sticky-strip__state-badge--warning {
  background: var(--color-warning-bg);
  color: var(--color-warning);
}

.prep-sticky-strip__state-badge--critical {
  background: var(--color-critical-bg);
  color: var(--color-critical);
}

@media (max-width: 767.98px) {
  :global(html:has(.fp-view)) {
    scroll-padding-top: 0.5rem;
    scroll-padding-bottom: calc(9rem + env(safe-area-inset-bottom, 0px));
  }

  /* The header scrolls away with the page; the bottom navigation stays. */
  :global(html:has(.fp-view) .app-header) {
    position: static;
  }

  .prep-sticky-strip {
    padding: 0 var(--space-4);
    gap: var(--space-2);
  }

  .prep-sticky-strip--compact {
    padding: 0 var(--space-2);
  }

  .prep-sticky-strip:not(.prep-sticky-strip--compact) {
    justify-content: center;
    padding: 0 var(--space-2);
  }

  .prep-sticky-strip:not(.prep-sticky-strip--compact) > :not(.prep-sticky-strip__short-title) {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: 0;
    padding: 0;
    border: 0;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }

  .prep-sticky-strip:not(.prep-sticky-strip--compact) > .prep-sticky-strip__short-title {
    display: inline;
    font-size: var(--text-sm);
  }
}

/*
 * scroll-margin-top reserves space below the strip stack so anchor /
 * smooth-scroll targets land BELOW the remaining strips. The custom-eased
 * smoothScrollTo() in the script accounts for this manually, but keeping
 * the CSS hint in place means anchor links and devtools-driven scrollIntoView
 * also behave correctly.
 */
.prep-card {
  scroll-margin-top: calc(var(--nav-header-height) + var(--prep-sticky-h));
}

/* ─── Page header ─────────────────────────────────────────────────────────── */

.fp-page-header {
  padding-bottom: var(--space-2);
}

.fp-page-title {
  font-size: var(--text-2xl);
  font-weight: 700;
  color: var(--color-text-primary);
  margin: 0 0 var(--space-1);
  letter-spacing: -0.02em;
}

.fp-page-sub {
  font-size: var(--text-xs);
  color: var(--color-text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.06em;
  margin: 0;
}

/* ─── Prep cards (sections) ─────────────────────────────────────────────── */

.prep-card {
  background: var(--color-surface-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-xl);
  box-shadow: var(--shadow-sm);
  padding: var(--space-5) var(--space-6);
  transition: border-color var(--transition-normal);
}

.prep-card--summary { padding-inline: var(--space-3); }
@media (min-width: 640px) {
  .prep-card--summary { padding-inline: var(--space-6); }
}

.prep-card--aircraft {
  border-left: 3px solid var(--color-primary);
}

.aircraft-wind-limits {
  margin-top: var(--space-4);
}

.prep-card--mb:not(.prep-card--locked) {
  border-left: 3px solid var(--color-primary);
}

.prep-card--mb.prep-card--locked {
  border-left: 3px solid var(--color-border);
  opacity: 0.7;
}

.prep-card__header {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  margin: 0 0 var(--space-4);
  flex-wrap: wrap;
}

.prep-card__action { margin-left: auto; min-height: 44px; min-width: 44px; padding: 0 var(--space-3); background: none; border: 1px solid var(--color-border); border-radius: var(--radius-md); color: var(--color-primary); cursor: pointer; }
.prep-nav { display: flex; flex-wrap: wrap; gap: .75rem; margin: 0 0 var(--space-4); }
.prep-nav a { display: inline-flex; align-items: center; min-height: 44px; min-width: 44px; color: var(--color-primary); text-decoration: underline; }
.leg-heading h3, .leg-conditions h3 { margin: 0 0 .5rem; }
.conditions-note { margin: 0 0 .75rem; line-height: 1.5; }
.weather-all { min-height: 44px; margin: 0 0 .75rem; padding: .5rem 1rem; font-weight: 700; }
.leg-conditions { margin-top: 1.5rem; padding-top: 1rem; border-top: 1px solid var(--color-border); display: grid; gap: .75rem; }
.prep-card__badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  background: var(--color-primary-bg);
  color: var(--color-primary);
  border-radius: var(--radius-full);
  font-size: var(--text-xs);
  font-weight: 700;
  flex-shrink: 0;
}

.prep-card__title {
  font-size: var(--text-lg);
  font-weight: 700;
  color: var(--color-text-primary);
  margin: 0;
}

/* ─── Aircraft label (shown after selection, kept for E2E) ───────────────── */

.aircraft-label {
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--color-primary);
  flex: 1;
  text-align: right;
}

/* ─── Inline alert ───────────────────────────────────────────────────────── */

.inline-alert {
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  font-size: var(--text-sm);
  font-weight: 500;
  margin-bottom: var(--space-4);
}

.inline-alert--critical {
  background: var(--color-critical-bg);
  border: 1px solid var(--color-critical);
  color: var(--color-critical);
}

/* ─── Session drop banner (INFO-SYS-001) ─────────────────────────────────── */

.session-drop-banner {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  margin-bottom: var(--space-4);
  border-radius: var(--radius-md);
  background: var(--color-info-bg, #eff6ff);
  border: 1px solid var(--color-info, #3b82f6);
  color: var(--color-info, #1e40af);
  font-size: var(--text-sm);
  flex-wrap: wrap;
}

.demo-banner {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  flex-wrap: wrap;
  /* Fixed to the viewport bottom: the top is occupied by the app header and the
     fixed section stack, which would hide a sticky banner. */
  position: fixed;
  left: var(--space-3);
  right: var(--space-3);
  bottom: calc(var(--space-3) + env(safe-area-inset-bottom, 0px));
  z-index: 160;
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  border: 2px dashed currentColor;
  background: var(--color-warning-bg, #fef3c7);
  color: var(--color-warning, #92400e);
  font-size: var(--text-sm);
}

@media (max-width: 767.98px) {
  .demo-banner {
    bottom: calc(var(--nav-bottom-height) + 4rem + var(--space-3) + env(safe-area-inset-bottom, 0px));
  }
}

.demo-banner__message {
  flex: 1 1 auto;
}

.demo-banner__discard,
.demo-start__button {
  padding: var(--space-2) var(--space-3);
  min-height: 44px;
  border: 1px solid currentColor;
  border-radius: var(--radius-md);
  background: transparent;
  color: inherit;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.fp-view--demo {
  /* Room for the fixed demo banner so it never covers the last content. */
  padding-bottom: 8rem;
}

.demo-start {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  margin-bottom: var(--space-4);
}

.session-drop-banner__message {
  flex: 1 1 auto;
}

.session-drop-banner__dismiss {
  min-height: 44px;
  min-width: 44px;
  padding: var(--space-1) var(--space-3);
  border: 1px solid currentColor;
  border-radius: var(--radius-md);
  background: transparent;
  color: inherit;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.fleet-error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  flex-wrap: wrap;
}

.retry-btn {
  min-height: 44px;
  min-width: 44px;
  padding: var(--space-1) var(--space-3);
  border: 1px solid currentColor;
  border-radius: var(--radius-md);
  background: transparent;
  color: inherit;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.retry-btn:hover {
  background: var(--color-critical);
  color: var(--color-on-critical, #fff);
}

.fleet-error__actions {
  display: flex;
  gap: var(--space-2);
  flex-wrap: wrap;
}

.retry-btn--ghost {
  border-color: var(--color-border);
  color: var(--color-text-secondary);
}

.retry-btn--ghost:hover {
  background: var(--color-surface-hover, var(--color-surface-card));
  color: var(--color-text-primary);
}

/* ─── Empty fleet CTA ────────────────────────────────────────────────────── */

.fleet-empty {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-3);
  padding: var(--space-4);
  border: 1px dashed var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface-alt);
}

.fleet-empty__text {
  margin: 0;
  font-size: var(--text-sm);
  color: var(--color-text-secondary);
  line-height: 1.5;
}

.fleet-empty__cta {
  padding: var(--space-2) var(--space-4);
  border: none;
  border-radius: var(--radius-md);
  background: var(--color-primary);
  color: var(--color-primary-text, #fff);
  font: inherit;
  font-size: var(--text-sm);
  font-weight: 600;
  cursor: pointer;
  min-height: 44px;
}

.fleet-empty__cta:hover {
  background: var(--color-primary-hover, var(--color-primary));
}

.fleet-empty__cta:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

/* ─── Aircraft selector row ──────────────────────────────────────────────── */

.aircraft-selector-row {
  display: flex;
  gap: var(--space-4);
  flex-wrap: wrap;
}

.aircraft-selector-field {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  flex: 1;
  min-width: 220px;
}

.field-label {
  font-size: var(--text-xs);
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--color-text-secondary);
}

.aircraft-select {
  /* Native <select> sizes itself to its widest option unless width is
     explicitly constrained. With long registrations + manufacturer + model
     (e.g. "D-EBPN — Pipistrel Velis Electro [Draft]") the control was
     overflowing the parent card on 390 px viewports. width:100% + max-width:100%
     + box-sizing:border-box pins it to the flex container, and the browser
     handles truncation of the selected-option display natively. */
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
  padding: var(--space-2) var(--space-3);
  font-size: var(--text-base);
  font-family: inherit;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
  cursor: pointer;
  min-height: 44px;
  transition: border-color var(--transition-fast), box-shadow var(--transition-fast);
}

.aircraft-select:hover {
  border-color: var(--color-primary);
}

/* Draft options carry the destructive colour where the browser honours
 * <option> styling (Firefox; most Chromium/WebKit ignore it — the `[Draft]`
 * suffix and the dedicated "Draft" optgroup remain the reliable signal). */
.aircraft-select .opt-draft {
  color: var(--color-critical, #dc2626);
}

/* ─── Inline draft acknowledgement (WARN-AC-002) ─────────────────────────── */

.draft-ack {
  margin-top: var(--space-3);
  padding: var(--space-3) var(--space-4);
  border: 1px solid var(--color-warning, #fcd34d);
  border-left: 4px solid var(--color-warning, #f59e0b);
  border-radius: var(--radius-md);
  background: var(--color-warning-bg, #fef3c7);
  color: var(--color-text-primary);
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.draft-ack__message {
  margin: 0;
  font-size: var(--text-sm);
  line-height: 1.5;
}

.draft-ack__actions {
  display: flex;
  gap: var(--space-2);
  flex-wrap: wrap;
  justify-content: flex-end;
}

.draft-ack__btn {
  min-height: 44px;
  padding: var(--space-2) var(--space-4);
  border-radius: var(--radius-md);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid transparent;
}

.draft-ack__btn:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

.draft-ack__btn--cancel {
  background: var(--color-surface);
  color: var(--color-text-primary);
  border-color: var(--color-border);
}

.draft-ack__btn--continue {
  background: var(--color-warning, #d97706);
  color: var(--color-on-warning, #fff);
}

.aircraft-select:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
  border-color: var(--color-primary);
}

/* ─── Loading row ────────────────────────────────────────────────────────── */

.loading {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  color: var(--color-text-secondary);
  font-size: var(--text-sm);
  margin-top: var(--space-3);
}

.loading-spinner {
  width: 16px;
  height: 16px;
  border: 2px solid var(--color-border);
  border-top-color: var(--color-primary);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

/* ─── Locked badges ─────────────────────────────────────────────────────── */

.locked-badge {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  font-size: var(--text-xs);
  color: var(--color-text-secondary);
  font-weight: 500;
}

.state-badge {
  display: inline-flex;
  align-items: center;
  font-size: var(--text-xs);
  font-weight: 700;
  letter-spacing: 0.05em;
  padding: 0.2em 0.6em;
  border-radius: var(--radius-full);
}

.state-badge--success {
  background: var(--color-surface-alt);
  color: var(--color-text-primary);
  box-shadow: inset 0 0 0 1px var(--color-text-secondary);
}

.state-badge--warning {
  background: var(--color-warning-bg);
  color: var(--color-warning);
}

.state-badge--critical {
  background: var(--color-critical-bg);
  color: var(--color-critical);
}

/* ─── Locked placeholder ─────────────────────────────────────────────────── */

.locked-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-3);
  padding: var(--space-8) var(--space-4);
  color: var(--color-text-secondary);
}

.locked-icon {
  opacity: 0.3;
}

.locked-hint {
  font-size: var(--text-sm);
  margin: 0;
}

/* ─── Status banner ──────────────────────────────────────────────────────── */

.state-banner {
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  margin-bottom: var(--space-4);
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.banner--success {
  background: var(--color-surface-alt);
  border: 1px solid var(--color-text-secondary);
}

.banner--warning {
  background: var(--color-warning-bg);
  border: 2px dashed var(--color-warning);
}

.state-banner__label {
  font-size: var(--text-sm);
  letter-spacing: 0.05em;
}

.state-banner__dismiss {
  align-self: flex-start;
  min-height: 44px;
  padding: var(--space-1) var(--space-3);
  border: 1px solid currentColor;
  border-radius: var(--radius-md);
  background: transparent;
  color: inherit;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.notification {
  font-size: var(--text-sm);
  font-weight: 500;
}

.notification--success {
  color: var(--color-text-primary);
}

.notification--warning {
  color: var(--color-warning);
}

.notification--critical {
  color: var(--color-critical);
}

/* ─── Status hint ────────────────────────────────────────────────────────── */

.status-hint {
  padding: var(--space-2) var(--space-4);
  color: var(--color-text-secondary);
  font-style: italic;
  font-size: var(--text-sm);
  margin: 0 0 var(--space-3);
}

/* ─── M&B layout ─────────────────────────────────────────────────────────── */

.mb-layout {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.mb-layout__column {
  min-width: 0;
}

.input-actions {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3) 0 0;
  flex-wrap: wrap;
}

.reset-hint {
  margin: 0;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}

.reset-btn,
.review-input-btn {
  padding: var(--space-2) var(--space-4);
  font-size: var(--text-sm);
  font-family: inherit;
  font-weight: 500;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface-alt);
  color: var(--color-text);
  cursor: pointer;
  min-height: 44px;
  transition:
    background var(--transition-fast),
    border-color var(--transition-fast);
}

.reset-btn:hover:not(:disabled),
.review-input-btn:hover {
  background: var(--color-surface-hover);
  border-color: var(--color-primary);
  color: var(--color-primary);
}

.reset-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.reset-btn:focus-visible,
.review-input-btn:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

/* ─── Desktop: side-by-side M&B layout ──────────────────────────────────── */

@media (min-width: 900px) {
  .mb-layout {
    flex-direction: row;
    align-items: flex-start;
  }

  .mb-layout__column {
    flex: 0 0 42%;
  }

  .mb-layout__inputs {
    overflow-y: auto;
    max-height: calc(100vh - 16rem);
  }

  /* Not sticky: a sticky column this short is pushed up when a help note opens in it, so the next tap misses. */
  .mb-layout__results {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }
}

/* ─── Mobile: chart + result flow naturally below inputs ──────────────── */
/* Previously the results were pinned as a sticky footer above the bottom
 * nav. On a 390px portrait iPhone that cram-fit the 600×400 CG chart plus
 * ResultSummary into ~250px of vertical space — chart truncated and the
 * summary overflowed. Let the results flow in normal page order on mobile
 * so the pilot can scroll between inputs and the chart. The chart height
 * is capped so it can't exceed half the viewport. */

@media (max-width: 899.98px) {
  .mb-layout__results {
    position: static;
    background: transparent;
    padding: 0;
    border-top: none;
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin-top: var(--space-4);
  }

  .mb-layout__results :deep(.cg-chart) {
    max-height: 50vh;
  }
}

/* ─── Disclaimer ─────────────────────────────────────────────────────────── */

.disclaimer {
  padding: var(--space-3) var(--space-4);
  background: var(--color-warning-bg);
  border: 1px solid var(--color-warning);
  border-radius: var(--radius-md);
  font-size: var(--text-xs);
  color: var(--color-text-primary);
  opacity: 0.8;
}

/* ─── Mobile ─────────────────────────────────────────────────────────────── */

@media (max-width: 767.98px) {
  .fp-view {
    padding: var(--space-4);
  }

  .prep-card {
    padding: var(--space-4);
  }

  .aircraft-selector-row {
    flex-direction: column;
  }

  .aircraft-selector-field {
    min-width: 0;
  }
}
/* ─── Phone: one bar with step chips, Summary and Briefing Pack ─────────── */

.prep-bar,
.prep-bar__steps { display: contents; }
.prep-bar__summary,
.prep-bar__offline { display: none; }

@media (max-width: 767.98px) {
  .prep-bar {
    position: fixed;
    left: 0;
    right: 0;
    bottom: calc(var(--nav-bottom-height) + env(safe-area-inset-bottom, 0px));
    z-index: 210;
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1) var(--space-2);
    background: var(--color-surface-card);
    border-top: 1px solid var(--color-divider);
  }

  .prep-bar__steps {
    display: block;
    flex: 1;
    min-width: 0;
    container-type: inline-size;
  }

  /* Whole chips only: the column count follows the room left by the two actions. */
  .prep-bar .prep-sticky-stack {
    position: static;
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 100%;
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    scrollbar-width: none;
    border: 0;
    pointer-events: auto;
  }

  @container (min-width: 96px) {
    .prep-bar .prep-sticky-stack { grid-auto-columns: calc((100% - var(--space-2)) / 2); }
  }

  @container (min-width: 148px) {
    .prep-bar .prep-sticky-stack:not(:lang(de)) { grid-auto-columns: calc((100% - 2 * var(--space-2)) / 3); }
  }

  @container (min-width: 200px) {
    .prep-bar .prep-sticky-stack:not(:lang(de)) { grid-auto-columns: calc((100% - 3 * var(--space-2)) / 4); }
  }

  /* German step names ("Kraftstoff") need wider chips: at least 4rem each. */
  @container (min-width: 208px) {
    .prep-bar .prep-sticky-stack:lang(de) { grid-auto-columns: calc((100% - 2 * var(--space-2)) / 3); }
  }

  @container (min-width: 280px) {
    .prep-bar .prep-sticky-stack:lang(de) { grid-auto-columns: calc((100% - 3 * var(--space-2)) / 4); }
  }

  .prep-bar .prep-sticky-strip {
    flex-direction: column;
    justify-content: center;
    gap: 2px;
    width: 100%;
    min-width: 0;
    min-height: 48px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-md);
    text-align: center;
    box-shadow: none;
    scroll-snap-align: start;
  }

  .prep-bar .prep-sticky-strip[aria-current] { background: var(--color-primary-bg); }

  /* The Summary button stands for this chip. */
  .prep-bar .prep-sticky-strip[data-card='summary'] { display: none; }

  .prep-bar .prep-sticky-strip > :not(.prep-sticky-strip__badge) {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: 0;
    padding: 0;
    border: 0;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }

  .prep-bar .prep-sticky-strip > .prep-sticky-strip__badge {
    position: static;
    width: 22px;
    height: 22px;
    clip: auto;
  }

  .prep-bar .prep-sticky-strip > .prep-sticky-strip__short-title {
    position: static;
    display: block;
    width: auto;
    max-width: 100%;
    height: auto;
    clip: auto;
    font-size: 0.625rem;
    line-height: 1.2;
  }

  .prep-bar__offline {
    display: flex;
    flex: none;
    flex-direction: column;
    align-items: center;
    font-size: 0.625rem;
    color: var(--color-text-secondary);
  }

  .prep-bar__summary {
    display: block;
    flex: none;
    margin: 0;
    min-height: 48px;
    min-width: 44px;
    padding: 0 var(--space-2);
    background: var(--color-surface-card);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    color: var(--color-primary);
    font: inherit;
    font-size: var(--text-sm);
    font-weight: 600;
    cursor: pointer;
  }

  .prep-bar__summary[aria-current] { background: var(--color-primary-bg); }
}

/* Reserve space after the final preparation content for the persistent action. */
.fp-view { padding-bottom: calc(12rem + env(safe-area-inset-bottom, 0px)); }

@media (max-width: 600px) {
  /* The dismiss button stands beside the warning instead of on a row of its own. */
  .state-banner { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0 var(--space-3); padding-block: var(--space-2); margin-bottom: var(--space-2); }
  .state-banner > .notification { grid-column: 1; }
  .state-banner__dismiss { grid-column: 2; grid-row: 1 / span 2; align-self: center; margin: 0; padding-inline: var(--space-2); font-size: var(--text-sm); }
  .mb-layout { gap: var(--space-2); }
  .input-actions { padding-top: var(--space-1); }
  .mb-layout__column :deep(.answer-line) { margin-top: var(--space-1); padding-block: var(--space-1); }
  .mb-layout__column :deep(.answer-line__title) { margin-bottom: 0; }
  .mb-layout__column :deep(.decision-rows--compact) { gap: 0; }
  .mb-layout__column :deep(.decision-rows--compact .decision-row) { padding-block: 1px; }
  .mb-layout__results { gap: var(--space-1); }
  .mb-layout__results :deep(.advanced-section) { padding-block: 0; }
  #prep-card-mb, #prep-card-fuel { padding-block: var(--space-2); }
  :is(#prep-card-mb, #prep-card-fuel) .prep-card__header { margin-bottom: var(--space-2); }
}

/* Phones: the first screen of an unfinished preparation belongs to the first inputs. */
@media (max-width: 767.98px) {
  .fp-view { gap: var(--space-3); padding: var(--space-3); }
  .fp-page-header { padding-bottom: 0; }
  .fp-page-title { font-size: var(--text-lg); margin: 0; }
  .fp-page-sub { display: none; }
  .demo-start { flex-wrap: nowrap; gap: var(--space-2); margin: 0; }
  .demo-start > :deep(button) { flex: 1 1 0; min-width: 0; margin: 0; padding: var(--space-1) var(--space-2); font-size: var(--text-sm); line-height: 1.2; }
  .session-drop-banner { gap: var(--space-2); margin: 0; padding: var(--space-2) var(--space-3); line-height: 1.3; }
  .session-drop-banner__message { flex-basis: 100%; }
  .session-drop-banner__dismiss { margin: 0; }
  .prep-card { padding: var(--space-3); }
  .prep-card__header { margin-bottom: var(--space-2); }
  /* The bar's chips and Summary take over; the links return on keyboard focus and stay in the accessibility tree. */
  .prep-nav:not(:focus-within) { position: absolute; width: 1px; height: 1px; margin: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .prep-nav { margin: 0; }
}
</style>
