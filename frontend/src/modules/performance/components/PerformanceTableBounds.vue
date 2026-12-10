<script setup lang="ts">
import { computed } from 'vue'
import { formatMassConservative, formatMassLimitConservative, formatArm, getDecimalPrecision } from '@/core/logic/display-rounding'
import { PHASES, PHASE_INFO, type Phase, type InspectionFailure, type TableInspection } from '../services/poh-inspection'

const props = defineProps<{ tables: TableInspection | InspectionFailure | null }>()
// The merged rows carry the unit in each value.
const ROWS = ['Mass', 'Pressure altitude', 'Temperature']
const COLUMNS = ['Mass (kg)', 'Pressure altitude (ft)', 'Temperature (°C)']
const axis = ({ min, max }: { min: number; max: number }, unit: 'ft' | '°C') =>
  `${formatArm(min, getDecimalPrecision(unit))} to ${formatArm(max, getDecimalPrecision(unit))} ${unit}`
function ranges(phase: Phase) {
  const { mass, pressureAltitude, temperature } = (props.tables as TableInspection).bounds[phase]
  return [
    `${formatMassConservative(mass.min)} to ${formatMassLimitConservative(mass.max)} kg`,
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
        <caption>All four tables</caption>
        <tbody>
          <tr v-for="(value, index) in ranges(PHASES[0])" :key="index">
            <th scope="row">{{ ROWS[index] }}</th>
            <td>{{ value }}</td>
          </tr>
        </tbody>
      </table>
      <table v-else class="per-table">
        <thead><tr><th scope="col">Table</th><th v-for="column in COLUMNS" :key="column" scope="col">{{ column }}</th></tr></thead>
        <tbody>
          <tr v-for="phase in PHASES" :key="phase">
            <th scope="row">{{ PHASE_INFO[phase].label }}</th>
            <td v-for="(value, index) in ranges(phase)" :key="index">{{ value }}</td>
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
  .per-table td:nth-child(2)::before { content: 'Mass: '; }
  .per-table td:nth-child(3)::before { content: 'Pressure altitude: '; }
  .per-table td:nth-child(4)::before { content: 'Temperature: '; }
}
p { margin: 0; line-height: 1.6; }
[role="alert"] { padding: .75rem; border-left: 4px solid var(--color-warning, #ba7b24); }
</style>
