<template>
  <div class="wizard-view">
    <header class="wizard-header">
      <button type="button" class="btn-back" @click="onNavigateBack">{{ t('wiz.back') }}</button>
      <h1>{{ t('wiz.title') }}</h1>
    </header>

    <!-- Step indicator -->
    <nav ref="stepIndicator" class="step-indicator" :aria-label="t('wiz.stepsAria')">
      <button
        v-for="(step, idx) in STEPS"
        :key="step.id"
        type="button"
        class="step-btn"
        :class="{
          'step-btn--active': idx === currentStep,
          'step-btn--completed': idx < currentStep,
          'step-btn--future': idx > currentStep,
        }"
        :disabled="idx > currentStep"
        :aria-current="idx === currentStep ? 'step' : undefined"
        @click="idx < currentStep ? (currentStep = idx) : undefined"
      >
        <span class="step-number">{{ idx + 1 }}</span>
        <span class="step-label">{{ t(step.label) }}</span>
      </button>
    </nav>

    <!-- Step content -->
    <div class="wizard-body">
      <!-- Step: Identity -->
      <section v-if="stepId === 'identity'" class="wizard-step">
        <h2>{{ t('wiz.h.identity', { n: stepNumber }) }}</h2>
        <p class="step-intro">{{ t('wiz.intro.identity') }}</p>
        <IdentitySection
          v-model="identityFields"
          :registration-error="registrationError"
          section-id="wizard-identity"
          :has-unit-values="hasSourceUnitValues({ certificationCategories, weighingReports, loadPoints })"
        />
      </section>

      <!-- Step: Certification & Envelope -->
      <section v-else-if="stepId === 'envelope'" class="wizard-step">
        <h2>{{ t('wiz.h.envelope', { n: stepNumber }) }}</h2>
        <p class="step-intro">{{ t('wiz.intro.envelope') }}</p>
        <EnvelopeSection
          v-model="certificationCategories"
          section-id="wizard-envelope"
          :source-unit="identityFields.sourceUnit"
        />
      </section>

      <!-- Step: Weighing Reports -->
      <section v-else-if="stepId === 'weighing'" class="wizard-step">
        <h2>{{ t('wiz.h.weighing', { n: stepNumber }) }}</h2>
        <p class="step-intro">{{ t('wiz.intro.weighing') }}</p>
        <WeighingReportsSection
          v-model="weighingReports"
          section-id="wizard-weighing"
          :source-unit="identityFields.sourceUnit"
          :entry-states="weighingEntries"
        />
      </section>

      <!-- Step: Load Stations -->
      <section v-else-if="stepId === 'load-stations'" class="wizard-step">
        <h2>{{ t('wiz.h.loadStations', { n: stepNumber }) }}</h2>
        <p class="step-intro">
          {{ isElectric ? t('wiz.intro.loadElectric') : t('wiz.intro.load') }}
        </p>
        <div v-if="loadPoints.length === 0" class="step-warning" role="note">
          {{ t('wiz.loadEmptyWarning') }}
        </div>
        <LoadPointsSection
          v-model="loadPoints"
          :available-categories="availableCategoryNames"
          :powertrain="identityFields.powertrain"
          section-id="wizard-loadpoints"
          :source-unit="identityFields.sourceUnit"
        />
        <h3>{{ t('wiz.passengerProfiles') }}</h3>
        <p v-if="workspaces.orgActive" class="step-intro" data-testid="org-passenger-note">
          {{ t('wiz.orgPassengerNote') }}
        </p>
        <PassengerProfilesSection v-model="passengerProfiles" section-id="wizard-passengers" />
        <template v-if="!isElectric">
          <h3>{{ t('fleet.edit.usualFuel') }}</h3>
          <UsualFuelSection v-model="usualForm" section-id="wizard-usualfuel" />
        </template>
      </section>

      <!-- Step: Battery Pack (electric only) -->
      <section v-else-if="stepId === 'battery-pack'" class="wizard-step">
        <h2>{{ t('wiz.h.batteryPack', { n: stepNumber }) }}</h2>
        <p class="step-intro">{{ t('wiz.intro.battery') }}</p>
        <BatteryPackSection v-model="batteryPack" section-id="wizard-battery" />
      </section>

      <!-- Step: Wind Limits -->
      <section v-else-if="stepId === 'wind-limits'" class="wizard-step">
        <h2>{{ t('wiz.h.windLimits', { n: stepNumber }) }}</h2>
        <p class="step-intro">{{ t('wiz.intro.wind') }}</p>
        <WindLimitsSection v-model="windLimits" section-id="wizard-windlimits" />
      </section>

      <!-- Step: Performance tables -->
      <section v-else-if="stepId === 'performance'" class="wizard-step">
        <h2>{{ t('wiz.h.performance', { n: stepNumber }) }}</h2>
        <p class="step-intro">{{ t('wiz.intro.performance') }}</p>
        <PerformanceTablesSection v-model="performanceDrafts" v-model:climb="climbDraft" />
      </section>

      <!-- Step: Review & Save -->
      <section v-else-if="stepId === 'review'" class="wizard-step">
        <h2>{{ t('wiz.h.review', { n: stepNumber }) }}</h2>
        <p class="step-intro">{{ t('wiz.intro.review') }}</p>

        <div class="review-panel">
          <div class="review-section">
            <h3>{{ t('wiz.review.identity') }}</h3>
            <dl class="review-dl">
              <dt>{{ t('wiz.review.registration') }}</dt>
              <dd>{{ identityFields.registration || '—' }}</dd>
              <dt>{{ t('wiz.review.manufacturerModel') }}</dt>
              <dd>{{ identityFields.manufacturer }} {{ identityFields.model }}</dd>
              <dt>{{ t('wiz.review.icaoType') }}</dt>
              <dd>{{ identityFields.icaoTypeDesignator || '—' }}</dd>
              <dt>{{ t('wiz.review.massUnit') }}</dt>
              <dd>{{ summaryUnits?.mass }}</dd>
              <dt>{{ t('wiz.review.armUnit') }}</dt>
              <dd>{{ summaryUnits?.arm }}</dd>
              <dt>{{ t('wiz.review.powertrain') }}</dt>
              <dd>{{ isElectric ? t('wiz.electric') : t('wiz.combustion') }}</dd>
            </dl>
          </div>

          <div class="review-section">
            <h3>{{ t('wiz.review.envelope') }}</h3>
            <div v-for="(cat, i) in certificationCategories" :key="i" class="review-cat">
              <strong>{{ categoryLabel(cat.category) }}</strong>: {{ t('wiz.review.envelopeLine', { mtom: fmt(cat.mtom), count: cat.envelope.length }) }}
            </div>
          </div>

          <div class="review-section">
            <h3>{{ t('wiz.review.weighing') }}</h3>
            <div v-for="(rep, i) in weighingReports" :key="i" class="review-item">
              {{ t('wiz.review.weighingLine', { bem: fmt(rep.bem), massUnit: unitSuffix(summaryUnits?.mass), cg: reviewEmptyCg(rep.emptyCg, i), armUnit: unitSuffix(summaryUnits?.arm), date: rep.validFrom }) }}
            </div>
          </div>

          <div class="review-section">
            <h3>{{ t('wiz.review.loadStations') }}</h3>
            <div v-if="loadPoints.length === 0" class="review-empty">{{ t('wiz.review.noStations') }}</div>
            <div v-for="(lp, i) in loadPoints" :key="i" class="review-item">
              {{ t('wiz.review.stationLine', { name: lp.name, arm: lp.arm ?? t('wiz.review.armTable'), unit: lp.unit }) }}
              <span v-if="lp.fuelTank"> {{ t('wiz.review.fuelTank') }}</span>
            </div>
          </div>

          <div class="review-section">
            <h3>{{ t('wiz.passengerProfiles') }}</h3>
            <div v-for="(profile, i) in passengerProfiles" :key="i" class="review-item">{{ profile.name }} — {{ profile.standardWeight }} {{ profile.unit }}</div>
          </div>
          <div class="review-section">
            <h3>{{ t('wiz.review.windLimits') }}</h3>
            <div v-if="windLimits.length === 0" class="review-empty">{{ t('wiz.review.none') }}</div>
            <div v-for="(wl, i) in windLimits" :key="i" class="review-item">
              {{ wl.component }} — {{ wl.value }} {{ wl.unit ?? 'kt' }} ({{ wl.classification }})
            </div>
          </div>

          <div class="review-section">
            <h3>{{ t('wiz.review.performance') }}</h3>
            <div v-if="!performanceEvaluation.profiles && !climbEvaluation.climbPerformance" class="review-empty">{{ t('wiz.review.none') }}</div>
            <div v-for="table in performanceEvaluation.profiles ?? []" :key="table.flightPhase" class="review-item">
              {{ t('wiz.review.points', { phase: table.flightPhase, count: table.dataPoints.length }) }}
            </div>
            <div v-if="climbEvaluation.climbPerformance" class="review-item">
              {{ t('wiz.review.climb', { count: climbEvaluation.climbPerformance.dataPoints.length }) }}
            </div>
            <div v-if="climbEvaluation.climbSpeed" class="review-item">
              {{ t('wiz.review.climbSpeed', { value: climbEvaluation.climbSpeed.value, unit: climbEvaluation.climbSpeed.unit, basis: climbEvaluation.climbSpeed.basis }) }}
            </div>
          </div>

          <div v-if="usualFigures" class="review-section">
            <h3>{{ t('fleet.edit.usualFuel') }}</h3>
            <div v-for="line in usualLines" :key="line" class="review-item">{{ line }}</div>
          </div>

          <div v-if="isElectric" class="review-section">
            <h3>{{ t('wiz.review.battery') }}</h3>
            <dl class="review-dl">
              <dt>{{ t('wiz.review.usableEnergy') }}</dt>
              <dd>{{ batteryPack.usableEnergyKwh }} kWh</dd>
              <dt>{{ t('wiz.review.reserveFloor') }}</dt>
              <dd>{{ batteryPack.reserveFloorKwh }} kWh</dd>
              <template v-if="batteryPack.nominalVoltage">
                <dt>{{ t('wiz.review.nominalVoltage') }}</dt>
                <dd>{{ batteryPack.nominalVoltage }} V</dd>
              </template>
              <template v-if="batteryPack.chemistry">
                <dt>{{ t('wiz.review.chemistry') }}</dt>
                <dd>{{ batteryPack.chemistry }}</dd>
              </template>
            </dl>
          </div>
        </div>

        <p v-if="saveError" class="field-error" role="alert">{{ saveError }}</p>
      </section>
    </div>

    <!-- Navigation footer -->
    <footer class="wizard-footer">
      <p v-if="!canContinue && currentStep < STEPS.length - 1" id="continue-hint" role="status">
        {{ continueHint }}
      </p>
      <div class="footer-left">
        <button
          v-if="currentStep > 0"
          type="button"
          class="btn btn-secondary"
          @click="goBack"
        >
          {{ t('wiz.footer.back') }}
        </button>
      </div>
      <div class="footer-right">
        <button
          v-if="currentStep < STEPS.length - 1"
          type="button"
          class="btn btn-primary"
          :disabled="!canContinue"
          :aria-describedby="!canContinue ? 'continue-hint' : undefined"
          @click="goNext"
        >
          {{ t('wiz.footer.continue') }}
        </button>
        <button
          v-else
          type="button"
          class="btn btn-primary"
          :disabled="!canSave || isSaving"
          @click="onSave"
        >
          {{ isSaving ? t('wiz.footer.saving') : t('wiz.footer.save') }}
        </button>
      </div>
    </footer>

    <!-- in-app exit modal — replaces the iOS-dismissable native confirm() -->
    <ActionChoiceDialog
      :open="showExitDialog"
      :title="t('wiz.exit.title')"
      :message="t('wiz.exit.message')"
      :actions="exitActions"
      @choose="onExitChoice"
      @dismiss="onExitDismiss"
    />

    <!-- post-save action chooser — skip the detour back through the fleet list -->
    <ActionChoiceDialog
      :open="savedProfile !== null"
      :title="t('wiz.saved.title')"
      :message="
        savedProfile
          ? t('wiz.saved.message', { registration: savedProfile.registration })
          : ''
      "
      :actions="postSaveActions"
      @choose="onPostSaveChoice"
      @dismiss="onPostSaveDismiss"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick } from 'vue'
