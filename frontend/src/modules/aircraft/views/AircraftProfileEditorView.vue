<template>
  <div class="profile-editor-view">
    <header class="editor-header">
      <div class="editor-title">
        <button type="button" class="btn-back" @click="onCancel">{{ t('fleet.edit.back') }}</button>
        <h1>{{ t('fleet.edit.title') }}</h1>
      </div>
      <div v-if="source" class="editor-subtitle">
        <strong>{{ source.registration }}</strong>
        — {{ source.manufacturer }} {{ source.model }}
        <ProfileStatusBadge :status="source.status" :expired="sourceVerificationExpired" />
      </div>
    </header>

    <div v-if="loadError" class="error-state" role="alert">
      {{ loadError }}
    </div>

    <div v-else-if="!source || !draft" class="loading-state">{{ t('fleet.edit.loading') }}</div>

    <div v-else class="editor-body">
      <p v-if="source.status === 'verified'" class="verified-note" role="status">
        {{ t('fleet.edit.verifiedNote') }}
      </p>

      <AccordionSection
        :title="t('fleet.edit.identity')"
        :summary="identitySummary"
        :section-id="`${profileId}-identity`"
        :model-value="openSections.identity"
        @update:model-value="openSections.identity = $event"
      >
        <IdentitySection
          v-model="identityFields"
          :registration-error="registrationError"
          :section-id="`${profileId}-identity`"
          :lock-powertrain="true"
          :has-unit-values="!!draft && hasSourceUnitValues(draft)"
        />
      </AccordionSection>

      <AccordionSection
        v-if="!workspaces.orgActive"
        :title="t('fleet.edit.operatingCost')"
        :summary="operatingCostSummary"
        :section-id="`${profileId}-operating-cost`"
        :model-value="openSections.operatingCost"
        @update:model-value="openSections.operatingCost = $event"
      >
        <OperatingCostSection
          v-model:cost-text="costText"
          v-model:fuel-cost-included="fuelCostIncluded"
          :error="costError"
          :section-id="`${profileId}-operating-cost`"
        />
      </AccordionSection>

      <AccordionSection
        :title="t('fleet.edit.envelope')"
        :section-id="`${profileId}-envelope`"
        :model-value="openSections.envelope"
        @update:model-value="openSections.envelope = $event"
      >
        <EnvelopeSection
          v-model="certificationCategories"
          :section-id="`${profileId}-envelope`"
          :source-unit="draft?.sourceUnit"
        />
      </AccordionSection>

      <AccordionSection
        v-if="!isElectric"
        :title="t('fleet.edit.usualFuel')"
        :section-id="`${profileId}-usualfuel`"
        :model-value="openSections.usualFuel"
        @update:model-value="openSections.usualFuel = $event"
      >
        <UsualFuelSection v-model="usualForm" :section-id="`${profileId}-usualfuel`" />
      </AccordionSection>

      <AccordionSection
        v-if="isElectric"
        :title="t('fleet.edit.battery')"
        :summary="batteryPackSummary"
        :section-id="`${profileId}-battery`"
        :model-value="openSections.battery"
        @update:model-value="openSections.battery = $event"
      >
        <BatteryPackSection
          v-model="batteryPack"
          :section-id="`${profileId}-battery`"
        />
      </AccordionSection>

      <AccordionSection
        :title="t('fleet.edit.weighing')"
        :summary="weighingSummary"
        :section-id="`${profileId}-weighing`"
        :model-value="openSections.weighing"
        @update:model-value="openSections.weighing = $event"
      >
        <WeighingReportsSection
          v-model="weighingReports"
          :section-id="`${profileId}-weighing`"
          :source-unit="draft?.sourceUnit"
        />
      </AccordionSection>

      <AccordionSection
        :title="t('fleet.edit.loadStations')"
        :summary="loadPointsSummary"
        :section-id="`${profileId}-loadpoints`"
        :model-value="openSections.loadPoints"
        @update:model-value="openSections.loadPoints = $event"
      >
        <LoadPointsSection
          v-model="loadPoints"
          :available-categories="availableCategoryNames"
          :powertrain="draft?.powertrain ?? 'combustion'"
          :source-unit="draft?.sourceUnit"
          :section-id="`${profileId}-loadpoints`"
        />
      </AccordionSection>

      <AccordionSection v-if="!workspaces.orgActive" :title="t('fleet.edit.passengers')" :section-id="`${profileId}-passengers`" :model-value="openSections.passengers" @update:model-value="openSections.passengers = $event">
        <PassengerProfilesSection v-model="passengerProfiles" :section-id="`${profileId}-passengers`" />
      </AccordionSection>

      <AccordionSection :title="t('fleet.edit.checklists')" :summary="checklistsSummary" :section-id="`${profileId}-checklists`" :model-value="openSections.checklists" @update:model-value="openSections.checklists = $event">
        <ChecklistsSection v-model="checklists" :section-id="`${profileId}-checklists`" />
      </AccordionSection>

      <AccordionSection
        :title="t('fleet.edit.windLimits')"
        :summary="windLimitsSummary"
        :section-id="`${profileId}-windlimits`"
        :model-value="openSections.windLimits"
        @update:model-value="openSections.windLimits = $event"
      >
        <WindLimitsSection
          v-model="windLimits"
          :section-id="`${profileId}-windlimits`"
        />
      </AccordionSection>

      <AccordionSection
        :title="t('fleet.edit.performance')"
        :summary="performanceSummary"
        :section-id="`${profileId}-performance`"
        :model-value="openSections.performance"
        @update:model-value="openSections.performance = $event"
      >
        <PerformanceTablesSection v-model="performanceDrafts" v-model:climb="climbDraft" :climb-start-open="route.query.section === 'climb'" />
      </AccordionSection>

      <AccordionSection
        :title="t('fleet.edit.pohCorrections')"
        :summary="pohCorrectionsSummaryText"
        :section-id="`${profileId}-pohcorrections`"
        :model-value="openSections.pohCorrections"
        @update:model-value="openSections.pohCorrections = $event"
      >
        <PohCorrectionsSection
          v-model="pohCorrections"
          :section-id="`${profileId}-pohcorrections`"
        />
      </AccordionSection>

      <p v-if="saveError" class="field-error" role="alert">{{ saveError }}</p>
    </div>

    <footer class="editor-footer">
      <div class="footer-status">
        <span v-if="isDirty" class="status-dirty">{{ t('fleet.edit.unsaved') }}</span>
        <span v-else class="status-clean">{{ t('fleet.edit.noChanges') }}</span>
      </div>
      <div class="footer-actions">
        <button type="button" class="btn btn-secondary" :disabled="isSaving" @click="onCancel">
          {{ t('fleet.edit.cancel') }}
        </button>
        <button
          type="button"
          class="btn btn-primary"
          :disabled="!isDirty || isSaving || !canSave"
          @click="onSave"
        >
          {{ isSaving ? t('fleet.edit.saving') : saveButtonLabel }}
        </button>
      </div>
    </footer>

    <ActionChoiceDialog
      :open="showExitDialog"
      :title="t('fleet.edit.leaveTitle')"
      :message="t('fleet.edit.leaveMessage')"
      :actions="exitActions"
      @choose="onExitChoice"
      @dismiss="onExitDismiss"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import type {
  AircraftProfile,
  AircraftProfileBatteryPack,
  AircraftProfileCertificationCategory,
  AircraftProfileLoadPoint,
  AircraftProfilePassengerProfile,
  AircraftProfileChecklistScaffoldItem,
  AircraftProfileWeighingReport,
  AircraftProfileWindLimit,
} from '@/core/adapters/aircraft.schema'
import { PerformanceCorrectionsSchema } from '@/core/adapters/aircraft.schema'
import { sortEnvelopeCcw } from '@/core/logic/envelope-sort'
import { evaluateVerificationFreshness } from '@/core/logic/profile-verification'
import { useI18n } from '@/shared/i18n/translate'
import { parseDecimalText } from '@/core/logic/decimal-text'
import { fleetErrorText } from '../services/fleet-error-text'
import { useFleetStore } from '../stores/fleet.store'
import {
  envelopeComplete,
  loadPointNumbersComplete,
  validateIcaoRegistration,
} from '../services/profile.validator'
import AccordionSection from '../components/AccordionSection.vue'
import IdentitySection, { type IdentityFields } from '../components/IdentitySection.vue'
import OperatingCostSection from '../components/OperatingCostSection.vue'
import UsualFuelSection from '../components/UsualFuelSection.vue'
import { evaluateUsualFuel, usualFuelForm } from '../services/usual-fuel-form'
import { parseOperatingCost, formatOperatingCost } from '../services/operating-cost'
import { provideDecimalValidity } from '@/shared/composables/useDecimalValidity'
import EnvelopeSection from '../components/EnvelopeSection.vue'
import LoadPointsSection from '../components/LoadPointsSection.vue'
import WeighingReportsSection from '../components/WeighingReportsSection.vue'
import BatteryPackSection from '../components/BatteryPackSection.vue'
import WindLimitsSection from '../components/WindLimitsSection.vue'
import PerformanceTablesSection from '../components/PerformanceTablesSection.vue'
import { draftsFromProfiles, evaluateDrafts } from '../services/performance-table-entry'
import { climbDraftFromProfile, emptyClimbDraft, evaluateClimbDraft, isClimbDirty } from '../services/climb-table-entry'
import PohCorrectionsSection from '../components/PohCorrectionsSection.vue'
import { pohCorrectionsSummary } from '../services/poh-corrections-form'
import PassengerProfilesSection from '../components/PassengerProfilesSection.vue'
import ChecklistsSection from '../components/ChecklistsSection.vue'
import { normalizeChecklists, validChecklists } from '../services/checklist-editor'
import { validPassengerProfile } from '../services/passenger-profile.validator'
import ProfileStatusBadge from '../components/ProfileStatusBadge.vue'
import { hasSourceUnitValues } from '../services/source-unit-labels'
import { useUtcClock } from '@/shared/composables/useUtcClock'
import { useWorkspaceStore } from '@/modules/sync/workspace.store'
import ActionChoiceDialog, { type DialogAction } from '@/shared/components/ActionChoiceDialog.vue'
import { useWorded } from '@/shared/i18n/worded'


