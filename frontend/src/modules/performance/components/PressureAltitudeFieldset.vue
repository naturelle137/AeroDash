<script setup lang="ts">
import { computed } from 'vue'
import {
  PA_ELEVATION_UNITS,
  QNH_UNITS,
  type PressureAltitudeField,
} from '@/core/logic/pressure-altitude'
import type { usePressureAltitudeInput } from '../composables/pressure-altitude-input'
import InputHelp from './InputHelp.vue'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import AdvancedSection from '@/shared/components/AdvancedSection.vue'
import { infoTerm } from '@/shared/i18n/info-terms'

const props = defineProps<{ pa: ReturnType<typeof usePressureAltitudeInput>; alertShown?: boolean }>()
// Destructured refs so the template unwraps them; the composable instance itself is not reactive.
const { warnings, qnhConfirmation, qnhProvenance, effectiveDraft, effectiveMethod, fromDeparture, departureElevation, method, direct, directUnit, draft, derivation, savedRunway, notice, elevationProvenance, useRunwayElevation } = props.pa

const qnhEmpty = computed(() => !effectiveDraft.value.qnh.trim())
const elevationEmpty = computed(() => !effectiveDraft.value.elevation.trim())
// No explicit choice, yet a departure supplies the elevation: derived from its QNH, nothing more to enter.
const automatic = computed(() => !method.value && effectiveMethod.value === 'qnh-elevation')
// An empty field is named once in the prompt, never as a red error.
// A departure that supplies the elevation derives the pressure altitude on its own; choosing another source is an override.
const folded = computed(() => departureElevation.value !== null)
const prompt = computed(() => {
  const missing = [qnhEmpty.value && 'QNH', elevationEmpty.value && 'field elevation'].filter(Boolean)
  return missing.length ? `Enter ${missing.join(' and ')}.` : ''
})

function paError(field: PressureAltitudeField): string | undefined {
  const result = derivation.value
  if (result.status !== 'invalid' || (qnhEmpty.value && elevationEmpty.value)) return undefined
  if ((field === 'qnh' && qnhEmpty.value) || (field === 'elevation' && elevationEmpty.value)) return undefined
  return result.errors[field]
}
</script>

