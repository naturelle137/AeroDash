<script setup lang="ts">
import InfoPopover from '@/shared/components/InfoPopover.vue'
import InputHelp from './InputHelp.vue'
import WeatherLink from './WeatherLink.vue'
import AdvancedSection from '@/shared/components/AdvancedSection.vue'
import DismissibleWarning from '@/shared/components/DismissibleWarning.vue'
import { computed, onScopeDispose, reactive, watch } from 'vue'
import { useNotificationsStore } from '@/stores/notifications.store'
import type { Notification } from '@/core/domain/notification.schema'
import { compareWindLimits, windLimitsNotChecked, WIND_LIMITS_NOT_CHECKED_NOTE } from '@/core/logic/wind-limits'
import type { AircraftProfileWindLimit } from '@/core/adapters/aircraft.schema'
import { useWeatherInputsStore } from '@/modules/weather/stores/weather-inputs.store'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import { resolveWind } from '@/core/logic/weather-inputs'
import { numericInputCode, type InputValidationCode } from '@/core/logic/input-validation-code'
import { useValidationNotification, type RejectedField } from '@/shared/composables/useValidationNotification'
import { useLoadedUnitPreferences } from '@/modules/performance/stores/unit-preferences.store'
import { computeWindComponents, correctionWindComponents, convertWindSpeedText, missingVariationText, runwayWindReferences, windComponentsInUnit, WIND_SPEED_UNITS, type WindReference, type WindComponentField, type WindComponentInput } from '@/core/logic/wind-components'

const units = useLoadedUnitPreferences()
const props = defineProps<{ aircraftId?: string; windLimits?: AircraftProfileWindLimit[]; weatherOnPage?: boolean }>()
const emit = defineEmits<{ compared: [complete: boolean] }>()
const weather = useWeatherInputsStore()
const runwayStore = useManualRunwayStore()
if (!runwayStore.loaded) runwayStore.load()
// Heading of the saved, current runway as the pilot entered it; never derived from the designator.
const runwayHeading = computed(() => {
  const runway = runwayStore.current?.record.runway
  return runway?.heading === undefined ? null : { text: String(runway.heading), label: `${runway.aerodrome} ${runway.designator}`, icao: runway.icao }
})
// The wind fields here are an override; while both are blank the shared Weather wind is used.
const wind = computed(() => {
  const entered = resolveWind({ ...input.value, gustSpeed: input.value.gustSpeed ?? '' }, weather.wind)
  const metar = weather.currentMetarWind
  if (entered.source !== 'none' || !metar || runwayHeading.value?.icao !== metar.station) return entered
  return { value: { windDirection: metar.wind.direction, windSpeed: metar.wind.speed, unit: metar.wind.unit, gustSpeed: input.value.gustSpeed?.trim() ? input.value.gustSpeed : metar.wind.gust ?? '' }, source: 'metar' as const }
})
// Retrieved METAR, TAF and model wind is true; a manual wind has only the reference the pilot declares.
const retrieved = computed(() => wind.value.source === 'metar' || (wind.value.source === 'weather' && weather.windFieldSource('windDirection') !== null))
// The reference of a typed wind is the pilot's choice for this aerodrome, kept with the flight.
const windReference = computed(() => (retrieved.value ? 'true' : weather.windReference) as WindReference)
const saved = computed(() => runwayStore.current?.record.runway)
// Reference and variation belong to the saved runway; a heading typed here has no stated reference.
const stored = computed(() => runwayWindReferences(saved.value ?? {}))
const runwayReference = computed<WindReference>(() => input.value.runwayHeading.trim() ? 'not-stated' : stored.value.runwayReference ?? 'not-stated')
const effective = computed<WindComponentInput>(() => ({
  ...wind.value.value,
  runwayHeading: input.value.runwayHeading.trim() ? input.value.runwayHeading : runwayHeading.value?.text ?? '',
  runwayReference: runwayReference.value,
  windReference: windReference.value,
  variation: stored.value.variation,
  variationDirection: stored.value.variationDirection,
}))
// Needed unless both references are stated and equal.
const needsVariation = computed(() => runwayReference.value === 'not-stated' || windReference.value === 'not-stated' || runwayReference.value !== windReference.value)
const variationMissing = computed(() => needsVariation.value && !saved.value?.magneticVariation && !!saved.value)
// Heading or references that shape the components stay visible; only an untouched, blank set is folded away.
const referencesActive = computed(() => !!(input.value.runwayHeading.trim() || runwayHeading.value || weather.windReference !== 'not-stated'))
// Flight Prep folds this panel away until a wind, a pilot entry or a notice exists; the standalone page keeps it open.
const folded = computed(() => !!props.weatherOnPage)
const windPresent = computed(() => wind.value.source !== 'none' || overridden.value || !!(input.value.runwayHeading.trim() || weather.windReference !== 'not-stated')
  || notifications.value.length > 0 || Object.keys(errors.value).length > 0 || gustResult.value?.status === 'invalid')
