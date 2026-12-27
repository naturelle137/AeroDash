<template>
  <button type="button" class="new-preparation" data-testid="new-preparation" @click="confirming = true">
    {{ t('ui.newPrep.button') }}
  </button>
  <ConfirmDialog
    :open="confirming"
    :title="t('ui.newPrep.title')"
    :message="t('ui.newPrep.message', { registration })"
    :confirm-label="t('ui.newPrep.confirm')"
    :cancel-label="t('ui.newPrep.cancel')"
    variant="danger"
    @confirm="onConfirm"
    @cancel="confirming = false"
  />
  <UndoToast
    :open="undo !== null"
    :message="t('ui.newPrep.toast')"
    :duration="10000"
    @undo="onUndo"
    @dismiss="dismiss"
  />
</template>

<script setup lang="ts">
import { ref, shallowRef } from 'vue'
import { useI18n } from '../i18n/translate'
import ConfirmDialog from './ConfirmDialog.vue'
import UndoToast from './UndoToast.vue'

const props = defineProps<{
  registration: string
  /** Clears the preparation and returns the function that restores it. */
  clear: () => () => void | Promise<void>
}>()

const { t } = useI18n()
const confirming = ref(false)
const undo = shallowRef<(() => void | Promise<void>) | null>(null)

function onConfirm(): void {
  confirming.value = false
  undo.value = props.clear()
}

function onUndo(): void {
  const restore = undo.value
  undo.value = null
  void restore?.()
}

/** Withdraw the undo offer once other actions have replaced the entries. */
function dismiss(): void {
  undo.value = null
}

defineExpose({ dismiss })
</script>

<style scoped>
.new-preparation {
  min-height: 44px;
  padding: var(--space-2) var(--space-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md, 6px);
  background: var(--color-surface-card);
  color: var(--color-text-primary);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.new-preparation:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}
</style>
