<template>
  <div class="weighing-reports-section">
    <p class="section-intro">
      {{ t('fleet.weigh.intro') }}
    </p>

    <div
      v-for="(report, idx) in modelValue"
      :key="idx"
      class="weighing-report-row"
      :class="{ 'weighing-report-row--invalid': rowErrors[idx] }"
    >
      <div class="field-group">
        <span class="label-row">
          <label :for="`${sectionId}-bem-${idx}`">{{ t('fleet.weigh.bem') }}{{ unitSuffix(units?.mass) }}</label>
          <InfoPopover term="basicEmptyMass" :context="t('fleet.weigh.report', { n: idx + 1 })" />
        </span>
        <DecimalInput
          :id="`${sectionId}-bem-${idx}`"
          :model-value="report.bem"
          :min="0.001"
          required
          thousands-ambiguous
          :ambiguity-label="t('fleet.weigh.bem')"
          :placeholder="t('fleet.weigh.bemPh')"
          @update:model-value="(v) => updateBem(idx, v)"
          @reject="invalidateBem(idx)"
        />
      </div>
      <div class="field-group">
        <label :for="`${sectionId}-mode-${idx}`">{{ t('fleet.weigh.cgMethod') }}</label>
        <select :id="`${sectionId}-mode-${idx}`" :value="entries[idx]?.mode ?? 'cg'" @change="setMode(idx, ($event.target as HTMLSelectElement).value)">
          <option value="cg">{{ t('fleet.weigh.directCg') }}</option>
          <option value="moment">{{ t('fleet.weigh.emptyMoment') }}</option>
        </select>
      </div>
      <div v-if="entries[idx]?.mode === 'moment'" class="field-group">
        <label :for="`${sectionId}-moment-unit-${idx}`">{{ t('fleet.weigh.momentUnit') }}</label>
        <select :id="`${sectionId}-moment-unit-${idx}`" :value="entries[idx]?.unit" @change="setMomentUnit(idx, ($event.target as HTMLSelectElement).value as MomentUnit)">
          <option v-for="unit in MOMENT_UNITS" :key="unit" :value="unit">{{ unit }}</option>
        </select>
        <label :for="`${sectionId}-moment-${idx}`">{{ t('fleet.weigh.emptyMoment') }}</label>
        <DecimalInput :key="entries[idx]?.key" :id="`${sectionId}-moment-${idx}`" :model-value="entries[idx]?.moment ?? null" required thousands-ambiguous :ambiguity-label="t('fleet.weigh.emptyMoment')" @update:model-value="(v) => updateMoment(idx, v)" @reject="invalidateMoment(idx)" />
      </div>
      <div class="field-group">
        <span class="label-row">
          <label :for="`${sectionId}-cg-${idx}`">{{ t('fleet.weigh.emptyCg') }}{{ unitSuffix(units?.arm) }}</label>
          <InfoPopover term="emptyCg" :context="t('fleet.weigh.report', { n: idx + 1 })" />
        </span>
        <DecimalInput
          v-if="entries[idx]?.mode !== 'moment'"
          :id="`${sectionId}-cg-${idx}`"
          :model-value="report.emptyCg"
          required
          :placeholder="t('fleet.weigh.cgPh')"
          @update:model-value="(v) => patchRow(idx, { emptyCg: v ?? Number.NaN })"
        />
        <output v-else :id="`${sectionId}-cg-${idx}`" :aria-invalid="!Number.isFinite(report.emptyCg)">{{ Number.isFinite(report.emptyCg) && units ? formatArmInUnit(report.emptyCg, units.arm) : t('fleet.weigh.needMoment') }}{{ unitSuffix(units?.arm) }}</output>
      </div>
      <div class="field-group">
        <label :for="`${sectionId}-wdate-${idx}`">{{ t('fleet.weigh.date') }}</label>
        <input
          :id="`${sectionId}-wdate-${idx}`"
          :value="report.weighingDate"
          type="date"
          @input="patchRow(idx, { weighingDate: ($event.target as HTMLInputElement).value })"
        />
      </div>
      <div class="field-group">
        <label :for="`${sectionId}-vfrom-${idx}`">{{ t('fleet.weigh.validFrom') }}</label>
        <input
          :id="`${sectionId}-vfrom-${idx}`"
          :value="report.validFrom"
          type="date"
          :aria-describedby="notYetValid[idx] ? `${sectionId}-future-${idx}` : undefined"
          @input="patchRow(idx, { validFrom: ($event.target as HTMLInputElement).value })"
        />
        <span
          v-if="notYetValid[idx]"
          :id="`${sectionId}-future-${idx}`"
          class="not-yet-valid"
          role="status"
        >
          ⚠ {{ t('fleet.weigh.notYetValid', { date: report.validFrom }) }}
        </span>
      </div>
      <button
        type="button"
        class="btn-remove-row"
        :disabled="modelValue.length <= 1"
        :title="modelValue.length <= 1 ? t('fleet.weigh.atLeastOneTitle') : t('fleet.weigh.remove')"
        @click="removeRow(idx)"
      >
        ✕
      </button>
    </div>

    <button type="button" class="btn-add-row" @click="addRow">{{ t('fleet.weigh.add') }}</button>

    <p v-if="modelValue.length === 0" class="field-error" role="alert">
      {{ t('fleet.weigh.atLeastOne') }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from '@/shared/i18n/translate'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import { computed, reactive, watch } from 'vue'
import { MOMENT_UNITS, type MomentUnit } from '@/core/domain/units'
import { armMToUnit, normalizeMassToKg, normalizeMomentToSI, parseSourceUnit } from '@/core/logic/unit-normalization'
import type { AircraftProfileWeighingReport } from '@/core/adapters/aircraft.schema'
import { isWeighingReportValidOn } from '@/core/logic/weighing-report-selection'
import { formatArmInUnit } from '@/core/logic/mb-display-units'
import DecimalInput from '@/shared/components/DecimalInput.vue'
import { useUtcClock } from '@/shared/composables/useUtcClock'
import { sourceUnitLabels, unitSuffix } from '../services/source-unit-labels'


const { t } = useI18n()
const props = defineProps<{
  modelValue: AircraftProfileWeighingReport[]
  sectionId: string
  sourceUnit?: string
  entryStates?: { mode: 'cg' | 'moment'; unit: MomentUnit; moment: number | null; key: number; bemInvalid: boolean }[]
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: AircraftProfileWeighingReport[]): void
}>()

