<template>
  <section class="wind-limits-summary" :aria-label="t('fpx.wind.aria')">
    <div class="wind-limits-summary__header">
      <h3 class="wind-limits-summary__title">
        {{ t('fpx.wind.title') }}
        <span class="wind-limits-summary__tag">{{ t('fpx.wind.tag') }}</span>
      </h3>
      <InfoPopover term="windLimitsSummary" />
    </div>

    <ul v-if="sortedLimits.length > 0" class="wind-limits-summary__list">
      <li
        v-for="(wl, idx) in sortedLimits"
        :key="idx"
        class="wind-limits-summary__item"
        :class="`wind-limits-summary__item--${wl.classification.toLowerCase()}`"
      >
        <span class="wind-limits-summary__component">{{ componentLabel(wl.component) }}</span>
        <span class="wind-limits-summary__value">{{ n(wl.value) }} {{ windLimitUnit(wl) }}<span v-if="preferred !== windLimitUnit(wl)" class="wind-limits-summary__converted"> ({{ converted(wl) }} {{ preferred }})</span></span>
        <span class="wind-limits-summary__classification">{{ classificationLabel(wl.classification) }}</span>
      </li>
    </ul>

    <p v-else class="wind-limits-summary__empty">
      {{ t('fpx.wind.empty') }}
    </p>

    <p class="wind-limits-summary__note">
      {{ t('fpx.wind.note') }}
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '@/shared/i18n/translate'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import type { AircraftProfileWindLimit } from '@/core/adapters/aircraft.schema'
import { windLimitToDisplay } from '@/core/logic/unit-preferences'
import { windLimitKnots, windLimitUnit } from '@/core/logic/wind-limits'
import type { MessageKey } from '@/shared/i18n/catalogue'
import { useLoadedUnitPreferences } from '@/modules/performance/stores/unit-preferences.store'

const { t, n } = useI18n()
const units = useLoadedUnitPreferences()
const preferred = computed(() => units.preferences.windSpeed)
const converted = (limit: AircraftProfileWindLimit) => n(windLimitToDisplay(windLimitKnots(limit), preferred.value), { minimumFractionDigits: 1, maximumFractionDigits: 1 })


type Component = AircraftProfileWindLimit['component']
type Classification = AircraftProfileWindLimit['classification']

const props = defineProps<{
  windLimits?: AircraftProfileWindLimit[]
}>()

const COMPONENT_LABELS: Record<Component, MessageKey> = {
  MaxCrosswind: 'fpx.wind.crosswind',
  MaxTailwind: 'fpx.wind.tailwind',
  MaxTotalWind: 'fpx.wind.totalWind',
  MaxGust: 'fpx.wind.gust',
}

// Crosswind is the value pilots check most often, so pin it first; the rest
// follow the POH-conventional order.
const COMPONENT_ORDER: readonly Component[] = [
  'MaxCrosswind',
  'MaxTailwind',
  'MaxTotalWind',
  'MaxGust',
]

const sortedLimits = computed<AircraftProfileWindLimit[]>(() =>
  [...(props.windLimits ?? [])].sort(
    (a, b) => COMPONENT_ORDER.indexOf(a.component) - COMPONENT_ORDER.indexOf(b.component),
  ),
)

function componentLabel(component: Component): string {
  return t(COMPONENT_LABELS[component])
}

function classificationLabel(classification: Classification): string {
  return t(classification === 'Limit' ? 'fpx.wind.limit' : 'fpx.wind.demonstrated')
}
</script>

<style scoped>
.wind-limits-summary {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
  padding: 0.625rem 0.75rem;
  border: 1px solid var(--color-border, #e5e7eb);
  border-radius: 6px;
  background: var(--color-surface-alt, #f9fafb);
}

.wind-limits-summary__header {
  display: grid;
  /* The flexible second column absorbs the opened text, so the button never moves. */
  grid-template-columns: auto 1fr;
  align-items: center;
  justify-items: start;
  column-gap: 0.25rem;
}

/* Button stays beside the heading; the opened text takes its own row. */
.wind-limits-summary__header :deep(.info-popover) {
  display: contents;
}

.wind-limits-summary__header :deep(.info-popover__body) {
  grid-column: 1 / -1;
}

.wind-limits-summary__title {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.9375rem;
  font-weight: 600;
  color: var(--color-text, #111827);
}

.wind-limits-summary__tag {
  font-size: 0.6875rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  padding: 0.0625rem 0.375rem;
  border-radius: 999px;
  background: var(--color-surface, #ffffff);
  border: 1px solid var(--color-border, #d1d5db);
  color: var(--color-text-secondary, #6b7280);
}

.wind-limits-summary__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.wind-limits-summary__item {
  display: grid;
  grid-template-columns: minmax(90px, 1fr) auto minmax(140px, 1fr);
  gap: 0.5rem;
  align-items: baseline;
  font-size: 0.875rem;
  color: var(--color-text, #111827);
}

.wind-limits-summary__component {
  font-weight: 500;
}

.wind-limits-summary__value {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}

.wind-limits-summary__converted {
  font-weight: 400;
}

.wind-limits-summary__classification {
  font-size: 0.8125rem;
  color: var(--color-text-secondary, #6b7280);
}

.wind-limits-summary__item--limit .wind-limits-summary__classification {
  color: var(--color-critical, #b91c1c);
  font-weight: 500;
}

.wind-limits-summary__empty {
  margin: 0;
  font-size: 0.8125rem;
  color: var(--color-text-secondary, #6b7280);
}

.wind-limits-summary__note {
  margin: 0;
  font-size: 0.75rem;
  color: var(--color-text-secondary, #6b7280);
  font-style: italic;
}
</style>
