<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '@/shared/i18n/translate'
import type { DisplayBlock } from '../services/decision-view-format'
import DecisionAlternatives from './DecisionAlternatives.vue'
import DecisionRows from './DecisionRows.vue'

const props = defineProps<{ blocks: readonly DisplayBlock[]; print?: boolean; typed?: boolean }>()
defineEmits<{ plan: [id: string] }>()
const alternatives = computed(() => props.blocks.filter((block) => block.alternative))

/** On screen, runway blocks with a failing pair come before the other runway blocks, so it is on the first screen. */
const screenBlocks = computed(() => {
  const rank = (block: DisplayBlock) => block.id === 'load' ? 0 : block.id === 'fuel' ? 1
    : block.rows.some((row) => row.state === 'failing' || row.state === 'statement-failing') ? 2 : 3
  return props.blocks.filter((block) => !block.alternative).sort((a, b) => rank(a) - rank(b))
})

const { t } = useI18n()

</script>

<template>
  <!-- Print: plain tables so the PDF writer and the printer carry the same rows; no links, no unverified note (the pack states it once). -->
  <section v-if="print" class="decision-view-print" :aria-label="t('mbp.decision.title')" data-testid="decision-view-print">
    <section v-for="block in blocks" :key="block.id" :data-testid="`decision-block-${block.id}`">
      <h3>{{ block.title }}</h3>
      <p v-for="line in block.caption" :key="line">{{ line }}</p>
      <table>
        <tbody>
          <template v-for="row in block.rows" :key="row.id">
          <tr v-if="block.groupNotes?.[row.id]" class="decision-group-note"><td colspan="4">{{ block.groupNotes[row.id] }}</td></tr>
          <tr :class="{ 'briefing-warning': row.state === 'failing' || row.state === 'statement-failing' }" :data-state="row.state">
            <template v-if="row.state === 'ok' || row.state === 'failing'">
              <th>{{ row.label }}</th>
              <td>{{ row.value }}</td>
              <td>{{ row.limit }}</td>
              <td>{{ row.state === 'failing' ? t('mbp.decision.fails') : '' }}{{ row.difference }}</td>
            </template>
            <template v-else-if="row.state === 'statement-ok' || row.state === 'statement-failing' || row.state === 'missing'">
              <th>{{ row.label }}</th>
              <td colspan="3">{{ row.state === 'statement-failing' ? t('mbp.decision.fails') : '' }}{{ row.text }}</td>
            </template>
          </tr>
          </template>
        </tbody>
      </table>
    </section>
  </section>
  <section v-else class="decision-view" aria-labelledby="decision-view-heading" data-testid="decision-view">
    <h2 id="decision-view-heading" class="decision-view__title">{{ t('mbp.decision.title') }}</h2>
    <div id="decision-view-blocks" class="decision-view__blocks">
      <section
        v-for="block in screenBlocks"
        :key="block.id"
        class="decision-block"
        :aria-labelledby="`decision-block-${block.id}`"
        :data-testid="`decision-block-${block.id}`"
      >
        <h3 :id="`decision-block-${block.id}`" class="decision-block__title">{{ block.title }}</h3>
        <p v-for="line in block.caption" :key="line" class="decision-block__caption">{{ line }}</p>
        <DecisionRows :block="block" />
        <DecisionAlternatives v-if="block.id === 'runway' && alternatives.length" :blocks="alternatives" :typed="typed" @plan="$emit('plan', $event)" />
      </section>
    </div>
    <p class="decision-view__note">
      {{ t('mbp.decision.note') }}
    </p>
  </section>
</template>

<style scoped>
.decision-view {
  background: var(--color-surface-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-xl);
  box-shadow: var(--shadow-sm);
  padding: var(--space-5) var(--space-6);
}

.decision-view__title {
  margin: 0 0 var(--space-3);
  font-size: var(--text-lg);
}

.decision-view__blocks {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
  gap: var(--space-4);
  align-items: start;
}

.decision-block {
  display: flex;
  flex-direction: column;
  min-width: 0;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  padding: var(--space-3) var(--space-4);
}

.decision-block__title {
  margin: 0 0 var(--space-2);
  font-size: var(--text-base);
}

/* The caption follows the pairs, so the deciding values come first. */
.decision-block__caption {
  order: 1;
  margin: var(--space-2) 0 0;
  color: var(--color-text-secondary);
  font-size: var(--text-sm);
}

.decision-view__note {
  margin: var(--space-3) 0 0;
  color: var(--color-text-secondary);
  font-size: var(--text-sm);
}

/* Narrow screens: tight rows and the difference beside its label where it fits, so the tightest pair of
   every question fits the first screen. */
@media (max-width: 639px) {
  .decision-view {
    padding: var(--space-2);
  }

  .decision-view__title {
    margin-bottom: var(--space-2);
  }

  .decision-view__blocks {
    gap: var(--space-2);
  }

  .decision-block {
    padding: var(--space-1) var(--space-2);
  }

  /* Condition notes use the right padding too: one line also where the system font runs wider. */
  .decision-block :deep(.decision-group-note) {
    margin-right: calc(-1 * var(--space-2));
  }

  .decision-block__title {
    margin-bottom: 0;
  }

  .decision-block__caption {
    margin-top: var(--space-1);
  }
}
</style>
