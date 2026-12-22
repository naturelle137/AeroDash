<template>
  <div class="perf-section">
    <p class="section-intro">
      Enter the performance tables of your aircraft's POH/AFM. AeroDash supplies no values: copy
      each table exactly as printed, declare its units, and compare the rendered table with the manual.
      This step is optional; without tables, Flight Prep cannot calculate distances, and without the climb table it cannot estimate the height at obstacles.
      Editing a verified profile returns it to Draft; verify it again with your initials and POH revision.
    </p>

    <details v-for="p in PERFORMANCE_PHASES" :key="p.phase" class="perf-table" :open="openPhases[p.phase]" @toggle="openPhases[p.phase] = ($event.target as HTMLDetailsElement).open">
      <summary :data-testid="`perf-${p.short}-summary`">
        <span class="perf-title">{{ p.label }}</span>
        <span class="perf-status" :class="`perf-status--${evaluation.byPhase[p.phase].status}`">{{ statusText(p.phase) }}</span>
      </summary>

      <div class="unit-grid">
        <label v-for="u in UNIT_FIELDS" :key="u.key" class="field">
          <span>{{ u.label }} unit</span>
          <select :aria-label="`${p.short} ${u.label.toLowerCase()} unit`" :value="modelValue[p.phase].units[u.key]"
            @change="setUnit(p.phase, u.key, ($event.target as HTMLSelectElement).value)">
            <option v-for="o in u.options" :key="o" :value="o">{{ o }}</option>
          </select>
        </label>
      </div>
      <label class="field">
        <span>Source reference (POH revision, section/page, conditions)</span>
        <input type="text" maxlength="500" :aria-label="`${p.short} source reference`" :value="modelValue[p.phase].sourceReference"
          @input="patch(p.phase, { sourceReference: ($event.target as HTMLInputElement).value })" />
      </label>
      <label class="check">
        <input type="checkbox" :aria-label="`${p.short} extrapolation prohibited`" :checked="modelValue[p.phase].extrapolationProhibited"
          @change="patch(p.phase, { extrapolationProhibited: ($event.target as HTMLInputElement).checked })" />
        <span>The POH prohibits extrapolating beyond this table</span>
      </label>

      <fieldset v-for="axis in AXES" :key="axis.key" class="axis">
        <legend>{{ axis.label }} ({{ unitOf(p.phase, axis.unit) }})</legend>
        <div class="axis-values">
          <span v-for="(value, i) in modelValue[p.phase][axis.key]" :key="i" class="axis-item">
            <input type="text" inputmode="decimal" autocomplete="off" :aria-label="`${p.short} ${axis.name} ${i + 1}`" :value="value"
              @input="setAxis(p.phase, axis.key, i, ($event.target as HTMLInputElement).value)" />
            <button type="button" class="btn-small" :aria-label="`Remove ${p.short} ${axis.name} ${i + 1}`" @click="removeAxis(p.phase, axis.key, i)">✕</button>
          </span>
          <button type="button" class="btn-small btn-add" @click="addAxis(p.phase, axis.key)">+ Add {{ axis.name }}</button>
        </div>
      </fieldset>

      <section v-for="(mass, mi) in modelValue[p.phase].masses" :key="mi" class="mass-block"
        :aria-label="`${p.short} distances for mass ${mi + 1}`">
        <h4>Distances ({{ unitOf(p.phase, 'distance') }}) at mass {{ mass || '…' }} {{ unitOf(p.phase, 'mass') }}</h4>
        <div class="grid-scroll" tabindex="0" :aria-label="`${p.short} mass ${mi + 1} grid`">
          <table>
            <thead><tr>
              <th scope="col">PA {{ unitOf(p.phase, 'pressureAltitude') }} \ Temp {{ unitOf(p.phase, 'temperature') }}</th>
              <th v-for="(t, ti) in modelValue[p.phase].temperatures" :key="ti" scope="col">{{ t || '…' }}</th>
            </tr></thead>
            <tbody><tr v-for="(a, ai) in modelValue[p.phase].altitudes" :key="ai">
              <th scope="row">{{ a || '…' }}</th>
              <td v-for="(_t, ti) in modelValue[p.phase].temperatures" :key="ti">
                <input type="text" inputmode="decimal" autocomplete="off"
                  :aria-label="`${p.short} mass ${mi + 1} distance, altitude ${ai + 1}, temperature ${ti + 1}`"
                  :value="modelValue[p.phase].cells[mi]?.[ai]?.[ti] ?? ''"
                  @input="setCell(p.phase, mi, ai, ti, ($event.target as HTMLInputElement).value)" />
              </td>
            </tr></tbody>
          </table>
        </div>
        <details class="paste">
          <summary>Paste mass {{ mi + 1 }} grid from a spreadsheet</summary>
          <p class="hint">First row: temperatures. First column: pressure altitudes. Tab, semicolon or comma separated.</p>
          <textarea rows="5" :aria-label="`${p.short} mass ${mi + 1} paste`" v-model="pasteText[`${p.phase}:${mi}`]" />
          <button type="button" class="btn-small" @click="applyPaste(p.phase, mi)">Apply pasted grid</button>
          <p v-if="pasteError[`${p.phase}:${mi}`]" class="field-error" role="alert">{{ pasteError[`${p.phase}:${mi}`] }}</p>
        </details>
      </section>

      <div v-if="evaluation.byPhase[p.phase].status === 'invalid'" class="field-error" role="alert">
        <p>This table is incomplete and cannot be saved:</p>
        <ul><li v-for="e in invalidErrors(p.phase)" :key="e">{{ e }}</li></ul>
      </div>
      <div v-if="warnings(p.phase).length" class="perf-warning" role="status">
        <p>Check against the POH (does not block saving):</p>
        <ul><li v-for="w in warnings(p.phase)" :key="w">{{ w }}</li></ul>
      </div>

      <div v-if="okTable(p.phase)" class="readback" :data-testid="`perf-${p.short}-readback`">
        <h4>Table as it will be saved — compare with the POH</h4>
        <div v-for="m in readback(p.phase)" :key="m.mass" class="grid-scroll" tabindex="0" :aria-label="`${p.short} readback mass ${m.mass}`">
          <table>
            <caption>Mass {{ m.mass }} {{ unitOf(p.phase, 'mass') }} — distance in {{ unitOf(p.phase, 'distance') }}</caption>
            <thead><tr><th scope="col">PA {{ unitOf(p.phase, 'pressureAltitude') }}</th><th v-for="t in m.temperatures" :key="t" scope="col">{{ t }} {{ unitOf(p.phase, 'temperature') }}</th></tr></thead>
            <tbody><tr v-for="row in m.rows" :key="row.altitude"><th scope="row">{{ row.altitude }}</th><td v-for="(d, i) in row.distances" :key="i">{{ d }}</td></tr></tbody>
          </table>
        </div>
      </div>

      <button v-if="!isGridDraftEmpty(modelValue[p.phase])" type="button" class="btn-small" @click="clearTable(p.phase)">Clear {{ p.short }} table</button>
    </details>

    <ClimbTableSection :model-value="climb" :start-open="climbStartOpen" @update:model-value="emit('update:climb', $event)" />
  </div>