import { useI18n } from '@/shared/i18n/translate'
import type { MessageKey } from '@/shared/i18n/catalogue'
import type { MomentUnit } from '@/core/domain/units'
import { useRouter, onBeforeRouteLeave } from 'vue-router'
import type {
  AircraftProfile,
  AircraftProfileBatteryPack,
  AircraftProfileCertificationCategory,
  AircraftProfileLoadPoint,
  AircraftProfilePassengerProfile,
  AircraftProfileWeighingReport,
  AircraftProfileWindLimit,
} from '@/core/adapters/aircraft.schema'
import { formatArmInUnit } from '@/core/logic/mb-display-units'
import { sortEnvelopeCcw } from '@/core/logic/envelope-sort'
import { useFleetStore } from '../stores/fleet.store'
import { useActiveAircraftStore } from '../stores/active-aircraft.store'
import {
  envelopeComplete,
  loadPointNumbersComplete,
  validateIcaoRegistration,
} from '../services/profile.validator'
import IdentitySection, { type IdentityFields } from '../components/IdentitySection.vue'
import { provideDecimalValidity } from '@/shared/composables/useDecimalValidity'
import EnvelopeSection from '../components/EnvelopeSection.vue'
import WeighingReportsSection from '../components/WeighingReportsSection.vue'
import LoadPointsSection from '../components/LoadPointsSection.vue'
import BatteryPackSection from '../components/BatteryPackSection.vue'
import WindLimitsSection from '../components/WindLimitsSection.vue'
import PerformanceTablesSection from '../components/PerformanceTablesSection.vue'
import { draftsFromProfiles, evaluateDrafts } from '../services/performance-table-entry'
import { emptyClimbDraft, evaluateClimbDraft, isClimbDirty } from '../services/climb-table-entry'
import UsualFuelSection from '../components/UsualFuelSection.vue'
import { evaluateUsualFuel, usualFuelForm, usualText } from '../services/usual-fuel-form'
import PassengerProfilesSection from '../components/PassengerProfilesSection.vue'
import { validPassengerProfile } from '../services/passenger-profile.validator'
import { hasSourceUnitValues, sourceUnitLabels } from '../services/source-unit-labels'
import { useWorkspaceStore } from '@/modules/sync/workspace.store'
import ActionChoiceDialog, { type DialogAction } from '@/shared/components/ActionChoiceDialog.vue'
import { useWorded } from '@/shared/i18n/worded'
import { fleetErrorText } from '../services/fleet-error-text'