const reference = computed(() => result.value.status === 'valid' ? result.value.reference : null)
const REFERENCE_LABEL: Record<WindReference, string> = { true: 'True', magnetic: 'Magnetic', 'not-stated': 'Not stated' }
const windReferenceModel = computed({ get: () => windReference.value, set: (value: WindReference) => { weather.windReference = value } })
const provenance = computed(() => {
  if (wind.value.source === 'manual') return 'Manual entry here overrides the Weather wind.'
  if (wind.value.source === 'metar') return `METAR ${weather.currentMetarWind!.station} via wxdecoder.com, observed ${weather.currentMetarWind!.time} (retrieved, unverified).`
  if (wind.value.source === 'none') return 'No wind entered. Enter it here or in Weather.'
  const note = weather.sourceOf('wind')
  return `Wind from Weather (${note ?? 'manual entry'}${note ? weather.verified.windDirection && weather.verified.windSpeed ? '; retrieved, verified by pilot' : '; retrieved, unverified' : ''}).`
})
const missingInWeather = computed(() => props.weatherOnPage && wind.value.source === 'none')
// While the Weather wind is shown, its unit is shown too; the unit is edited in Weather.
const unitModel = computed({ get: () => effective.value.unit, set: (unit: string) => {
    // Changing the unit converts the entered speed instead of reinterpreting it.
    const converted = convertWindSpeedText(input.value.windSpeed, input.value.unit, unit)
    input.value.unit = unit
    if (converted !== null) input.value.windSpeed = converted
  } })
