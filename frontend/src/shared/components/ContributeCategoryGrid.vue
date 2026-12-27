<script setup lang="ts">
import { useI18n } from '../i18n/translate'
import type { MessageKey } from '../i18n/catalogue'
import InfoPopover from './InfoPopover.vue'
import type { InfoTermId } from '../i18n/info-terms'

type Category = 'defect' | 'feature' | 'security'

interface CategoryDef {
  id: Category
  label: MessageKey
  summary: MessageKey
  term: InfoTermId
}

const categories: CategoryDef[] = [
  {
    id: 'defect',
    term: 'contributeDefect',
    label: 'pg.contrib.grid.defect.label',
    summary: 'pg.contrib.grid.defect.summary',
  },
  {
    id: 'feature',
    term: 'contributeFeature',
    label: 'pg.contrib.grid.feature.label',
    summary: 'pg.contrib.grid.feature.summary',
  },
  {
    id: 'security',
    term: 'contributeSecurity',
    label: 'pg.contrib.grid.security.label',
    summary: 'pg.contrib.grid.security.summary',
  },
]

const { t } = useI18n()
const emit = defineEmits<{
  pick: [category: Category]
}>()
</script>

<template>
  <ul class="category-grid" role="list" :aria-label="t('pg.contrib.grid.aria')">
    <li v-for="cat in categories" :key="cat.id" class="category-grid__item">
      <button
        type="button"
        class="category-card"
        :class="`category-card--${cat.id}`"
        :data-testid="`category-${cat.id}`"
        @click="emit('pick', cat.id)"
      >
        <span class="category-card__label">{{ t(cat.label) }}</span>
        <span class="category-card__summary">{{ t(cat.summary) }}</span>
      </button>
      <InfoPopover :term="cat.term" class="category-grid__info" />
    </li>
  </ul>
</template>

<style scoped>
.category-grid {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: 1fr;
  gap: 1rem;
}

.category-grid__item {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.category-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.25rem;
  padding: 1rem 1.25rem;
  min-height: 56px;
  background: var(--color-surface-card, #f9fafb);
  border: 1px solid var(--color-border, #e5e7eb);
  border-radius: 12px;
  text-align: left;
  font-size: 1rem;
  cursor: pointer;
  color: inherit;
  box-shadow: var(--shadow-sm);
  transition: border-color 120ms ease, box-shadow 120ms ease, transform 120ms ease;
}

.category-card:hover {
  border-color: var(--color-primary, #3b82f6);
  box-shadow: var(--shadow-md);
  transform: translateY(-1px);
}

.category-card:focus-visible {
  outline: 2px solid var(--color-focus, #3b82f6);
  outline-offset: 2px;
}

.category-card__label {
  font-weight: 600;
  font-size: 1.0625rem;
  color: var(--color-text-primary, #111827);
}

.category-card__summary {
  font-size: 0.9375rem;
  color: var(--color-text-secondary, #4b5563);
}

.category-card--security {
  border-style: dashed;
}

@media (min-width: 768px) {
  .category-grid {
    grid-template-columns: repeat(3, 1fr);
  }
  .category-grid__item {
    height: 100%;
  }
  .category-card {
    flex: 1;
  }
}
</style>
