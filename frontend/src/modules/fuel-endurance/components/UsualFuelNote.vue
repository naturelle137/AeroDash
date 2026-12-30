<script setup lang="ts">
import { useI18n } from '@/shared/i18n/translate'
defineProps<{ source: string | undefined }>()
const { t } = useI18n()
</script>

<template>
  <p v-if="source !== undefined" class="usual-note" data-testid="from-aircraft">{{ t('fuel.usual.from', { source }) }}</p>
</template>

<style scoped>
.usual-note { margin: 0; font-size: .8125rem; color: var(--color-text-secondary); overflow-wrap: anywhere; }
</style>
