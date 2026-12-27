<template>
  <div class="perf-section">
    <p class="section-intro">
      {{ t('tbl.perf.intro') }}
    </p>

    <details v-for="p in PERFORMANCE_PHASES" :key="p.phase" class="perf-table" :open="openPhases[p.phase]" @toggle="openPhases[p.phase] = ($event.target as HTMLDetailsElement).open">
      <summary :data-testid="`perf-${p.short}-summary`">
        <span class="perf-title">{{ t(PHASE_KEYS[p.phase]) }}</span>
        <span class="perf-status" :class="`perf-status--${evaluation.byPhase[p.phase].status}`">{{ statusText(p.phase) }}</span>
      </summary>

      <div class="unit-grid">
        <label v-for="u in UNIT_FIELDS" :key="u.key" class="field">
          <span>{{ t(u.label) }}</span>
          <select :aria-label="t('tbl.perf.unitAria', { short: p.short, name: t(u.name) })" :value="modelValue[p.phase].units[u.key]"
            @change="setUnit(p.phase, u.key, ($event.target as HTMLSelectElement).value)">
            <option v-for="o in u.options" :key="o" :value="o">{{ o }}</option>
          </select>
        </label>
      </div>
      <label class="field">
        <span>{{ t('tbl.sourceReference') }}</span>
        <input type="text" maxlength="500" :aria-label="t('tbl.perf.sourceAria', { short: p.short })" :value="modelValue[p.phase].sourceReference"
          @input="patch(p.phase, { sourceReference: ($event.target as HTMLInputElement).value })" />
      </label>
      <label class="check">
        <input type="checkbox" :aria-label="t('tbl.perf.extrapolationAria', { short: p.short })" :checked="modelValue[p.phase].extrapolationProhibited"
          @change="patch(p.phase, { extrapolationProhibited: ($event.target as HTMLInputElement).checked })" />
        <span>{{ t('tbl.perf.extrapolation') }}</span>
      </label>

      <fieldset v-for="axis in AXES" :key="axis.key" class="axis">
        <legend>{{ t(axis.label) }} ({{ unitOf(p.phase, axis.unit) }})</legend>
        <div class="axis-values">
          <span v-for="(value, i) in modelValue[p.phase][axis.key]" :key="i" class="axis-item">
            <input type="text" inputmode="decimal" autocomplete="off" :aria-label="t('tbl.perf.axisAria', { short: p.short, name: t(axis.name), n: i + 1 })" :value="value"
              @input="setAxis(p.phase, axis.key, i, ($event.target as HTMLInputElement).value)" />
            <button type="button" class="btn-small" :aria-label="t('tbl.perf.removeAxis', { short: p.short, name: t(axis.name), n: i + 1 })" @click="removeAxis(p.phase, axis.key, i)">✕</button>
          </span>
          <button type="button" class="btn-small btn-add" @click="addAxis(p.phase, axis.key)">{{ t('tbl.axis.add', { name: t(axis.name) }) }}</button>
        </div>
      </fieldset>

      <section v-for="(mass, mi) in modelValue[p.phase].masses" :key="mi" class="mass-block"
        :aria-label="t('tbl.perf.massBlockAria', { short: p.short, n: mi + 1 })">
        <h4>{{ t('tbl.perf.massHeading', { distance: unitOf(p.phase, 'distance'), mass: mass || '…', unit: unitOf(p.phase, 'mass') }) }}</h4>
        <div class="grid-scroll" tabindex="0" :aria-label="t('tbl.perf.gridAria', { short: p.short, n: mi + 1 })">
          <table>
            <thead><tr>
              <th scope="col">{{ t('tbl.grid.corner', { pa: unitOf(p.phase, 'pressureAltitude'), temp: unitOf(p.phase, 'temperature') }) }}</th>
              <th v-for="(t, ti) in modelValue[p.phase].temperatures" :key="ti" scope="col">{{ t || '…' }}</th>
            </tr></thead>
            <tbody><tr v-for="(a, ai) in modelValue[p.phase].altitudes" :key="ai">
              <th scope="row">{{ a || '…' }}</th>
              <td v-for="(_t, ti) in modelValue[p.phase].temperatures" :key="ti">
                <input type="text" inputmode="decimal" autocomplete="off"
                  :aria-label="t('tbl.perf.cellAria', { short: p.short, n: mi + 1, a: ai + 1, t: ti + 1 })"
                  :value="modelValue[p.phase].cells[mi]?.[ai]?.[ti] ?? ''"
                  @input="setCell(p.phase, mi, ai, ti, ($event.target as HTMLInputElement).value)" />
              </td>
            </tr></tbody>
          </table>
        </div>
        <details class="paste">
          <summary>{{ t('tbl.paste.summaryMass', { n: mi + 1 }) }}</summary>
          <p class="hint">{{ t('tbl.paste.hint') }}</p>
          <textarea rows="5" :aria-label="t('tbl.perf.pasteAria', { short: p.short, n: mi + 1 })" v-model="pasteText[`${p.phase}:${mi}`]" />
          <button type="button" class="btn-small" @click="applyPaste(p.phase, mi)">{{ t('tbl.paste.apply') }}</button>
          <p v-if="pasteError[`${p.phase}:${mi}`]" class="field-error" role="alert">{{ textOf(pasteError[`${p.phase}:${mi}`]!) }}</p>
        </details>
      </section>

      <div v-if="evaluation.byPhase[p.phase].status === 'invalid'" class="field-error" role="alert">
        <p>{{ t('tbl.perf.incomplete') }}</p>
        <ul><li v-for="e in invalidErrors(p.phase)" :key="e">{{ e }}</li></ul>
      </div>
      <div v-if="warnings(p.phase).length" class="perf-warning" role="status">
        <p>{{ t('tbl.checkPoh') }}</p>
        <ul><li v-for="w in warnings(p.phase)" :key="w">{{ w }}</li></ul>
      </div>

      <div v-if="okTable(p.phase)" class="readback" :data-testid="`perf-${p.short}-readback`">
        <h4>{{ t('tbl.readback.title') }}</h4>
        <div v-for="m in readback(p.phase)" :key="m.mass" class="grid-scroll" tabindex="0" :aria-label="t('tbl.perf.readbackAria', { short: p.short, mass: num(m.mass) })">
          <table>
            <caption>{{ t('tbl.perf.caption', { mass: num(m.mass), unit: unitOf(p.phase, 'mass'), distance: unitOf(p.phase, 'distance') }) }}</caption>
            <thead><tr><th scope="col">{{ t('tbl.grid.cornerReadback', { pa: unitOf(p.phase, 'pressureAltitude') }) }}</th><th v-for="temp in m.temperatures" :key="temp" scope="col">{{ num(temp) }} {{ unitOf(p.phase, 'temperature') }}</th></tr></thead>
            <tbody><tr v-for="row in m.rows" :key="row.altitude"><th scope="row">{{ num(row.altitude) }}</th><td v-for="(d, i) in row.distances" :key="i">{{ num(d) }}</td></tr></tbody>
          </table>
        </div>
      </div>

      <button v-if="!isGridDraftEmpty(modelValue[p.phase])" type="button" class="btn-small" @click="clearTable(p.phase)">{{ t('tbl.perf.clear', { short: p.short }) }}</button>
    </details>

    <ClimbTableSection :model-value="climb" :start-open="climbStartOpen" @update:model-value="emit('update:climb', $event)" />
  </div>
