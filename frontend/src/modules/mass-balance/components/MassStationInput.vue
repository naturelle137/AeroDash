<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import DecimalInput, { type DecimalRejection } from '@/shared/components/DecimalInput.vue'
import type { StationInput } from '@/modules/mass-balance/stores/mass-balance.types'
import type { AircraftProfilePassengerProfile } from '@/core/adapters/aircraft.schema'
import { massKgToUnit, normalizeMassToKg } from '@/core/logic/unit-normalization'
import { useI18n } from '@/shared/i18n/translate'
import { localizeCoreText } from '@/modules/performance/services/core-text'

const { t, n } = useI18n()
/** How long the transient inline rejection hint stays visible (ms). */
const REJECTION_HINT_MS = 2500

const props = defineProps<{
  station: StationInput
  disabled?: boolean
  unit?: string
  /**
   * Unusable fuel for fuel stations, in the same `unit` as the station. For
   * non-fuel stations pass 0 (default). Typed values below this boundary stay
   * available for correction while the store blocks calculation results.
   */
  unusableFuel?: number
  /**
   * Maximum capacity of this station, in the same `unit`. For fuel stations
   * this is the operational limit from the profile. When provided AND greater
   * than the minimum, a slider is rendered so pilots can scrub the fuel load.
   * Pass null / undefined for non-fuel stations or tanks without a capacity.
   */
  maxCapacity?: number | null
  /**
   * Coarse increment for the secondary ± buttons. Reaching a 75 kg
   * passenger via the fine ±1 control is 75 taps under turbulence; the coarse
   * control gets there in a handful of taps. Defaults to a unit-aware value
   * (10 for lb, 5 otherwise) when omitted.
   */
  coarseStep?: number
  /**
   * Optional preset quantities (in `unit`) rendered as one-tap chips — e.g.
   * standard passenger weights. Omit / empty for stations without presets.
   */
  presets?: readonly number[]
  optionalOccupant?: boolean
  /** Occupant seat station; its single mass is the total of everyone seated there. */
  occupantStation?: boolean
  passengerProfiles?: readonly AircraftProfilePassengerProfile[]
}>()

const emit = defineEmits<{
  'update:weight': [weight: number]
  'confirm-estimate': []
}>()

const num = (value: number) => n(value, { maximumFractionDigits: 10 })
const withUnit = (value: number) => `${num(value)}${props.unit ? ` ${props.unit}` : ''}`
/** The aria text keeps the trailing space the unit-less form always had. */
const unusableText = (aria: boolean) => (aria ? `${num(props.unusableFuel ?? 0)} ${props.unit ?? ''}` : withUnit(props.unusableFuel ?? 0))

/** False after a rejected/incomplete entry (NaN): steppers must not invent a value. */
const hasFiniteWeight = computed(() => Number.isFinite(props.station.weight))
const minWeight = computed(() => props.unusableFuel ?? 0)
const hasUnusable = computed(() => (props.unusableFuel ?? 0) > 0)
const showSlider = computed(
  () =>
    props.maxCapacity !== null &&
    props.maxCapacity !== undefined &&
    props.maxCapacity > minWeight.value,
)

/** Unit-aware coarse step: pounds tend to want a bigger jump than kilograms. */
const coarseStepValue = computed(() => {
  if (props.coarseStep && props.coarseStep > 0) return props.coarseStep
  return props.unit?.toLowerCase() === 'lb' ? 10 : 5
})

const presetList = computed(() => props.presets ?? [])

/** A typed quantity above the tank capacity is kept, so it shows as a failing value and survives a reload. */
const overCapacity = computed(
  () => showSlider.value && props.maxCapacity != null && props.station.weight > props.maxCapacity,
)

function clamp(value: number): number {
  if (!Number.isFinite(value)) return minWeight.value
  // Steps never go past the capacity; from a typed quantity above it they never jump back down to it.
  const ceiling = showSlider.value && props.maxCapacity != null
    ? Math.max(props.maxCapacity, hasFiniteWeight.value ? props.station.weight : 0)
    : Infinity
  return Math.min(ceiling, Math.max(minWeight.value, value))
}

