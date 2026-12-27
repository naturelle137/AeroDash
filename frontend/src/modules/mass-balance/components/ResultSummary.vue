<script setup lang="ts">
import { computed } from 'vue'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import UnitChoice from '@/shared/components/UnitChoice.vue'
import { localizeNumberText as loc } from '@/shared/i18n/number-text'
import { useI18n } from '@/shared/i18n/translate'
import type { MathCoreResult } from '@/modules/mass-balance/stores/mass-balance.types'
import {
  formatArm,
  formatMassConservative,
  formatMassLimitConservative,
} from '@/core/logic/display-rounding'
import { ARM_UNITS, MASS_UNITS, type ArmUnit, type MassUnit } from '@/core/domain/units'
import { ARM_DISPLAY_DECIMALS, armToDisplay, massToDisplay } from '@/core/logic/mb-display-units'
import {
  massLimitDifference,
  massLimitDifferenceText,
} from '@/modules/mass-balance/utils/mass-limit-difference'

interface CategoryLimits {
  maxTakeoffMass: number
  maxZeroFuelMass: number | null
}

const props = withDefaults(defineProps<{
  result: MathCoreResult | null
  limits: CategoryLimits | null
  canExport: boolean
  exportRequiresConfirmation?: boolean
  /** False while the shown figures are not for the current, acknowledged selection. */
  showLimitDifference?: boolean
  /** Display units only; the calculation stays in kg and m. */
  massUnit?: MassUnit
  armUnit?: ArmUnit
  /** True when the Load answer has no rows although there is a result (only MZFM or a station limit is exceeded). */
  answerWithheld?: boolean
  arrival?: { mass: number; arm: number } | null
}>(), {
  showLimitDifference: true,
  massUnit: 'kg',
  armUnit: 'm',
})

const { t } = useI18n()
const arm = (m: number) => loc(formatArm(armToDisplay(m, props.armUnit), ARM_DISPLAY_DECIMALS[props.armUnit]))
const mass = (kg: number) => loc(formatMassConservative(massToDisplay(kg, props.massUnit), 1))
const massLimit = (kg: number) => loc(formatMassLimitConservative(massToDisplay(kg, props.massUnit), 1))
const emit = defineEmits<{
  (e: 'export'): void
  (e: 'update:massUnit', unit: MassUnit): void
  (e: 'update:armUnit', unit: ArmUnit): void
}>()

function choose(value: string, kind: 'mass' | 'arm'): void {
  if (kind === 'mass' && (MASS_UNITS as readonly string[]).includes(value)) emit('update:massUnit', value as MassUnit)
  if (kind === 'arm' && (ARM_UNITS as readonly string[]).includes(value)) emit('update:armUnit', value as ArmUnit)
}

// ─── Above-limit highlighting ────────────────────────────────────────────────
//
// A presentational cue, NOT a Go/No-Go determination — the authoritative limit
// checks remain the math-core notifications. Only a raw mass strictly above its
// entered limit is coloured; there is no proximity band, because no applicable
// source defines a marginal threshold below a limit.

function isAboveLimit(value: number, limit: number | null | undefined): boolean {
  return massLimitDifference(value, limit)?.relation === 'above'
}

const takeoffMassAbove = computed(() =>
  props.result?.success
    ? isAboveLimit(props.result.takeoffCenterOfGravityPoint.mass, props.limits?.maxTakeoffMass)
    : false,
)

const zeroFuelMassAbove = computed(() =>
  props.result?.success
    ? isAboveLimit(props.result.zeroFuelCenterOfGravityPoint.mass, props.limits?.maxZeroFuelMass)
    : false,
)

const takeoffDifference = computed(() =>
  props.showLimitDifference && props.result?.success
    ? massLimitDifference(props.result.takeoffCenterOfGravityPoint.mass, props.limits?.maxTakeoffMass, props.massUnit)
    : null,
)

const zeroFuelDifference = computed(() =>
  props.showLimitDifference && props.result?.success
    ? massLimitDifference(props.result.zeroFuelCenterOfGravityPoint.mass, props.limits?.maxZeroFuelMass, props.massUnit)
    : null,
)

