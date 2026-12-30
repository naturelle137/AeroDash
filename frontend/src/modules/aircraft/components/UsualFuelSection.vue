<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '@/shared/i18n/translate'
import { FUEL_ENTRY_UNITS } from '@/core/logic/fuel-mass'
import { evaluateUsualFuel, type UsualFuelField, type UsualFuelForm } from '../services/usual-fuel-form'

const props = defineProps<{ modelValue: UsualFuelForm; sectionId: string }>()
const emit = defineEmits<{ (e: 'update:modelValue', value: UsualFuelForm): void }>()
const { t } = useI18n()
const errors = computed(() => evaluateUsualFuel(props.modelValue).errors)
const UNIT_LABELS = { kg: 'kg', lb: 'lb', L: 'L', USG: 'US gal' } as const
const set = (key: keyof UsualFuelForm, event: Event) =>
  emit('update:modelValue', { ...props.modelValue, [key]: (event.target as HTMLInputElement).value })
const message = (field: UsualFuelField) => (errors.value[field] ? t(`fleet.usual.error.${errors.value[field]!}`) : '')

const figures = computed(() => [
  { name: 'taxi' as const, label: t('fleet.usual.taxi'), unit: 'taxiUnit' as const, perHour: false },
  { name: 'consumption' as const, label: t('fleet.usual.consumption'), unit: 'consumptionUnit' as const, perHour: true },
  { name: 'reserve' as const, label: props.modelValue.reserveKind === 'time' ? t('fleet.usual.reserveTime') : t('fleet.usual.reserveFuel'), unit: props.modelValue.reserveKind === 'time' ? null : 'reserveUnit' as const, perHour: false },
])
</script>

<template>
  <div class="usual-fuel">
    <p class="intro">{{ t('fleet.usual.intro') }}</p>

    <fieldset>
      <legend>{{ t('fleet.usual.method') }}</legend>
      <label :for="`${sectionId}-method`">{{ t('fleet.usual.method') }}</label>
      <select :id="`${sectionId}-method`" :value="modelValue.method" @change="set('method', $event)">
        <option value="">{{ t('fleet.usual.none') }}</option>
        <option value="duration">{{ t('fuel.method.duration') }}</option>
        <option value="direct">{{ t('fuel.method.direct') }}</option>
      </select>
      <label :for="`${sectionId}-method-source`">{{ t('fleet.usual.methodSource') }}</label>
      <input :id="`${sectionId}-method-source`" type="text" maxlength="200" :value="modelValue.methodSource" :aria-invalid="errors.methodSource ? 'true' : undefined" @input="set('methodSource', $event)" />
      <span v-if="errors.methodSource" class="field-error" role="alert">{{ message('methodSource') }}</span>
    </fieldset>

    <fieldset v-for="figure in figures" :key="figure.name">
      <legend>{{ t(`fleet.usual.legend.${figure.name}`) }}</legend>
      <template v-if="figure.name === 'reserve'">
        <label :for="`${sectionId}-reserve-kind`">{{ t('fuel.reserveKind') }}</label>
        <select :id="`${sectionId}-reserve-kind`" :value="modelValue.reserveKind" @change="set('reserveKind', $event)">
          <option value="fuel">{{ t('fuel.amount.fuel') }}</option>
          <option value="time">{{ t('fuel.amount.time') }}</option>
        </select>
      </template>
      <label :for="`${sectionId}-${figure.name}`">{{ figure.label }}</label>
      <div class="with-unit">
        <input :id="`${sectionId}-${figure.name}`" type="text" inputmode="decimal" :value="modelValue[figure.name]" :aria-invalid="errors[figure.name] ? 'true' : undefined" @input="set(figure.name, $event)" />
        <select v-if="figure.unit" :value="modelValue[figure.unit]" :aria-label="t(`fleet.usual.unit.${figure.name}`)" @change="set(figure.unit, $event)">
          <option v-for="unit in FUEL_ENTRY_UNITS" :key="unit" :value="unit">{{ `${UNIT_LABELS[unit]}${figure.perHour ? '/h' : ''}` }}</option>
        </select>
      </div>
      <span v-if="errors[figure.name]" class="field-error" role="alert">{{ message(figure.name) }}</span>
      <label :for="`${sectionId}-${figure.name}-source`">{{ t(`fleet.usual.source.${figure.name}`) }}</label>
      <input :id="`${sectionId}-${figure.name}-source`" type="text" maxlength="200" :value="modelValue[`${figure.name}Source`]" :placeholder="t('fleet.usual.sourcePlaceholder')" :aria-invalid="errors[`${figure.name}Source`] ? 'true' : undefined" @input="set(`${figure.name}Source`, $event)" />
      <span v-if="errors[`${figure.name}Source`]" class="field-error" role="alert">{{ message(`${figure.name}Source`) }}</span>
    </fieldset>
  </div>
</template>

<style scoped>
.usual-fuel { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr)); gap: 0.75rem; min-width: 0; }
.intro { grid-column: 1 / -1; margin: 0; }
fieldset { display: flex; flex-direction: column; gap: 0.25rem; min-width: 0; margin: 0; padding: 0.75rem; border: 1px solid var(--color-border); border-radius: var(--radius-md, 6px); }
legend { font-weight: 600; }
label { font-size: 0.875rem; font-weight: 500; }
.with-unit { display: grid; grid-template-columns: minmax(0, 1fr) 6.5rem; gap: 0.5rem; }
.with-unit > input:only-child { grid-column: 1 / -1; }
input, select { box-sizing: border-box; width: 100%; min-width: 0; min-height: 44px; padding: 0.5rem; font: inherit; border: 1px solid var(--color-border); border-radius: 4px; background: var(--color-surface); color: var(--color-text); }
.field-error { font-size: 0.8125rem; color: var(--color-critical, #dc2626); }
</style>