// A non-kt preference shows components and limits in that unit; kt keeps the entered unit.
const displayUnit = computed(() => units.preferences.windSpeed === 'kt' ? undefined : units.preferences.windSpeed)
const shown = computed(() => result.value.status === 'valid' ? windComponentsInUnit(result.value, displayUnit.value ?? result.value.unit) : null)
const gustShown = computed(() => gustResult.value?.status === 'valid' ? windComponentsInUnit(gustResult.value, displayUnit.value ?? gustResult.value.unit) : null)
const gustSource = computed<'pilot' | 'retrieved'>(() => !input.value.gustSpeed?.trim() && (wind.value.source === 'metar' || (wind.value.source === 'weather' && !!weather.windFieldSource('gustSpeed'))) && effective.value.gustSpeed?.trim() ? 'retrieved' : 'pilot')
const conservative = computed(() => correctionWindComponents(effective.value))
const uncertain = computed(() => conservative.value.status === 'missing-variation' || (conservative.value.status === 'valid' && conservative.value.bounded))
const notifications = computed(() => uncertain.value ? [] : compareWindLimits(effective.value, props.windLimits, gustSource.value, displayUnit.value))
const notChecked = computed(() => uncertain.value && props.windLimits?.length ? 'Wind limits are not checked while the reference is uncertain.' : windLimitsNotChecked(effective.value, props.windLimits))
const input = defineModel<WindComponentInput>({ default: () => reactive({ runwayHeading: '', windDirection: '', windSpeed: '', unit: 'kt', runwayReference: 'not-stated', windReference: 'not-stated', variation: '' }) })
// The saved preference sets only the unit of an empty wind entry; typed text converts through the selector.
const entryEmpty = () => !input.value.windSpeed.trim() && !input.value.gustSpeed?.trim()
if (entryEmpty()) input.value.unit = units.preferences.windSpeed
watch(() => units.preferences.windSpeed, (unit) => { if (entryEmpty()) input.value.unit = unit }, { flush: 'sync' })
const shared = useNotificationsStore()
watch(notifications, list => shared.replace('wind', list.map(({ id, severity, message }) => ({ id, severity: severity as Notification['severity'], message, context: 'Wind.Limits', persistent: false, dismissible: true }))), { immediate: true, flush: 'sync' })
onScopeDispose(() => shared.clear('wind'))
// A heading typed for one runway must not silently apply to another selected runway.
watch(() => runwayStore.current?.record.runway && [runwayStore.current.record.runway.aerodrome, runwayStore.current.record.runway.designator, runwayStore.current.record.runway.heading], () => { input.value.runwayHeading = '' }, { flush: 'sync' })
watch(() => [input.value.windDirection, input.value.windSpeed, input.value.unit], () => { input.value.gustSpeed = '' }, { flush: 'sync' })
watch([() => wind.value.source, () => wind.value.value.windDirection, () => wind.value.value.windSpeed, () => wind.value.value.unit], () => { input.value.gustSpeed = '' }, { flush: 'sync' })
const gustResult = computed(() => effective.value.gustSpeed?.trim() ? computeWindComponents({ ...effective.value, windSpeed: effective.value.gustSpeed ?? '' }) : null)
// Computed, so results recompute or clear synchronously with every edit.
const result = computed(() => computeWindComponents(effective.value))
// Reported from the comparison inputs themselves: input errors can be suppressed or never raised.
watch(() => result.value.status === 'valid' && !uncertain.value && gustResult.value?.status !== 'invalid', complete => emit('compared', complete), { immediate: true, flush: 'sync' })
const overridden = computed(() => [input.value.windDirection, input.value.windSpeed, input.value.gustSpeed].some(text => !!text?.trim()))
const usedWind = computed(() => {
  const { windDirection, windSpeed, unit, gustSpeed } = effective.value
  if (!windDirection.trim() && !windSpeed.trim()) return 'Not entered'
  const direction = windDirection.trim() ? `from ${windDirection.trim()}°` : 'direction not entered'
  const speed = windSpeed.trim() ? `${windSpeed.trim()} ${unit}` : 'speed not entered'
  return `${direction}, ${speed}${gustSpeed?.trim() ? `, gust ${gustSpeed.trim()} ${unit}` : ''}`
})
const errors = computed<Partial<Record<WindComponentField, string>>>(() => result.value.status === 'invalid' ? result.value.errors : {})
const describedBy = (field: WindComponentField) => errors.value[field] ? `wind-${field}-error` : undefined
const WIND_FIELD_TEXT: Record<WindComponentField, () => string> = {
  runwayHeading: () => effective.value.runwayHeading,
  windDirection: () => effective.value.windDirection,
  windSpeed: () => effective.value.windSpeed,
  unit: () => '',
  variation: () => effective.value.variation ?? '',
}
const rejected = computed<RejectedField[]>(() => [
  ...(Object.keys(errors.value) as WindComponentField[]).map((field) => ({
    field: `wind.${field}`,
    code: (field === 'unit' ? 'INVALID_SELECTION' : numericInputCode(WIND_FIELD_TEXT[field]())) as InputValidationCode,
  })),
  // The gust is checked as a wind speed; heading and direction errors are already named above.
  ...(gustResult.value?.status === 'invalid' && gustResult.value.errors.windSpeed
    ? [{ field: 'wind.gustSpeed', code: numericInputCode(effective.value.gustSpeed ?? '') }] : []),
])
useValidationNotification('windInput', 'Wind.Validation', rejected)
// A dismissed limit warning returns for another aircraft, another limit text or another exceeding wind.
const warningKey = (note: ReturnType<typeof compareWindLimits>[number]) => JSON.stringify([props.aircraftId, note.message, note.provenance.endsWith(' gust') ? gustResult.value : result.value])
const COMPONENT_LABEL = { MaxTotalWind: 'total wind', MaxTailwind: 'tailwind', MaxCrosswind: 'crosswind', MaxGust: 'gust' }
const abs = (value: number) => Math.abs(value).toFixed(1)
</script>