</template>

<script setup lang="ts">
import { computed, reactive } from 'vue'
import ClimbTableSection from './ClimbTableSection.vue'
import type { ClimbDraft } from '../services/climb-table-entry'
import {
  PERFORMANCE_PHASES, applyPastedGrid, emptyGridDraft, evaluateDrafts, isGridDraftEmpty, parsePastedGrid, resizeGrid,
  type PerformanceDrafts, type PerformanceGridDraft, type PerformancePhase, type PerformanceUnits,
} from '../services/performance-table-entry'

const props = defineProps<{ modelValue: PerformanceDrafts; climb: ClimbDraft; climbStartOpen?: boolean }>()
const emit = defineEmits<{ (e: 'update:modelValue', value: PerformanceDrafts): void; (e: 'update:climb', value: ClimbDraft): void }>()

type AxisKey = 'masses' | 'altitudes' | 'temperatures'
const UNIT_FIELDS: readonly { key: keyof PerformanceUnits; label: string; options: readonly string[] }[] = [
  { key: 'mass', label: 'Mass', options: ['kg', 'lb'] },
  { key: 'pressureAltitude', label: 'Pressure altitude', options: ['ft', 'm'] },
  { key: 'temperature', label: 'Temperature', options: ['°C', '°F'] },
  { key: 'distance', label: 'Distance', options: ['m', 'ft'] },
]
const AXES: readonly { key: AxisKey; label: string; name: string; unit: keyof PerformanceUnits }[] = [
  { key: 'masses', label: 'Masses', name: 'mass', unit: 'mass' },
  { key: 'altitudes', label: 'Pressure altitudes', name: 'pressure altitude', unit: 'pressureAltitude' },
  { key: 'temperatures', label: 'Temperatures', name: 'temperature', unit: 'temperature' },
]

