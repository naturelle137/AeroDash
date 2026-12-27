<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from '@/shared/i18n/translate'
import { notificationText } from '@/shared/i18n/notification-text'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import { useModalFocus } from '@/shared/composables/useModalFocus'
import type { exportUnverifiedGate } from './export-gate'
import { coreMessageText } from '@/shared/i18n/localized'

const { t } = useI18n()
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
    <h2 id="export-gate-title">{{ t('notif.export.gateCritical') }} {{ gate.notification.id }} · {{ notificationText(gate.notification) }}</h2>
    <p>{{ t('notif.export.gateSummary', { status: coreMessageText(gate.status), action }) }}</p>
    <ul :aria-label="t('notif.export.gateFields')"><li v-for="field in gate.parameters" :key="field"><code>{{ field }}</code></li></ul>
    <button type="button" @click="$emit('acknowledge')">{{ t('notif.export.gateAcknowledge') }}</button>
    <button ref="cancelBtn" type="button" @click="$emit('cancel')">{{ t('notif.export.gateCancel') }}</button>
    <InfoPopover term="unverifiedExport" />
  </section>
</template>

<style scoped>
.export-gate { margin: .75rem 0; padding: .75rem; border: 2px solid var(--color-critical); background: var(--color-critical-bg); color: var(--color-text-primary); }
.export-gate button { min-height: 44px; margin: .5rem .5rem 0 0; font: inherit; }
</style>