const { t, n, locale } = useI18n()
const router = useRouter()
const fleetStore = useFleetStore()
const workspaces = useWorkspaceStore()
const activeStore = useActiveAircraftStore()

// ─── Step definitions ───────────────────────────────────────────────────────
//
// Steps are composed dynamically from a static base list so that the Battery
// Pack step only appears for electric airframes. Keeping the list explicit
// (rather than, say, a flag on each step) means the `step-indicator` can render
// the right count without having to reason about whether the pilot chose
// electric halfway through.

const BASE_STEPS = [
  { id: 'identity', label: 'wiz.step.identity' },
  { id: 'envelope', label: 'wiz.step.envelope' },
  { id: 'weighing', label: 'wiz.step.weighing' },
  { id: 'load-stations', label: 'wiz.step.load-stations' },
  { id: 'wind-limits', label: 'wiz.step.wind-limits' },
  { id: 'performance', label: 'wiz.step.performance' },
  { id: 'review', label: 'wiz.step.review' },
] as const

const BATTERY_STEP = { id: 'battery-pack', label: 'wiz.step.battery-pack' } as const
type StepId = (typeof BASE_STEPS)[number]['id'] | typeof BATTERY_STEP.id
/** `label` is a catalogue key, resolved at render time. */
type WizardStep = { id: StepId; label: MessageKey }