const evaluation = computed(() => evaluateDrafts(props.modelValue))
const pasteText = reactive<Record<string, string>>({})
const pasteError = reactive<Record<string, string>>({})

const unitOf = (phase: PerformancePhase, key: keyof PerformanceUnits) => props.modelValue[phase].units[key]
// Opened once for tables that already hold data; afterwards the pilot controls it.
const openPhases = reactive<Record<string, boolean>>(Object.fromEntries(PERFORMANCE_PHASES.map((p) => [p.phase, !isGridDraftEmpty(props.modelValue[p.phase])])))

function statusText(phase: PerformancePhase): string {
  const r = evaluation.value.byPhase[phase]
  if (r.status === 'empty') return 'Not entered'
  if (r.status === 'invalid') return 'Incomplete'
  return `${r.table.dataPoints.length} points`
}
function invalidErrors(phase: PerformancePhase): string[] {
  const r = evaluation.value.byPhase[phase]
  return r.status === 'invalid' ? r.errors : []
}
function warnings(phase: PerformancePhase): string[] {
  const r = evaluation.value.byPhase[phase]
  return r.status === 'ok' ? r.warnings : []
}
function okTable(phase: PerformancePhase) {
  const r = evaluation.value.byPhase[phase]
  return r.status === 'ok' ? r.table : null
}
function readback(phase: PerformancePhase) {
  const table = okTable(phase)
  if (!table) return []
  const sorted = (xs: number[]) => [...new Set(xs)].sort((a, b) => a - b)
  const temperatures = sorted(table.dataPoints.map((d) => d.temperature))
  return sorted(table.dataPoints.map((d) => d.mass)).map((mass) => ({
    mass, temperatures,
    rows: sorted(table.dataPoints.map((d) => d.pressureAltitude)).map((altitude) => ({
      altitude,
      distances: temperatures.map((t) => table.dataPoints.find((d) => d.mass === mass && d.pressureAltitude === altitude && d.temperature === t)?.distance ?? ''),
    })),
  }))
}

function commit(phase: PerformancePhase, next: PerformanceGridDraft): void {
  emit('update:modelValue', { ...props.modelValue, [phase]: next })
}
function patch(phase: PerformancePhase, changes: Partial<PerformanceGridDraft>): void {
  commit(phase, { ...props.modelValue[phase], ...changes, dirty: true })
}
function setUnit(phase: PerformancePhase, key: keyof PerformanceUnits, value: string): void {
  patch(phase, { units: { ...props.modelValue[phase].units, [key]: value } as PerformanceUnits })
}
function setAxis(phase: PerformancePhase, key: AxisKey, index: number, value: string): void {
  const d = props.modelValue[phase]
  patch(phase, { [key]: d[key].map((v, i) => (i === index ? value : v)) })
}
function setCell(phase: PerformancePhase, m: number, a: number, t: number, value: string): void {
  const d = props.modelValue[phase]
  const cells = d.cells.map((ma, mi) => ma.map((aa, ai) => aa.map((c, ti) => (mi === m && ai === a && ti === t ? value : c))))
  commit(phase, { ...d, cells, dirty: true })
}
function reshape(phase: PerformancePhase, key: AxisKey, index: number | null): void {
  const d = props.modelValue[phase]
  const len = d[key].length
  const keep: (number | null)[] = index === null
    ? [...Array.from({ length: len }, (_, i) => i), null]
    : Array.from({ length: len }, (_, i) => i).filter((i) => i !== index)
  const axes = { masses: d.masses, altitudes: d.altitudes, temperatures: d.temperatures }
  axes[key] = keep.map((i) => (i === null ? '' : d[key][i]!))
  const mapKey = key === 'masses' ? 'm' : key === 'altitudes' ? 'a' : 't'
  commit(phase, resizeGrid(d, axes.masses, axes.altitudes, axes.temperatures, { [mapKey]: keep }))
}
const addAxis = (phase: PerformancePhase, key: AxisKey) => reshape(phase, key, null)
const removeAxis = (phase: PerformancePhase, key: AxisKey, index: number) => reshape(phase, key, index)

