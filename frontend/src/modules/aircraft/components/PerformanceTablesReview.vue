<script setup lang="ts">
import { computed } from 'vue'
import { LEGACY_PERFORMANCE_UNITS, normalizePerformanceTable } from '@/core/adapters/performance-source-units'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import { useI18n } from '@/shared/i18n/translate'
import type { AircraftProfile } from '@/core/adapters/aircraft.schema'
const props = defineProps<{ profile: AircraftProfile }>()
const { t, n } = useI18n()
const num = (value: number): string => n(value, { maximumFractionDigits: 8 })
type Table = NonNullable<AircraftProfile['performanceProfiles']>[number]
const facts: ((table: Table) => string)[] = [
  ({ sourceUnits: units }) => units
    ? t('tbl.review.fact.units', { mass: units.mass, pa: units.pressureAltitude, temp: units.temperature, distance: units.distance })
    : t('tbl.review.fact.legacy'),
  (table) => t(table.extrapolation === 'prohibited' ? 'tbl.review.fact.extrapProhibited' : 'tbl.review.fact.extrapAllowed'),
  (table) => typeof table.sourceReference === 'string' ? t('tbl.review.fact.reference', { reference: table.sourceReference }) : t('tbl.review.fact.referenceMissing'),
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
    <summary>{{ t('tbl.review.title') }}</summary>
    <p>{{ t('tbl.review.intro') }}</p>
    <p v-if="!profile.performanceProfiles?.length">{{ t('tbl.review.none') }}</p>
    <div v-if="profile.performanceProfiles?.length" class="review-help">
      <p>{{ t('tbl.review.phases') }} <InfoPopover term="fleetTablePhase" /></p>
      <p>{{ t('tbl.review.points') }} <InfoPopover term="fleetTablePoints" /></p>
      <p>{{ t('tbl.review.units') }} <InfoPopover term="fleetTableUnits" /></p>
    </div>
    <p v-for="line in grouped.shared" :key="line">{{ line }}</p>
    <details v-for="(table, index) in profile.performanceProfiles" :key="index">
      <summary>{{ t('tbl.review.tableSummary', { phase: table.flightPhase, count: table.dataPoints.length }) }}</summary>
      <p v-for="line in grouped.own[index]" :key="line">{{ line }}</p>
      <div v-if="normalizePerformanceTable(table).status === 'failure'">
        <p role="alert">{{ t('tbl.review.invalid') }}</p>
        <InfoPopover term="fleetTableUnavailable" :context="table.flightPhase" />
      </div>
      <div class="table-scroll" tabindex="0" :aria-label="t('tbl.review.sourcePointsAria', { phase: table.flightPhase })">
        <table>
          <caption>{{ t('tbl.review.captionSource') }}</caption>
          <thead><tr>
            <th scope="col">{{ t('tbl.review.col.point') }}</th>
            <th>{{ t('tbl.review.col.mass', { unit: (table.sourceUnits ?? LEGACY_PERFORMANCE_UNITS).mass }) }}</th>
            <th>{{ t('tbl.review.col.pressureAltitude', { unit: (table.sourceUnits ?? LEGACY_PERFORMANCE_UNITS).pressureAltitude }) }}</th>
            <th>{{ t('tbl.review.col.temperature', { unit: (table.sourceUnits ?? LEGACY_PERFORMANCE_UNITS).temperature }) }}</th>
            <th>{{ t('tbl.review.col.distance', { unit: (table.sourceUnits ?? LEGACY_PERFORMANCE_UNITS).distance }) }}</th>
          </tr></thead>
          <tbody><tr v-for="(point, row) in table.dataPoints" :key="row">
            <th scope="row">{{ row + 1 }}</th><td>{{ num(point.mass) }}</td><td>{{ num(point.pressureAltitude) }}</td>
            <td>{{ num(point.temperature) }}</td><td>{{ num(point.distance) }}</td>
          </tr></tbody>
        </table>
      </div>
      <div class="table-scroll" tabindex="0" :aria-label="t('tbl.review.normalizedPointsAria', { phase: table.flightPhase })">
        <table>
          <caption>{{ t('tbl.review.captionNormalized') }}</caption>
          <thead><tr><th scope="col">{{ t('tbl.review.col.point') }}</th><th>{{ t('tbl.review.col.mass', { unit: 'kg' }) }}</th><th>{{ t('tbl.review.col.pressureAltitude', { unit: 'ft' }) }}</th><th>{{ t('tbl.review.col.temperature', { unit: '°C' }) }}</th><th>{{ t('tbl.review.col.distance', { unit: 'm' }) }}</th></tr></thead>
          <tbody><tr v-for="(point, row) in normalizedPoints(table)" :key="row">
            <th scope="row">{{ row + 1 }}</th><td>{{ num(point.mass) }}</td><td>{{ num(point.pressureAltitude) }}</td>
            <td>{{ num(point.temperature) }}</td><td>{{ num(point.distance) }}</td>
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
