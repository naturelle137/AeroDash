<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { useI18n } from '@/shared/i18n/translate'

const { t, locale } = useI18n()
</script>

<template>
  <ul class="help-links">
    <li><RouterLink :to="locale === 'de' ? '/help?lang=de' : '/help'">{{ t('home.help.guide') }}</RouterLink></li>
    <li><RouterLink :to="locale === 'de' ? '/help?lang=de#section-11' : '/help#section-11'">{{ t('home.help.notifications') }}</RouterLink></li>
  </ul>
</template>

<style scoped>
.help-links {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2) var(--space-5);
  margin: 0;
  padding: 0;
  list-style: none;
}
a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  color: var(--color-primary);
}
</style>