function applyPaste(phase: PerformancePhase, massIndex: number): void {
  const id = `${phase}:${massIndex}`
  const parsed = parsePastedGrid(pasteText[id] ?? '')
  if (!parsed.ok) { pasteError[id] = parsed.error; return }
  const applied = applyPastedGrid(props.modelValue[phase], massIndex, parsed)
  if (!applied.ok) { pasteError[id] = applied.error; return }
  pasteError[id] = ''
  pasteText[id] = ''
  commit(phase, applied.draft)
}
function clearTable(phase: PerformancePhase): void {
  commit(phase, { ...emptyGridDraft(), units: props.modelValue[phase].units, dirty: true, original: props.modelValue[phase].original })
}
</script>

<style scoped>
.perf-section { display: flex; flex-direction: column; gap: .75rem; min-width: 0; }
.section-intro, .hint { margin: 0; font-size: .875rem; color: var(--color-text-secondary, #6b7280); }
.perf-table { border: 1px solid var(--color-border, #e5e7eb); border-radius: 6px; padding: .5rem .75rem; min-width: 0; }
.perf-table > summary { cursor: pointer; min-height: 44px; display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; justify-content: space-between; }
.perf-title { font-weight: 600; }
.perf-status { font-size: .8125rem; }
.perf-status--invalid { color: var(--color-critical, #b91c1c); font-weight: 600; }
.unit-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .5rem; margin: .5rem 0; }
.field { display: flex; flex-direction: column; gap: .25rem; font-size: .875rem; margin-bottom: .5rem; min-width: 0; }
.check { display: flex; align-items: center; gap: .5rem; min-height: 44px; font-size: .875rem; }
.perf-table input[type='text'], .perf-table select, .perf-table textarea { min-height: 44px; box-sizing: border-box; max-width: 100%; }
.perf-table input[type='checkbox'] { flex-shrink: 0; width: 44px; min-width: 44px; height: 44px; }
.axis { border: 0; padding: 0; margin: .5rem 0; min-width: 0; }
.axis legend { font-size: .875rem; font-weight: 600; }
.axis-values { display: flex; flex-wrap: wrap; gap: .75rem; align-items: center; }
.axis-item { display: inline-flex; gap: .75rem; }
.axis-item input { width: 5.5rem; }
.btn-small { min-height: 44px; min-width: 44px; padding: 0 .75rem; cursor: pointer; }
.mass-block h4, .readback h4 { margin: .75rem 0 .25rem; font-size: .9375rem; }
.grid-scroll { overflow-x: auto; max-width: 100%; }
.grid-scroll table { border-collapse: collapse; font-size: .875rem; }
.grid-scroll th, .grid-scroll td { padding: .25rem .5rem; border-bottom: 1px solid var(--color-border, #e5e7eb); text-align: left; }
.grid-scroll td input { width: 5.5rem; }
.paste summary { cursor: pointer; min-height: 44px; display: flex; align-items: center; }
.paste textarea { width: 100%; font-family: monospace; }
.field-error { color: var(--color-critical, #b91c1c); font-size: .875rem; }
.field-error p, .perf-warning p { margin: 0; }
.perf-warning { font-size: .875rem; border-left: 4px solid var(--color-warning, #b45309); padding-left: .5rem; margin: .5rem 0; }
@media (max-width: 640px) { .unit-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