<template>
  <section :class="{ panel: !folded }" :aria-labelledby="folded ? undefined : 'manual-wind-heading'" :aria-label="folded ? 'Manual wind components' : undefined">
    <p v-if="notChecked && folded" class="advisory" data-advisory="wind-limits-not-checked"><strong>Wind limits not checked:</strong> {{ notChecked }}. {{ WIND_LIMITS_NOT_CHECKED_NOTE }}</p>
    <component :is="folded ? AdvancedSection : 'div'" v-bind="folded ? { summary: 'Manual wind components', active: windPresent, stack: true } : {}" :class="{ body: !folded }">
    <div class="help-head"><h3 v-if="!folded" id="manual-wind-heading">Manual wind components</h3>
    <InfoPopover term="windComponents" />
    <InputHelp label="Wind components">Enter the runway heading, and the wind you obtained from an
      official source in Weather or as an override here. Choose the reference (true or magnetic) of the wind; the runway's bearing reference and magnetic variation are saved with the runway. Retrieved METAR, TAF and model wind is true. The runway
      heading is not derived from the designator. An unstated reference is bounded by the saved variation; without a variation nothing is derived. The advisory comparison below rounds headwind down and tailwind and crosswind up to 0.1. Check all limits yourself; missing or invalid gusts are not assessed and no suitability verdict is given. Pilot in command remains responsible.</InputHelp>
    </div>
    <p><strong>{{ wind.source === 'metar' ? 'Retrieved and unverified' : 'User-entered' }} — advisory only.</strong></p>
    <AdvancedSection summary="Runway heading and references" :active="referencesActive">
    <div class="fields">
      <div class="field">
        <label for="wind-runway-heading">Runway heading (°, 1–360)</label> <InfoPopover term="runwayHeading" />
        <input id="wind-runway-heading" v-model="input.runwayHeading" type="text" inputmode="decimal" autocomplete="off"
          :placeholder="runwayHeading?.text ?? ''" :aria-invalid="!!errors.runwayHeading" :aria-describedby="describedBy('runwayHeading')" />
        <p v-if="runwayHeading && !input.runwayHeading.trim()" class="hint">Heading {{ runwayHeading.text }}° from saved runway {{ runwayHeading.label }} (pilot-entered). Type here to override.</p>
        <p v-if="errors.runwayHeading" id="wind-runwayHeading-error" class="field-error">{{ errors.runwayHeading }}</p>
        <p v-if="saved && !input.runwayHeading.trim()" class="hint" id="wind-runway-stored">Bearing reference: {{ saved.headingReference ?? 'not stated' }}; magnetic variation: {{ saved.magneticVariation ? `${saved.magneticVariation.degrees}° ${saved.magneticVariation.direction}` : 'not stated' }} (saved with {{ runwayHeading?.label }}).</p>
        <p v-else-if="input.runwayHeading.trim()" class="hint">A heading typed here has no stated reference.</p>
      </div>
      <div v-if="!weatherOnPage || wind.source === 'manual'" class="field">
        <div class="help-head"><label for="wind-reference">Wind direction reference</label> <InfoPopover term="windReference" /></div>
        <select id="wind-reference" v-model="windReferenceModel" :disabled="retrieved">
          <option v-for="ref in (['not-stated', 'magnetic', 'true'] as const)" :key="ref" :value="ref">{{ REFERENCE_LABEL[ref] }}</option>
        </select>
        <p v-if="retrieved" class="hint">True: METAR, TAF and model wind directions are reported relative to true north.</p>
      </div>
      <p v-if="variationMissing" class="field-error" id="wind-variation-missing" role="alert">
        <WeatherLink target="manual-runway-variation">{{ missingVariationText(saved!.aerodrome) }}</WeatherLink>
      </p>
    </div>
    </AdvancedSection>
    <div class="used-wind">
      <p id="wind-used">Wind used: <strong>{{ usedWind }}</strong><template v-if="missingInWeather"> · <WeatherLink target="weather-wind-direction">Edit wind in Weather</WeatherLink></template></p>
      <p v-if="!missingInWeather" class="source-note">{{ provenance }}</p>
      <p v-if="gustSource === 'retrieved'" id="wind-gust-help">{{ weather.verified.gustSpeed && wind.source === 'weather' ? 'Retrieved gust verified by pilot' : 'METAR gust (retrieved, unverified)' }}; type a gust to replace it.</p>
      <p v-if="errors.windDirection" id="wind-windDirection-error" class="field-error">{{ errors.windDirection }}</p>
      <p v-if="errors.windSpeed" id="wind-windSpeed-error" class="field-error">{{ errors.windSpeed }}</p>
      <p v-if="errors.unit" id="wind-unit-error" class="field-error">{{ errors.unit }}</p>
      <p v-if="gustResult?.status === 'invalid'" class="field-error">Gust comparison unavailable: check gust, direction and runway heading.</p>
      <WeatherLink v-if="weatherOnPage && !missingInWeather" target="weather-wind-direction">Edit wind in Weather</WeatherLink>
    </div>
    <AdvancedSection summary="Wind override (optional)" :active="overridden" :start-open="!weatherOnPage">
      <div class="field">
        <label for="wind-direction">Wind from (°, 1–360)</label> <InfoPopover term="windDirection" />
        <input id="wind-direction" v-model="input.windDirection" type="text" inputmode="decimal" autocomplete="off" :placeholder="wind.source !== 'manual' && wind.source !== 'none' ? wind.value.windDirection : ''"
          :aria-invalid="!!errors.windDirection" :aria-describedby="describedBy('windDirection')" />
      </div>
      <div class="field value-unit">
        <div class="field">
          <label for="wind-speed">Wind speed</label> <InfoPopover term="windSpeed" />
          <input id="wind-speed" v-model="input.windSpeed" type="text" inputmode="decimal" autocomplete="off" :placeholder="wind.source !== 'manual' && wind.source !== 'none' ? wind.value.windSpeed : ''"
            :aria-invalid="!!errors.windSpeed" :aria-describedby="describedBy('windSpeed')" />
        </div>
        <div class="field">
          <label class="sr-only" for="wind-speed-unit">Wind speed unit</label>
          <select id="wind-speed-unit" v-model="unitModel" :disabled="wind.source === 'weather' || wind.source === 'metar'" :aria-invalid="!!errors.unit" :aria-describedby="describedBy('unit')">
            <option v-for="unit in WIND_SPEED_UNITS" :key="unit" :value="unit">{{ unit }}</option>
          </select>
        </div>
      </div>
      <div class="field">
        <div class="help-head"><label for="wind-gust">Gust speed (optional, same unit)</label> <InfoPopover term="windGust" /></div>
        <div class="value-unit">
          <input id="wind-gust" v-model="input.gustSpeed" type="text" inputmode="decimal" autocomplete="off" :placeholder="wind.source === 'weather' ? wind.value.gustSpeed : ''" :aria-invalid="gustResult?.status === 'invalid'" aria-describedby="wind-gust-help" />
          <span class="unit-note">{{ unitModel }}</span>
        </div>
        <p v-if="gustSource !== 'retrieved'" id="wind-gust-help">Pilot-entered gust; re-enter after changing wind direction, speed or unit.</p>
      </div>
    </AdvancedSection>
    <div role="status" aria-label="Wind components" class="result">
      <p v-if="notChecked && !folded" class="advisory" data-advisory="wind-limits-not-checked"><strong>Wind limits not checked:</strong> {{ notChecked }}. {{ WIND_LIMITS_NOT_CHECKED_NOTE }}</p>
      <template v-if="result.status === 'valid' && uncertain">
        <p v-if="conservative.status === 'missing-variation'">{{ missingVariationText(saved?.aerodrome ?? 'the aerodrome') }}</p>
        <p v-else-if="conservative.status === 'valid'">Conservative components: {{ conservative.headwind >= 0 ? 'headwind' : 'tailwind' }} {{ Math.abs(conservative.headwind) }} kt; crosswind {{ conservative.crosswind }} kt (reference bounded by stored variation).</p>
      </template>
      <template v-else-if="result.status === 'valid'">
        <p v-if="Number(effective.windSpeed.replace(',', '.')) === 0">Calm wind (0 {{ result.unit }}).</p>
        <InfoPopover v-if="shown" term="windComponentResult" />
        <dl v-if="shown">
          <div>
            <dt>{{ shown.headwind >= 0 ? 'Headwind' : 'Tailwind' }}</dt>
            <dd>{{ abs(shown.headwind) }} {{ shown.unit }}</dd>
          </div>
          <div>
            <dt>Crosswind</dt>
            <dd v-if="shown.crosswind === 0">0.0 {{ shown.unit }}</dd>
            <dd v-else>{{ abs(shown.crosswind) }} {{ shown.unit }} from the {{ shown.crosswind > 0 ? 'right' : 'left' }}</dd>
          </div>
        </dl>
        <InfoPopover v-if="gustShown" term="windGustResult" />
        <dl v-if="gustShown" aria-label="Gust components">
          <div>
            <dt>Gust {{ gustShown.headwind >= 0 ? 'headwind' : 'tailwind' }}</dt>
            <dd>{{ abs(gustShown.headwind) }} {{ gustShown.unit }}</dd>
          </div>
          <div>
            <dt>Gust crosswind</dt>
            <dd v-if="gustShown.crosswind === 0">0.0 {{ gustShown.unit }}</dd>
            <dd v-else>{{ abs(gustShown.crosswind) }} {{ gustShown.unit }} from the {{ gustShown.crosswind > 0 ? 'right' : 'left' }}</dd>
          </div>
        </dl>
        <template v-for="(note, index) in notifications" :key="index">
          <p v-if="note.severity === 'CRITICAL'" role="alert" class="critical banner--critical banner--flashing">{{ note.severity }} {{ note.id }}: {{ note.message }}</p>
          <DismissibleWarning v-else :key="warningKey(note)" data-warning="WARN-WX-001" :message="`${note.id}: ${note.message}`"
            :dismiss-label="`Dismiss ${COMPONENT_LABEL[note.component]} limit warning (${note.provenance})`" />
        </template>
        <p v-if="reference?.status === 'unreconciled'" class="warning" role="alert">Calculated with unreconciled references: the runway bearing or the wind direction is not stated as true or magnetic, so the components may differ by the magnetic variation. Limit warnings stay active.</p>
        <p v-else-if="reference?.status === 'converted'" class="hint">Wind direction converted from {{ reference.from }} to {{ reference.to }} with the variation saved with the runway, {{ reference.variation }}°{{ reference.direction }} (unverified).</p>
        <p v-else-if="reference" class="hint">Heading and wind direction both {{ reference.reference }}.</p>
      </template>
      <p v-else-if="result.status === 'invalid'">No wind components: correct the highlighted entries.<template v-if="errors.runwayHeading && !referencesActive"> Enter the runway heading under “Runway heading and references”.</template></p>
      <p v-else>Enter wind direction and speed{{ referencesActive ? ' and runway heading' : '' }}.</p>
    </div>
    </component>
  </section>