const currentStep = ref(0)
const isSaving = ref(false)
const [saveError, saySaveError] = useWorded()

// ─── Draft state ────────────────────────────────────────────────────────────

const today = new Date().toISOString().slice(0, 10)

const identityFields = ref<IdentityFields>({
  registration: '',
  manufacturer: '',
  model: '',
  icaoTypeDesignator: '',
  sourceUnit: 'kg',
  referenceDatumDescription: '',
  referenceDatumLocation: '',
  powertrain: 'combustion',
  shareCode: null,
})

// Battery pack draft. Seeded empty (NaN) so the pilot must enter both values;
// schema validation (`usableEnergyKwh > 0`, `reserveFloorKwh < usableEnergyKwh`)
// is the final guard at save time. The field-level validations in
// BatteryPackSection catch the obvious cases earlier in the flow.
const batteryPack = ref<AircraftProfileBatteryPack>({
  usableEnergyKwh: Number.NaN,
  reserveFloorKwh: Number.NaN,
})

const isElectric = computed(() => identityFields.value.powertrain === 'electric')

const STEPS = computed<readonly WizardStep[]>(() => {
  if (!isElectric.value) return BASE_STEPS
  // Insert Battery Pack right after Wind Limits for electric builds.
  const idx = BASE_STEPS.findIndex((s) => s.id === 'performance')
  return [...BASE_STEPS.slice(0, idx), BATTERY_STEP, ...BASE_STEPS.slice(idx)]
})

const stepId = computed<StepId>(() => STEPS.value[currentStep.value]?.id ?? 'identity')

const certificationCategories = ref<AircraftProfileCertificationCategory[]>([
  {
    category: 'Normal',
    mtom: Number.NaN,
    maxZeroFuelMass: null,
    graphType: 'arm',
    envelope: [
      { armOrMoment: Number.NaN, mass: Number.NaN },
      { armOrMoment: Number.NaN, mass: Number.NaN },
      { armOrMoment: Number.NaN, mass: Number.NaN },
      { armOrMoment: Number.NaN, mass: Number.NaN },
    ],
  },
])

const weighingReports = ref<AircraftProfileWeighingReport[]>([
  { bem: Number.NaN, emptyCg: Number.NaN, weighingDate: today, validFrom: today },
])

const loadPoints = ref<AircraftProfileLoadPoint[]>([])

const windLimits = ref<AircraftProfileWindLimit[]>([])
const performanceDrafts = ref(draftsFromProfiles(undefined))
const performanceEvaluation = computed(() => evaluateDrafts(performanceDrafts.value))
const climbDraft = ref(emptyClimbDraft())
const climbEvaluation = computed(() => evaluateClimbDraft(climbDraft.value))
const weighingEntries = ref<{ mode: 'cg' | 'moment'; unit: MomentUnit; moment: number | null; key: number; bemInvalid: boolean }[]>([])
const stepIndicator = ref<HTMLElement | null>(null)
// The mobile strip scrolls horizontally: keep the active step visible.
watch(currentStep, async () => {
  await nextTick()
  const el = stepIndicator.value?.querySelector<HTMLElement>('.step-btn--active')
  const nav = stepIndicator.value
  if (!el || !nav) return
  nav.scrollLeft = Math.max(0, el.offsetLeft - (nav.clientWidth - el.offsetWidth) / 2)
}, { flush: 'post' })

watch(() => identityFields.value.sourceUnit, () => {
  weighingReports.value = weighingReports.value.map((row, idx) => {
    const state = weighingEntries.value[idx]
    if (state?.mode !== 'moment') return row
    state.moment = null
    state.key++
    return { ...row, emptyCg: Number.NaN }
  })
})

/** Display-only number formatting that keeps the entered precision. */
function fmt(value: number): string {
  return n(value, { maximumFractionDigits: 20 })
}

function categoryLabel(category: AircraftProfileCertificationCategory['category']): string {
  return t(`wiz.category.${category}`)
}

/** "(lb)" or "(unit missing)". */
function unitSuffix(unit: string | undefined): string {
  return ` (${unit ?? t('wiz.unitMissing')})`
}

