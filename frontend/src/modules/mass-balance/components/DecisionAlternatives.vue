<script setup lang="ts">
import { reactive } from 'vue'
import { useI18n } from '@/shared/i18n/translate'
import type { DisplayBlock, DisplayRow } from '../services/decision-view-format'
import DecisionRows from './DecisionRows.vue'

/** The departure's other runway directions: one entry each with its tightest pair, opening to all rows. */
defineProps<{ blocks: readonly DisplayBlock[]; answer?: boolean; typed?: boolean }>()
const emit = defineEmits<{ plan: [id: string] }>()

const { t } = useI18n()
const open = reactive(new Set<string>())
// Keyed by designator: block ids are positions, which shift when another runway is planned.
function toggle(name: string): void {
  if (!open.delete(name)) open.add(name)
}

const tightest = (block: DisplayBlock): DisplayRow => block.rows.find((row) => row.id === block.alternative!.tightestRowId)!
const failing = (row: DisplayRow) => row.state === 'failing' || row.state === 'statement-failing'
const SHORT: Readonly<Record<string, string>> = { tor: 'TOR', tod: 'TOD' }
const shortLabel = (row: DisplayRow) => SHORT[row.id] ?? row.label
/** The closed entry: the outcome on its first line, the pair it comes from on the second. */
function summary(row: DisplayRow): { outcome: string; pair: string } {
  if ('text' in row) return { outcome: '', pair: `${shortLabel(row)} ${row.text}` }
  return { outcome: row.difference, pair: `${shortLabel(row)} ${row.value} · ${row.limit}` }
}
/** A closed entry would otherwise read as complete while another of its takeoff rows cannot be computed. */
function alsoMissing(block: DisplayBlock): string[] {
  const rows = block.rows.filter((row) => row.state === 'missing' && row.id !== block.alternative!.tightestRowId)
  return [...new Set(rows.map((row) => row.id.startsWith('obstacle-') ? t('mbp.decision.other.obstacleOpen') : t('mbp.decision.other.rowMissing', { label: shortLabel(row) })))]
}
const prefix = (answer: boolean | undefined) => (answer ? 'answer' : 'decision')
</script>

<template>
  <section class="alternatives" :aria-label="t('mbp.decision.other.heading')" :data-testid="`${prefix(answer)}-other-directions`">
    <h4 class="alternatives__title">{{ t('mbp.decision.other.heading') }}</h4>
    <p v-if="typed" class="alternatives__note">{{ t('mbp.decision.other.withoutTyped') }}</p>
    <ul>
      <li v-for="block in blocks" :key="block.id" :data-testid="`${prefix(answer)}-direction-${block.alternative!.name}`">
        <div class="alternatives__line" :class="{ 'alternatives__line--failing': failing(tightest(block)) }">
          <button type="button" class="alternatives__toggle" :aria-expanded="open.has(block.alternative!.name)" @click="toggle(block.alternative!.name)">
            <span aria-hidden="true">{{ open.has(block.alternative!.name) ? '▾' : '▸' }}</span>
            <span>
              <span class="alternatives__outcome">
                <strong>{{ t('mbp.decision.other.runway', { name: block.alternative!.name }) }}</strong>
                <span v-if="failing(tightest(block))" aria-hidden="true"> ✕</span>
                {{ summary(tightest(block)).outcome }}
              </span>
              {{ [summary(tightest(block)).pair, ...alsoMissing(block)].join(' · ') }}
            </span>
          </button>
          <button type="button" class="alternatives__plan" :aria-label="t('mbp.decision.other.planLabel', { name: block.alternative!.name })" @click="emit('plan', block.id)">{{ t('mbp.decision.other.plan') }}</button>
        </div>
        <div v-if="open.has(block.alternative!.name)" class="alternatives__rows">
          <DecisionRows :block="block" :answer="answer" />
          <p v-for="line in block.caption" :key="line" class="alternatives__note">{{ line }}</p>
        </div>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.alternatives {
  margin-top: var(--space-2);
  min-width: 0;
}

.alternatives__title {
  margin: 0 0 var(--space-1);
  font-size: var(--text-sm);
}

.alternatives__note {
  margin: var(--space-1) 0 0;
  color: var(--color-text-secondary);
  font-size: var(--text-sm);
}

.alternatives ul {
  display: grid;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.alternatives__line {
  display: flex;
  align-items: stretch;
  gap: var(--space-2);
  border-left: 4px solid transparent;
  border-radius: var(--radius-md);
}

.alternatives__line--failing {
  border-left-color: var(--color-critical);
  background: color-mix(in srgb, var(--color-critical) 10%, transparent);
}

.alternatives__line--failing .alternatives__toggle {
  color: var(--color-critical);
  font-weight: 700;
}

.alternatives button {
  min-height: 44px;
  margin: 0;
  font-size: var(--text-sm);
}

.alternatives__toggle {
  display: flex;
  flex: 1;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
  padding: 2px var(--space-1);
  border: 0;
  background: none;
  color: var(--color-text-primary);
  font-weight: 400;
  text-align: left;
  overflow-wrap: anywhere;
}

.alternatives__outcome {
  display: block;
}

.alternatives__plan {
  flex: 0 0 8rem;
  padding: 2px var(--space-2);
  line-height: 1.25;
  border: 1px solid var(--color-primary);
  border-radius: var(--radius-md);
  background: var(--color-surface-card);
  color: var(--color-primary);
  font-weight: 600;
}

@media (max-width: 639px) {
  .alternatives button {
    font-size: var(--text-xs);
  }

  .alternatives__plan {
    flex-basis: 6rem;
  }
}
</style>
