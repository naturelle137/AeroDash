<script setup lang="ts">
import { computed } from 'vue'

import { useI18n } from '@/shared/i18n/translate'

// One compact button that offers the other language: two buttons do not fit the header on a phone.
const { locale, setLocale, t } = useI18n()
const target = computed(() => (locale.value === 'de' ? 'en' : 'de'))
</script>

<template>
  <button
    type="button"
    class="app-lang"
    :lang="target"
    :aria-label="t(`shell.language.${target}`)"
    :title="t('shell.language.switchTo')"
    data-testid="app-language-switch"
    @click="setLocale(target)"
  >
    {{ target.toUpperCase() }}
  </button>
</template>

<style scoped>
.app-lang {
  min-width: 44px;
  min-height: 44px;
  padding: 0 var(--space-2, 0.5rem);
  border: 2px solid var(--color-primary, #3b82f6);
  border-radius: var(--radius-md, 6px);
  background: transparent;
  color: var(--color-text-primary, #212121);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
.app-lang:focus-visible {
  outline: 3px solid var(--color-focus, #3b82f6);
  outline-offset: 2px;
}
</style>
