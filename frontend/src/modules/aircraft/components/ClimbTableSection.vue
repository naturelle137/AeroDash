<template>
  <details id="climb-table" class="perf-table" :open="open" data-testid="climb-table" @toggle="open = ($event.target as HTMLDetailsElement).open">
    <summary data-testid="perf-CLIMB-summary">
      <span class="perf-title">Climb: rate of climb and climb speed</span>
      <span class="perf-status" :class="`perf-status--${evaluation.blocked ? 'invalid' : evaluation.table.status}`">{{ statusText }}</span>
    </summary>
    <p class="hint">
      Copy the POH rate-of-climb table and the climb speed it is flown at. Obstacle rows in the decision
      view use both. {{ CLIMB_ACCEPTED_FORMS }}
    </p>

    <div class="unit-grid">
      <label class="field">
        <span>Pressure altitude unit</span>
        <select aria-label="Climb pressure altitude unit" :value="modelValue.units.pressureAltitude" @change="setUnit('pressureAltitude', ($event.target as HTMLSelectElement).value)">
          <option value="ft">ft</option><option value="m">m</option>
        </select>
      </label>
      <label class="field">
        <span>Temperature unit</span>
        <select aria-label="Climb temperature unit" :value="modelValue.units.temperature" @change="setUnit('temperature', ($event.target as HTMLSelectElement).value)">
          <option value="°C">°C</option><option value="°F">°F</option>
        </select>
      </label>
      <label class="field">
        <span>Rate of climb unit</span>
        <select aria-label="Climb rate unit" :value="modelValue.rateUnit" @change="patch({ rateUnit: ($event.target as HTMLSelectElement).value as ClimbRateUnit })">
          <option value="ft/min">ft/min</option><option value="m/s">m/s</option>
        </select>
      </label>
      <label v-if="modelValue.withMass" class="field">
        <span>Mass unit</span>
        <select aria-label="Climb mass unit" :value="modelValue.units.mass" @change="setUnit('mass', ($event.target as HTMLSelectElement).value)">
          <option value="kg">kg</option><option value="lb">lb</option>
        </select>
      </label>
    </div>
    <label class="field">
      <span>Source reference (POH revision, section/page, conditions)</span>
      <input type="text" maxlength="500" aria-label="Climb table source reference" :value="modelValue.sourceReference"
        @input="patch({ sourceReference: ($event.target as HTMLInputElement).value })" />
    </label>
    <label class="check">
      <input type="checkbox" aria-label="Climb table has mass columns" :checked="modelValue.withMass"
        @change="emit('update:modelValue', setClimbWithMass(modelValue, ($event.target as HTMLInputElement).checked))" />
      <span>The POH table is given for several masses</span>
    </label>

    <fieldset v-for="axis in axes" :key="axis.key" class="axis">
      <legend>{{ axis.label }} ({{ axis.unit }})</legend>
      <div class="axis-values">
        <span v-for="(value, i) in modelValue[axis.key]" :key="i" class="axis-item">
          <input type="text" inputmode="decimal" autocomplete="off" :aria-label="`Climb ${axis.name} ${i + 1}`" :value="value"
            @input="setAxis(axis.key, i, ($event.target as HTMLInputElement).value)" />
          <button type="button" class="btn-small" :aria-label="`Remove climb ${axis.name} ${i + 1}`" @click="reshape(axis.key, i)">✕</button>
        </span>
        <button type="button" class="btn-small btn-add" @click="reshape(axis.key, null)">+ Add {{ axis.name }}</button>
      </div>
    </fieldset>

    <section v-for="(mass, mi) in massSlots" :key="mi" class="mass-block" :aria-label="`Climb rates${modelValue.withMass ? ` for mass ${mi + 1}` : ''}`">
      <h4>Rate of climb ({{ modelValue.rateUnit }})<template v-if="modelValue.withMass"> at mass {{ mass || '…' }} {{ modelValue.units.mass }}</template></h4>
      <div class="grid-scroll" tabindex="0" :aria-label="`Climb mass ${mi + 1} grid`">
        <table>
          <thead><tr>
            <th scope="col">PA {{ modelValue.units.pressureAltitude }} \ Temp {{ modelValue.units.temperature }}</th>
            <th v-for="(t, ti) in modelValue.temperatures" :key="ti" scope="col">{{ t || '…' }}</th>
          </tr></thead>
          <tbody><tr v-for="(a, ai) in modelValue.altitudes" :key="ai">
            <th scope="row">{{ a || '…' }}</th>
            <td v-for="(_t, ti) in modelValue.temperatures" :key="ti">
              <input type="text" inputmode="decimal" autocomplete="off"
                :aria-label="`Climb mass ${mi + 1} rate, altitude ${ai + 1}, temperature ${ti + 1}`"
                :value="modelValue.cells[mi]?.[ai]?.[ti] ?? ''"
                @input="setCell(mi, ai, ti, ($event.target as HTMLInputElement).value)" />
            </td>
          </tr></tbody>
        </table>
      </div>
      <details class="paste">
        <summary>Paste{{ modelValue.withMass ? ` mass ${mi + 1}` : '' }} grid from a spreadsheet</summary>
        <p class="hint">First row: temperatures. First column: pressure altitudes. Tab, semicolon or comma separated.</p>
        <textarea rows="5" :aria-label="`Climb mass ${mi + 1} paste`" v-model="pasteText[mi]" />
        <button type="button" class="btn-small" @click="applyPaste(mi)">Apply pasted grid</button>
        <p v-if="pasteError[mi]" class="field-error" role="alert">{{ pasteError[mi] }}</p>
      </details>
    </section>

    <div v-if="evaluation.table.status === 'invalid'" class="field-error" role="alert">
      <p>This climb table is incomplete and cannot be saved:</p>
      <ul><li v-for="e in evaluation.table.errors" :key="e">{{ e }}</li></ul>
    </div>
    <div v-if="evaluation.table.status === 'ok' && evaluation.table.warnings.length" class="perf-warning" role="status">
      <p>Check against the POH (does not block saving):</p>
      <ul><li v-for="w in evaluation.table.warnings" :key="w">{{ w }}</li></ul>
    </div>

    <div v-if="evaluation.table.status === 'ok'" class="readback" data-testid="perf-CLIMB-readback">
      <h4>Table as it will be saved — compare with the POH</h4>
      <div v-for="m in readback" :key="m.mass ?? 'all'" class="grid-scroll" tabindex="0" :aria-label="`Climb readback${m.mass !== null ? ` mass ${m.mass}` : ''}`">
        <table>
          <caption>{{ m.mass !== null ? `Mass ${m.mass} ${modelValue.units.mass} — ` : '' }}rate of climb in {{ modelValue.rateUnit }}</caption>
          <thead><tr><th scope="col">PA {{ modelValue.units.pressureAltitude }}</th><th v-for="t in m.temperatures" :key="t" scope="col">{{ t }} {{ modelValue.units.temperature }}</th></tr></thead>
          <tbody><tr v-for="row in m.rows" :key="row.altitude"><th scope="row">{{ row.altitude }}</th><td v-for="(d, i) in row.rates" :key="i">{{ d }}</td></tr></tbody>
        </table>
      </div>
    </div>

    <fieldset class="axis climb-speed">
      <legend>Climb speed the table is flown at</legend>
      <div class="unit-grid">
        <label class="field">
          <span>Climb speed</span>
          <input type="text" inputmode="decimal" autocomplete="off" aria-label="Climb speed value" :value="modelValue.speed.value"
            @input="patchSpeed({ value: ($event.target as HTMLInputElement).value })" />
        </label>
        <label class="field">
          <span>Speed unit</span>
          <select aria-label="Climb speed unit" :value="modelValue.speed.unit" @change="patchSpeed({ unit: ($event.target as HTMLSelectElement).value as ClimbSpeedUnit })">
            <option value="kt">kt</option><option value="km/h">km/h</option><option value="mph">mph</option>
          </select>
        </label>
        <label class="field">
          <span>Speed basis</span>
          <select aria-label="Climb speed basis" :value="modelValue.speed.basis" @change="patchSpeed({ basis: ($event.target as HTMLSelectElement).value as ClimbSpeedBasis })">
            <option value="IAS">IAS</option><option value="CAS">CAS</option>
          </select>
        </label>
      </div>
      <label class="field">
        <span>Climb speed source (POH page or section)</span>
        <input type="text" maxlength="200" aria-label="Climb speed source reference" :value="modelValue.speed.reference"
          @input="patchSpeed({ reference: ($event.target as HTMLInputElement).value })" />
      </label>
      <div v-if="evaluation.speed.status === 'invalid'" class="field-error" role="alert">
        <ul><li v-for="e in evaluation.speed.errors" :key="e">{{ e }}</li></ul>
      </div>
    </fieldset>

    <button v-if="!isClimbDraftEmpty(modelValue) || modelValue.speed.value !== ''" type="button" class="btn-small" @click="clear">Clear climb table and speed</button>
  </details>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import {
  CLIMB_ACCEPTED_FORMS, applyClimbPaste, emptyClimbDraft, evaluateClimbDraft, isClimbDraftEmpty, resizeClimb, setClimbWithMass,
  type ClimbDraft, type ClimbRateUnit, type ClimbSpeedBasis, type ClimbSpeedDraft, type ClimbSpeedUnit,
} from '../services/climb-table-entry'
import { parsePastedGrid, type PerformanceUnits } from '../services/performance-table-entry'

