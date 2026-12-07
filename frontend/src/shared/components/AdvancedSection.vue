<script setup lang="ts">
import { ref, watch } from 'vue'

// Collapsed by default; opens and stays open while it holds an active entry so
// no value that changes a result is ever hidden.
const props = defineProps<{ summary: string; active?: boolean; startOpen?: boolean; stack?: boolean }>()
const open = ref(!!props.active || !!props.startOpen)
watch(() => props.active, (active) => { if (active) open.value = true })
function onToggle(event: Event) {
  const details = event.target as HTMLDetailsElement
  if (props.active) details.open = true
  open.value = details.open
}
</script>

<template>
  <details class="advanced-section" :open="open" @toggle="onToggle">
    <summary>{{ summary }}<span v-if="active" class="advanced-section__active"> · active</span></summary>
    <div class="advanced-section__body" :class="{ 'advanced-section__body--stack': stack }"><slot /></div>
  </details>
</template>

<style scoped>
.advanced-section { grid-column: 1 / -1; border: 1px dashed var(--color-border); border-radius: 8px; padding: .5rem .75rem; min-width: 0; }
.advanced-section > summary { cursor: pointer; min-height: 44px; display: flex; align-items: center; font-weight: 600; color: var(--color-text-secondary, inherit); }
.advanced-section__active { color: var(--color-warning-text, #8a5a00); font-weight: 700; }
.advanced-section__body { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); gap: 1rem; padding-top: .5rem; }
.advanced-section__body--stack { grid-template-columns: minmax(0, 1fr); }
.advanced-section__body > :slotted(*) { min-width: 0; }
</style>
