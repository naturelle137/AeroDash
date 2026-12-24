<template>
  <div class="battery-pack-section">
    <p class="section-intro">
      {{ t('fleet.battery.intro') }}
    </p>

    <div class="field-group">
      <span class="label-row">
        <label :for="`${sectionId}-usable-energy`">{{ t('fleet.battery.usable') }}</label>
        <InfoPopover term="usableEnergy" />
      </span>
      <DecimalInput
        :id="`${sectionId}-usable-energy`"
        :model-value="modelValue.usableEnergyKwh"
        :min="0.01"
        required
        :placeholder="t('fleet.battery.usablePh')"
        @update:model-value="(v) => patch({ usableEnergyKwh: v ?? Number.NaN })"
      />
      <span class="field-hint">
        {{ t('fleet.battery.usableHint') }}
      </span>
      <span v-if="usableEnergyError" class="field-error" role="alert">{{ usableEnergyError }}</span>
    </div>

    <div class="field-group">
      <span class="label-row">
        <label :for="`${sectionId}-reserve-floor`">{{ t('fleet.battery.reserve') }}</label>
        <InfoPopover term="reserveFloor" />
      </span>
      <DecimalInput
        :id="`${sectionId}-reserve-floor`"
        :model-value="modelValue.reserveFloorKwh"
        :min="0"
        required
        :placeholder="t('fleet.battery.reservePh')"
        @update:model-value="(v) => patch({ reserveFloorKwh: v ?? Number.NaN })"
      />
      <span class="field-hint">
        {{ t('fleet.battery.reserveHint') }}
      </span>
      <span v-if="reserveFloorError" class="field-error" role="alert">{{ reserveFloorError }}</span>
    </div>

    <div class="field-group">
      <label :for="`${sectionId}-nominal-voltage`">{{ t('fleet.battery.voltage') }} <span class="optional">{{ t('fleet.battery.optional') }}</span></label>
      <DecimalInput
        :id="`${sectionId}-nominal-voltage`"
        :model-value="modelValue.nominalVoltage ?? null"
        :allow-null="true"
        :min="0"
        :placeholder="t('fleet.battery.voltagePh')"
        @update:model-value="(v) => patch({ nominalVoltage: v ?? undefined })"
      />
      <span class="field-hint">{{ t('fleet.battery.voltageHint') }}</span>
    </div>

    <div class="field-group">
      <label :for="`${sectionId}-chemistry`">{{ t('fleet.battery.chemistry') }} <span class="optional">{{ t('fleet.battery.optional') }}</span></label>
      <input
        :id="`${sectionId}-chemistry`"
        :value="modelValue.chemistry ?? ''"
        type="text"
        :placeholder="t('fleet.battery.chemistryPh')"
        autocomplete="off"
        @input="onChemistryInput(($event.target as HTMLInputElement).value)"
      />
      <span class="field-hint">{{ t('fleet.battery.chemistryHint') }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from '@/shared/i18n/translate'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import { computed } from 'vue'
import type { AircraftProfileBatteryPack } from '@/core/adapters/aircraft.schema'
import DecimalInput from '@/shared/components/DecimalInput.vue'

const { t } = useI18n()

const props = defineProps<{
  modelValue: AircraftProfileBatteryPack
  sectionId: string
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: AircraftProfileBatteryPack): void
}>()

function patch(changes: Partial<AircraftProfileBatteryPack>): void {
  emit('update:modelValue', { ...props.modelValue, ...changes })
}

function onChemistryInput(value: string): void {
  const trimmed = value.trim()
  // `chemistry` is `z.string().min(1).optional()` — an empty string would fail
  // schema parsing, so collapse to undefined instead.
  patch({ chemistry: trimmed === '' ? undefined : value })
}

const usableEnergyError = computed<string>(() => {
  if (!Number.isFinite(props.modelValue.usableEnergyKwh)) return ''
  if (props.modelValue.usableEnergyKwh <= 0) {
    return t('fleet.battery.errUsable')
  }
  return ''
})

const reserveFloorError = computed<string>(() => {
  if (!Number.isFinite(props.modelValue.reserveFloorKwh)) return ''
  if (props.modelValue.reserveFloorKwh < 0) {
    return t('fleet.battery.errNegative')
  }
  if (
    props.modelValue.usableEnergyKwh > 0 &&
    props.modelValue.reserveFloorKwh >= props.modelValue.usableEnergyKwh
  ) {
    return t('fleet.battery.errBelow')
  }
  return ''
})
</script>

<style scoped>
.label-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  column-gap: 0.25rem;
}

.battery-pack-section {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.section-intro {
  margin: 0;
  font-size: 0.875rem;
  color: var(--color-text-secondary, #6b7280);
}

.field-group {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.field-group label {
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--color-text, #111827);
}

.field-group input[type='text'] {
  padding: 0.5rem;
  border: 1px solid var(--color-border, #d1d5db);
  border-radius: 4px;
  font-size: 1rem;
  background: var(--color-surface, #ffffff);
  color: var(--color-text, #111827);
}

.field-hint {
  font-size: 0.75rem;
  color: var(--color-text-secondary, #6b7280);
}

.field-error {
  font-size: 0.8125rem;
  color: var(--color-critical, #dc2626);
}

.optional {
  font-weight: 400;
  font-size: 0.75rem;
  color: var(--color-text-secondary, #6b7280);
}

.field-group :deep(input),
.field-group :deep(select) {
  box-sizing: border-box;
  min-height: 44px;
  max-width: 100%;
  font-size: 1rem;
}

</style>