// The takeoff pair itself is in the Load answer; its relation still drives the scope statement and the exact-limit prompt.
// Raw equality only (from the unrounded comparison); a rounded display that
// reads like the limit must never produce this prompt.
const exactLimitNames = computed(() =>
  [
    takeoffDifference.value?.relation === 'at' ? 'MTOM' : null,
    zeroFuelDifference.value?.relation === 'at' ? 'MZFM' : null,
  ].filter((name): name is string => name !== null),
)
</script>

<template>
  <section v-if="result" class="result-summary" 
    :aria-label="t('mbp.result.aria')">
    <div v-if="!result.success" class="result-summary__error" role="alert">
      <p>{{ t('mbp.result.error') }}</p>
    </div>

    <template v-else>
      <div class="result-summary__units">
        <div class="result-summary__unit-field">
          <span>{{ t('mbp.result.massShort') }}</span>
          <UnitChoice :label="t('mbp.result.massUnit')" data-testid="result-mass-unit" :options="MASS_UNITS" :model-value="massUnit" @update:model-value="choose($event, 'mass')" />
          <InfoPopover term="resultUnits" :context="t('mbp.result.massUnit')" />
        </div>
        <div class="result-summary__unit-field">
          <span>{{ t('mbp.result.armShort') }}</span>
          <UnitChoice :label="t('mbp.result.armUnit')" data-testid="result-arm-unit" :options="ARM_UNITS" :model-value="armUnit" @update:model-value="choose($event, 'arm')" />
          <InfoPopover term="resultUnits" :context="t('mbp.result.armUnit')" />
        </div>
      </div>
      <!-- Takeoff mass and CG are in the Load answer and stated here only while it shows no rows. Zero-fuel mass has no answer row. -->
      <dl v-if="answerWithheld || limits?.maxZeroFuelMass != null" class="result-summary__grid">
        <template v-if="answerWithheld">
          <div class="result-summary__item" data-testid="withheld-takeoff-mass">
            <dt>{{ t('mbp.result.takeoffMass') }}</dt>
            <dd>
              <span class="result-summary__value" :class="{ 'result-summary__value--over': takeoffMassAbove }">
                {{ mass(result.takeoffCenterOfGravityPoint.mass) }}
              </span>
              <span class="result-summary__unit">{{ massUnit }}</span>
              <span v-if="limits" class="result-summary__limit">
                / MTOM {{ massLimit(limits.maxTakeoffMass) }} {{ massUnit }}
              </span>
              <span v-if="takeoffMassAbove" class="result-summary__sr-only">{{ t('mbp.result.aboveLimit') }}</span>
              <p
                v-if="takeoffDifference"
                class="result-summary__difference"
                :class="`result-summary__difference--${takeoffDifference.relation}`"
                data-testid="takeoff-limit-difference"
              >
                {{ massLimitDifferenceText(takeoffDifference, 'MTOM', massUnit) }}
              </p>
            </dd>
          </div>
          <div class="result-summary__item" data-testid="withheld-takeoff-cg">
            <dt>{{ t('mbp.result.cgTakeoff') }}</dt>
            <dd>
              <span class="result-summary__value">{{ arm(result.takeoffCenterOfGravityPoint.arm) }}</span>
              <span class="result-summary__unit">{{ armUnit }}</span>
            </dd>
          </div>
          <div v-if="arrival" class="result-summary__item" data-testid="withheld-arrival">
            <dt>{{ t('mbp.result.arrival') }}</dt>
            <dd>
              <span class="result-summary__value">{{ mass(arrival.mass) }}</span>
              <span class="result-summary__unit">{{ massUnit }}</span>
              <span class="result-summary__value"> {{ arm(arrival.arm) }}</span>
              <span class="result-summary__unit">{{ armUnit }}</span>
            </dd>
          </div>
        </template>
        <div v-if="limits?.maxZeroFuelMass != null" class="result-summary__item">
          <dt>{{ t('mbp.result.zeroFuelMass') }} <InfoPopover term="zeroFuelMass" /></dt>
          <dd>
            <span
              class="result-summary__value"
              :class="{ 'result-summary__value--over': zeroFuelMassAbove }"
            >
              {{ mass(result.zeroFuelCenterOfGravityPoint.mass) }}
            </span>
            <span class="result-summary__unit">{{ massUnit }}</span>
            <span class="result-summary__limit">
              / MZFM {{ massLimit(limits.maxZeroFuelMass) }} {{ massUnit }}
            </span>
            <span v-if="zeroFuelMassAbove" class="result-summary__sr-only">{{ t('mbp.result.aboveLimit') }}</span>
            <p
              v-if="zeroFuelDifference"
              class="result-summary__difference"
              :class="`result-summary__difference--${zeroFuelDifference.relation}`"
              data-testid="zero-fuel-limit-difference"
            >
              {{ massLimitDifferenceText(zeroFuelDifference, 'MZFM', massUnit) }}
            </p>
          </dd>
        </div>
      </dl>
      <p
        v-if="exactLimitNames.length > 0"
        class="result-summary__exact"
        data-testid="exact-limit-cross-check"
      >
        {{ t(exactLimitNames.length > 1 ? 'mbp.result.exactMany' : 'mbp.result.exactOne', { names: exactLimitNames.join(` ${t('mbp.result.and')} `) }) }}
      </p>
      <p v-if="takeoffDifference || zeroFuelDifference" class="result-summary__scope">
        {{ t('mbp.result.scope') }}
      </p>
    </template>
  </section>