const summaryUnits = computed(() => sourceUnitLabels(identityFields.value.sourceUnit))
/** A CG derived from a moment is rounded for display; a typed CG keeps the entered precision. */
function reviewEmptyCg(value: number, index: number): string {
  const units = summaryUnits.value
  return weighingEntries.value[index]?.mode === 'moment' && units && Number.isFinite(value)
    ? formatArmInUnit(value, units.arm)
    : fmt(value)
}
const passengerProfiles = ref<AircraftProfilePassengerProfile[]>([])
const usualForm = ref(usualFuelForm(undefined, locale.value))
const usualEvaluation = computed(() => evaluateUsualFuel(usualForm.value))
const usualFigures = computed(() => (isElectric.value ? undefined : usualEvaluation.value.usualFuel))
const usualLines = computed(() => {
  const figures = usualFigures.value
  if (!figures) return []
  const unit = (u: string) => (u === 'USG' ? 'US gal' : u)
  const value = (v: number) => usualText(v, locale.value)
  const { method, taxi, consumption, reserve } = figures
  return [
    ...(method ? [`${t('fleet.usual.method')}: ${t(`fuel.method.${method.value}`)} (${method.source})`] : []),
    ...(taxi ? [`${t('fleet.usual.legend.taxi')}: ${value(taxi.value)} ${unit(taxi.unit)} (${taxi.source})`] : []),
    ...(consumption ? [`${t('fleet.usual.legend.consumption')}: ${value(consumption.value)} ${unit(consumption.unit)}/h (${consumption.source})`] : []),
    ...(reserve ? [`${t('fleet.usual.legend.reserve')}: ${value(reserve.value)} ${reserve.kind === 'time' ? 'min' : unit(reserve.unit)} (${reserve.source})`] : []),
  ]
})

// Distinct certification category names (Normal / Utility / Aerobatic) feeding
// the per-station category-restriction UI. Deduplicated in case the pilot adds
// two envelope entries for the same category (e.g. two Normal envelopes) —
// both should collapse to a single checkbox.
const availableCategoryNames = computed<AircraftProfileCertificationCategory['category'][]>(
  () => Array.from(new Set(certificationCategories.value.map((c) => c.category))),
)

// ─── Dirty detection ────────────────────────────────────────────────────────

const isDirty = computed(() => {
  return (
    identityFields.value.registration !== '' ||
    identityFields.value.manufacturer !== '' ||
    identityFields.value.model !== '' ||
    weighingReports.value.some((r) => r.bem > 0 || (Number.isFinite(r.emptyCg) && r.emptyCg !== 0)) ||
    loadPoints.value.length > 0 ||
    passengerProfiles.value.length > 0 ||
    Object.entries(usualForm.value).some(([key, value]) => !key.endsWith('Unit') && !key.endsWith('Kind') && value !== '') ||
    Object.values(performanceDrafts.value).some((d) => d.dirty) ||
    isClimbDirty(climbDraft.value)
  )
})

// ─── Registration validation ────────────────────────────────────────────────

const registrationError = computed<string>(() => {
  const reg = identityFields.value.registration
  if (!reg) return ''
  if (!validateIcaoRegistration(reg)) {
    return t('wiz.registrationInvalid')
  }
  return ''
})

// ─── Step validation ────────────────────────────────────────────────────────

const identityValid = computed(() => {
  const f = identityFields.value
  return (
    f.registration.trim() !== '' &&
    f.manufacturer.trim() !== '' &&
    f.model.trim() !== '' &&
    f.icaoTypeDesignator.trim() !== '' &&
    registrationError.value === ''
  )
})

const envelopeValid = computed(() => {
  return certificationCategories.value.every(
    (cat) => envelopeComplete(cat),
  )
})

const weighingValid = computed(() => {
  return (
    weighingReports.value.length >= 1 &&
    weighingReports.value.every(
      (r) => Number.isFinite(r.bem) && r.bem > 0 && Number.isFinite(r.emptyCg) && !!r.weighingDate && !!r.validFrom,
    )
  )
})

// Load stations is optional.
const loadStationsValid = computed(
  () => passengerProfiles.value.every(validPassengerProfile) && loadPoints.value.every(loadPointNumbersComplete)
    && (isElectric.value || Object.keys(usualEvaluation.value.errors).length === 0),
)

// Battery pack only needs to validate when present (electric). Usable energy
// must be > 0 and reserve must be strictly below usable energy — mirrors the
// schema's `RESERVE_EXCEEDS_USABLE_ENERGY` guard so users see blocked Continue
// before hitting the save path.
const batteryPackValid = computed(() => {
  const bp = batteryPack.value
  return (
    Number.isFinite(bp.usableEnergyKwh) &&
    bp.usableEnergyKwh > 0 &&
    Number.isFinite(bp.reserveFloorKwh) &&
    bp.reserveFloorKwh >= 0 &&
    bp.reserveFloorKwh < bp.usableEnergyKwh
  )
})

function isStepValid(id: StepId): boolean {
  switch (id) {
    case 'identity':
      return identityValid.value
    case 'envelope':
      return envelopeValid.value
    case 'weighing':
      return weighingValid.value
    case 'load-stations':
      return loadStationsValid.value
    case 'wind-limits':
      return true
    case 'performance':
      return !performanceEvaluation.value.blocked && !climbEvaluation.value.blocked
    case 'battery-pack':
      return batteryPackValid.value
    case 'review':
      return true
  }
}

const stepNumber = computed(() => currentStep.value + 1)

const { hasInvalid: hasInvalidNumber } = provideDecimalValidity()

const canContinue = computed(() => !hasInvalidNumber.value && isStepValid(stepId.value))