</template>

<style scoped>
.body { display: grid; gap: .75rem; }
.panel { padding: 1rem; border: 1px solid var(--color-border); border-radius: 12px; min-width: 0; display: grid; gap: .75rem; }
h3, p { margin: 0; }
p { line-height: 1.6; overflow-wrap: anywhere; }
.fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); gap: 1rem; }
.field { display: grid; gap: .5rem; align-content: start; min-width: 0; }
.value-unit { display: grid; gap: .5rem; grid-template-columns: minmax(0, 1fr) auto; align-items: end; }
.used-wind { display: grid; gap: .25rem; justify-items: start; }
.unit-note { min-height: 44px; display: flex; align-items: center; }
.value-unit select { max-width: 6rem; }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
input, select { font: inherit; padding: .75rem; min-height: 44px; border-radius: 6px; border: 1px solid var(--color-border); background: var(--color-surface); color: inherit; min-width: 0; box-sizing: border-box; width: 100%; }
[aria-invalid="true"] { border-color: var(--color-critical, #c0392b); border-width: 2px; }
.field-error { color: var(--color-critical, #c0392b); font-weight: 600; }
.field-error::before { content: '⚠ '; }
.result { border-left: 4px solid var(--color-primary); padding-left: .75rem; display: grid; gap: .5rem; }
dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr)); gap: .75rem; margin: 0; }
dt { font-weight: 600; }
dd { margin: .25rem 0 0; font-size: 1.25rem; font-weight: 700; }
.critical { color: var(--color-critical, #b91c1c); font-weight: 700; padding: .75rem; }
.warning { color: var(--color-warning, #805000); font-weight: 700; }
.hint { font-size: .95rem; }
.advisory { border: 2px solid var(--color-warning, #805000); border-radius: 6px; padding: .5rem .75rem; }
</style>

<style scoped>
/* Keyboard focus must not leave a control under the floating briefing action. */
a, input, select, section :deep(summary) { scroll-margin-bottom: calc(8rem + env(safe-area-inset-bottom, 0px)); }
</style>
