<script setup lang="ts">
import { computed } from 'vue'
import type { FuelLoad, FuelRangeLimit } from '@/core/logic/fuel-range'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import { useI18n } from '@/shared/i18n/translate'
import { localNumbers } from '../services/fuel-text'
import type { FuelPlanning } from '../services/use-fuel-planning'
import { useFuelRange } from '../services/use-fuel-range'

const props = defineProps<{ planning: FuelPlanning; runwayFails?: boolean }>()
const { t } = useI18n()
const store = useMassBalanceStore()
const range = useFuelRange(props.planning)

const UNIT_LABELS: Record<string, string> = { kg: 'kg', lb: 'lb', L: 'L', USG: 'US gal', gal: 'US gal', IMPgal: 'Imp gal' }
const name = (index: number | undefined) => (index === undefined ? '' : store.aircraft?.loadPoints[index]?.name ?? '')

const view = computed(() => {
  const result = range.value
  if (!result) return null
  if (!result.ok) return { lines: [t('fuel.range.missing', { input: t(`fuel.range.input.${result.missing}`) })] }
  const amount = (value: number) => `${localNumbers(String(value))} ${UNIT_LABELS[result.unit] ?? result.unit}`
  const limit = (at: FuelRangeLimit) => t(`fuel.range.limit.${at.kind}`, { name: name(at.station) }).trim()
  const loads = (load: FuelLoad) => load.loads.map((tank) => `${name(tank.index)} ${amount(tank.load)}`).join(' + ')
  const needed = amount(result.needed)
  const { max, min, maxLimit } = result
  const lines = [!max
    ? t('fuel.range.none', { needed, limit: limit(maxLimit) })
    : min
      ? t('fuel.range.both', { needed, min: amount(min.total), minLimit: limit(min.limit), max: amount(max.total), limit: limit(maxLimit) })
      : t('fuel.range.line', { needed, max: amount(max.total), limit: limit(maxLimit) })]
  const notes: string[] = []
  if (max && max.loads.length > 1) notes.push(t('fuel.range.split', { loads: loads(max) }))
  if (min && min.loads.length > 1) notes.push(t('fuel.range.splitMin', { loads: loads(min) }))
  if (result.unusable > 0) notes.push(t('fuel.range.unusable', { amount: amount(result.unusable) }))
  const unlimited = (max?.loads ?? []).filter((tank) => store.aircraft?.loadPoints[tank.index]?.operationalLimit == null)
  if (unlimited.length) notes.push(t('fuel.range.noCapacity', { tanks: unlimited.map((tank) => name(tank.index)).join(', ') }))
  if (max && props.runwayFails) notes.push(t('fuel.range.runway'))
  return { lines: [...lines, ...notes] }
})
</script>

<template>
  <div v-if="view" class="fuel-range" data-testid="fuel-range" aria-live="polite">
    <p v-for="(line, i) in view.lines" :key="line" :class="i === 0 ? 'fuel-range__line' : 'fuel-range__note'">{{ line }}</p>
  </div>
</template>

<style scoped>
.fuel-range { min-width: 0; }
.fuel-range p { margin: 0; line-height: 1.5; overflow-wrap: anywhere; }
.fuel-range__line { font-weight: 600; font-variant-numeric: tabular-nums; }
.fuel-range__note { font-size: var(--text-sm); color: var(--color-text-secondary); }
</style>
