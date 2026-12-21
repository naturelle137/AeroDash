<script setup lang="ts">
import { useI18n } from '@/shared/i18n/translate'

const { locale, setLocale, t } = useI18n()
const options = [
  { code: 'en', short: 'EN' },
  { code: 'de', short: 'DE' },
] as const
</script>

<template>
  <div class="app-lang" role="group" :aria-label="t('shell.language.switchTo')" data-testid="app-language-switch">
    <button
      v-for="option in options"
      :key="option.code"
      type="button"
      class="app-lang__btn"
      :class="{ 'app-lang__btn--active': locale === option.code }"
      :aria-pressed="locale === option.code"
      :lang="option.code"
      :aria-label="t(`shell.language.${option.code}`)"
      :title="t(`shell.language.${option.code}`)"
      :data-testid="`app-language-${option.code}`"
      @click="setLocale(option.code)"
    >
      {{ option.short }}
    </button>
  </div>
</template>

<style scoped>
.app-lang {
  display: inline-flex;
  gap: var(--space-1, 0.25rem);
}
.app-lang__btn {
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
.app-lang__btn--active {
  background: var(--color-primary, #3b82f6);
  color: var(--color-primary-text, #fff);
}
.app-lang__btn:focus-visible {
  outline: 3px solid var(--color-focus, #3b82f6);
  outline-offset: 2px;
}
</style>
