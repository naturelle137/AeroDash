<script setup lang="ts">
import { nextTick, ref, useId } from 'vue'
import { useI18n } from '@/shared/i18n/translate'

// The unit comes from the unit preferences. It is shown as text next to its value and
// the picker opens in one tap; choosing never converts the entered number.
const props = defineProps<{ modelValue: string; options: readonly string[]; label: string; id?: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
const { t } = useI18n()
const open = ref(false)
const generated = useId()
const selectId = props.id ?? generated
const select = ref<HTMLSelectElement | null>(null)
async function show(): Promise<void> {
  open.value = true
  await nextTick()
  select.value?.focus()
}
</script>

<template>
  <span class="unit-choice">
    <template v-if="open">
      <label class="unit-choice__label" :for="selectId">{{ label }}</label>
      <select :id="selectId" ref="select" :value="modelValue" @change="emit('update:modelValue', ($event.target as HTMLSelectElement).value)">
        <option v-for="unit in options" :key="unit" :value="unit">{{ unit }}</option>
      </select>
    </template>
    <button v-else type="button" class="unit-choice__button" :aria-label="t('shell.unit.change', { label, unit: modelValue })" @click="show">{{ modelValue }}<span aria-hidden="true"> ▾</span></button>
  </span>
</template>

<style scoped>
.unit-choice { display: inline-flex; align-items: center; min-width: 0; }
.unit-choice__label { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
.unit-choice__button { min-height: 44px; min-width: 44px; margin: 0; padding: .5rem .6rem; font: inherit; border: 1px dashed var(--color-border); border-radius: 6px; background: transparent; color: inherit; cursor: pointer; white-space: nowrap; }
select { font: inherit; min-height: 44px; padding: .5rem; border-radius: 6px; border: 1px solid var(--color-border); background: var(--color-surface); color: inherit; max-width: 6rem; }
</style>