const { t, n, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const fleetStore = useFleetStore()
const workspaces = useWorkspaceStore()
const now = useUtcClock()

const profileId = computed(() => String(route.params.id ?? ''))

const loadError = ref<string | null>(null)
const [saveError, saySaveError] = useWorded()
const registrationError = ref<string>('')
const isSaving = ref(false)

const source = ref<AircraftProfile | null>(null)
const draft = ref<AircraftProfile | null>(null)

const openSections = reactive({
  identity: true,
  envelope: true,
  loadPoints: true,
  weighing: true,
  battery: true,
  windLimits: false,
  performance: false,
  pohCorrections: false,
  operatingCost: false,
  passengers: false,
  checklists: false,
  usualFuel: false,
})

const identityFields = computed<IdentityFields>({
  get(): IdentityFields {
    const d = draft.value
    if (!d) {
      return {
        registration: '',
        manufacturer: '',
        model: '',
        icaoTypeDesignator: '',
        sourceUnit: '',
        referenceDatumDescription: '',
        referenceDatumLocation: '',
        powertrain: 'combustion',
        shareCode: null,
      }
    }
    return {
      registration: d.registration,
      manufacturer: d.manufacturer,
      model: d.model,
      icaoTypeDesignator: d.icaoTypeDesignator,
      sourceUnit: d.sourceUnit,
      referenceDatumDescription: d.referenceDatumDescription,
      referenceDatumLocation: d.referenceDatumLocation,
      powertrain: d.powertrain ?? 'combustion',
      shareCode: d.shareCode,
    }
  },
  set(next: IdentityFields): void {
    if (!draft.value) return
    // ownerId is managed by the store — never flows through IdentitySection
    draft.value = { ...draft.value, ...next }
  },
})

const certificationCategories = computed<AircraftProfileCertificationCategory[]>({
  get(): AircraftProfileCertificationCategory[] {
    return draft.value?.certificationCategories ?? []
  },
  set(next: AircraftProfileCertificationCategory[]): void {
    if (!draft.value) return
    draft.value = { ...draft.value, certificationCategories: next }
  },
})

const weighingReports = computed<AircraftProfileWeighingReport[]>({
  get(): AircraftProfileWeighingReport[] {
    return draft.value?.weighingReports ?? []
  },
  set(next: AircraftProfileWeighingReport[]): void {
    if (!draft.value) return
    draft.value = { ...draft.value, weighingReports: next }
  },
})

const loadPoints = computed<AircraftProfileLoadPoint[]>({
  get(): AircraftProfileLoadPoint[] {
    return draft.value?.loadPoints ?? []
  },
  set(next: AircraftProfileLoadPoint[]): void {
    if (!draft.value) return
    draft.value = { ...draft.value, loadPoints: next }
  },
})

const passengerProfiles = computed<AircraftProfilePassengerProfile[]>({
  get: () => draft.value?.passengerProfiles ?? [],
  set: (next) => { if (draft.value) draft.value = { ...draft.value, passengerProfiles: next } },
})

const checklists = computed<AircraftProfileChecklistScaffoldItem[]>({
  get: () => draft.value?.checklistScaffold ?? [],
  set: (next) => { if (draft.value) draft.value = { ...draft.value, checklistScaffold: next } },
})

const checklistsSummary = computed(() => {
  const n = checklists.value.length
  return n === 0 ? t('fleet.edit.sum.none') : n === 1 ? t('fleet.edit.sum.checklist1') : t('fleet.edit.sum.checklists', { n })
})

/** Mirrors the shape check of `parseOperatingCost`, which words its errors in English. */
const COST_FORMAT = /^\d+([.,]\d+)?$|^[.,]\d+$/
const costText = ref('')
const fuelCostIncluded = ref(false)
const costParse = computed(() => parseOperatingCost(costText.value))
const costError = computed(() => {
  const parsed = costParse.value
  if (parsed.ok) return ''
  const text = costText.value.trim()
  if (text.startsWith('-')) return t('fleet.cost.errNegative')
  const amb = parseDecimalText(text, true)
  if (amb.status === 'ambiguous') {
    return t('ui.decimal.ambiguous', {
      text,
      label: t('fleet.cost.ambiguousLabel'),
      decimal: `${amb.whole}.${amb.fraction}`,
      whole: `${amb.whole}${amb.fraction}`,
    })
  }
  return COST_FORMAT.test(text) ? t('fleet.cost.errNumber') : t('fleet.cost.errFormat', { example: n(185.5, { minimumFractionDigits: 2 }) })
})
const operatingCostSummary = computed(() =>
  costParse.value.ok && costParse.value.value !== undefined
    ? t('fleet.edit.sum.perHour', { value: n(costParse.value.value) })
    : t('fleet.edit.sum.notSet'),
)

const isElectric = computed(() => draft.value?.powertrain === 'electric')

const usualForm = ref(usualFuelForm(undefined, locale.value))
/** The form as it was loaded; only a changed form replaces the stored figures. */
const usualLoaded = ref(JSON.stringify(usualForm.value))
const usualDirty = computed(() => JSON.stringify(usualForm.value) !== usualLoaded.value)

// Reflect an expired/source-changed sign-off in the header badge so the pilot
// sees that the loaded Verified profile is no longer a live verification.
const sourceVerificationExpired = computed(
  () => source.value !== null && evaluateVerificationFreshness(source.value, now.value).requiresReverification,
)

// Fallback seed mirrors the wizard's BatteryPackSection default — only used in
// the unlikely case that a legacy electric profile slipped through without a
// persisted battery pack (the schema's superRefine should have rejected that
// on save, but the editor must still render a usable form rather than crash).
const batteryPack = computed<AircraftProfileBatteryPack>({
  get(): AircraftProfileBatteryPack {
    return draft.value?.batteryPack ?? { usableEnergyKwh: 0, reserveFloorKwh: 0 }
  },
  set(next: AircraftProfileBatteryPack): void {
    if (!draft.value) return
    draft.value = { ...draft.value, batteryPack: next }
  },
})

const windLimits = computed<AircraftProfileWindLimit[]>({
  get(): AircraftProfileWindLimit[] {
    return draft.value?.windLimits ?? []
  },
  set(next: AircraftProfileWindLimit[]): void {
    if (!draft.value) return
    draft.value = { ...draft.value, windLimits: next }
  },
})

const pohCorrections = computed<AircraftProfile['performanceCorrections']>({
  get: () => draft.value?.performanceCorrections,
  set(next) {
    if (!draft.value) return
    draft.value = { ...draft.value, performanceCorrections: next }
  },
})
const pohCorrectionsSummaryText = computed(() => pohCorrectionsSummary(pohCorrections.value))

// Distinct certification category names — feed the per-station
// category-restriction UI in LoadPointsSection.
const availableCategoryNames = computed<AircraftProfileCertificationCategory['category'][]>(
  () => Array.from(new Set(certificationCategories.value.map((c) => c.category))),
)

const identitySummary = computed(() => {
  const d = draft.value
  if (!d) return ''
  const reg = d.registration || '—'
  const make = [d.manufacturer, d.model].filter(Boolean).join(' ') || '—'
  return `${reg} · ${make}`
})

const weighingSummary = computed(() => {
  const n = draft.value?.weighingReports.length ?? 0
  return n === 1 ? t('fleet.edit.sum.report1') : t('fleet.edit.sum.reports', { n })
})

const loadPointsSummary = computed(() => {
  const points = draft.value?.loadPoints ?? []
  const total = points.length
  const tanks = points.filter((lp) => lp.fuelTank !== null).length
  if (total === 0) return t('fleet.edit.sum.noStations')
  const stationLabel = total === 1 ? t('fleet.edit.sum.station1') : t('fleet.edit.sum.stations', { n: total })
  if (tanks === 0) return stationLabel
  return t('fleet.edit.sum.stationsFuel', { stations: stationLabel, tanks })
})

const batteryPackSummary = computed(() => {
  const bp = draft.value?.batteryPack
  if (!bp || bp.usableEnergyKwh <= 0) return t('fleet.edit.sum.notConfigured')
  return t('fleet.edit.sum.battery', { usable: n(bp.usableEnergyKwh), reserve: n(bp.reserveFloorKwh) })
})

const windLimitsSummary = computed(() => {
  const n = windLimits.value.length
  if (n === 0) return t('fleet.edit.sum.notSet')
  return n === 1 ? t('fleet.edit.sum.limit1') : t('fleet.edit.sum.limits', { n })
})

const performanceDrafts = ref(draftsFromProfiles(undefined))
const performanceEvaluation = computed(() => evaluateDrafts(performanceDrafts.value))
const climbDraft = ref(emptyClimbDraft())
const climbEvaluation = computed(() => evaluateClimbDraft(climbDraft.value))
const performanceSummary = computed(() => {
  const n = (performanceEvaluation.value.profiles?.length ?? 0) + (climbEvaluation.value.climbPerformance ? 1 : 0)
  if (performanceEvaluation.value.blocked || climbEvaluation.value.blocked) return t('fleet.edit.sum.incomplete')
  return n === 0 ? t('fleet.edit.sum.notSet') : t('fleet.edit.sum.tables', { n })
})

const isDirty = computed(() => {
  if (!source.value || !draft.value) return false
  if (Object.values(performanceDrafts.value).some((d) => d.dirty)) return true
  if (isClimbDirty(climbDraft.value)) return true
  if (usualDirty.value) return true
  if (costText.value !== formatOperatingCost(source.value.costPerHour)) return true
  if (fuelCostIncluded.value !== (source.value.fuelCostIncluded ?? false)) return true
  return JSON.stringify(source.value) !== JSON.stringify(draft.value)
})

const { hasInvalid: hasInvalidNumber } = provideDecimalValidity()

const canSave = computed(() => {
  const d = draft.value
  if (!d) return false
  if (hasInvalidNumber.value) return false
  if (performanceEvaluation.value.blocked || climbEvaluation.value.blocked) return false
  if (!costParse.value.ok) return false
  if (Object.keys(evaluateUsualFuel(usualForm.value).errors).length > 0) return false
  if (!d.passengerProfiles.every(validPassengerProfile)) return false
  if (!validChecklists(d.checklistScaffold ?? [])) return false
  if (!PerformanceCorrectionsSchema.safeParse(d.performanceCorrections ?? {}).success) return false
  if (!validateIcaoRegistration(d.registration)) return false
  if (d.weighingReports.length < 1) return false
  const weighingOk = d.weighingReports.every(
    (r) => Number.isFinite(r.bem) && r.bem > 0 && Number.isFinite(r.emptyCg) && !!r.weighingDate && !!r.validFrom,
  )
  if (!weighingOk) return false
  const loadPointsOk = d.loadPoints.every((lp) => {
    if (lp.name.trim() === '') return false
    if (!loadPointNumbersComplete(lp)) return false
    if (lp.fuelTank && lp.fuelTank.permissibleFuelTypes.length === 0) return false
    return true
  })
  if (!loadPointsOk) return false
  // Validate certificationCategories
  const envelopeOk = d.certificationCategories.every(
    (cat) => envelopeComplete(cat),
  )
  if (!envelopeOk) return false
  // Electric profiles must carry a valid battery pack — mirrors the Zod
  // superRefine guards (`BATTERY_PACK_REQUIRED_FOR_ELECTRIC` and
  // `RESERVE_EXCEEDS_USABLE_ENERGY`) so the Save button stays disabled rather
  // than throwing a schema error when the pilot opens the accordion and clears
  // usableEnergyKwh.
  if (d.powertrain === 'electric') {
    const bp = d.batteryPack
    if (!bp) return false
    if (!(bp.usableEnergyKwh > 0)) return false
    if (!Number.isFinite(bp.reserveFloorKwh) || bp.reserveFloorKwh < 0) return false
    if (bp.reserveFloorKwh >= bp.usableEnergyKwh) return false
  }
  return true
})

const saveButtonLabel = computed(() => {
  if (!source.value) return t('fleet.edit.save')
  return source.value.status === 'verified' ? t('fleet.edit.saveConverts') : t('fleet.edit.saveDraft')
})

// ─── Load profile on mount ───────────────────────────────────────────────────

async function hydrate(): Promise<void> {
  loadError.value = null
  if (workspaces.orgActive && !workspaces.canEditFleet) {
    loadError.value = t('fleet.edit.roleCannotEdit')
    return
  }
  if (!workspaces.orgActive && (fleetStore.fleetLoadState === 'LOADING' || fleetStore.profiles.length === 0)) {
    await fleetStore.loadAll()
  }
  const found = (workspaces.orgActive ? workspaces.orgProfiles : fleetStore.profiles).find((p) => p.id === profileId.value)
  if (!found) {
    loadError.value = t('fleet.edit.notFound', { id: profileId.value })
    return
  }
  source.value = found
  draft.value = JSON.parse(JSON.stringify(found)) as AircraftProfile
  performanceDrafts.value = draftsFromProfiles(found.performanceProfiles)
  climbDraft.value = climbDraftFromProfile(found.climbPerformance, found.climbSpeed)
  if (route.query.section === 'climb') openSections.performance = true
  if (route.query.section === 'poh-corrections') {
    openSections.pohCorrections = true
    void nextTick(() => document.getElementById(`${profileId.value}-pohcorrections`)?.scrollIntoView({ block: 'start' }))
  }
  costText.value = formatOperatingCost(found.costPerHour)
  usualForm.value = usualFuelForm(found.usualFuel, locale.value)
  usualLoaded.value = JSON.stringify(usualForm.value)
  fuelCostIncluded.value = found.fuelCostIncluded ?? false
}

// Reload and tab close keep the browser's own unsaved-changes prompt.
function onBeforeUnload(event: BeforeUnloadEvent): void {
  if (!isDirty.value || allowLeave.value) return
  event.preventDefault()
}

onMounted(() => {
  window.addEventListener('beforeunload', onBeforeUnload)
  hydrate()
})

onBeforeUnmount(() => window.removeEventListener('beforeunload', onBeforeUnload))

watch(
  () => draft.value?.registration,
  (reg) => {
    if (!reg) {
      registrationError.value = t('fleet.edit.regRequired')
      return
    }
    if (!validateIcaoRegistration(reg)) {
      registrationError.value =
        t('fleet.edit.regInvalid')
    } else {
      registrationError.value = ''
    }
  },
)

// ─── Actions ────────────────────────────────────────────────────────────────

// Every route change (Cancel, back link, browser back, app navigation) goes
// through the route-leave guard. `allowLeave` is set once the pilot discards or
// a save succeeds so the authorised navigation is not prompted again.
const showExitDialog = ref(false)
const allowLeave = ref(false)
let leaveResolver: ((allow: boolean) => void) | null = null

const exitActions = computed<DialogAction[]>(() => [
  { id: 'discard', label: t('fleet.edit.discard'), variant: 'danger' },
  // Keep editing takes focus so a stray tap cannot discard the edits.
  { id: 'keep', label: t('fleet.edit.keepEditing'), variant: 'secondary', default: true },
])

function resolveLeave(allow: boolean): void {
  const resolve = leaveResolver
  leaveResolver = null
  resolve?.(allow)
}

onBeforeRouteLeave(() => {
  if (allowLeave.value || !isDirty.value) return true
  showExitDialog.value = true
  return new Promise<boolean>((resolve) => {
    leaveResolver = resolve
  })
})

function onExitChoice(id: string): void {
  showExitDialog.value = false
  if (id === 'discard') allowLeave.value = true
  resolveLeave(id === 'discard')
}

function onExitDismiss(): void {
  showExitDialog.value = false
  resolveLeave(false)
}

function onCancel(): void {
  router.push({ name: 'fleet' })
}

async function onSave(): Promise<void> {
  if (!source.value || !draft.value) return
  saySaveError(null)
  isSaving.value = true
  try {
    const changes: Partial<AircraftProfile> = { ...draft.value }
    // Explicit undefined overrides the stored value so clearing the field removes
    // it; the fuel qualifier is meaningless without an amount.
    if (!costParse.value.ok) return
    changes.costPerHour = costParse.value.value
    if (usualDirty.value) changes.usualFuel = evaluateUsualFuel(usualForm.value).usualFuel
    changes.performanceProfiles = performanceEvaluation.value.profiles
    changes.climbPerformance = climbEvaluation.value.climbPerformance
    changes.climbSpeed = climbEvaluation.value.climbSpeed
    changes.fuelCostIncluded = costParse.value.value === undefined ? undefined : fuelCostIncluded.value
    // id/status/schemaVersion are managed by the store — do not overwrite.
    delete (changes as { id?: string }).id
    delete (changes as { status?: AircraftProfile['status'] }).status
    delete (changes as { schemaVersion?: number }).schemaVersion

    if (changes.checklistScaffold) changes.checklistScaffold = normalizeChecklists(changes.checklistScaffold)

    // Normalise envelope vertices into CCW polygon order so the stored shape
    // never self-intersects (see core/logic/envelope-sort.ts).
    if (changes.certificationCategories) {
      changes.certificationCategories = changes.certificationCategories.map((cat) => ({
        ...cat,
        envelope: sortEnvelopeCcw(cat.envelope),
      }))
    }

    // Preserve lookup source quantities during unit correction; raw fuel validation
    // blocks a below-unusable default until the user deliberately corrects it.
    // Fixed-arm tanks retain their existing default promotion.
    // Electric profiles hide tank controls only; stored tank data passes through untouched.
    if (changes.loadPoints && !isElectric.value) {
      changes.loadPoints = changes.loadPoints.map((lp) =>
        lp.armLookup.length === 0 && lp.fuelTank && lp.fuelTank.unusableFuel > 0 && lp.defaultQuantity < lp.fuelTank.unusableFuel
          ? { ...lp, defaultQuantity: lp.fuelTank.unusableFuel }
          : lp,
      )
    }

    if (workspaces.orgActive) {
      // Organization aircraft carry no operating cost or passenger names.
      delete changes.costPerHour
      delete changes.fuelCostIncluded
      await workspaces.updateOrgAircraft(source.value.id, changes)
    } else if (source.value.status === 'verified') {
      await fleetStore.editVerifiedProfile(source.value.id, changes)
    } else {
      await fleetStore.updateProfile(source.value.id, changes)
    }
    allowLeave.value = true
    router.push({ name: 'fleet' })
  } catch (err) {
    saySaveError(() => err instanceof Error ? fleetErrorText(err) : t('fleet.edit.saveFailed'))
  } finally {
    isSaving.value = false
  }
}
</script>

<style scoped>
.profile-editor-view {
  max-width: 900px;
  margin: 0 auto;
  padding: 1.5rem 1.5rem 5rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
  color: var(--color-text, #212121);
  min-height: 100vh;
}

.editor-header {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.editor-title {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.btn-back {
  background: none;
  border: none;
  color: var(--color-primary, #3b82f6);
  font-size: 0.875rem;
  cursor: pointer;
  padding: 0 0.5rem 0 0;
  min-height: 44px;
  min-width: 44px;
}

h1 {
  margin: 0;
  font-size: 1.5rem;
  font-weight: 700;
}

.editor-subtitle {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--color-text-secondary, #6b7280);
  font-size: 0.9375rem;
}

.verified-note {
  margin: 0;
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--color-warning, #fcd34d);
  background: var(--color-warning-bg, #fef3c7);
  color: var(--color-warning, #92400e);
  border-radius: 6px;
  font-size: 0.875rem;
}

.editor-body {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.loading-state,
.error-state {
  padding: 1rem;
  text-align: center;
  color: var(--color-text-secondary, #6b7280);
}

.error-state {
  color: var(--color-critical, #991b1b);
  background: var(--color-critical-bg, #fef2f2);
  border: 1px solid var(--color-critical, #fecaca);
  border-radius: 6px;
}

.field-error {
  margin: 0;
  padding: 0.5rem 0.75rem;
  color: var(--color-critical, #991b1b);
  background: var(--color-critical-bg, #fef2f2);
  border: 1px solid var(--color-critical, #fecaca);
  border-radius: 6px;
  font-size: 0.875rem;
}

.editor-footer {
  position: sticky;
  bottom: 0;
  left: 0;
  right: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.75rem 1rem;
  background: var(--color-surface, #ffffff);
  border-top: 1px solid var(--color-border, #e5e7eb);
  box-shadow: 0 -2px 6px rgba(0, 0, 0, 0.04);
  margin: 0 -1.5rem;
  z-index: 10;
}

.footer-status {
  font-size: 0.875rem;
}

.status-dirty {
  color: var(--color-warning, #92400e);
  font-weight: 500;
}

.status-clean {
  color: var(--color-text-secondary, #6b7280);
}

.footer-actions {
  display: flex;
  gap: 0.5rem;
}

.btn {
  min-height: 44px;
  padding: 0.5rem 1rem;
  border: none;
  border-radius: 4px;
  font-size: 0.9375rem;
  cursor: pointer;
  font-weight: 600;
}

.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-primary {
  background: var(--color-primary, #3b82f6);
  color: var(--color-primary-text, #ffffff);
}

.btn-primary:hover:not(:disabled) {
  background: var(--color-primary-hover, #2563eb);
}

.btn-secondary {
  background: var(--color-surface-alt, #f3f4f6);
  color: var(--color-text, #212121);
  border: 1px solid var(--color-border, #d1d5db);
}

/* Keep focused fields clear of the sticky footer (and bottom nav on mobile). */
:global(html:has(.editor-footer)) {
  scroll-padding-bottom: calc(10rem + var(--nav-bottom-height, 0px));
}
</style>
