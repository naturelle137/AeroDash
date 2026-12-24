<script setup lang="ts">
import { nextTick } from 'vue'
import type { ManualRunwayRecord } from '@/core/logic/manual-runway'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import { useI18n } from '@/shared/i18n/translate'
import type { DisplayBlock } from '../services/decision-view-format'

defineProps<{ blocks: readonly DisplayBlock[]; print?: boolean }>()

const { t } = useI18n()

/** Focuses the input a missing row names, or its section when the input has no id of its own. */
async function goTo(anchor: string, runway?: ManualRunwayRecord): Promise<void> {
  // A runway other than the current one is opened for editing first, so that its field exists.
  if (runway) {
    if (!useManualRunwayStore().editLibrary(runway)) return
    await nextTick()
  }
  const target = document.getElementById(anchor)
  if (!target) return
  // The input may sit in a closed fold such as More tools.
  for (let fold = target.closest('details'); fold; fold = fold.parentElement?.closest('details') ?? null) fold.open = true
  target.scrollIntoView({ block: 'center' })
  if (target instanceof HTMLElement && /^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(target.tagName)) target.focus()
}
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
        v-for="block in blocks"
        :key="block.id"
        class="decision-block"
        :aria-labelledby="`decision-block-${block.id}`"
        :data-testid="`decision-block-${block.id}`"
      >
        <h3 :id="`decision-block-${block.id}`" class="decision-block__title">{{ block.title }}</h3>
        <p v-for="line in block.caption" :key="line" class="decision-block__caption">{{ line }}</p>
        <ul class="decision-rows">
          <template v-for="row in block.rows" :key="row.id">
          <li v-if="block.groupNotes?.[row.id]" class="decision-group-note" :data-testid="`decision-conditions-${block.id}-${row.id}`">{{ block.groupNotes[row.id] }}</li>
          <li
            class="decision-row"
            :class="`decision-row--${row.state}`"
            :data-testid="`decision-row-${block.id}-${row.id}`"
            :data-state="row.state"
          >
            <span class="decision-row__label">{{ row.label }}</span>
            <template v-if="row.state === 'ok' || row.state === 'failing'">
              <span class="decision-row__value">{{ row.value }}</span>
              <span class="decision-row__limit">{{ row.limit }}</span>
              <span class="decision-row__difference">
                <span v-if="row.state === 'failing'" aria-hidden="true">✕ </span>{{ row.difference }}
              </span>
            </template>
            <template v-else-if="row.state === 'missing'">
              <span class="decision-row__text">
                <RouterLink v-if="row.input.to" :to="row.input.to">{{ row.text }}</RouterLink>
                <a v-else :href="`#${row.input.anchor}`" @click.prevent="goTo(row.input.anchor, row.input.runway)">{{ row.text }}</a>
              </span>
            </template>
            <span v-else-if="row.state === 'statement-ok' || row.state === 'statement-failing'" class="decision-row__text">
              <span v-if="row.state === 'statement-failing'" aria-hidden="true">✕ </span>{{ row.text }}
            </span>
          </li>
          </template>
        </ul>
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
  min-width: 0;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  padding: var(--space-3) var(--space-4);
}

.decision-block__title {
  margin: 0 0 var(--space-2);
  font-size: var(--text-base);
}

.decision-block__caption {
  margin: 0 0 var(--space-2);
  color: var(--color-text-secondary);
  font-size: var(--text-sm);
}

.decision-rows {
  display: grid;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.decision-group-note {
  margin-top: var(--space-1);
  color: var(--color-text-secondary);
  font-size: var(--text-sm);
  font-weight: 600;
  overflow-wrap: anywhere;
}

.decision-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0 var(--space-3);
  padding: var(--space-2);
  border-left: 4px solid transparent;
  border-radius: var(--radius-md);
  font-size: var(--text-sm);
  overflow-wrap: anywhere;
}

.decision-row__label {
  font-weight: 600;
}

.decision-row__value {
  font-variant-numeric: tabular-nums;
}

.decision-row__limit {
  color: var(--color-text-secondary);
}

.decision-row--failing,
.decision-row--statement-failing {
  border-left-color: var(--color-critical);
  background: color-mix(in srgb, var(--color-critical) 10%, transparent);
}

.decision-row--failing .decision-row__difference,
.decision-row--statement-failing .decision-row__text {
  color: var(--color-critical);
  font-weight: 700;
}

.decision-row--missing .decision-row__text {
  color: var(--color-text-secondary);
}

.decision-row--missing a {
  display: inline-flex;
  align-items: center;
  min-width: 44px;
  min-height: 44px;
  color: inherit;
  text-decoration: underline;
}

.decision-view__note {
  margin: var(--space-3) 0 0;
  color: var(--color-text-secondary);
  font-size: var(--text-sm);
}

.decision-row__label,
.decision-row__text,
.decision-row__difference {
  grid-column: 1 / -1;
}

/* Narrow screens: tight rows, the difference beside its label where it fits, and the caption below
   the pairs, so the tightest pair of every question fits the first screen. */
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
    display: flex;
    flex-direction: column;
    padding: var(--space-1) var(--space-2);
  }

  .decision-block__title {
    margin-bottom: 0;
  }

  .decision-block__caption {
    order: 1;
    margin: var(--space-1) 0 0;
  }

  .decision-rows {
    gap: 0;
  }

  .decision-row {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0 var(--space-2);
    padding: 2px var(--space-1);
    line-height: 1.3;
  }

  /* Stacked missing-input links keep the 8 px touch spacing. */
  .decision-row--missing + .decision-row--missing {
    margin-top: var(--space-1);
  }

  .decision-row__difference {
    order: 1;
    margin-left: auto;
  }

  /* Value and limit always start their own line. */
  .decision-row--ok::before,
  .decision-row--failing::before {
    content: '';
    order: 2;
    flex-basis: 100%;
  }

  .decision-row__value,
  .decision-row__limit {
    order: 3;
  }
}
</style>
