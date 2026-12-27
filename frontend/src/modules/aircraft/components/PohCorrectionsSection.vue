<template>
  <div class="poh-corrections">
    <p class="section-intro">
      {{ t('tbl.poh.intro') }}
    </p>

    <fieldset v-for="phase in POH_PHASES" :key="phase.key" class="phase" :data-testid="`poh-phase-${phase.key}`">
      <legend>{{ phaseLabel(phase.key) }}</legend>

      <div v-if="entered(modelValue?.[phase.key]).length === 0" class="empty-state">
        {{ t(EMPTY_KEYS[phase.key]) }}
      </div>

      <div
        v-for="key in entered(modelValue?.[phase.key])"
        :key="key"
        class="rule-row"
        :data-testid="`poh-rule-${phase.key}-${key}`"
      >
        <h4 class="rule-title">{{ ruleText(key) }}</h4>
        <div class="field-group">
          <label :for="id(phase.key, key, 'percent')">{{ t('tbl.poh.change') }}</label>
          <DecimalInput
            :id="id(phase.key, key, 'percent')"
            :model-value="rowOf(phase.key, key).percent"
            required
            :placeholder="t('tbl.poh.changePlaceholder')"
            @update:model-value="(v) => patch(phase.key, key, { percent: v ?? Number.NaN })"
          />
        </div>
        <div v-if="ruleUnit(key)" class="field-group">
          <label :for="id(phase.key, key, 'per')">{{ t('tbl.poh.per', { unit: t(ruleUnit(key) === 'kt' ? 'tbl.poh.perWind' : 'tbl.poh.perSlope') }) }}</label>
          <DecimalInput
            :id="id(phase.key, key, 'per')"
            :model-value="rowOf(phase.key, key).perUnits"
            :min="0"
            required
            :placeholder="t('tbl.poh.perPlaceholder')"
            @update:model-value="(v) => patch(phase.key, key, { perUnits: v ?? Number.NaN })"
          />
        </div>
        <div class="field-group">
          <label :for="id(phase.key, key, 'applies')">{{ t('tbl.poh.appliesTo') }}</label>
          <select
            :id="id(phase.key, key, 'applies')"
            :value="rowOf(phase.key, key).appliesTo"
            @change="patch(phase.key, key, { appliesTo: ($event.target as HTMLSelectElement).value as PohRuleRow['appliesTo'] })"
          >
            <option value="ground-roll">{{ t('tbl.poh.applies.groundRoll') }}</option>
            <option value="total">{{ t('tbl.poh.applies.total') }}</option>
            <option value="all">{{ t('tbl.poh.applies.all') }}</option>
          </select>
        </div>
        <div class="field-group reference">
          <label :for="id(phase.key, key, 'ref')">{{ t('tbl.poh.reference') }}</label>
          <input
            :id="id(phase.key, key, 'ref')"
            type="text"
            maxlength="200"
            autocomplete="off"
            :placeholder="t('tbl.poh.referencePlaceholder')"
            :value="rowOf(phase.key, key).reference"
            @input="patch(phase.key, key, { reference: ($event.target as HTMLInputElement).value })"
          />
        </div>
        <button type="button" class="btn-remove-row" :aria-label="t('tbl.poh.removeAria', { phase: lower(phaseLabel(phase.key)), rule: lower(ruleText(key)) })" @click="remove(phase.key, key)">✕</button>
      </div>

      <div v-if="addable(phase.key).length" class="add-row">
        <label :for="id(phase.key, 'add', 'select')">{{ t('tbl.poh.addLabel') }}</label>
        <select :id="id(phase.key, 'add', 'select')" v-model="pending[phase.key]">
          <option value="">{{ t('tbl.poh.choose') }}</option>
          <option v-for="key in addable(phase.key)" :key="key" :value="key">{{ ruleText(key) }}</option>
        </select>
        <button type="button" class="btn-add-row" :disabled="!pending[phase.key]" @click="add(phase.key)">
          {{ t('tbl.poh.add') }}
        </button>
      </div>
    </fieldset>

    <span v-if="!valid" class="field-error" role="alert">
      {{ t('tbl.poh.invalid') }}
    </span>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive } from 'vue'
import { PerformanceCorrectionsSchema, type AircraftProfilePerformanceCorrections } from '@/core/adapters/aircraft.schema'
import DecimalInput from '@/shared/components/DecimalInput.vue'
import { useI18n } from '@/shared/i18n/translate'
import type { MessageKey } from '@/shared/i18n/catalogue'
import {
  ALL_RULE_KEYS,
  POH_PHASES,
  entered,
  newRule,
  ruleOf,
  ruleUnit,
  withPhase,
  withRule,
  type PohPhaseKey,
  type PohRuleKey,
  type PohRuleRow,
} from '../services/poh-corrections-form'

const props = defineProps<{
  modelValue: AircraftProfilePerformanceCorrections | undefined
  sectionId: string
}>()
const emit = defineEmits<{
  (e: 'update:modelValue', value: AircraftProfilePerformanceCorrections | undefined): void
}>()