const continueHint = computed(() => {
  if (hasInvalidNumber.value) return t('wiz.hint.invalidNumber')
  switch (stepId.value) {
    case 'identity': {
      const f = identityFields.value
      const missing = [
        !f.manufacturer.trim() && t('wiz.hint.manufacturer'),
        !f.model.trim() && t('wiz.hint.model'),
        !f.icaoTypeDesignator.trim() && t('wiz.hint.icao'),
        !f.registration.trim() && t('wiz.hint.registration'),
      ].filter(Boolean)
      return registrationError.value || t('wiz.hint.identity', { missing: missing.join(', ') })
    }
    case 'envelope':
      return t('wiz.hint.envelope')
    case 'weighing':
      return t('wiz.hint.weighing')
    case 'performance':
      return t('wiz.hint.performance')
    case 'battery-pack':
      return t('wiz.hint.battery')
    default:
      return t('wiz.hint.default')
  }
})

const canSave = computed(
  () =>
    !hasInvalidNumber.value &&
    identityValid.value &&
    envelopeValid.value &&
    weighingValid.value &&
    loadStationsValid.value &&
    !performanceEvaluation.value.blocked &&
    !climbEvaluation.value.blocked &&
    (!isElectric.value || batteryPackValid.value),
)

// ─── Navigation ─────────────────────────────────────────────────────────────

function goNext(): void {
  if (currentStep.value < STEPS.value.length - 1) {
    currentStep.value++
  }
}

function goBack(): void {
  if (currentStep.value > 0) {
    currentStep.value--
  }
}

// When the pilot flips the powertrain mid-wizard the step list changes length.
// Clamp currentStep so it can never point past the last step. We intentionally
// do NOT try to preserve "the step the user was on" across the transition —
// the Battery Pack step only appears for electric, and sliding backwards when
// switching to combustion is safer than risking an out-of-bounds index.
watch(STEPS, (next) => {
  if (currentStep.value > next.length - 1) {
    currentStep.value = next.length - 1
  }
})

// ─── In-app wizard exit modal ────────────────────────────────────────────────
//
// Replaces the native `window.confirm()` exit prompt, which the iOS Safari
// back-gesture can dismiss out from under the pilot — silently discarding an
// in-progress aircraft build. The in-app modal offers three explicit choices
// (Save draft / Discard / Keep editing) and is driven through `onBeforeRouteLeave`
// so both the "← Back to Fleet" button AND a hardware/gesture back are gated by
// the same flow. `allowLeave` is the escape hatch: it is set once the pilot
// chooses Discard, or once a save succeeds, so the guard never re-prompts for a
// navigation the pilot has already authorised.

const showExitDialog = ref(false)
const allowLeave = ref(false)
let leaveResolver: ((allow: boolean) => void) | null = null

const exitActions = computed<DialogAction[]>(() => {
  const actions: DialogAction[] = []
  // "Save draft" is only meaningful once the entered data is valid enough to
  // persist — otherwise the schema would reject it. Hide it rather than offer a
  // dead button.
  if (canSave.value) {
    actions.push({ id: 'save', label: t('wiz.exit.save'), variant: 'primary' })
  }
  actions.push({ id: 'discard', label: t('wiz.exit.discard'), variant: 'danger' })
  // Keep editing is the safe default — focus lands here so a stray tap under
  // turbulence cannot discard the build.
  actions.push({ id: 'keep', label: t('wiz.exit.keep'), variant: 'secondary', default: true })
  return actions
})

function resolveLeave(allow: boolean): void {
  const resolve = leaveResolver
  leaveResolver = null
  resolve?.(allow)
}

function onNavigateBack(): void {
  // The route-leave guard owns the dirty-check + exit modal.
  router.push({ name: 'fleet' })
}

onBeforeRouteLeave(() => {
  if (allowLeave.value || !isDirty.value || isSaving.value) return true
  showExitDialog.value = true
  return new Promise<boolean>((resolve) => {
    leaveResolver = resolve
  })
})

async function onExitChoice(id: string): Promise<void> {
  if (id === 'keep') {
    showExitDialog.value = false
    resolveLeave(false)
    return
  }
  if (id === 'discard') {
    showExitDialog.value = false
    allowLeave.value = true
    resolveLeave(true)
    return
  }
  // id === 'save'
  const created = await persistProfile()
  showExitDialog.value = false
  if (created) {
    allowLeave.value = true
    resolveLeave(true)
  } else {
    // Save failed — stay on the wizard so the pilot sees the error.
    resolveLeave(false)
  }
}

function onExitDismiss(): void {
  // Escape / backdrop tap is treated as "Keep editing" — never destructive.
  showExitDialog.value = false
  resolveLeave(false)
}

// ─── Post-save action chooser ────────────────────────────────────────────────
//
// Saving previously dumped the pilot back to the fleet list — four extra taps
// before they could start planning with the aircraft they just entered. The
// chooser short-circuits that: it offers to verify the fresh draft, or to make
// it the active aircraft and jump straight into flight prep, while still leaving
// a plain "Back to Fleet" path. The newly-created draft is captured so
// "Start flight prep" can set it active (emitting the WARN-AC-002 draft notice).

const savedProfile = ref<AircraftProfile | null>(null)

const postSaveActions = computed<readonly DialogAction[]>(() => [
  { id: 'fly', label: t('wiz.saved.fly'), variant: 'primary', default: true },
  // Verification is a local sign-off; organization aircraft have none.
  ...(workspaces.orgActive ? [] : [{ id: 'verify', label: t('wiz.saved.verify'), variant: 'secondary' as const }]),
  { id: 'fleet', label: t('wiz.saved.fleet'), variant: 'secondary' },
])

