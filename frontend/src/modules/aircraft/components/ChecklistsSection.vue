<template>
  <div class="checklists">
    <p>Checklists are your own notes stored with this aircraft. They are not approved or POH checklists and do not affect any calculation or warning.</p>
    <fieldset v-for="(list, index) in modelValue" :key="index">
      <legend>Checklist {{ index + 1 }}</legend>
      <label :for="`${sectionId}-title-${index}`">Checklist title</label>
      <input :id="`${sectionId}-title-${index}`" :value="list.title" @input="emit('update:modelValue', renameChecklist(modelValue, index, ($event.target as HTMLInputElement).value))" />
      <p v-if="list.title.trim() === ''" role="alert">Enter a checklist title.</p>
      <ol>
        <li v-for="(item, itemIndex) in list.items" :key="itemIndex">
          <label :for="`${sectionId}-item-${index}-${itemIndex}`" class="sr-only">Checklist {{ index + 1 }} item {{ itemIndex + 1 }}</label>
          <input :id="`${sectionId}-item-${index}-${itemIndex}`" :value="item" @input="emit('update:modelValue', editItem(modelValue, index, itemIndex, ($event.target as HTMLInputElement).value))" />
          <button type="button" :disabled="itemIndex === 0" :aria-label="`Move checklist ${index + 1} item ${itemIndex + 1} up`" @click="emit('update:modelValue', moveItem(modelValue, index, itemIndex, -1))">↑</button>
          <button type="button" :disabled="itemIndex === list.items.length - 1" :aria-label="`Move checklist ${index + 1} item ${itemIndex + 1} down`" @click="emit('update:modelValue', moveItem(modelValue, index, itemIndex, 1))">↓</button>
          <button type="button" :aria-label="`Remove checklist ${index + 1} item ${itemIndex + 1}`" @click="emit('update:modelValue', removeItem(modelValue, index, itemIndex))">✕</button>
        </li>
      </ol>
      <button type="button" @click="emit('update:modelValue', addItem(modelValue, index))">Add item to checklist {{ index + 1 }}</button>
      <div v-if="pendingDelete === index" role="alertdialog" :aria-label="`Confirm deleting checklist ${index + 1}`" class="confirm">
        <span>Delete checklist {{ index + 1 }} and its items?</span>
        <button type="button" @click="confirmDelete(index)">Confirm delete checklist {{ index + 1 }}</button>
        <button type="button" @click="pendingDelete = null">Keep checklist {{ index + 1 }}</button>
      </div>
      <button v-else type="button" @click="pendingDelete = index">Delete checklist {{ index + 1 }}</button>
    </fieldset>
    <button type="button" @click="emit('update:modelValue', addChecklist(modelValue))">Add checklist</button>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { AircraftProfileChecklistScaffoldItem } from '@/core/adapters/aircraft.schema'
import { addChecklist, addItem, editItem, moveItem, removeChecklist, removeItem, renameChecklist } from '../services/checklist-editor'

const props = defineProps<{ modelValue: AircraftProfileChecklistScaffoldItem[]; sectionId: string }>()
const emit = defineEmits<{ (e: 'update:modelValue', value: AircraftProfileChecklistScaffoldItem[]): void }>()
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
