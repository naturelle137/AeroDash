<script setup lang="ts">
import { onErrorCaptured, ref } from 'vue'

const failed = ref(false)

// Dev builds describe the source in words, production builds by Vue error code (5, 6).
const EVENT_HANDLER = /(?:event handler|#runtime-[56])$/

// Returns nothing so the error still reaches the global handler, which logs name and type only.
onErrorCaptured((_error, _instance, info) => {
  // A failed event handler leaves the rendered view intact; replacing it would discard pilot input.
  if (!EVENT_HANDLER.test(info)) failed.value = true
})

function restart(): void {
  window.location.reload()
}
</script>

<template>
  <section v-if="failed" class="app-error banner--critical" role="alert" data-testid="app-error">
    <h1 class="app-error__title">Application Error</h1>
    <p><strong>No results are shown.</strong> Do not rely on any earlier result.</p>
    <p>Your saved data is kept on this device. Entries that were not saved may be lost.</p>
    <button type="button" class="cta-btn app-error__restart" @click="restart">Restart Application</button>
  </section>
  <slot v-else />
</template>

<style scoped>
.app-error {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  width: min(480px, calc(100% - 2 * var(--space-4)));
  margin: var(--space-8) auto;
  padding: var(--space-6);
  border-radius: var(--radius-xl);
  color: var(--color-text-primary);
}

.app-error p,
.app-error__title {
  margin: 0;
}

.app-error__title {
  font-size: var(--text-xl);
  font-weight: 700;
}

.app-error__restart {
  align-self: stretch;
  justify-content: center;
}
</style>
