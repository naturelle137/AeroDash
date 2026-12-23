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
import { useI18n } from '@/shared/i18n/translate'
import { localizeCoreText } from '../services/core-text'

const props = defineProps<{ pa: ReturnType<typeof usePressureAltitudeInput>; alertShown?: boolean; hideDerived?: boolean }>()
const { t, n } = useI18n()
const feet = (value: number) => n(value)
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
  const missing = [qnhEmpty.value && t('perf.pa.nameQnh'), elevationEmpty.value && t('perf.pa.nameElevation')].filter(Boolean) as string[]
  return missing.length === 2 ? t('perf.pa.promptBoth', { a: missing[0]!, b: missing[1]! }) : missing.length ? t('perf.pa.promptOne', { a: missing[0]! }) : ''
})

function paError(field: PressureAltitudeField): string | undefined {
  const result = derivation.value
  if (result.status !== 'invalid' || (qnhEmpty.value && elevationEmpty.value)) return undefined
  if ((field === 'qnh' && qnhEmpty.value) || (field === 'elevation' && elevationEmpty.value)) return undefined
  const error = result.errors[field]
  return error === undefined ? undefined : localizeCoreText(error)
}
</script>

<template>
  <fieldset class="pa-method" :class="{ quiet: hideDerived && folded }">
    <legend class="help-head" :class="{ 'sr-only': hideDerived && folded }">{{ t('perf.pa.source') }}
      <InputHelp :label="infoTerm('pressureAltitude').label">{{ infoTerm('pressureAltitudeEntry').explanation }} {{ infoTerm('pressureAltitude').explanation }}</InputHelp>
    </legend>
    <section v-if="automatic" :aria-label="t('perf.pa.fromDepartureAria')" class="derived" data-testid="pa-automatic">
      <p v-if="derivation.status === 'valid'" v-show="!hideDerived">{{ t('perf.pa.departurePre', { label: departureElevation?.label ?? '' }) }}<strong>{{ feet(derivation.displayPressureAltitudeFt) }} ft</strong>{{ t('perf.pa.departurePost', { qnh: effectiveDraft.qnh.trim(), qnhUnit: effectiveDraft.qnhUnit, elevation: effectiveDraft.elevation.trim(), elevationUnit: effectiveDraft.elevationUnit, source: qnhProvenance }) }}</p>
      <p v-else-if="qnhEmpty">{{ t('perf.pa.departureEnterQnh', { label: departureElevation?.label ?? '' }) }}</p>
      <p v-else>{{ t('perf.pa.qnhNotUsable') }}</p>
      <p v-for="warning in warnings" :key="warning" role="alert" class="range-warning">{{ localizeCoreText(warning) }}</p>
      <p v-show="!hideDerived || derivation.status !== 'valid'" class="source-note">{{ t('perf.pa.override') }}</p>
    </section>
    <component :is="folded ? AdvancedSection : 'div'" v-bind="folded ? { summary: t('perf.pa.overrideSummary'), active: !!method, stack: true } : {}" class="pa-choices">
      <label class="choice"><input v-model="method" type="radio" name="pa-method" value="direct" />
        {{ t('perf.pa.methodDirect') }}</label>
      <label class="choice"><input v-model="method" type="radio" name="pa-method" value="qnh-elevation" />
        {{ t('perf.pa.methodDerive') }}</label>
      <!-- Flight Prep already shows the "choose how" alert; the extra line would repeat it. -->
      <p v-if="!method && !alertShown && !automatic">{{ t('perf.pa.noMethod') }}</p>
    </component>
    <div v-if="method === 'direct'" class="fields">
      <div class="value-unit"><label for="pa-direct">{{ t('perf.pa.label') }}<input id="pa-direct" v-model="direct" type="text" inputmode="text" /></label>
        <div class="field unit-field">
          <label class="sr-only" for="pa-direct-unit">{{ t('perf.pa.unit') }}</label>
          <select id="pa-direct-unit" v-model="directUnit">
            <option v-for="unit in PA_ELEVATION_UNITS" :key="unit" :value="unit">{{ unit }}</option>
          </select>
        </div>
      </div>
    </div>
    <p v-if="method === 'direct'">{{ t('perf.pa.directNote') }}</p>
    <section v-if="method === 'qnh-elevation'" :aria-label="t('perf.pa.qnhElevationAria')">
      <InfoPopover term="qnh" />
      <div class="fields">
        <div class="value-unit"><label for="pa-qnh">QNH<input id="pa-qnh" v-model="draft.qnh" type="text" inputmode="decimal" :placeholder="draft.qnh === '' && draft.qnhUnit === effectiveDraft.qnhUnit ? effectiveDraft.qnh : ''" :aria-invalid="!!paError('qnh')" :aria-describedby="qnhEmpty ? 'pa-prompt' : 'pa-qnh-source'" /></label>
        <div class="field unit-field">
          <label class="sr-only" for="pa-qnh-unit">{{ t('perf.pa.qnhUnit') }}</label>
          <select id="pa-qnh-unit" v-model="draft.qnhUnit" :aria-invalid="!!paError('qnhUnit')">
            <option value="">{{ t('perf.pa.selectUnit') }}</option>
            <option v-for="unit in QNH_UNITS" :key="unit" :value="unit">{{ unit }}</option>
          </select>
        </div>
        </div><InfoPopover term="fieldElevation" /><div class="value-unit"><label for="pa-elevation">{{ t('perf.pa.elevation') }}<input id="pa-elevation" v-model="draft.elevation" type="text" inputmode="text" :placeholder="fromDeparture ? effectiveDraft.elevation : ''" :aria-invalid="!!paError('elevation')" /></label>
        <div class="field unit-field">
          <label class="sr-only" for="pa-elevation-unit">{{ t('perf.pa.elevationUnit') }}</label>
          <select id="pa-elevation-unit" v-model="draft.elevationUnit" :aria-invalid="!!paError('elevationUnit')">
            <option value="">{{ t('perf.pa.selectUnit') }}</option>
            <option v-for="unit in PA_ELEVATION_UNITS" :key="unit" :value="unit">{{ unit }}</option>
          </select>
        </div>
      </div></div>
      <p v-if="!qnhEmpty" id="pa-qnh-source" class="source-note">{{ t('perf.pa.qnhUsed', { qnh: effectiveDraft.qnh.trim(), unit: effectiveDraft.qnhUnit, source: qnhProvenance }) }}</p>
      <p v-for="field in (['qnh', 'qnhUnit', 'elevation', 'elevationUnit'] as const)" v-show="paError(field)" :key="field" class="field-error">{{ paError(field) }}</p>

      <button v-if="savedRunway" type="button" class="secondary" @click="useRunwayElevation()">
        {{ t('perf.pa.useRunwayElevation') }}</button>
      <p v-if="notice" role="status">{{ t(notice) }}</p>
      <p v-if="draft.elevation || fromDeparture">{{ t('perf.pa.elevationSource', { source: elevationProvenance }) }}</p>
      <div v-for="warning in warnings" :key="warning" role="alert" class="range-warning">
        <p>{{ localizeCoreText(warning) }}</p>
        <p v-if="qnhConfirmation.confirmed.value">{{ t('perf.pa.qnhConfirmed') }}</p>
        <button v-else type="button" @click="qnhConfirmation.confirm()">{{ t('perf.pa.qnhConfirm', { qnh: effectiveDraft.qnh.trim(), unit: effectiveDraft.qnhUnit }) }}</button>
      </div>
      <div v-if="derivation.status === 'valid'" :aria-label="t('perf.pa.derivedAria')" class="derived">
        <p>{{ t('perf.pa.derived') }} <strong>{{ feet(derivation.displayPressureAltitudeFt) }} ft</strong></p>

      </div>
      <p v-else-if="prompt" id="pa-prompt">{{ prompt }}</p>
      <p v-else>{{ t('perf.pa.noDerived') }}</p>
      <details class="method-limits"><summary>{{ t('perf.pa.methodSummary') }}</summary><p>
        {{ t('perf.pa.methodText') }}</p></details>
    </section>
  </fieldset>
</template>

<style scoped>
.quiet { border: 0; padding: 0; margin: 0; }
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
