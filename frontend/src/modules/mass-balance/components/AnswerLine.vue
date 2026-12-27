<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '@/shared/i18n/translate'
import type { DisplayBlock } from '../services/decision-view-format'
import DecisionAlternatives from './DecisionAlternatives.vue'
import DecisionRows from './DecisionRows.vue'

/** The answer that ends a step: the Summary's own blocks, shown again where their inputs are. */
const props = defineProps<{ blocks: readonly DisplayBlock[]; typed?: boolean }>()
defineEmits<{ plan: [id: string] }>()
const shown = computed(() => props.blocks.filter((block) => !block.alternative))
const alternatives = computed(() => props.blocks.filter((block) => block.alternative))

const { t } = useI18n()
</script>

<template>
  <section
    v-for="block in shown"
    :key="block.id"
    class="answer-line"
    :aria-label="t('mbp.answer.label', { block: block.title })"
    :data-testid="`answer-${block.id}`"
  >
    <h3 class="answer-line__title">{{ block.title }}</h3>
    <p v-for="line in block.caption" :key="line" class="answer-line__caption">{{ line }}</p>
    <DecisionRows :block="block" answer />
    <DecisionAlternatives v-if="block.id === 'runway' && alternatives.length" :blocks="alternatives" :typed="typed" answer @plan="$emit('plan', $event)" />
  </section>
</template>

<style scoped>
.answer-line {
  min-width: 0;
  margin-top: var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  padding: var(--space-2) var(--space-3);
}

.answer-line__title {
  margin: 0 0 var(--space-1);
  font-size: var(--text-sm);
}

.answer-line__caption {
  margin: 0 0 var(--space-1);
  color: var(--color-text-secondary);
  font-size: var(--text-sm);
}
</style>
