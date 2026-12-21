<script setup lang="ts">
import { computed } from 'vue'
import { LEGACY_PERFORMANCE_UNITS, normalizePerformanceTable } from '@/core/adapters/performance-source-units'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import type { AircraftProfile } from '@/core/adapters/aircraft.schema'
const props = defineProps<{ profile: AircraftProfile }>()
type Table = NonNullable<AircraftProfile['performanceProfiles']>[number]
const facts: ((table: Table) => string)[] = [
  ({ sourceUnits: units }) => units
    ? `Declared source units: ${units.mass} / ${units.pressureAltitude} / ${units.temperature} / ${units.distance}.`
    : 'Legacy undeclared table: explicit kg / ft / °C / m contract, independent of M&B sourceUnit.',
  (table) => `Extrapolation: ${table.extrapolation === 'prohibited' ? 'Prohibited by source; blocked.' : 'Software estimate permitted unless the source prohibits it.'}`,
  (table) => `Source reference: ${table.sourceReference ?? 'Not supplied — check the applicable POH/AFM and record its revision at verification.'}`,
]
// A fact identical across all tables is stated once above them; otherwise each table states its own.
const grouped = computed(() => {
  const tables = props.profile.performanceProfiles ?? []
  const isShared = facts.map((fact) => new Set(tables.map(fact)).size === 1)
  return {
    shared: facts.filter((_, i) => isShared[i]).map((fact) => fact(tables[0]!)),
    own: tables.map((table) => facts.filter((_, i) => !isShared[i]).map((fact) => fact(table))),
  }
})
function normalizedPoints(table: Table) {
  const result = normalizePerformanceTable(table)
  return result.status === 'success' ? result.table.dataPoints : []
}
</script>

<template>
  <details class="table-review">
    <summary>Review imported performance tables</summary>
    <p>Compare every point and table condition against the applicable POH/AFM before verifying.
      Verification records your review; it does not certify the data.</p>
    <p v-if="!profile.performanceProfiles?.length">No performance tables supplied. Enter them in the aircraft
      editor under “Performance Tables”, or import an exchange JSON with sourced performanceProfiles as a new Draft.</p>
    <div v-if="profile.performanceProfiles?.length" class="review-help">
      <p>Flight phases <InfoPopover term="fleetTablePhase" /></p>
      <p>Source and normalized points <InfoPopover term="fleetTablePoints" /></p>
      <p>Source units <InfoPopover term="fleetTableUnits" /></p>
    </div>
    <p v-for="line in grouped.shared" :key="line">{{ line }}</p>
    <details v-for="(table, index) in profile.performanceProfiles" :key="index">
      <summary>{{ table.flightPhase }} — {{ table.dataPoints.length }} points</summary>
      <p v-for="line in grouped.own[index]" :key="line">{{ line }}</p>
      <div v-if="normalizePerformanceTable(table).status === 'failure'">
        <p role="alert">Invalid source units or values; lookup unavailable.</p>
        <InfoPopover term="fleetTableUnavailable" :context="table.flightPhase" />
      </div>
      <div class="table-scroll" tabindex="0" :aria-label="`${table.flightPhase} source points`">
        <table>
          <caption>Original source values</caption>
          <thead><tr>
            <th scope="col">Point</th>
            <th>Mass ({{ (table.sourceUnits ?? LEGACY_PERFORMANCE_UNITS).mass }})</th>
            <th>Pressure altitude ({{ (table.sourceUnits ?? LEGACY_PERFORMANCE_UNITS).pressureAltitude }})</th>
            <th>Temperature ({{ (table.sourceUnits ?? LEGACY_PERFORMANCE_UNITS).temperature }})</th>
            <th>Distance ({{ (table.sourceUnits ?? LEGACY_PERFORMANCE_UNITS).distance }})</th>
          </tr></thead>
          <tbody><tr v-for="(point, row) in table.dataPoints" :key="row">
            <th scope="row">{{ row + 1 }}</th><td>{{ point.mass }}</td><td>{{ point.pressureAltitude }}</td>
            <td>{{ point.temperature }}</td><td>{{ point.distance }}</td>
          </tr></tbody>
        </table>
      </div>
      <div class="table-scroll" tabindex="0" :aria-label="`${table.flightPhase} normalized points`">
        <table>
          <caption>Normalized lookup values</caption>
          <thead><tr><th scope="col">Point</th><th>Mass (kg)</th><th>Pressure altitude (ft)</th><th>Temperature (°C)</th><th>Distance (m)</th></tr></thead>
          <tbody><tr v-for="(point, row) in normalizedPoints(table)" :key="row">
            <th scope="row">{{ row + 1 }}</th><td>{{ point.mass }}</td><td>{{ point.pressureAltitude }}</td>
            <td>{{ point.temperature }}</td><td>{{ point.distance }}</td>
          </tr></tbody>
        </table>
      </div>
    </details>
  </details>
</template>

<style scoped>
.table-review { margin-top: .75rem; max-width: 100%; }
summary { cursor: pointer; padding: .5rem 0; min-height: 44px; }
p { line-height: 1.5; overflow-wrap: anywhere; }
.table-scroll { overflow-x: auto; max-width: 100%; }
table { border-collapse: collapse; width: 100%; font-size: .875rem; }
th, td { text-align: left; padding: .5rem; border-bottom: 1px solid var(--color-border); }
</style>