const { t, locale } = useI18n()
const EMPTY_KEYS: Record<PohPhaseKey, MessageKey> = { takeoff: 'tbl.poh.empty.takeoff', landing: 'tbl.poh.empty.landing' }
const PHASE_KEYS: Record<PohPhaseKey, MessageKey> = { takeoff: 'tbl.poh.phase.takeoff', landing: 'tbl.poh.phase.landing' }
const RULE_KEYS: Record<string, MessageKey> = {
  headwind: 'tbl.poh.rule.headwind',
  tailwind: 'tbl.poh.rule.tailwind',
  uphill: 'tbl.poh.rule.uphill',
  downhill: 'tbl.poh.rule.downhill',
  'surface:dry': 'tbl.poh.surface.dry',
  'surface:wet': 'tbl.poh.surface.wet',
  'surface:standing-water': 'tbl.poh.surface.standing-water',
  'surface:slush': 'tbl.poh.surface.slush',
  'surface:snow': 'tbl.poh.surface.snow',
  'surface:ice': 'tbl.poh.surface.ice',
  'surface:dry-short-grass': 'tbl.poh.surface.dry-short-grass',
  'surface:long-grass': 'tbl.poh.surface.long-grass',
  'surface:wet-grass': 'tbl.poh.surface.wet-grass',
  'surface:soft-ground': 'tbl.poh.surface.soft-ground',
  'surface:damaged-turf': 'tbl.poh.surface.damaged-turf',
  'surface:snow-ice': 'tbl.poh.surface.snow-ice',
  'surface:wet-unpaved': 'tbl.poh.surface.wet-unpaved',
  'surface:wet-soft-ground': 'tbl.poh.surface.wet-soft-ground',
}
const phaseLabel = (key: PohPhaseKey): string => t(PHASE_KEYS[key])
const ruleText = (key: PohRuleKey): string => t(RULE_KEYS[key]!)
// English reads "Remove take-off headwind correction"; German nouns keep their capitals.
const lower = (text: string): string => (locale.value === 'en' ? text.toLowerCase() : text)

const pending = reactive<Record<PohPhaseKey, PohRuleKey | ''>>({ takeoff: '', landing: '' })

const valid = computed(() => PerformanceCorrectionsSchema.safeParse(props.modelValue ?? {}).success)

const id = (phase: string, key: string, field: string) => `${props.sectionId}-${phase}-${key.replace(':', '-')}-${field}`
const rowOf = (phase: PohPhaseKey, key: PohRuleKey): PohRuleRow => ruleOf(props.modelValue?.[phase], key) ?? newRule()
const addable = (phase: PohPhaseKey) => ALL_RULE_KEYS.filter((key) => ruleOf(props.modelValue?.[phase], key) === undefined)

function set(phase: PohPhaseKey, key: PohRuleKey, rule: PohRuleRow | undefined): void {
  emit('update:modelValue', withPhase(props.modelValue, phase, withRule(props.modelValue?.[phase], key, rule)))
}
function patch(phase: PohPhaseKey, key: PohRuleKey, changes: Partial<PohRuleRow>): void {
  set(phase, key, { ...rowOf(phase, key), ...changes })
}
function add(phase: PohPhaseKey): void {
  const key = pending[phase]
  if (!key) return
  set(phase, key, newRule())
  pending[phase] = ''
}
function remove(phase: PohPhaseKey, key: PohRuleKey): void {
  set(phase, key, undefined)
}
</script>

<style scoped>
.poh-corrections { display: flex; flex-direction: column; gap: 0.75rem; }
.section-intro { margin: 0; font-size: 0.875rem; color: var(--color-text-secondary, #6b7280); }
.phase { display: flex; flex-direction: column; gap: 0.75rem; margin: 0; padding: 0.75rem; border: 1px solid var(--color-border, #e5e7eb); border-radius: 6px; min-width: 0; }
.phase legend { font-weight: 600; padding: 0 0.25rem; }
.empty-state { padding: 0.75rem; border: 1px dashed var(--color-border, #d1d5db); border-radius: 4px; font-size: 0.875rem; color: var(--color-text-secondary, #6b7280); }
.rule-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); gap: 0.5rem; align-items: end; padding: 0.75rem; border: 1px solid var(--color-border, #e5e7eb); border-radius: 6px; background: var(--color-surface-alt, #f9fafb); }
.rule-row > * { min-width: 0; }
.rule-title { grid-column: 1 / -1; margin: 0; font-size: 0.9375rem; }
.reference { grid-column: span 2; }
.field-group { display: flex; flex-direction: column; gap: 0.25rem; }
.field-group label, .add-row label { font-size: 0.75rem; font-weight: 500; color: var(--color-text, #111827); }
.field-group :deep(input), .field-group input, .field-group select, .add-row select { box-sizing: border-box; min-height: 44px; max-width: 100%; width: 100%; padding: 0.375rem 0.5rem; border: 1px solid var(--color-border, #d1d5db); border-radius: 4px; background: var(--color-surface, #ffffff); color: var(--color-text, #111827); font-size: 1rem; }
.add-row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: end; }
.add-row label { flex: 1 1 100%; }
.add-row select { flex: 1 1 12rem; }
.btn-remove-row, .btn-add-row { box-sizing: border-box; min-height: 44px; min-width: 44px; padding: 0.375rem 0.75rem; border: 1px solid var(--color-border, #d1d5db); border-radius: 4px; background: var(--color-surface, #ffffff); cursor: pointer; }
.btn-remove-row { color: var(--color-critical, #dc2626); }
.btn-add-row { border-style: dashed; color: var(--color-text, #111827); }
.btn-add-row:disabled { opacity: 0.5; cursor: not-allowed; }
.field-error { font-size: 0.8125rem; color: var(--color-critical, #dc2626); }
@media (max-width: 640px) { .reference { grid-column: 1 / -1; } }
</style>