</template>

<script setup lang="ts">
import { computed, reactive } from 'vue'
import ClimbTableSection from './ClimbTableSection.vue'
import { useI18n } from '@/shared/i18n/translate'
import type { MessageKey } from '@/shared/i18n/catalogue'
import type { ClimbDraft } from '../services/climb-table-entry'
import {
  PERFORMANCE_PHASES, applyPastedGrid, emptyGridDraft, evaluateDrafts, isGridDraftEmpty, parsePastedGrid, resizeGrid,
  type PerformanceDrafts, type PerformanceGridDraft, type PerformancePhase, type PerformanceUnits,
} from '../services/performance-table-entry'
import { textOf, type Localized } from '@/shared/i18n/localized'

const props = defineProps<{ modelValue: PerformanceDrafts; climb: ClimbDraft; climbStartOpen?: boolean }>()
const emit = defineEmits<{ (e: 'update:modelValue', value: PerformanceDrafts): void; (e: 'update:climb', value: ClimbDraft): void }>()

type AxisKey = 'masses' | 'altitudes' | 'temperatures'
const { t, n } = useI18n()
// Whole numbers stay whole; fractions keep their digits, with the decimal comma in German.
const num = (value: number | string): string => (typeof value === 'number' ? n(value, { maximumFractionDigits: 8 }) : value)
const PHASE_KEYS: Record<PerformancePhase, MessageKey> = {
  TakeoffRoll: 'tbl.phase.TakeoffRoll',
  TakeoffDistance50ft: 'tbl.phase.TakeoffDistance50ft',
  LandingRoll: 'tbl.phase.LandingRoll',
  LandingDistance50ft: 'tbl.phase.LandingDistance50ft',
}
const UNIT_FIELDS: readonly { key: keyof PerformanceUnits; label: MessageKey; name: MessageKey; options: readonly string[] }[] = [
  { key: 'mass', label: 'tbl.unit.mass', name: 'tbl.axisName.mass', options: ['kg', 'lb'] },
  { key: 'pressureAltitude', label: 'tbl.unit.pressureAltitude', name: 'tbl.axisName.pressureAltitude', options: ['ft', 'm'] },
  { key: 'temperature', label: 'tbl.unit.temperature', name: 'tbl.axisName.temperature', options: ['°C', '°F'] },
  { key: 'distance', label: 'tbl.unit.distance', name: 'tbl.axisName.distance', options: ['m', 'ft'] },
]
const AXES: readonly { key: AxisKey; label: MessageKey; name: MessageKey; unit: keyof PerformanceUnits }[] = [
  { key: 'masses', label: 'tbl.axis.masses', name: 'tbl.axisName.mass', unit: 'mass' },
  { key: 'altitudes', label: 'tbl.axis.pressureAltitudes', name: 'tbl.axisName.pressureAltitude', unit: 'pressureAltitude' },
  { key: 'temperatures', label: 'tbl.axis.temperatures', name: 'tbl.axisName.temperature', unit: 'temperature' },
]

const evaluation = computed(() => evaluateDrafts(props.modelValue))
const pasteText = reactive<Record<string, string>>({})
const pasteError = reactive<Record<string, Localized | undefined>>({})

const unitOf = (phase: PerformancePhase, key: keyof PerformanceUnits) => props.modelValue[phase].units[key]
// Opened once for tables that already hold data; afterwards the pilot controls it.
const openPhases = reactive<Record<string, boolean>>(Object.fromEntries(PERFORMANCE_PHASES.map((p) => [p.phase, !isGridDraftEmpty(props.modelValue[p.phase])])))

function statusText(phase: PerformancePhase): string {
  const r = evaluation.value.byPhase[phase]
  if (r.status === 'empty') return t('tbl.status.notEntered')
  if (r.status === 'invalid') return t('tbl.status.incomplete')
  return t('tbl.status.points', { count: r.table.dataPoints.length })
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
  delete pasteError[id]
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