const props = defineProps<{ modelValue: ClimbDraft; startOpen?: boolean }>()
const emit = defineEmits<{ (e: 'update:modelValue', value: ClimbDraft): void }>()

type AxisKey = 'masses' | 'altitudes' | 'temperatures'
const evaluation = computed(() => evaluateClimbDraft(props.modelValue))
// Opened once for stored data or when the decision view links here; afterwards the pilot controls it.
const open = ref(props.startOpen === true || !isClimbDraftEmpty(props.modelValue) || props.modelValue.speed.value !== '')
const pasteText = reactive<Record<number, string>>({})
const pasteError = reactive<Record<number, string>>({})

const axes = computed(() => {
  const u = props.modelValue.units
  const list: { key: AxisKey; label: string; name: string; unit: string }[] = []
  if (props.modelValue.withMass) list.push({ key: 'masses', label: 'Masses', name: 'mass', unit: u.mass })
  list.push({ key: 'altitudes', label: 'Pressure altitudes', name: 'pressure altitude', unit: u.pressureAltitude })
  list.push({ key: 'temperatures', label: 'Temperatures', name: 'temperature', unit: u.temperature })
  return list
})
const massSlots = computed(() => props.modelValue.withMass ? props.modelValue.masses : [''])

const statusText = computed(() => {
  if (evaluation.value.table.status === 'invalid') return 'Incomplete'
  if (evaluation.value.table.status === 'empty') return 'Not entered'
  return `${evaluation.value.table.table.dataPoints.length} points`
})

