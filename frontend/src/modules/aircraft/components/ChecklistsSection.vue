<template>
  <div class="checklists">
    <p>{{ t('tbl.check.intro') }}</p>
    <fieldset v-for="(list, index) in modelValue" :key="index">
      <legend>{{ t('tbl.check.legend', { n: index + 1 }) }}</legend>
      <label :for="`${sectionId}-title-${index}`">{{ t('tbl.check.titleLabel') }}</label>
      <input :id="`${sectionId}-title-${index}`" :value="list.title" @input="emit('update:modelValue', renameChecklist(modelValue, index, ($event.target as HTMLInputElement).value))" />
      <p v-if="list.title.trim() === ''" role="alert">{{ t('tbl.check.titleMissing') }}</p>
      <ol>
        <li v-for="(item, itemIndex) in list.items" :key="itemIndex">
          <label :for="`${sectionId}-item-${index}-${itemIndex}`" class="sr-only">{{ t('tbl.check.itemLabel', { n: index + 1, m: itemIndex + 1 }) }}</label>
          <input :id="`${sectionId}-item-${index}-${itemIndex}`" :value="item" @input="emit('update:modelValue', editItem(modelValue, index, itemIndex, ($event.target as HTMLInputElement).value))" />
          <button type="button" :disabled="itemIndex === 0" :aria-label="t('tbl.check.up', { n: index + 1, m: itemIndex + 1 })" @click="emit('update:modelValue', moveItem(modelValue, index, itemIndex, -1))">↑</button>
          <button type="button" :disabled="itemIndex === list.items.length - 1" :aria-label="t('tbl.check.down', { n: index + 1, m: itemIndex + 1 })" @click="emit('update:modelValue', moveItem(modelValue, index, itemIndex, 1))">↓</button>
          <button type="button" :aria-label="t('tbl.check.removeItem', { n: index + 1, m: itemIndex + 1 })" @click="emit('update:modelValue', removeItem(modelValue, index, itemIndex))">✕</button>
        </li>
      </ol>
      <button type="button" @click="emit('update:modelValue', addItem(modelValue, index))">{{ t('tbl.check.addItem', { n: index + 1 }) }}</button>
      <div v-if="pendingDelete === index" role="alertdialog" :aria-label="t('tbl.check.confirmAria', { n: index + 1 })" class="confirm">
        <span>{{ t('tbl.check.confirmText', { n: index + 1 }) }}</span>
        <button type="button" @click="confirmDelete(index)">{{ t('tbl.check.confirmDelete', { n: index + 1 }) }}</button>
        <button type="button" @click="pendingDelete = null">{{ t('tbl.check.keep', { n: index + 1 }) }}</button>
      </div>
      <button v-else type="button" @click="pendingDelete = index">{{ t('tbl.check.delete', { n: index + 1 }) }}</button>
    </fieldset>
    <button type="button" @click="emit('update:modelValue', addChecklist(modelValue))">{{ t('tbl.check.add') }}</button>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from '@/shared/i18n/translate'
import type { AircraftProfileChecklistScaffoldItem } from '@/core/adapters/aircraft.schema'
import { addChecklist, addItem, editItem, moveItem, removeChecklist, removeItem, renameChecklist } from '../services/checklist-editor'

const props = defineProps<{ modelValue: AircraftProfileChecklistScaffoldItem[]; sectionId: string }>()
const emit = defineEmits<{ (e: 'update:modelValue', value: AircraftProfileChecklistScaffoldItem[]): void }>()
const { t } = useI18n()
const pendingDelete = ref<number | null>(null)

function confirmDelete(index: number): void {
  pendingDelete.value = null
  emit('update:modelValue', removeChecklist(props.modelValue, index))
}
</script>

<style scoped>
.checklists, fieldset { display: flex; flex-direction: column; gap: 0.5rem; }
fieldset { min-width: 0; border: 1px solid var(--color-border, #d1d5db); border-radius: 6px; }
ol { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.5rem; }
li { display: flex; gap: 0.25rem; align-items: center; }
li input { flex: 1; min-width: 0; }
input { box-sizing: border-box; min-height: 44px; padding: 0.5rem; }
fieldset > input { width: 100%; }
button { min-height: 44px; min-width: 44px; padding: 0.5rem; }
fieldset > button, .confirm button { align-self: flex-start; }
.confirm { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
p[role='alert'] { color: var(--color-critical, #991b1b); }
</style>