function onPostSaveChoice(id: string): void {
  const profile = savedProfile.value
  savedProfile.value = null
  if (id === 'fly' && profile) {
    // Hot-swap the active aircraft and route into Mass & Balance. The draft
    // warning surfaces in the M&B view so the pilot is reminded it is unverified.
    activeStore.setActiveProfile(profile)
    fleetStore.checkDraftWarning(profile)
    router.push({ name: 'mass-balance' })
    return
  }
  if (id === 'verify' && profile) {
    // Route to the fleet list and hand off the profile id via a query param so
    // the verify sign-off dialog opens immediately on arrival — saves the
    // pilot from hunting for the shield icon next to the row they just saved.
    router.push({ name: 'fleet', query: { verify: profile.id } })
    return
  }
  router.push({ name: 'fleet' })
}

function onPostSaveDismiss(): void {
  savedProfile.value = null
  router.push({ name: 'fleet' })
}

// ─── Save ────────────────────────────────────────────────────────────────────

/**
 * Persist the wizard's draft to the fleet store. Returns the created profile on
 * success, or null on validation/persistence failure (with `saveError` set).
 * Routing is the caller's responsibility — both the footer Save action and the
 * exit modal's "Save draft" reuse this.
 */
async function persistProfile(): Promise<AircraftProfile | null> {
  if (!canSave.value) return null
  saySaveError(null)
  isSaving.value = true

  try {
    // Normalise each category's envelope into CCW polygon order before save so
    // the stored vertices never produce a self-intersecting ("bowtie") polygon.
    // The pilot can enter vertices in any order they read off the POH; the
    // sort puts them into winding order around the centroid so both the chart
    // and the P1 ray-cast in mb.envelope agree on what is inside the envelope.
    const sortedCategories = certificationCategories.value.map((cat) => ({
      ...cat,
      envelope: sortEnvelopeCcw(cat.envelope),
    }))

    // For fuel tanks with unusableFuel > 0, a saved defaultQuantity below the
    // unusable floor is invalid — unusable fuel is always on board, so a
    // default of 0 would contradict the POH. Promote default to the unusable
    // amount before persisting.
    //
    // Electric airframes additionally drop any `fuelTank` extension — the
    // schema's ELECTRIC_AIRCRAFT_HAS_FUEL_TANK guard would otherwise reject
    // the payload and we want the wizard to succeed even if the pilot flipped
    // the powertrain after configuring a tank earlier in the flow.
    const normalizedLoadPoints = loadPoints.value.map((lp) => {
      if (isElectric.value && lp.fuelTank) {
        return { ...lp, fuelTank: null, kind: 'occupant' as const }
      }
      return lp.fuelTank &&
        lp.fuelTank.unusableFuel > 0 &&
        lp.defaultQuantity < lp.fuelTank.unusableFuel
        ? { ...lp, defaultQuantity: lp.fuelTank.unusableFuel }
        : lp
    })

    const create = workspaces.orgActive ? workspaces.createOrgAircraft : fleetStore.createProfile
    const created = await create({
      registration: identityFields.value.registration.toUpperCase(),
      manufacturer: identityFields.value.manufacturer || 'Unknown',
      model: identityFields.value.model || 'Unknown',
      icaoTypeDesignator: identityFields.value.icaoTypeDesignator || 'ZZZZ',
      sourceUnit: identityFields.value.sourceUnit || 'kg',
      referenceDatumDescription:
        identityFields.value.referenceDatumDescription || 'To be defined',
      referenceDatumLocation: identityFields.value.referenceDatumLocation || 'Station 0',
      shareCode: identityFields.value.shareCode,
      certificationCategories: sortedCategories,
      weighingReports: weighingReports.value,
      loadPoints: normalizedLoadPoints,
      windLimits: windLimits.value,
      ...(performanceEvaluation.value.profiles ? { performanceProfiles: performanceEvaluation.value.profiles } : {}),
      ...(climbEvaluation.value.climbPerformance ? { climbPerformance: climbEvaluation.value.climbPerformance } : {}),
      ...(climbEvaluation.value.climbSpeed ? { climbSpeed: climbEvaluation.value.climbSpeed } : {}),
      passengerProfiles: passengerProfiles.value,
      ...(usualFigures.value ? { usualFuel: usualFigures.value } : {}),
      powertrain: identityFields.value.powertrain,
      ...(isElectric.value ? { batteryPack: { ...batteryPack.value } } : {}),
    })

    return created
  } catch (err) {
    saySaveError(() => err instanceof Error ? fleetErrorText(err) : t('wiz.saveFailed'))
    return null
  } finally {
    isSaving.value = false
  }
}

/**
 * Footer "Save as Draft" action. Persists the draft, then — instead of dropping
 * the pilot back on the fleet list — opens the post-save chooser. `allowLeave`
 * is raised so the post-save navigation is not re-gated by the exit modal.
 */
async function onSave(): Promise<void> {
  const created = await persistProfile()
  if (created) {
    allowLeave.value = true
    savedProfile.value = created
  }
}
</script>