const entries = props.entryStates ?? reactive<{ mode: 'cg' | 'moment'; unit: MomentUnit; moment: number | null; key: number; bemInvalid: boolean }[]>([])
function entry(idx: number) {
  return entries[idx] ?? (entries[idx] = { mode: 'cg', unit: 'kg·m', moment: null, key: 0, bemInvalid: false })
}
function updateBem(idx: number, value: number | null): void {
  const bem = value ?? Number.NaN
  entry(idx).bemInvalid = !Number.isFinite(bem) || bem <= 0
  patchRow(idx, { bem, ...(entry(idx).mode === 'moment' ? { emptyCg: derivedCg(idx, bem) } : {}) })
}
function derivedCg(idx: number, bem: number): number {
  const state = entry(idx)
  const units = props.sourceUnit ? parseSourceUnit(props.sourceUnit) : null
  if (state.bemInvalid || !units || !Number.isFinite(bem) || bem <= 0 || state.moment === null || !Number.isFinite(state.moment)) return Number.NaN
  const { massUnit, armUnit } = units
  const moment = state.unit === 'kg·m' ? normalizeMomentToSI(state.moment, 'kg', 'm') : normalizeMomentToSI(state.moment, 'lb', state.unit === 'in-lb' ? 'in' : 'ft')
  const result = armMToUnit(moment / normalizeMassToKg(bem, massUnit), armUnit)
  return Number.isFinite(result) ? result : Number.NaN
}
function updateMoment(idx: number, value: number | null): void {
  entry(idx).moment = value
  patchRow(idx, { emptyCg: derivedCg(idx, props.modelValue[idx]!.bem) })
}
function invalidateBem(idx: number): void {
  entry(idx).bemInvalid = true
  if (entry(idx).mode === 'moment') patchRow(idx, { emptyCg: Number.NaN })
}
function invalidateMoment(idx: number): void {
  if (entry(idx).mode === 'moment') updateMoment(idx, null)
}
function setMode(idx: number, mode: string): void {
  document.getElementById(`${props.sectionId}-moment-${idx}`)?.blur()
  const state = entry(idx)
  state.mode = mode === 'moment' ? 'moment' : 'cg'
  state.moment = null
  state.key++
  patchRow(idx, { emptyCg: Number.NaN })
}
function setMomentUnit(idx: number, unit: MomentUnit): void {
  document.getElementById(`${props.sectionId}-moment-${idx}`)?.blur()
  const state = entry(idx)
  state.unit = unit
  state.moment = null
  state.key++
  patchRow(idx, { emptyCg: Number.NaN })
}
watch(() => props.sourceUnit, () => {
  const rows = props.modelValue.map((row, idx) => {
    if (entry(idx).mode !== 'moment') return row
    entry(idx).moment = null
    entry(idx).key++
    return { ...row, emptyCg: Number.NaN }
  })
  emit('update:modelValue', rows)
})

