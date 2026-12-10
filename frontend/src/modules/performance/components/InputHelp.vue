<script setup lang="ts">
import InfoIcon from '../../../shared/components/InfoIcon.vue'

defineProps<{ label: string }>()
</script>

<template>
  <details class="input-help">
    <summary :aria-label="`${label} help`" :title="`Help: ${label}`"><InfoIcon /></summary>
    <p><slot /></p>
  </details>
</template>

<style scoped>
.input-help { min-width: 0; overflow-wrap: anywhere; display: inline-block; vertical-align: middle; }
.input-help:not([open]) { width: 44px; }
.input-help[open] { display: block; flex-basis: 100%; }
summary { min-height: 44px; min-width: 44px; justify-content: center; display: flex; align-items: center; cursor: pointer; }
summary:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
p { margin: 0 0 .5rem; line-height: 1.6; }
</style>
<style>
/* Heading row: the closed toggle sits at the end of the heading, opened text wraps to the full width below. */
.help-head { display: flex; flex-wrap: wrap; align-items: center; column-gap: .35rem; }
.help-head > :is(h2, h3, label, p) { margin-block: 0; }
legend.help-head { width: 100%; }
/* A text line beside the toggle shrinks and wraps instead of pushing the toggle to its own row. */
.help-head > p { max-width: calc(100% - 44px - .35rem); }
.help-head > span.info-popover { display: contents; }
.help-head > .info-popover > .info-popover__body { flex-basis: 100%; max-width: none; }
</style>
