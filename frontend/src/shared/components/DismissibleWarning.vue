<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from '../i18n/translate'

defineProps<{ message: string; dismissLabel: string }>()
// Dismissal lives only in this instance. Callers render it while the warning is active and key it
// by the warning's content, so a changed or recurring warning mounts a fresh, visible alert.
const dismissed = ref(false)
const { t } = useI18n()
</script>

<template>
  <div v-if="!dismissed" class="dismissible-warning" role="alert">
    <strong class="dismissible-warning__label">{{ t('ui.warning.label') }}</strong>
    <span>{{ message }}</span>
    <button type="button" class="dismissible-warning__dismiss" @click="dismissed = true">{{ dismissLabel }}</button>
  </div>
</template>

<style scoped>
.dismissible-warning {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin-block: var(--space-3);
  padding: var(--space-3) var(--space-4);
  background: var(--color-warning-bg);
  color: var(--color-text);
  border: 2px dashed var(--color-warning);
  border-radius: var(--radius-md);
  line-height: 1.5;
}
.dismissible-warning__label {
  font-size: var(--text-sm);
  letter-spacing: 0.05em;
}
.dismissible-warning__dismiss {
  align-self: flex-start;
  min-height: 44px;
  padding: var(--space-1) var(--space-3);
  border: 1px solid currentColor;
  border-radius: var(--radius-md);
  background: transparent;
  color: inherit;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
.dismissible-warning__dismiss:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}
</style>
