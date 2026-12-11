<template>
  <button type="button" class="new-preparation" data-testid="new-preparation" @click="confirming = true">
    New preparation
  </button>
  <ConfirmDialog
    :open="confirming"
    title="Start a new preparation?"
    :message="`Clear loads (back to POH defaults), fuel or energy, weather, performance and wind entries and acknowledgements for ${registration}? Aircraft, saved runway and unit preferences are kept. You can undo for a few seconds; retrieved reports, the forecast lookup and acknowledgements do not come back.`"
    confirm-label="Clear and start new"
    cancel-label="Keep entries"
    variant="danger"
    @confirm="onConfirm"
    @cancel="confirming = false"
  />
  <UndoToast
    :open="undo !== null"
    message="New preparation started"
    :duration="10000"
    @undo="onUndo"
    @dismiss="dismiss"
  />
</template>

<script setup lang="ts">
import { ref, shallowRef } from 'vue'
import ConfirmDialog from './ConfirmDialog.vue'
import UndoToast from './UndoToast.vue'

const props = defineProps<{
  registration: string
  /** Clears the preparation and returns the function that restores it. */
  clear: () => () => void | Promise<void>
}>()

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
