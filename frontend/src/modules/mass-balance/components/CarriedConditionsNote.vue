<script setup lang="ts">
import { formatWhen } from '@/shared/i18n/date-text'
import { useI18n } from '@/shared/i18n/translate'

/** `enteredFor`: null hides the note, '' means the flight had no date and time. */
defineProps<{ enteredFor: string | null }>()
const { t } = useI18n()
</script>

<template>
  <p v-if="enteredFor !== null" class="carried">
    {{ enteredFor ? t('mbp.return.carried', { when: formatWhen(enteredFor) }) : t('mbp.return.carriedNoTime') }}
  </p>
</template>

<style scoped>
.carried { border-left: 4px solid var(--color-warning); padding-left: .5rem; line-height: 1.5; }
</style>
