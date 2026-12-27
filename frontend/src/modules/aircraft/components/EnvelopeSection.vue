<template>
  <div class="envelope-section">
    <p v-if="modelValue.length === 0" class="field-error" role="alert">
      {{ t('wiz.env.required') }}
    </p>

    <div
      v-for="(cat, catIdx) in modelValue"
      :key="catIdx"
      class="category-card"
    >
      <div class="category-header">
        <h4 class="category-title">{{ t('wiz.env.categoryN', { n: catIdx + 1 }) }}</h4>
        <button
          type="button"
          class="btn-remove-cat"
          :disabled="modelValue.length <= 1"
          :title="modelValue.length <= 1 ? t('wiz.env.removeCategoryDisabled') : t('wiz.env.removeCategory')"
          @click="removeCategory(catIdx)"
        >
          {{ t('wiz.env.removeCategory') }}
        </button>
      </div>

      <!-- Category select -->
      <div class="field-group">
        <label :for="`${sectionId}-cat-${catIdx}`">{{ t('wiz.env.category') }}</label>
        <select
          :id="`${sectionId}-cat-${catIdx}`"
          :value="cat.category"
          @change="patchCategory(catIdx, { category: ($event.target as HTMLSelectElement).value as 'Normal' | 'Utility' | 'Aerobatic' })"
        >
          <option value="Normal">{{ t('wiz.category.Normal') }}</option>
          <option value="Utility">{{ t('wiz.category.Utility') }}</option>
          <option value="Aerobatic">{{ t('wiz.category.Aerobatic') }}</option>
        </select>
      </div>

      <!-- MTOM -->
      <div class="field-group">
        <span class="label-row">
          <label :for="`${sectionId}-mtom-${catIdx}`">
            {{ t('wiz.env.mtom') }}{{ unitSuffix(units?.mass) }} <span class="required-tag">*</span>
          </label>
          <InfoPopover term="maxTakeoffMass" :context="t('wiz.env.categoryN', { n: catIdx + 1 })" />
        </span>
        <DecimalInput
          :id="`${sectionId}-mtom-${catIdx}`"
          :model-value="cat.mtom"
          :min="0.001"
          required
          thousands-ambiguous
          :ambiguity-label="t('wiz.env.ambMtom')"
          :placeholder="t('wiz.env.mtomPlaceholder')"
          @update:model-value="(v) => patchCategory(catIdx, { mtom: v ?? Number.NaN })"
        />
        <span v-if="cat.mtom <= 0" class="field-error" role="alert">
          {{ t('wiz.env.mtomError') }}
        </span>
      </div>

      <!-- MZFM -->
      <div class="field-group">
        <label :for="`${sectionId}-mzfm-${catIdx}`">
          {{ t('wiz.env.mzfm') }}{{ unitSuffix(units?.mass) }} <span class="optional-tag">{{ t('wiz.env.optional') }}</span>
        </label>
        <DecimalInput
          :id="`${sectionId}-mzfm-${catIdx}`"
          :model-value="cat.maxZeroFuelMass"
          :allow-null="true"
          :min="0.001"
          thousands-ambiguous
          :ambiguity-label="t('wiz.env.ambMzfm')"
          :placeholder="t('wiz.env.optionalPlaceholder')"
          @update:model-value="(v) => patchCategory(catIdx, { maxZeroFuelMass: v })"
        />
      </div>

      <!-- MLM -->
      <div class="field-group">
        <label :for="`${sectionId}-mlm-${catIdx}`">
          {{ t('wiz.env.mlm') }}{{ unitSuffix(units?.mass) }} <span class="optional-tag">{{ t('wiz.env.optional') }}</span>
        </label>
        <DecimalInput
          :id="`${sectionId}-mlm-${catIdx}`"
          :model-value="cat.maxLandingMass ?? null"
          :allow-null="true"
          :min="0.001"
          thousands-ambiguous
          :ambiguity-label="t('wiz.env.ambMlm')"
          :placeholder="t('wiz.env.optionalPlaceholder')"
          @update:model-value="(v) => patchCategory(catIdx, { maxLandingMass: v })"
        />
      </div>

      <!-- Maximum ramp mass -->
      <div class="field-group">
        <label :for="`${sectionId}-ramp-${catIdx}`">
          {{ t('wiz.env.ramp') }}{{ unitSuffix(units?.mass) }} <span class="optional-tag">{{ t('wiz.env.optional') }}</span>
        </label>
        <DecimalInput
          :id="`${sectionId}-ramp-${catIdx}`"
          :model-value="cat.maxRampMass ?? null"
          :allow-null="true"
          :min="0.001"
          thousands-ambiguous
          :ambiguity-label="t('wiz.env.ambRamp')"
          :placeholder="t('wiz.env.optionalPlaceholder')"
          @update:model-value="(v) => patchCategory(catIdx, { maxRampMass: v })"
        />
      </div>
      <div v-if="cat.maxRampMass != null" class="field-group">
        <label :for="`${sectionId}-ramp-source-${catIdx}`">
          {{ t('wiz.env.rampSource') }} <span class="required-tag">*</span>
        </label>
        <input
          :id="`${sectionId}-ramp-source-${catIdx}`"
          type="text"
          maxlength="200"
          required
          :value="cat.maxRampMassSource ?? ''"
          :placeholder="t('wiz.env.rampSourcePlaceholder')"
          @input="patchCategory(catIdx, { maxRampMassSource: ($event.target as HTMLInputElement).value })"
        />
        <span v-if="!cat.maxRampMassSource?.trim()" class="field-error" role="alert">{{ t('wiz.env.rampSourceError') }}</span>
      </div>

      <!-- Graph type -->
      <div class="field-group">
        <span class="label-row">
          <span class="field-label">{{ t('wiz.env.graphType') }}</span>
          <InfoPopover term="envelopeBasis" :context="t('wiz.env.categoryN', { n: catIdx + 1 })" />
        </span>
        <div class="radio-group">
          <label class="radio-label">
            <input
              type="radio"
              :name="`${sectionId}-graphtype-${catIdx}`"
              value="arm"
              :checked="cat.graphType === 'arm'"
              @change="patchCategory(catIdx, { graphType: 'arm' })"
            />
            <span>{{ t('wiz.env.armCg') }}</span>
          </label>
          <label class="radio-label">
            <input
              type="radio"
              :name="`${sectionId}-graphtype-${catIdx}`"
              value="moment"
              :checked="cat.graphType === 'moment'"
              @change="patchCategory(catIdx, { graphType: 'moment' })"
            />
            <span>{{ t('wiz.env.moment') }}</span>
          </label>
        </div>
      </div>

      <!-- Envelope points table -->
      <div class="envelope-table-wrap">
        <table class="envelope-table">
          <thead>
            <tr>
              <th>{{ cat.graphType === 'arm' ? t('wiz.env.arm') : t('wiz.env.moment') }}{{ unitSuffix(armOrMomentUnit(cat)) }}</th>
              <th>{{ t('wiz.env.mass') }}{{ unitSuffix(units?.mass) }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(pt, ptIdx) in cat.envelope"
              :key="ptIdx"
            >
              <td>
                <DecimalInput
                  :id="`${sectionId}-env-arm-${catIdx}-${ptIdx}`"
                  :model-value="pt.armOrMoment"
                  :aria-label="armOrMomentLabel(cat, ptIdx)"
                  required
                  :thousands-ambiguous="cat.graphType !== 'arm'"
                  :ambiguity-label="t('wiz.env.ambMoment')"
                  placeholder="0.000"
                  @update:model-value="(v) => patchEnvelopePoint(catIdx, ptIdx, { armOrMoment: v ?? Number.NaN })"
                />
              </td>
              <td>
                <DecimalInput
                  :id="`${sectionId}-env-mass-${catIdx}-${ptIdx}`"
                  :model-value="pt.mass"
                  :aria-label="t('wiz.env.massForPoint', { n: ptIdx + 1, unit: unitSuffix(units?.mass) })"
                  required
                  thousands-ambiguous
                  :ambiguity-label="t('wiz.env.ambMass')"
                  placeholder="0"
                  @update:model-value="(v) => patchEnvelopePoint(catIdx, ptIdx, { mass: v ?? Number.NaN })"
                />
              </td>
              <td>
                <button
                  type="button"
                  class="btn-remove-row"
                  :disabled="cat.envelope.length <= 4"
                  :title="cat.envelope.length <= 4 ? t('wiz.env.minPoints') : t('wiz.env.removePoint')"
                  @click="removeEnvelopePoint(catIdx, ptIdx)"
                >
                  ✕
                </button>
              </td>
            </tr>
          </tbody>
        </table>

        <button
          type="button"
          class="btn-add-row"
          :disabled="cat.envelope.length >= 20"
          @click="addEnvelopePoint(catIdx)"
        >
          {{ t('wiz.env.addPoint') }}
        </button>

        <p v-if="cat.envelope.length < 4" class="field-error" role="alert">
          {{ t('wiz.env.pointsError', { count: cat.envelope.length }) }}
        </p>
        <p v-if="cat.envelope.length >= 20" class="field-hint">
          {{ t('wiz.env.maxPoints') }}
        </p>

        <p class="field-hint envelope-hint">
          {{ t('wiz.env.polygonHint') }}
        </p>
      </div>
    </div>

    <button type="button" class="btn-add-category" @click="addCategory">
      {{ t('wiz.env.addCategory') }}
    </button>
  </div>
</template>

<script setup lang="ts">
import InfoPopover from '@/shared/components/InfoPopover.vue'
import type { AircraftProfileCertificationCategory } from '@/core/adapters/aircraft.schema'
import DecimalInput from '@/shared/components/DecimalInput.vue'
import { computed } from 'vue'
import { useI18n } from '@/shared/i18n/translate'
import { sourceUnitLabels } from '../services/source-unit-labels'

const props = defineProps<{
  modelValue: AircraftProfileCertificationCategory[]
  sectionId: string
  /** Profile source unit (e.g. 'lb-in'); display only. */
  sourceUnit?: string
}>()

const { t } = useI18n()

const units = computed(() => sourceUnitLabels(props.sourceUnit))

/** "(lb·in)" or "(unit missing)". */
function unitSuffix(unit: string | undefined): string {
  return ` (${unit ?? t('wiz.unitMissing')})`
}

function armOrMomentUnit(cat: AircraftProfileCertificationCategory): string | undefined {
  return cat.graphType === 'arm' ? units.value?.arm : units.value?.moment
}

function armOrMomentLabel(cat: AircraftProfileCertificationCategory, ptIdx: number): string {
  const params = { n: ptIdx + 1, unit: unitSuffix(armOrMomentUnit(cat)) }
  return cat.graphType === 'arm' ? t('wiz.env.armForPoint', params) : t('wiz.env.momentForPoint', params)
}

const emit = defineEmits<{
  (e: 'update:modelValue', value: AircraftProfileCertificationCategory[]): void
}>()

function patchCategory(
  idx: number,
  changes: Partial<AircraftProfileCertificationCategory>,
): void {
  const next = props.modelValue.map((cat, i) => (i === idx ? { ...cat, ...changes } : cat))
  emit('update:modelValue', next)
}

function patchEnvelopePoint(
  catIdx: number,
  ptIdx: number,
  changes: Partial<{ armOrMoment: number; mass: number }>,
): void {
  const cat = props.modelValue[catIdx]
  if (!cat) return
  const nextEnvelope = cat.envelope.map((pt, i) => (i === ptIdx ? { ...pt, ...changes } : pt))
  patchCategory(catIdx, { envelope: nextEnvelope })
}

function addEnvelopePoint(catIdx: number): void {
  const cat = props.modelValue[catIdx]
  if (!cat || cat.envelope.length >= 20) return
  patchCategory(catIdx, { envelope: [...cat.envelope, { armOrMoment: Number.NaN, mass: Number.NaN }] })
}

function removeEnvelopePoint(catIdx: number, ptIdx: number): void {
  const cat = props.modelValue[catIdx]
  if (!cat || cat.envelope.length <= 4) return
  patchCategory(catIdx, { envelope: cat.envelope.filter((_, i) => i !== ptIdx) })
}

function addCategory(): void {
  const newCat: AircraftProfileCertificationCategory = {
    category: 'Normal',
    mtom: Number.NaN,
    maxZeroFuelMass: null,
    graphType: 'arm',
    envelope: Array.from({ length: 4 }, () => ({ armOrMoment: Number.NaN, mass: Number.NaN })),
  }
  emit('update:modelValue', [...props.modelValue, newCat])
}

function removeCategory(idx: number): void {
  if (props.modelValue.length <= 1) return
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

.envelope-section {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.category-card {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 1rem;
  border: 1px solid var(--color-border, #e5e7eb);
  border-radius: 6px;
  background: var(--color-surface-alt, #f9fafb);
}

.category-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.category-title {
  margin: 0;
  font-size: 0.9375rem;
  font-weight: 600;
  color: var(--color-text, #111827);
}

.field-group {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.field-group label,
.field-label {
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--color-text, #111827);
}

.field-group :deep(input),
.field-group select {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  min-height: 44px;
  padding: 0.375rem 0.5rem;
  border: 1px solid var(--color-border, #d1d5db);
  border-radius: 4px;
  background: var(--color-surface, #ffffff);
  color: var(--color-text, #111827);
  font-size: 0.9375rem;
}

.required-tag {
  color: var(--color-critical, #dc2626);
}

.optional-tag {
  font-weight: 400;
  color: var(--color-text-secondary, #6b7280);
  font-size: 0.8125rem;
}

.radio-group {
  display: flex;
  gap: 1rem;
  flex-wrap: wrap;
}

.radio-label {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.875rem;
  color: var(--color-text, #111827);
  cursor: pointer;
  min-height: 44px;
}

.radio-label input {
  width: 1.5rem;
  height: 1.5rem;
  min-height: 0;
}

.envelope-table-wrap {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.envelope-table {
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
  font-size: 0.875rem;
}

.envelope-table th:last-child,
.envelope-table td:last-child {
  width: 44px;
  padding-inline: 0.25rem;
}

.envelope-table th:not(:last-child),
.envelope-table td:not(:last-child) {
  padding-inline: 0.25rem;
}

.envelope-table th,
.envelope-table td {
  padding: 0.375rem 0.5rem;
  text-align: left;
  border-bottom: 1px solid var(--color-border, #e5e7eb);
}

.envelope-table th {
  font-weight: 600;
  color: var(--color-text, #111827);
  background: var(--color-surface, #ffffff);
}

.envelope-table td :deep(input) {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  min-height: 44px;
  padding: 0.25rem 0.375rem;
  border: 1px solid var(--color-border, #d1d5db);
  border-radius: 3px;
  background: var(--color-surface, #ffffff);
  color: var(--color-text, #111827);
  font-size: 0.875rem;
}

.btn-remove-row {
  padding: 0.25rem 0.5rem;
  border: 1px solid var(--color-border, #d1d5db);
  border-radius: 3px;
  background: var(--color-surface, #ffffff);
  color: var(--color-critical, #dc2626);
  cursor: pointer;
  font-size: 0.75rem;
  min-width: 44px;
  min-height: 44px;
}

.btn-remove-row:disabled {
  color: var(--color-text-secondary, #9ca3af);
  cursor: not-allowed;
}

.btn-add-row {
  align-self: flex-start;
  padding: 0.375rem 0.75rem;
  border: 1px dashed var(--color-border, #d1d5db);
  border-radius: 4px;
  background: transparent;
  color: var(--color-text, #111827);
  cursor: pointer;
  font-size: 0.875rem;
  min-height: 44px;
}

.btn-add-row:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-add-category {
  align-self: flex-start;
  padding: 0.5rem 0.875rem;
  border: 1px dashed var(--color-primary, #3b82f6);
  border-radius: 4px;
  background: transparent;
  color: var(--color-primary, #3b82f6);
  cursor: pointer;
  font-size: 0.875rem;
  font-weight: 500;
  min-height: 44px;
}

.btn-remove-cat {
  padding: 0.25rem 0.625rem;
  border: 1px solid var(--color-border, #d1d5db);
  border-radius: 4px;
  background: var(--color-surface, #ffffff);
  color: var(--color-critical, #dc2626);
  cursor: pointer;
  font-size: 0.8125rem;
  min-height: 44px;
}

.btn-remove-cat:disabled {
  color: var(--color-text-secondary, #9ca3af);
  cursor: not-allowed;
}

.field-error {
  margin: 0;
  font-size: 0.8125rem;
  color: var(--color-critical, #dc2626);
}

.field-hint {
  margin: 0;
  font-size: 0.75rem;
  color: var(--color-text-secondary, #6b7280);
}

.envelope-hint {
  padding-top: 0.25rem;
  border-top: 1px dashed var(--color-border, #e5e7eb);
}
</style>
