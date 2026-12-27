<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '@/shared/i18n/translate'
import { formatMassConservative, formatMassLimitConservative, formatArm, getDecimalPrecision } from '@/core/logic/display-rounding'
import { PHASES, phaseLabel, type Phase, type InspectionFailure, type TableInspection } from '../services/poh-inspection'

const props = defineProps<{ tables: TableInspection | InspectionFailure | null }>()
const { t, n } = useI18n()
// The merged rows carry the unit in each value.
const ROWS = computed(() => [t('perf.bounds.mass'), t('perf.bounds.pressureAltitude'), t('perf.bounds.temperature')])
const COLUMNS = computed(() => [t('perf.bounds.massKg'), t('perf.bounds.pressureAltitudeFt'), t('perf.bounds.temperatureC')])
const decimal = (text: string) => (Number.isFinite(Number(text)) ? n(Number(text), { minimumFractionDigits: (text.split('.')[1] ?? '').length, maximumFractionDigits: (text.split('.')[1] ?? '').length }) : text)
const axis = ({ min, max }: { min: number; max: number }, unit: 'ft' | '°C') =>
  t('perf.bounds.range', { min: decimal(formatArm(min, getDecimalPrecision(unit))), max: decimal(formatArm(max, getDecimalPrecision(unit))), unit })
function ranges(phase: Phase) {
  const { mass, pressureAltitude, temperature } = (props.tables as TableInspection).bounds[phase]
  return [
    t('perf.bounds.range', { min: decimal(formatMassConservative(mass.min)), max: decimal(formatMassLimitConservative(mass.max)), unit: 'kg' }),
    axis(pressureAltitude, 'ft'),
    axis(temperature, '°C'),
  ]
}
// Raw bounds are compared: ranges that only round to the same text stay separate.
const shared = computed(() => {
  if (props.tables?.status !== 'ready') return false
  const { bounds } = props.tables
  return PHASES.every((phase) => JSON.stringify(bounds[phase]) === JSON.stringify(bounds[PHASES[0]]))
})
</script>

<template>
  <p v-if="tables?.status === 'blocked'" role="alert">{{ tables.message }}</p>
  <div v-else-if="tables?.status === 'ready'" class="bounds">
    <div class="table-scroll">
      <table v-if="shared" class="shared">
        <caption>{{ t('perf.bounds.allTables') }}</caption>
        <tbody>
          <tr v-for="(value, index) in ranges(PHASES[0])" :key="index">
            <th scope="row">{{ ROWS[index] }}</th>
            <td>{{ value }}</td>
          </tr>
        </tbody>
      </table>
      <table v-else class="per-table">
        <thead><tr><th scope="col">{{ t('perf.bounds.table') }}</th><th v-for="column in COLUMNS" :key="column" scope="col">{{ column }}</th></tr></thead>
        <tbody>
          <tr v-for="phase in PHASES" :key="phase">
            <th scope="row">{{ phaseLabel(phase) }}</th>
            <td v-for="(value, index) in ranges(phase)" :key="index" :data-label="`${ROWS[index]}: `">{{ value }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<style scoped>
.bounds { min-width: 0; }
.table-scroll { overflow-x: auto; }
table { border-collapse: collapse; width: 100%; }
caption { font-weight: bold; text-align: left; padding-bottom: .4rem; }
th, td { border: 1px solid var(--color-border); padding: .4rem .6rem; text-align: left; }
@media (max-width: 600px) {
  .per-table thead { position: absolute; clip-path: inset(50%); width: 1px; height: 1px; overflow: hidden; }
  .per-table :is(tr, th, td) { display: block; }
  .per-table td::before { font-weight: bold; }
  .per-table td::before { content: attr(data-label); }
}
p { margin: 0; line-height: 1.6; }
[role="alert"] { padding: .75rem; border-left: 4px solid var(--color-warning, #ba7b24); }
</style>