</template>

<style scoped>
.result-summary__units {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem 1.5rem;
  margin-bottom: 0.75rem;
  font-size: 0.75rem;
  color: var(--color-text-secondary, #666);
}

.result-summary__units label {
  display: grid;
  gap: 0.25rem;
}

.result-summary__unit-field {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  min-width: 0;
}

.result-summary__units select {
  font: inherit;
  font-size: 0.875rem;
  min-height: 44px;
  padding: 0 0.5rem;
  border-radius: 6px;
  border: 1px solid var(--color-border, #e0e0e0);
  background: var(--color-surface, #fff);
  color: var(--color-text-primary, #212121);
}

.result-summary {
  background: var(--color-surface, #fff);
  border: 1px solid var(--color-border, #e0e0e0);
  border-radius: 0.5rem;
  padding: 1rem;
}

.result-summary__grid {
  display: grid;
  gap: 0.75rem 1.5rem;
  margin: 0;
}

.result-summary__item dt {
  font-size: 0.75rem;
  color: var(--color-text-secondary, #666);
  margin-bottom: 0.125rem;
}

@media (min-width: 768px) {
  .result-summary__item :deep(.info-popover__content) { left: auto; right: 0; }
}

.result-summary__item dd {
  margin: 0;
}

.result-summary__value {
  /* safety-critical numerics enlarged from 1.125rem so they read at a glance
     from arm's length in a vibrating cockpit. */
  font-size: 1.5rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--color-text-primary, #212121);
}

/* Colour is a secondary cue; the visible difference text and the
   screen-reader status text carry the same information. */
.result-summary__value--over {
  color: var(--color-critical, #c62828);
}

.result-summary__difference {
  margin: 0.25rem 0 0;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--color-text-primary, #212121);
}

.result-summary__difference--above {
  color: var(--color-critical, #c62828);
}

.result-summary__exact {
  margin: 0.75rem 0 0;
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--color-border, #e0e0e0);
  border-left: 4px solid var(--color-text-secondary, #666);
  border-radius: 0.25rem;
  background: var(--color-surface-alt, #f5f5f5);
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--color-text-primary, #212121);
}

.result-summary__scope {
  margin: 0.75rem 0 0;
  font-size: 0.75rem;
  color: var(--color-text-secondary, #666);
}

.result-summary__sr-only {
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

.result-summary__unit {
  font-size: 0.75rem;
  color: var(--color-text-secondary, #666);
  margin-left: 0.25rem;
}

.result-summary__limit {
  font-size: 0.75rem;
  color: var(--color-text-secondary, #999);
}

.result-summary__error {
  padding: 0.75rem 1rem;
  background: var(--color-critical-bg, #ffebee);
  border: 1px solid var(--color-critical, #f44336);
  border-radius: 0.25rem;
  color: var(--color-critical, #c62828);
  font-size: 0.875rem;
  font-weight: 500;
}

.result-summary__error p {
  margin: 0;
}

@media (max-width: 600px) {
  .result-summary { border: 0; padding: 0; }
  .result-summary__units { gap: 0 0.5rem; margin-bottom: 0.25rem; }
  .result-summary__units :deep(button) { margin: 0; }
  .result-summary__unit-field { align-items: center; }
  .result-summary__scope { margin-top: 0.25rem; }
}
</style>
