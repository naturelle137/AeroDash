<script setup lang="ts">
import { computed, nextTick } from 'vue'
import type { ManualRunwayRecord } from '@/core/logic/manual-runway'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import type { DisplayBlock } from '../services/decision-view-format'

/** The rows of one decision block, shared by the Summary and the answer lines. */
const props = defineProps<{ block: DisplayBlock; answer?: boolean }>()

const prefix = computed(() => (props.answer ? 'answer' : 'decision'))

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
  <ul class="decision-rows" :class="{ 'decision-rows--compact': answer }">
    <template v-for="row in block.rows" :key="row.id">
    <li v-if="block.groupNotes?.[row.id]" class="decision-group-note" :data-testid="`${prefix}-conditions-${block.id}-${row.id}`">{{ block.groupNotes[row.id] }}</li>
    <li
      class="decision-row"
      :class="`decision-row--${row.state}`"
      :data-testid="`${prefix}-row-${block.id}-${row.id}`"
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
</template>

<style scoped>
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

.decision-row__label,
.decision-row__text,
.decision-row__difference {
  grid-column: 1 / -1;
}

@media (max-width: 639px) {
  .decision-rows {
    gap: 0;
  }

  .decision-group-note {
    font-size: var(--text-xs);
    font-weight: 500;
    /* One line also where the system font runs wider. */
    letter-spacing: -0.01em;
  }

  .decision-row {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0 var(--space-2);
    padding: 2px var(--space-1);
    line-height: 1.3;
  }

  .decision-rows:not(.decision-rows--compact) .decision-row__difference {
    order: 1;
    margin-left: auto;
  }

  /* Value and limit always start their own line. */
  .decision-rows:not(.decision-rows--compact) .decision-row--ok::before,
  .decision-rows:not(.decision-rows--compact) .decision-row--failing::before {
    content: '';
    order: 2;
    flex-basis: 100%;
  }

  .decision-rows:not(.decision-rows--compact) .decision-row__value,
  .decision-rows:not(.decision-rows--compact) .decision-row__limit {
    order: 3;
  }
}

/* Neighbouring links to inputs keep the spacing between touch targets. */
.decision-row--missing + .decision-row--missing {
  margin-top: var(--space-2);
}

/* Answer lines: label, value, limit and difference share a line where they fit. */
.decision-rows--compact {
  gap: 2px;
}

.decision-rows--compact .decision-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-start;
  gap: 0 var(--space-3);
  align-items: baseline;
  padding: 2px var(--space-2);
  line-height: 1.35;
}
</style>
