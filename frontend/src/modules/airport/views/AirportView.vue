<script setup lang="ts">
import ManualRunwayPanel from '../components/ManualRunwayPanel.vue'
import { useI18n } from '@/shared/i18n/translate'

const { t } = useI18n()
</script>

<template>
  <div class="airport-view">
    <h1>{{ t('apt.view.title') }}</h1>
    <ManualRunwayPanel />
  </div>
</template>

<style scoped>
.airport-view { max-width: 960px; margin: auto; padding: 1.25rem; color: var(--color-text-primary); }
</style>
