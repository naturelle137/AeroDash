<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useI18n } from '../i18n/translate'

// Collapsed by default; opens and stays open while it holds an active entry so
// no value that changes a result is ever hidden.
const props = defineProps<{ summary: string; active?: boolean; startOpen?: boolean; stack?: boolean; hint?: string; flat?: boolean; contained?: boolean }>()
const { t } = useI18n()
const open = ref(!!props.active || !!props.startOpen)
const root = ref<HTMLElement | null>(null)
// An active entry must not sit hidden inside a closed parent section. `contained` leaves the parents alone:
// for stored data whose effect the answer already shows outside them.
function openAncestors() {
  if (props.contained) return
  for (let parent = root.value?.parentElement?.closest('details') ?? null; parent; parent = parent.parentElement?.closest('details') ?? null) if (!parent.classList.contains('runway-fold')) parent.open = true
}
watch(() => props.active, (active) => { if (active) { open.value = true; openAncestors() } })
onMounted(() => { if (props.active) openAncestors() })
function onToggle(event: Event) {
  const details = event.target as HTMLDetailsElement
  if (props.active) details.open = true
  open.value = details.open
}
</script>

<template>
  <div v-if="flat" class="advanced-section__body advanced-section__flat"><slot /></div>
  <details v-else ref="root" class="advanced-section" :open="open" @toggle="onToggle">
    <summary>{{ summary }}<span v-if="active" class="advanced-section__active"> · {{ t('ui.advanced.active') }}</span><small v-if="hint" class="advanced-section__hint">{{ hint }}</small></summary>
    <div class="advanced-section__body" :class="{ 'advanced-section__body--stack': stack }"><slot /></div>
  </details>
</template>

<style scoped>
.advanced-section { grid-column: 1 / -1; border: 1px dashed var(--color-border); border-radius: 8px; padding: .5rem .75rem; min-width: 0; }
.advanced-section__hint { display: block; flex-basis: 100%; font-weight: 400; }
.advanced-section__flat { grid-column: 1 / -1; padding-top: 0; }
.advanced-section > summary { cursor: pointer; min-height: 44px; display: flex; flex-wrap: wrap; align-items: center; font-weight: 600; color: var(--color-text-secondary, inherit); }
.advanced-section__active { color: var(--color-warning-text, #8a5a00); font-weight: 700; }
.advanced-section__body { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); gap: 1rem; padding-top: .5rem; }
.advanced-section__body--stack { grid-template-columns: minmax(0, 1fr); }
.advanced-section__body > :slotted(*) { min-width: 0; }
</style>
