<template>
  <div class="wind-limits-section">
    <p class="section-intro">
      {{ t('tbl.wind.intro1') }} <strong>{{ t('tbl.wind.demonstrated') }}</strong> {{ t('tbl.wind.intro2') }}
      <strong>{{ t('tbl.wind.limit') }}</strong> {{ t('tbl.wind.intro3') }}
    </p>

    <div v-if="modelValue.length === 0" class="empty-state">
      {{ t('tbl.wind.empty') }}
    </div>

    <div v-for="(wl, idx) in modelValue" :key="idx" class="wind-limit-row">
      <div class="field-group">
        <label :for="`${sectionId}-component-${idx}`">{{ t('tbl.wind.component') }}</label>
        <select
          :id="`${sectionId}-component-${idx}`"
          :value="wl.component"
          @change="patchRow(idx, { component: ($event.target as HTMLSelectElement).value as Component })"
        >
          <option v-for="opt in COMPONENT_OPTIONS" :key="opt.value" :value="opt.value">
            {{ t(opt.label) }}
          </option>
        </select>
      </div>

      <div class="field-group">
        <label :for="`${sectionId}-value-${idx}`">{{ t('tbl.wind.value') }}</label>
        <DecimalInput
          :id="`${sectionId}-value-${idx}`"
          :model-value="wl.value"
          :min="0"
          required
          :placeholder="t('tbl.wind.valuePlaceholder')"
          @update:model-value="(v) => patchRow(idx, { value: v ?? Number.NaN })"
        />
      </div>

      <div class="field-group">
        <label :for="`${sectionId}-unit-${idx}`">{{ t('tbl.wind.unit') }}</label>
        <select
          :id="`${sectionId}-unit-${idx}`"
          :value="windLimitUnit(wl)"
          @change="changeUnit(idx, ($event.target as HTMLSelectElement).value as WindSpeedUnit)"
        >
          <option v-for="u in WIND_SPEED_UNITS" :key="u" :value="u">{{ u }}</option>
        </select>
      </div>

      <div class="field-group">
        <span class="label-row">
          <label :for="`${sectionId}-classification-${idx}`">{{ t('tbl.wind.classification') }}</label>
          <InfoPopover term="windClassification" :context="t('tbl.wind.context', { n: idx + 1 })" />
        </span>
        <select
          :id="`${sectionId}-classification-${idx}`"
          :value="wl.classification"
          @change="patchRow(idx, { classification: ($event.target as HTMLSelectElement).value as Classification })"
        >
          <option value="Demonstrated">{{ t('tbl.wind.optDemonstrated') }}</option>
          <option value="Limit">{{ t('tbl.wind.optLimit') }}</option>
        </select>
      </div>

      <button
        type="button"
        class="btn-remove-row"
        :title="t('tbl.wind.removeTitle')"
        @click="removeRow(idx)"
      >
        ✕
      </button>
    </div>

    <span v-if="hasDuplicatePair" class="field-error" role="alert">
      {{ t('tbl.wind.duplicate') }}
    </span>

    <button type="button" class="btn-add-row" @click="addRow">{{ t('tbl.wind.add') }}</button>
  </div>
</template>

<script setup lang="ts">
import InfoPopover from '@/shared/components/InfoPopover.vue'
import { computed } from 'vue'
import type { AircraftProfileWindLimit } from '@/core/adapters/aircraft.schema'
import { WIND_SPEED_UNITS, type WindSpeedUnit } from '@/core/logic/wind-components'
import { convertWindLimitValue, windLimitUnit } from '@/core/logic/wind-limits'
import DecimalInput from '@/shared/components/DecimalInput.vue'
import { useI18n } from '@/shared/i18n/translate'
import type { MessageKey } from '@/shared/i18n/catalogue'


type Component = AircraftProfileWindLimit['component']
type Classification = AircraftProfileWindLimit['classification']

const COMPONENT_OPTIONS: readonly { value: Component; label: MessageKey }[] = [
  { value: 'MaxCrosswind', label: 'tbl.wind.component.MaxCrosswind' },
  { value: 'MaxTailwind', label: 'tbl.wind.component.MaxTailwind' },
  { value: 'MaxTotalWind', label: 'tbl.wind.component.MaxTotalWind' },
  { value: 'MaxGust', label: 'tbl.wind.component.MaxGust' },
] as const