<style scoped>
.wizard-view {
  max-width: 900px;
  margin: 0 auto;
  padding: 1.5rem 1.5rem 5rem;
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  color: var(--color-text, #212121);
  min-height: 100vh;
}

.wizard-header {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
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
  align-self: flex-start;
}

h1 {
  margin: 0;
  font-size: 1.5rem;
  font-weight: 700;
}

/* ─── Step indicator ─────────────────────────────────────────────────────── */

.step-indicator {
  display: flex;
  /* Gap keeps adjacent touch targets apart (touch-flow spacing check, 8 px). */
  gap: 0.5rem;
  padding: 0.125rem;
  overflow-x: auto;
  border: 1px solid var(--color-border, #e5e7eb);
  border-radius: 6px;
  background: var(--color-surface, #ffffff);
}

.step-btn {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
  padding: 0.625rem 0.5rem;
  min-height: 44px;
  /* Segmented strip: the global 8 px button margin (theme.css) is what made the buttons wrap to three rows. */
  margin: 0;
  background: none;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 0.75rem;
  color: var(--color-text-secondary, #6b7280);
  transition: background 0.1s;
}

.step-btn--active {
  background: var(--color-primary-bg, #eff6ff);
  color: var(--color-primary, #2563eb);
  font-weight: 600;
}

.step-btn--completed {
  color: var(--color-success, #16a34a);
}

.step-btn--future {
  opacity: 0.5;
  cursor: not-allowed;
}

.step-number {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.5rem;
  height: 1.5rem;
  border-radius: 50%;
  background: var(--color-border, #e5e7eb);
  font-size: 0.75rem;
  font-weight: 700;
}

.step-btn--active .step-number {
  background: var(--color-primary, #2563eb);
  color: var(--color-primary-text, #ffffff);
}

.step-btn--completed .step-number {
  background: var(--color-success, #16a34a);
  color: var(--color-on-success, #ffffff);
}

.step-label {
  font-size: 0.6875rem;
  text-transform: uppercase;
  letter-spacing: 0.03em;
}

@media (max-width: 767.98px) {
  /* One compact row: numbers only, the active step also shows its label. Wrapped rows used to cover fields on short phones. */
  .step-indicator {
    position: sticky;
    top: var(--nav-header-height);
    z-index: 1;
    flex-wrap: nowrap;
    overflow-x: auto;
  }

  .step-btn {
    flex: 1 0 44px;
    min-width: 44px;
    position: relative;
    padding-inline: 0.25rem;
  }

  .step-btn--active {
    flex-basis: auto;
    padding-inline: 0.375rem;
  }

  /* Non-active labels stay in the accessible name but take no space. */
  .step-btn:not(.step-btn--active) .step-label {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  /* The sticky single-row indicator must not hide the field a keyboard or scroll moves into view. */
  :global(html:has(.step-indicator)) {
    scroll-padding-top: calc(var(--nav-header-height) + 6rem);
  }
}

/* ─── Wizard body ─────────────────────────────────────────────────────────── */

.wizard-body {
  flex: 1;
}

.wizard-step {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.wizard-step h2 {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--color-text, #111827);
}

.step-intro {
  margin: 0;
  font-size: 0.9375rem;
  color: var(--color-text-secondary, #6b7280);
}

.step-warning {
  padding: 0.75rem 1rem;
  border: 1px solid var(--color-warning, #fcd34d);
  background: var(--color-warning-bg, #fef3c7);
  border-radius: 6px;
  font-size: 0.875rem;
  color: var(--color-warning, #92400e);
}

/* ─── Review panel ────────────────────────────────────────────────────────── */

.review-panel {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.review-section {
  padding: 1rem;
  border: 1px solid var(--color-border, #e5e7eb);
  border-radius: 6px;
  background: var(--color-surface-alt, #f9fafb);
}

.review-section h3 {
  margin: 0 0 0.75rem;
  font-size: 1rem;
  font-weight: 600;
  color: var(--color-text, #111827);
}

.review-dl {
  display: grid;
  grid-template-columns: 10rem 1fr;
  gap: 0.25rem 1rem;
  margin: 0;
  font-size: 0.875rem;
}

.review-dl dt {
  font-weight: 500;
  color: var(--color-text-secondary, #6b7280);
}

.review-dl dd {
  margin: 0;
  color: var(--color-text, #111827);
}

.review-cat,
.review-item {
  font-size: 0.875rem;
  color: var(--color-text, #111827);
  padding: 0.125rem 0;
}

.review-empty {
  font-size: 0.875rem;
  color: var(--color-text-secondary, #6b7280);
  font-style: italic;
}

/* ─── Footer ─────────────────────────────────────────────────────────────── */

#continue-hint {
  flex-basis: 100%;
  margin: 0;
  font-size: 0.875rem;
}

.wizard-footer {
  flex-wrap: wrap;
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

.footer-left,
.footer-right {
  display: flex;
  gap: 0.5rem;
}

.btn {
  min-height: 44px;
  padding: 0.5rem 1.25rem;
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

.field-error {
  margin: 0;
  padding: 0.5rem 0.75rem;
  color: var(--color-critical, #991b1b);
  background: var(--color-critical-bg, #fef2f2);
  border: 1px solid var(--color-critical, #fecaca);
  border-radius: 6px;
  font-size: 0.875rem;
}
@media (max-width: 767.98px) {
  .wizard-footer {
    bottom: var(--nav-bottom-height);
  }
}

/* Keep focused fields clear of the sticky footer (and bottom nav on mobile). */
:global(html:has(.wizard-footer)) {
  scroll-padding-bottom: calc(10rem + var(--nav-bottom-height, 0px));
}
</style>