<template>
  <fieldset class="pa-method">
    <legend class="help-head">Pressure altitude source
      <InputHelp :label="infoTerm('pressureAltitude').label">{{ infoTerm('pressureAltitudeEntry').explanation }} {{ infoTerm('pressureAltitude').explanation }}</InputHelp>
    </legend>
    <section v-if="automatic" aria-label="Pressure altitude from the departure" class="derived" data-testid="pa-automatic">
      <p v-if="derivation.status === 'valid'">Departure {{ departureElevation?.label }}: pressure altitude <strong>{{ derivation.displayPressureAltitudeFt }} ft</strong> from QNH {{ effectiveDraft.qnh.trim() }} {{ effectiveDraft.qnhUnit }} and elevation {{ effectiveDraft.elevation.trim() }} {{ effectiveDraft.elevationUnit }}. {{ qnhProvenance }}</p>
      <p v-else-if="qnhEmpty">Enter QNH for the departure in Weather; elevation comes from the departure runway {{ departureElevation?.label }}.</p>
      <p v-else>QNH is not usable; correct it in Weather.</p>
      <p v-for="warning in warnings" :key="warning" role="alert" class="range-warning">{{ warning }}</p>
      <p class="source-note">To override, open the source override below.</p>
    </section>
    <component :is="folded ? AdvancedSection : 'div'" v-bind="folded ? { summary: 'Pressure altitude source override', active: !!method, stack: true } : {}" class="pa-choices">
      <label class="choice"><input v-model="method" type="radio" name="pa-method" value="direct" />
      Enter pressure altitude directly</label>
      <label class="choice"><input v-model="method" type="radio" name="pa-method" value="qnh-elevation" />
      Derive from QNH and field elevation</label>
      <!-- Flight Prep already shows the "choose how" alert; the extra line would repeat it. -->
      <p v-if="!method && !alertShown && !automatic">No method selected.</p>
    </component>
    <div v-if="method === 'direct'" class="fields">
      <div class="value-unit"><label for="pa-direct">Pressure altitude<input id="pa-direct" v-model="direct" type="text" inputmode="text" /></label>
        <div class="field unit-field">
          <label class="sr-only" for="pa-direct-unit">Pressure altitude unit</label>
          <select id="pa-direct-unit" v-model="directUnit">
            <option v-for="unit in PA_ELEVATION_UNITS" :key="unit" :value="unit">{{ unit }}</option>
          </select>
        </div>
      </div>
    </div>
    <p v-if="method === 'direct'">Used exactly as entered. Field elevation is never treated as pressure altitude.</p>
    <section v-if="method === 'qnh-elevation'" aria-label="QNH and field elevation">
      <InfoPopover term="qnh" />
      <div class="fields">
        <div class="value-unit"><label for="pa-qnh">QNH<input id="pa-qnh" v-model="draft.qnh" type="text" inputmode="decimal" :placeholder="draft.qnh === '' && draft.qnhUnit === effectiveDraft.qnhUnit ? effectiveDraft.qnh : ''" :aria-invalid="!!paError('qnh')" :aria-describedby="qnhEmpty ? 'pa-prompt' : 'pa-qnh-source'" /></label>
        <div class="field unit-field">
          <label class="sr-only" for="pa-qnh-unit">QNH unit</label>
          <select id="pa-qnh-unit" v-model="draft.qnhUnit" :aria-invalid="!!paError('qnhUnit')">
            <option value="">Select unit</option>
            <option v-for="unit in QNH_UNITS" :key="unit" :value="unit">{{ unit }}</option>
          </select>
        </div>
        </div><InfoPopover term="fieldElevation" /><div class="value-unit"><label for="pa-elevation">Pressure-altitude field elevation<input id="pa-elevation" v-model="draft.elevation" type="text" inputmode="text" :placeholder="fromDeparture ? effectiveDraft.elevation : ''" :aria-invalid="!!paError('elevation')" /></label>
        <div class="field unit-field">
          <label class="sr-only" for="pa-elevation-unit">Pressure-altitude field elevation unit</label>
          <select id="pa-elevation-unit" v-model="draft.elevationUnit" :aria-invalid="!!paError('elevationUnit')">
            <option value="">Select unit</option>
            <option v-for="unit in PA_ELEVATION_UNITS" :key="unit" :value="unit">{{ unit }}</option>
          </select>
        </div>
      </div></div>
      <p v-if="!qnhEmpty" id="pa-qnh-source" class="source-note">QNH used: {{ effectiveDraft.qnh.trim() }} {{ effectiveDraft.qnhUnit }}. {{ qnhProvenance }}</p>
      <p v-for="field in (['qnh', 'qnhUnit', 'elevation', 'elevationUnit'] as const)" v-show="paError(field)" :key="field" class="field-error">{{ paError(field) }}</p>

      <button v-if="savedRunway" type="button" class="secondary" @click="useRunwayElevation()">
        Use saved manual runway elevation</button>
      <p v-if="notice" role="status">{{ notice }}</p>
      <p v-if="draft.elevation || fromDeparture">Field elevation source: {{ elevationProvenance }}</p>
      <div v-for="warning in warnings" :key="warning" role="alert" class="range-warning">
        <p>{{ warning }}</p>
        <p v-if="qnhConfirmation.confirmed.value">Confirmed by pilot: this QNH entry is kept. The warning stays active.</p>
        <button v-else type="button" @click="qnhConfirmation.confirm()">Confirm QNH {{ effectiveDraft.qnh.trim() }} {{ effectiveDraft.qnhUnit }} entry</button>
      </div>
      <div v-if="derivation.status === 'valid'" aria-label="Derived pressure altitude" class="derived">
        <p>Derived pressure altitude: <strong>{{ derivation.displayPressureAltitudeFt }} ft</strong></p>

      </div>
      <p v-else-if="prompt" id="pa-prompt">{{ prompt }}</p>
      <p v-else>No derived pressure altitude. Enter QNH and field elevation with units.</p>
      <details class="method-limits"><summary>Method: ICAO/WMO standard-atmosphere QNH relationship</summary><p>
        Pressure altitude equals field elevation plus the standard-atmosphere pressure altitude of QNH,
        using 1013.25 hPa, 288.15 K, 0.0065 K/m and pressure exponent 5.25588.
        At exactly 1013.25 hPa, pressure altitude equals elevation; 1013 hPa is a different setting.
        Display rounds toward positive infinity to whole ft; table lookup uses the unrounded value.
        It assumes current QNH for this aerodrome and elevation at the point where pressure altitude is needed;
        it does not correct for non-standard temperature or observation rounding.
        It is not the 30 ft/hPa rule of thumb, not an aircraft model and not validated against your POH/AFM.
        These inputs are not stored.</p></details>
    </section>
  </fieldset>
</template>

<style scoped>
.pa-choices { display: grid; gap: .5rem; }
.pa-method { border: 1px solid var(--color-border); border-radius: 8px; padding: 1rem; margin: 1rem 0; display: grid; gap: .5rem; min-width: 0; }
.fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); gap: 1rem; }
label { display: grid; gap: .5rem; }
.value-unit > * { min-width: 0; }
.value-unit input, .value-unit select { width: 100%; box-sizing: border-box; }
.value-unit label { overflow-wrap: anywhere; }
.value-unit { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: .5rem; align-items: end; }
.unit-field { max-width: 6rem; }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
.field { display: grid; gap: .5rem; align-content: start; }
input, select, button { font: inherit; padding: .75rem; min-height: 44px; border-radius: 6px; border: 1px solid var(--color-border); background: var(--color-surface); color: inherit; min-width: 0; }
.choice { display: flex; align-items: center; gap: .5rem; min-height: 44px; padding: .5rem; cursor: pointer; }
.choice input { min-height: 24px; }
.secondary { justify-self: start; font-weight: 500; cursor: pointer; }
.field-error { color: var(--color-critical, #b3261e); margin: 0; }
.derived strong { font-size: 1.25rem; }
summary { min-height: 44px; display: flex; align-items: center; cursor: pointer; }
.method-limits { font-size: .9rem; overflow-wrap: anywhere; }
p { line-height: 1.6; }
[role="alert"] p { margin: 0; }
.range-warning { display: grid; gap: .5rem; }
[role="alert"] { padding: .75rem; border-left: 4px solid var(--color-warning, #ba7b24); }
</style>