// ─── Sanitised decimal entry + inline rejection feedback ──────────────────
//
// The field is a DecimalInput (type=text + inputmode=decimal + regex sanitiser)
// instead of type=number, so "e"/"+" can no longer slip through and be parsed
// as a magnitude shift ("1e2" → 100). DecimalInput blocks the bad input and
// emits `reject`; we surface a transient inline hint and an immediate error
// border so the pilot sees the value was refused rather than silently swallowed.

/** Transient message shown when the last keystroke was refused; null when clear. */
const rejectionHint = ref<string | null>(null)
const isRejected = computed(() => rejectionHint.value !== null)
let rejectionTimer: ReturnType<typeof setTimeout> | null = null

function clearRejectionTimer(): void {
  if (rejectionTimer !== null) {
    clearTimeout(rejectionTimer)
    rejectionTimer = null
  }
}

const unitSuffix = computed(() => (props.unit ? ` ${props.unit}` : ''))

function onFieldInput(value: number | null): void {
  // An accepted value clears any stale rejection hint immediately.
  rejectionHint.value = null
  clearRejectionTimer()
  emit('update:weight', value ?? Number.NaN)
}

function onReject(detail: DecimalRejection): void {
  if (detail.reason === 'ambiguous') {
    rejectionHint.value = localizeCoreText(detail.message ?? null) ?? t('mbp.station.rejectAmbiguous')
  } else if (detail.reason === 'min') {
    rejectionHint.value = t('ui.decimal.min', { min: `${num(minWeight.value)}${unitSuffix.value}` })
  } else {
    rejectionHint.value = t('mbp.station.rejectInvalid')
  }
  clearRejectionTimer()
  rejectionTimer = setTimeout(() => {
    rejectionTimer = null
    // While the station has no finite value the rejected text and its error
    // stay visible; the hint clears once a valid value replaces it.
    if (hasFiniteWeight.value) rejectionHint.value = null
  }, REJECTION_HINT_MS)
}

watch(hasFiniteWeight, (finite) => {
  if (finite && rejectionTimer === null) rejectionHint.value = null
})

onBeforeUnmount(clearRejectionTimer)

function onSliderInput(event: Event): void {
  const parsed = parseFloat((event.target as HTMLInputElement).value)
  if (!Number.isNaN(parsed)) {
    emit('update:weight', clamp(parsed))
  }
}

function adjust(delta: number): void {
  if (!hasFiniteWeight.value) return
  emit('update:weight', clamp(props.station.weight + delta))
}

function increment(): void {
  adjust(1)
}

function decrement(): void {
  adjust(-1)
}

function incrementCoarse(): void {
  adjust(coarseStepValue.value)
}

function decrementCoarse(): void {
  adjust(-coarseStepValue.value)
}

function applyPreset(value: number): void {
  emit('update:weight', clamp(value))
}

function applyPassengerProfile(event: Event): void {
  const select = event.target as HTMLSelectElement
  const profile = props.passengerProfiles?.[Number(select.value)]
  if (select.value !== '' && profile) {
    const kg = normalizeMassToKg(profile.standardWeight, profile.unit === 'lbs' ? 'lb' : 'kg')
    emit('update:weight', massKgToUnit(kg, props.unit === 'lb' ? 'lb' : 'kg'))
  }
  select.value = ''
}
</script>

