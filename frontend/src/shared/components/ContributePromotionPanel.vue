<script setup lang="ts">
import { useI18n } from '@/shared/i18n/translate'
import { GITHUB_ISSUES_URL, GITHUB_REPO_URL } from '@/core/logic/github-issue-url'

const { t } = useI18n()
</script>

<template>
  <section class="promotion-panel" aria-labelledby="promotion-heading" data-testid="promotion-panel">
    <h2 id="promotion-heading" class="promotion-panel__title">{{ t('pg.contrib.promo.title') }}</h2>
    <p class="promotion-panel__body">
      {{ t('pg.contrib.promo.body') }}
    </p>
    <ul class="promotion-panel__list">
      <li>{{ t('pg.contrib.promo.item1') }}</li>
      <li>{{ t('pg.contrib.promo.item2') }}</li>
      <li>{{ t('pg.contrib.promo.item3') }}</li>
      <li>{{ t('pg.contrib.promo.item4') }}</li>
    </ul>
    <div class="promotion-panel__links">
      <a
        :href="GITHUB_ISSUES_URL"
        target="_blank"
        rel="noopener noreferrer"
        data-testid="promotion-issues-link"
      >
        {{ t('pg.contrib.promo.issues') }}
      </a>
      <a
        :href="GITHUB_REPO_URL"
        target="_blank"
        rel="noopener noreferrer"
        data-testid="promotion-repo-link"
      >
        {{ t('pg.contrib.promo.repo') }}
      </a>
    </div>
  </section>
</template>

<style scoped>
.promotion-panel {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 1.25rem 1.5rem;
  background: var(--color-surface-card, #f9fafb);
  border: 1px solid var(--color-border, #e5e7eb);
  border-radius: 12px;
}

.promotion-panel__title {
  margin: 0;
  font-size: 1.0625rem;
  font-weight: 600;
}

.promotion-panel__body {
  margin: 0;
  color: var(--color-text-secondary, #4b5563);
  line-height: 1.5;
}

.promotion-panel__list {
  margin: 0;
  padding-left: 1.25rem;
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  color: var(--color-text-primary, #111827);
  font-size: 0.95rem;
}

.promotion-panel__links {
  display: flex;
  gap: 1rem;
  flex-wrap: wrap;
  margin-top: 0.25rem;
}

.promotion-panel__links a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  color: var(--color-primary, #1d4ed8);
  font-weight: 600;
  text-decoration: none;
}

.promotion-panel__links a:hover,
.promotion-panel__links a:focus-visible {
  text-decoration: underline;
  outline-offset: 2px;
}
</style>