const readback = computed(() => {
  const r = evaluation.value.table
  if (r.status !== 'ok') return []
  const sorted = (xs: number[]) => [...new Set(xs)].sort((a, b) => a - b)
  const pts = r.table.dataPoints
  const temperatures = sorted(pts.map((d) => d.temperature))
  const masses: (number | null)[] = r.table.sourceUnits.mass ? sorted(pts.map((d) => d.mass!)) : [null]
  return masses.map((mass) => ({
    mass, temperatures,
    rows: sorted(pts.map((d) => d.pressureAltitude)).map((altitude) => ({
      altitude,
      rates: temperatures.map((t) => pts.find((d) => (mass === null || d.mass === mass) && d.pressureAltitude === altitude && d.temperature === t)?.rateOfClimb ?? ''),
    })),
  }))
})

const commit = (next: ClimbDraft) => emit('update:modelValue', next)
const patch = (changes: Partial<ClimbDraft>) => commit({ ...props.modelValue, ...changes, dirty: true })
const patchSpeed = (changes: Partial<ClimbSpeedDraft>) => commit({ ...props.modelValue, speed: { ...props.modelValue.speed, ...changes }, speedDirty: true })
const setUnit = (key: keyof PerformanceUnits, value: string) => patch({ units: { ...props.modelValue.units, [key]: value } as PerformanceUnits })
const setAxis = (key: AxisKey, index: number, value: string) => patch({ [key]: props.modelValue[key].map((v, i) => (i === index ? value : v)) })
function setCell(m: number, a: number, t: number, value: string): void {
  const cells = props.modelValue.cells.map((ma, mi) => ma.map((aa, ai) => aa.map((c, ti) => (mi === m && ai === a && ti === t ? value : c))))
  commit({ ...props.modelValue, cells, dirty: true })
}
function reshape(key: AxisKey, index: number | null): void {
  const d = props.modelValue
  const len = d[key].length
  const keep: (number | null)[] = index === null
    ? [...Array.from({ length: len }, (_, i) => i), null]
    : Array.from({ length: len }, (_, i) => i).filter((i) => i !== index)
  const next = { masses: d.masses, altitudes: d.altitudes, temperatures: d.temperatures }
  next[key] = keep.map((i) => (i === null ? '' : d[key][i]!))
  const mapKey = key === 'masses' ? 'm' : key === 'altitudes' ? 'a' : 't'
  commit(resizeClimb(d, next.masses, next.altitudes, next.temperatures, { [mapKey]: keep }))
}
function applyPaste(mi: number): void {
  const parsed = parsePastedGrid(pasteText[mi] ?? '')
  if (!parsed.ok) { pasteError[mi] = parsed.error; return }
  const applied = applyClimbPaste(props.modelValue, mi, parsed)
  if (!applied.ok) { pasteError[mi] = applied.error; return }
  pasteError[mi] = ''
  pasteText[mi] = ''
  commit(applied.draft)
}
function clear(): void {
  const d = props.modelValue
  commit({ ...emptyClimbDraft(), units: d.units, rateUnit: d.rateUnit, dirty: true, speedDirty: true, originalClimb: d.originalClimb, originalSpeed: d.originalSpeed })
}
</script>

<style scoped>
.perf-table { border: 1px solid var(--color-border, #e5e7eb); border-radius: 6px; padding: .5rem .75rem; min-width: 0; }
.perf-table > summary { cursor: pointer; min-height: 44px; display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; justify-content: space-between; }
.perf-title { font-weight: 600; }
.perf-status { font-size: .8125rem; }
.perf-status--invalid { color: var(--color-critical, #b91c1c); font-weight: 600; }
.hint { margin: 0; font-size: .875rem; color: var(--color-text-secondary, #6b7280); }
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