<template>
  <div
    class="mass-station-input"
    :class="{
      'mass-station-input--disabled': disabled,
      'mass-station-input--error': station.hasError,
      'mass-station-input--rejected': isRejected || overCapacity,
    }"
  >
    <div class="mass-station-input__header">
      <label :for="`station-${station.index}`" class="mass-station-input__label">
        {{ station.name }}
      </label>
      <InfoPopover term="loadingStation" :context="`${station.name} ${station.index + 1}`" />
      <span v-if="unit" class="mass-station-input__unit" :aria-label="t('mbp.station.unit')">{{ unit }}</span>
    </div>

    <p v-if="occupantStation" class="mass-station-input__unusable">
      {{ t('mbp.station.occupantTotal') }}
    </p>

    <div v-if="station.estimated" class="mass-station-input__estimate" :data-testid="`station-${station.index}-estimate`">
      <p :id="`station-${station.index}-estimate`">{{ t('mbp.station.estimated') }}</p>
      <button type="button" :disabled="disabled" :aria-describedby="`station-${station.index}-estimate`" @click="emit('confirm-estimate')">{{ t('mbp.station.confirmEstimate') }}</button>
    </div>

    <p v-if="optionalOccupant" class="mass-station-input__unusable">{{ t('mbp.station.optionalOccupant') }}</p>

    <label v-if="passengerProfiles?.length" :for="`passenger-profile-${station.index}`">{{ t('mbp.station.profile') }}</label>
    <select
      v-if="passengerProfiles?.length"
      :id="`passenger-profile-${station.index}`"
      :disabled="disabled"
      :aria-label="t('mbp.station.profileFor', { name: station.name })"
      @change="applyPassengerProfile"
    >
      <option value="">{{ t('mbp.station.profileSelect') }}</option>
      <option v-for="(profile, index) in passengerProfiles" :key="index" :value="index">
        {{ profile.name }} ({{ num(profile.standardWeight) }} {{ profile.unit }})
      </option>
    </select>

    <!-- coarse (±N) controls flank the fine (±1) control so a 75 kg
         passenger is a handful of taps, not 75. The fine control is retained. -->
    <div class="mass-station-input__control-size">
      <div class="mass-station-input__control">
        <button
          type="button"
          class="mass-station-input__stepper mass-station-input__stepper--coarse"
          :disabled="disabled || !hasFiniteWeight || station.weight <= minWeight"
          :aria-label="t('mbp.station.decreaseBy', { step: num(coarseStepValue) })"
          @click="decrementCoarse"
        >
          −{{ num(coarseStepValue) }}
        </button>

        <button
          type="button"
          class="mass-station-input__stepper"
          :disabled="disabled || !hasFiniteWeight || station.weight <= minWeight"
          :aria-label="t('mbp.station.decrease')"
          @click="decrement"
        >
          −
        </button>

        <DecimalInput
          :id="`station-${station.index}`"
          class="mass-station-input__field"
          :model-value="Number.isFinite(station.weight) ? station.weight : null"
          allow-null
          preserve-invalid
          thousands-ambiguous
          :ambiguity-label="station.name"
          :min="0"
          :disabled="disabled"
          :aria-invalid="station.hasError || isRejected || overCapacity || undefined"
          @update:model-value="onFieldInput"
          @reject="onReject"
        />

        <button
          type="button"
          class="mass-station-input__stepper"
          :disabled="disabled || !hasFiniteWeight"
          :aria-label="t('mbp.station.increase')"
          @click="increment"
        >
          +
        </button>

        <button
          type="button"
          class="mass-station-input__stepper mass-station-input__stepper--coarse"
          :disabled="disabled || !hasFiniteWeight"
          :aria-label="t('mbp.station.increaseBy', { step: num(coarseStepValue) })"
          @click="incrementCoarse"
        >
          +{{ num(coarseStepValue) }}
        </button>
      </div>
    </div>

    <!-- Transient inline rejection feedback: shown when the last keystroke was
         refused (non-decimal char or out of range). -->
    <p
      v-if="rejectionHint"
      class="mass-station-input__reject-hint"
      role="alert"
      aria-live="assertive"
    >
      {{ rejectionHint }}
    </p>
    <p v-else-if="overCapacity" class="mass-station-input__reject-hint" role="alert">
      {{ t('ui.decimal.max', { max: `${num(maxCapacity!)}${unitSuffix}` }) }}
    </p>

    <!-- one-tap preset chips (e.g. standard passenger weights). -->
    <div
      v-if="presetList.length > 0"
      class="mass-station-input__presets"
      role="group"
      :aria-label="t('mbp.station.presets', { name: station.name })"
    >
      <button
        v-for="preset in presetList"
        :key="preset"
        type="button"
        class="mass-station-input__preset-chip"
        :disabled="disabled"
        :aria-label="t('mbp.station.setTo', { name: station.name, value: withUnit(preset) })"
        @click="applyPreset(preset)"
      >
        {{ withUnit(preset) }}
      </button>
    </div>

    <p
      v-if="hasUnusable"
      class="mass-station-input__unusable"
      :aria-label="t('mbp.station.unusableAria', { value: unusableText(true) })"
    >
      {{ t('mbp.station.unusable', { value: unusableText(false) }) }}
    </p>

    <div v-if="showSlider" class="mass-station-input__slider-row">
      <span class="mass-station-input__slider-bound">{{ num(minWeight) }}{{ unitSuffix }}</span>
      <input
        type="range"
        class="mass-station-input__slider"
        :aria-label="t('mbp.station.slider', { name: station.name })"
        :value="station.weight"
        :min="0"
        :max="maxCapacity ?? undefined"
        :disabled="disabled"
        step="1"
        @input="onSliderInput"
      />
      <span class="mass-station-input__slider-bound">{{ maxCapacity == null ? '' : num(maxCapacity) }}{{ unitSuffix }}</span>
    </div>
  </div>
