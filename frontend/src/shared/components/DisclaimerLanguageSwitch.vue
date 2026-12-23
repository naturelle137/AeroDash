<script setup lang="ts">
import { useI18n } from '../i18n/translate'
import { computed } from 'vue'
import { DISCLAIMER_GATE_TEXT } from '../disclaimer/disclaimer-gate-text'
import { useDisclaimerLanguage } from '../disclaimer/useDisclaimerLanguage'

const { t } = useI18n()
const { language, setLanguage } = useDisclaimerLanguage()
const options = [
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'de', label: 'Deutsch', short: 'DE' },
] as const
// The group label is bilingual on purpose: the switch must be findable in either language.
const groupLabel = computed(() => DISCLAIMER_GATE_TEXT[language.value].switchLabel + t('pg.disclaimer.languageSuffix'))
</script>

<template>
  <div
    class="disclaimer-lang"
    role="group"
    :aria-label="groupLabel"
    data-testid="disclaimer-language-switch"
  >
    <button
      v-for="option in options"
      :key="option.code"
      type="button"
      class="disclaimer-lang__btn"
      :class="{ 'disclaimer-lang__btn--active': language === option.code }"
      :aria-pressed="language === option.code"
      :lang="option.code"
      :aria-label="option.label"
      :data-testid="`disclaimer-language-${option.code}`"
      @click="setLanguage(option.code)"
    >
      {{ option.short }}
    </button>
  </div>
</template>

<style scoped>
.disclaimer-lang {
  display: flex;
  justify-content: center;
  gap: var(--space-2, 0.5rem);
  margin-bottom: var(--space-3, 0.75rem);
}
.disclaimer-lang__btn {
  min-width: 44px;
  min-height: 44px;
  padding: 0 var(--space-3, 0.75rem);
  border: 2px solid var(--color-primary, #3b82f6);
  border-radius: var(--radius-md, 6px);
  background: transparent;
  color: var(--color-text-primary, #212121);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
.disclaimer-lang__btn--active {
  background: var(--color-primary, #3b82f6);
  color: var(--color-primary-text, #fff);
}
.disclaimer-lang__btn:focus-visible {
  outline: 3px solid var(--color-focus, #3b82f6);
  outline-offset: 2px;
}
</style>
