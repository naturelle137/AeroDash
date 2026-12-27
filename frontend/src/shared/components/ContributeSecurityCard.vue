<script setup lang="ts">
import { useI18n } from '@/shared/i18n/translate'
import { GITHUB_SECURITY_ADVISORY_URL } from '@/core/logic/github-issue-url'

const { t } = useI18n()
const emit = defineEmits<{
  back: []
}>()
</script>

<template>
  <section
    class="security-card"
    data-testid="security-card"
    aria-labelledby="security-card-heading"
  >
    <h2 id="security-card-heading" class="security-card__title">
      {{ t('pg.contrib.sec.title') }}
    </h2>
    <p>
      {{ t('pg.contrib.sec.body') }}
    </p>
    <ul class="security-card__bullets">
      <li>
        {{ t('pg.contrib.sec.bullet1') }}
      </li>
      <li>
        {{ t('pg.contrib.sec.bullet2') }}
      </li>
    </ul>
    <div class="security-card__actions">
      <button
        type="button"
        class="btn"
        data-testid="security-back"
        @click="emit('back')"
      >
        {{ t('pg.contrib.form.back') }}
      </button>
      <a
        class="btn btn-primary"
        data-testid="security-open"
        :href="GITHUB_SECURITY_ADVISORY_URL"
        target="_blank"
        rel="noopener noreferrer"
        :aria-label="t('pg.contrib.sec.openAria')"
      >
        {{ t('pg.contrib.sec.open') }}
      </a>
    </div>
  </section>
</template>

<style scoped>
.security-card {
  padding: 1.25rem 1.5rem;
  background: var(--color-surface-card, #f9fafb);
  border: 1px solid var(--color-warning, #f59e0b);
  border-radius: 12px;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.security-card__title {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 600;
}

.security-card__bullets {
  margin: 0;
  padding-left: 1.25rem;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  color: var(--color-text-secondary, #4b5563);
  font-size: 0.95rem;
}

.security-card__actions {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
  margin-top: 0.5rem;
  flex-wrap: wrap;
}

.btn {
  min-height: 44px;
  padding: 0.55rem 1.1rem;
  font-size: 0.95rem;
  font-weight: 600;
  border-radius: 6px;
  border: 1px solid var(--color-border, #d1d5db);
  background: var(--color-surface, #ffffff);
  color: var(--color-text-primary, #111827);
  cursor: pointer;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.btn:focus-visible {
  outline: 2px solid var(--color-focus, #3b82f6);
  outline-offset: 2px;
}

.btn-primary {
  background: var(--color-primary, #3b82f6);
  border-color: var(--color-primary, #3b82f6);
  color: var(--color-primary-text, #ffffff);
}
</style>