</template>

<style scoped>
.mass-station-input__estimate { border-left: 4px solid var(--color-warning); padding-left: .5rem; }
.mass-station-input__estimate p { margin: 0 0 .25rem; }
.mass-station-input__estimate button { min-height: 44px; }
.mass-station-input {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.5rem;
}

.mass-station-input__header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.5rem;
}

.mass-station-input--disabled {
  opacity: 0.6;
  pointer-events: none;
}

.mass-station-input--error .mass-station-input__control :deep(.mass-station-input__field) {
  border-color: var(--color-critical, #f44336);
  box-shadow: 0 0 0 2px var(--color-critical-bg, #ffebee);
}

.mass-station-input--error .mass-station-input__control :deep(.mass-station-input__field) {
  background: var(--color-critical-bg, #ffebee);
  color: var(--color-critical, #c62828);
}

.mass-station-input--error .mass-station-input__label {
  color: var(--color-critical, #c62828);
}

/* Transient input-rejection state — distinct from the computation `--error`
   state; signals the last keystroke was refused. */
.mass-station-input--rejected .mass-station-input__control :deep(.mass-station-input__field) {
  border-color: var(--color-critical, #f44336);
  box-shadow: 0 0 0 2px var(--color-critical-bg, #ffebee);
}

.mass-station-input__reject-hint {
  margin: 0;
  font-size: 0.6875rem;
  font-weight: 600;
  color: var(--color-critical, #c62828);
}

.mass-station-input__label {
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--color-text-primary, #212121);
}

.mass-station-input__unit {
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.03em;
  color: var(--color-text-secondary, #666);
  text-transform: none;
}

.mass-station-input__unusable {
  margin: 0;
  font-size: 0.6875rem;
  color: var(--color-text-secondary, #757575);
  font-style: italic;
}

.mass-station-input__slider-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.25rem 0;
}

.mass-station-input__slider-bound {
  font-size: 0.6875rem;
  color: var(--color-text-secondary, #757575);
  font-variant-numeric: tabular-nums;
  min-width: 2.25rem;
  text-align: center;
}

.mass-station-input__slider {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 2.75rem;
  accent-color: var(--color-primary, #1976d2);
  touch-action: manipulation;
}

.mass-station-input__slider:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

/* Landscape on wide phones / tablets: place slider inline to the right of the
 * stepper control so the input row stays compact. */
@media (min-width: 720px) and (orientation: landscape) {
  .mass-station-input__slider-row {
    padding: 0;
  }
}

.mass-station-input__control-size {
  /* Own element: containment on the whole station would also trap its help popover. */
  container-type: inline-size;
  display: flex;
  flex-direction: column;
}

.mass-station-input__control {
  display: flex;
  max-width: 100%;
  /* Hug the buttons: a stretched box leaves an empty bordered area past +N. */
  align-self: flex-start;
  align-items: center;
  /* Segments are separate targets: 8 px apart so a tap cannot hit the neighbouring step. */
  gap: 0.5rem;
}

.mass-station-input__stepper {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 2.75rem;
  min-height: 2.75rem;
  margin: 0;
  border: 1px solid var(--color-border, #e0e0e0);
  border-radius: 0.25rem;
  background: var(--color-surface-alt, #f5f5f5);
  color: var(--color-text-primary, #212121);
  font-size: 1.125rem;
  cursor: pointer;
  user-select: none;
  transition: background 0.1s ease;
}

.mass-station-input__stepper:hover:not(:disabled) {
  background: var(--color-surface-hover, #e0e0e0);
}

.mass-station-input__stepper:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.mass-station-input__stepper--coarse {
  font-size: 0.875rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
  padding: 0 0.25rem;
  color: var(--color-primary, #1976d2);
}

/* one-tap preset chips ──────────────────────────────────────────────────── */
.mass-station-input__presets {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.mass-station-input__preset-chip {
  min-height: 2.75rem;
  padding: 0.25rem 0.75rem;
  border: 1px solid var(--color-border, #e0e0e0);
  border-radius: 1rem;
  background: var(--color-surface-alt, #f5f5f5);
  color: var(--color-text-primary, #212121);
  font-size: 0.8125rem;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  touch-action: manipulation;
  transition:
    background 0.1s ease,
    border-color 0.1s ease;
}

.mass-station-input__preset-chip:hover:not(:disabled) {
  background: var(--color-surface-hover, #e0e0e0);
  border-color: var(--color-primary, #1976d2);
}

.mass-station-input__preset-chip:focus-visible {
  outline: 2px solid var(--color-focus, #1976d2);
  outline-offset: 1px;
}

.mass-station-input__preset-chip:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.mass-station-input__control :deep(.mass-station-input__field) {
  /* widened from 5rem so 4+ digit loads (e.g. avgas in lb) read with
     tabular-nums without cramped precision typing under turbulence. */
  width: 7rem;
  min-width: 0;
  min-height: 2.75rem;
  margin: 0;
  border: 1px solid var(--color-border, #e0e0e0);
  border-radius: 0.25rem;
  text-align: center;
  font-size: 0.9375rem;
  font-variant-numeric: tabular-nums;
  background: var(--color-surface, #fff);
  color: var(--color-text-primary, #212121);
  -moz-appearance: textfield;
}

.mass-station-input__control :deep(.mass-station-input__field:focus) {
  outline: 2px solid var(--color-focus, #1976d2);
  outline-offset: -2px;
}

.mass-station-input__control :deep(.mass-station-input__field::-webkit-inner-spin-button),
.mass-station-input__control :deep(.mass-station-input__field::-webkit-outer-spin-button) {
  -webkit-appearance: none;
  margin: 0;
}

/* ─── Mobile portrait: stretch the control full width so steppers can't clip ── */
@media (max-width: 600px) {
  .mass-station-input__control {
    width: 100%;
    box-sizing: border-box;
  }

  .mass-station-input__control :deep(.mass-station-input__field) {
    flex: 1 1 auto;
    width: auto;
    min-width: 0;
  }
}

/* Too narrow for one row: the value takes its own row so it stays readable. */
@container (max-width: 20rem) {
  .mass-station-input__control {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    width: 100%;
    box-sizing: border-box;
  }

  .mass-station-input__control :deep(.mass-station-input__field) {
    grid-column: 1 / -1;
    grid-row: 1;
    width: 100%;
    box-sizing: border-box;
  }
}

@media (max-width: 600px) {
  .mass-station-input { gap: 0.25rem; padding: 0.125rem 0; }
  .mass-station-input__slider-row { padding: 0; }
  .mass-station-input__header { align-items: center; }
  .mass-station-input__header :deep(button) { margin-block: 0; }
}
</style>