const { t } = useI18n()

const props = defineProps<{
  modelValue: AircraftProfileWindLimit[]
  sectionId: string
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: AircraftProfileWindLimit[]): void
}>()

const hasDuplicatePair = computed<boolean>(() => {
  const seen = new Set<string>()
  for (const wl of props.modelValue) {
    const key = `${wl.component}:${wl.classification}`
    if (seen.has(key)) return true
    seen.add(key)
  }
  return false
})

function patchRow(idx: number, changes: Partial<AircraftProfileWindLimit>): void {
  const next = props.modelValue.map((row, i) => (i === idx ? { ...row, ...changes } : row))
  emit('update:modelValue', next)
}

function changeUnit(idx: number, unit: WindSpeedUnit): void {
  const row = props.modelValue[idx]!
  patchRow(idx, { unit, value: convertWindLimitValue(row.value, windLimitUnit(row), unit) })
}

function addRow(): void {
  // Crosswind is the value almost every GA POH publishes, so seed it as the
  // default component to minimise pilot input for the common case.
  const next: AircraftProfileWindLimit = {
    component: 'MaxCrosswind',
    value: Number.NaN,
    unit: 'kt',
    classification: 'Demonstrated',
  }
  emit('update:modelValue', [...props.modelValue, next])
}

function removeRow(idx: number): void {
  emit(
    'update:modelValue',
    props.modelValue.filter((_, i) => i !== idx),
  )
}
</script>

<style scoped>
.label-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  column-gap: 0.25rem;
}

.wind-limits-section {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.section-intro {
  margin: 0;
  font-size: 0.875rem;
  color: var(--color-text-secondary, #6b7280);
}

.empty-state {
  padding: 0.75rem;
  border: 1px dashed var(--color-border, #d1d5db);
  border-radius: 4px;
  font-size: 0.875rem;
  color: var(--color-text-secondary, #6b7280);
}

.wind-limit-row {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 0.8fr) minmax(0, 1.8fr) auto;
  gap: 0.5rem;
  align-items: end;
  padding: 0.75rem;
  border: 1px solid var(--color-border, #e5e7eb);
  border-radius: 6px;
  background: var(--color-surface-alt, #f9fafb);
}

.wind-limit-row > * {
  min-width: 0;
}

@media (max-width: 640px) {
  .wind-limit-row {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }

  /* Value and unit share a line; the long option texts get the full width. */
  .wind-limit-row > :nth-child(1),
  .wind-limit-row > :nth-child(4),
  .wind-limit-row > :nth-child(5) {
    grid-column: 1 / -1;
  }
}

.field-group {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.field-group label {
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--color-text, #111827);
}

.field-group select {
  padding: 0.375rem 0.5rem;
  border: 1px solid var(--color-border, #d1d5db);
  border-radius: 4px;
  background: var(--color-surface, #ffffff);
  color: var(--color-text, #111827);
  font-size: 0.875rem;
}

.field-error {
  font-size: 0.8125rem;
  color: var(--color-critical, #dc2626);
}

.btn-remove-row {
  padding: 0.375rem 0.5rem;
  border: 1px solid var(--color-border, #d1d5db);
  border-radius: 4px;
  background: var(--color-surface, #ffffff);
  color: var(--color-critical, #dc2626);
  cursor: pointer;
}

.btn-add-row {
  align-self: flex-start;
  padding: 0.5rem 0.75rem;
  border: 1px dashed var(--color-border, #d1d5db);
  border-radius: 4px;
  background: transparent;
  color: var(--color-text, #111827);
  cursor: pointer;
}

.field-group :deep(input),
.field-group :deep(select) {
  box-sizing: border-box;
  min-height: 44px;
  max-width: 100%;
  font-size: 1rem;
}

.btn-remove-row,
.btn-add-row {
  box-sizing: border-box;
  min-height: 44px;
  min-width: 44px;
}
</style>
