<script setup lang="ts">
import { ref } from 'vue'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import { useModalFocus } from '@/shared/composables/useModalFocus'
import type { exportUnverifiedGate } from './export-gate'

defineProps<{ gate: NonNullable<ReturnType<typeof exportUnverifiedGate>>; action: string }>()
const emit = defineEmits<{ acknowledge: []; cancel: [] }>()

const gateEl = ref<HTMLElement | null>(null)
const cancelBtn = ref<HTMLButtonElement | null>(null)
// Focus starts on Cancel; Escape cancels and never acknowledges.
useModalFocus(gateEl, { initialFocus: () => cancelBtn.value, onEscape: () => {
  const help = gateEl.value?.querySelector<HTMLButtonElement>('.info-popover__button[aria-expanded="true"]')
  if (help && help.parentElement?.contains(document.activeElement)) help.click()
  else emit('cancel')
} })
</script>

<template>
  <section ref="gateEl" role="alertdialog" aria-modal="true" aria-labelledby="export-gate-title" class="export-gate" data-testid="export-gate">
    <h2 id="export-gate-title">CRITICAL {{ gate.notification.id }} · {{ gate.notification.message }}</h2>
    <p>This preparation contains unverified data ({{ gate.status }}). {{ action }} proceeds only after acknowledgment; entries stay unverified in the file.</p>
    <ul aria-label="Unverified fields"><li v-for="field in gate.parameters" :key="field"><code>{{ field }}</code></li></ul>
    <button type="button" @click="$emit('acknowledge')">Acknowledge unverified data and continue</button>
    <button ref="cancelBtn" type="button" @click="$emit('cancel')">Cancel</button>
    <InfoPopover term="unverifiedExport" />
  </section>
</template>

<style scoped>
.export-gate { margin: .75rem 0; padding: .75rem; border: 2px solid var(--color-critical); background: var(--color-critical-bg); color: var(--color-text-primary); }
.export-gate button { min-height: 44px; margin: .5rem .5rem 0 0; font: inherit; }
</style>
