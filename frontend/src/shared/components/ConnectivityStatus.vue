<script setup lang="ts">
import { useConnectivityStore } from '@/modules/connectivity/connectivity.store'
import { useI18n } from '@/shared/i18n/translate'

const { t } = useI18n()
const { online } = useConnectivityStore()
</script>

<template>
  <details class="connectivity">
    <summary :aria-label="online ? t('shell.connectivity.ariaOnline') : t('shell.connectivity.ariaOffline')">
      <span aria-hidden="true">{{ online ? '●' : '○' }}</span>
      <span role="status" aria-live="polite" aria-atomic="true">{{ online ? t('shell.connectivity.online') : t('shell.connectivity.offline') }}</span>
    </summary>
    <p class="connectivity__help">
      {{ t('shell.connectivity.help') }}
    </p>
  </details>
</template>

<style scoped>
.connectivity {
  position: relative;
  font-size: 0.75rem;
  color: var(--color-text-secondary);
}
summary {
  cursor: pointer;
  min-height: 44px;
  display: flex;
  align-items: center;
  gap: 0.25rem;
  text-decoration: underline dotted;
  text-underline-offset: 3px;
}
summary:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 2px;
}
.connectivity__help {
  position: absolute;
  right: 0;
  width: min(300px, calc(100vw - 32px));
  padding: 1rem;
  margin: 0;
  background: var(--color-surface);
  color: var(--color-text-primary);
  border: 1px solid currentColor;
  border-radius: 6px;
  line-height: 1.5;
}
/* 320 px phones: the header is full, so show only the ●/○ state mark (aria-label and the live status text stay for assistive tech). */
@media (max-width: 360px) {
  summary {
    min-width: 44px;
    justify-content: center;
  }
  summary > span[role='status'] {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
}
/* Anchor to the sticky header so the popover cannot extend past the left edge. */
@media (max-width: 480px) {
  .connectivity {
    position: static;
  }
  .connectivity__help {
    right: var(--space-4);
  }
}
</style>