const rowErrors = computed(() =>
  props.modelValue.map(
    (r) => !r.weighingDate || !r.validFrom || !Number.isFinite(r.bem) || r.bem <= 0 || !Number.isFinite(r.emptyCg),
  ),
)

const units = computed(() => sourceUnitLabels(props.sourceUnit))

const now = useUtcClock()
const notYetValid = computed(() => {
  const today = now.value.toISOString().slice(0, 10)
  return props.modelValue.map(
    (r) => !!r.validFrom && /^\d{4}-\d{2}-\d{2}$/.test(r.validFrom) && !isWeighingReportValidOn(r.validFrom, today),
  )
})

function patchRow(idx: number, changes: Partial<AircraftProfileWeighingReport>): void {
  const next = props.modelValue.map((row, i) => (i === idx ? { ...row, ...changes } : row))
  emit('update:modelValue', next)
}

function addRow(): void {
  const today = new Date().toISOString().slice(0, 10)
  const next = [...props.modelValue, { bem: Number.NaN, emptyCg: Number.NaN, weighingDate: today, validFrom: today }]
  emit('update:modelValue', next)
}

function removeRow(idx: number): void {
  if (props.modelValue.length <= 1) return
  entries.splice(idx, 1)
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

.not-yet-valid {
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--color-warning-text, #92400e);
}

.weighing-reports-section {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.section-intro {
  margin: 0;
  font-size: 0.875rem;
  color: var(--color-text-secondary, #6b7280);
}

.weighing-report-row {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr 1fr auto;
  gap: 0.5rem;
  align-items: end;
  padding: 0.5rem;
  border: 1px solid var(--color-border, #e5e7eb);
  border-radius: 4px;
  background: var(--color-surface-alt, #f9fafb);
}

.weighing-report-row > * {
  min-width: 0;
}

@media (max-width: 900px) {
  .weighing-report-row {
    grid-template-columns: 1fr 1fr;
  }
}

/* Two columns leave a date control about 100 px, which clips "dd.mm.yyyy". */
@media (max-width: 480px) {
  .weighing-report-row {
    grid-template-columns: 1fr;
  }

  .btn-remove-row {
    justify-self: start;
  }
}

.weighing-report-row--invalid {
  border-color: var(--color-critical, #dc2626);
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

.field-group input {
  padding: 0.375rem 0.5rem;
  border: 1px solid var(--color-border, #d1d5db);
  border-radius: 4px;
  background: var(--color-surface, #ffffff);
  color: var(--color-text, #111827);
}

.btn-remove-row {
  padding: 0.375rem 0.5rem;
  border: 1px solid var(--color-border, #d1d5db);
  border-radius: 4px;
  background: var(--color-surface, #ffffff);
  color: var(--color-critical, #dc2626);
  cursor: pointer;
}

.btn-remove-row:disabled {
  color: var(--color-text-secondary, #9ca3af);
  cursor: not-allowed;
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

.field-error {
  margin: 0;
  font-size: 0.8125rem;
  color: var(--color-critical, #dc2626);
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
