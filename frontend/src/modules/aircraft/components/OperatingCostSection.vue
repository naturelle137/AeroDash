<template>
  <div class="operating-cost-section">
    <div class="field-group">
      <span class="label-row">
        <label :for="`${sectionId}-cost`">{{ t('fleet.cost.label') }}</label>
        <InfoPopover term="operatingCost" />
      </span>
      <input
        :id="`${sectionId}-cost`"
        :value="costText"
        type="text"
        inputmode="decimal"
        autocomplete="off"
        :aria-invalid="error ? 'true' : undefined"
        :aria-describedby="`${sectionId}-cost-hint`"
        @input="emit('update:costText', ($event.target as HTMLInputElement).value)"
      />
      <span :id="`${sectionId}-cost-hint`" class="field-hint">
        {{ t('fleet.cost.hint') }}
      </span>
      <span v-if="error" class="field-error" role="alert">{{ error }}</span>
    </div>
    <div class="checkbox-row">
      <label class="checkbox-label">
        <input
          type="checkbox"
          :checked="fuelCostIncluded"
          @change="emit('update:fuelCostIncluded', ($event.target as HTMLInputElement).checked)"
        />
        <span>{{ t('fleet.cost.fuel') }}</span>
      </label>
      <InfoPopover term="operatingCostFuel" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from '@/shared/i18n/translate'
import InfoPopover from '@/shared/components/InfoPopover.vue'

const { t } = useI18n()

defineProps<{
  sectionId: string
  costText: string
  fuelCostIncluded: boolean
  error: string
}>()

const emit = defineEmits<{
  (e: 'update:costText', value: string): void
  (e: 'update:fuelCostIncluded', value: boolean): void
}>()
</script>

<style scoped>
.operating-cost-section {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.field-group {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}
.label-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  column-gap: 0.25rem;
}
.field-group label {
  font-size: 0.875rem;
  font-weight: 500;
}
.field-group input[type='text'] {
  padding: 0.5rem;
  border: 1px solid var(--color-border, #d1d5db);
  border-radius: 4px;
  font-size: 1rem;
  min-height: 44px;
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
.checkbox-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 44px;
  font-size: 0.9375rem;
}
.checkbox-label {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 44px;
}
.checkbox-row input {
  flex: none;
  width: 44px;
  min-height: 44px;
  margin: 0;
}
</style>
