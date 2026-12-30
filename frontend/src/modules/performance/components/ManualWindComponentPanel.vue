<script setup lang="ts">
import { rangeText } from '@/modules/weather/range-text'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import InputHelp from './InputHelp.vue'
import WeatherLink from './WeatherLink.vue'
import AdvancedSection from '@/shared/components/AdvancedSection.vue'
import DismissibleWarning from '@/shared/components/DismissibleWarning.vue'
import { computed, onScopeDispose, reactive, watch } from 'vue'
import { useI18n } from '@/shared/i18n/translate'
import { formatWhen } from '@/shared/i18n/date-text'
import { describeSource } from '@/modules/weather/plan-time'
import { useFlightPlanStore } from '@/modules/flight-plan/stores/flight-plan.store'
import { coreTextKey, localiseDecimal, localizeCoreText } from '../services/core-text'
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
import { computeWindComponents, correctionWindComponents, gustWindInput, convertWindSpeedText, runwayWindReferences, windComponentsInUnit, WIND_SPEED_UNITS, type WindReference, type WindComponentField, type WindComponentInput } from '@/core/logic/wind-components'

const { t, n } = useI18n()
const units = useLoadedUnitPreferences()
const plain = (value: number) => n(value, { maximumFractionDigits: 20 })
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
  return { value: { windDirection: metar.wind.direction, windSpeed: metar.wind.speed, unit: metar.wind.unit, gustSpeed: input.value.gustSpeed?.trim() ? input.value.gustSpeed : metar.wind.gust ?? '', directionRange: metar.wind.range }, source: 'metar' as const }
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
  ...(wind.value.source === 'weather' && weather.otherWinds.length ? { otherWinds: weather.otherWinds } : {}),
}))
// Needed unless both references are stated and equal.
const needsVariation = computed(() => runwayReference.value === 'not-stated' || windReference.value === 'not-stated' || runwayReference.value !== windReference.value)
const variationMissing = computed(() => needsVariation.value && !saved.value?.magneticVariation && !!saved.value)
// Heading or references that shape the components, wherever they come from; worded in the prompts below.
const referencesUsed = computed(() => !!(input.value.runwayHeading.trim() || runwayHeading.value || weather.windReference !== 'not-stated'))
// Only a heading typed here or a reference the pilot chose is an override; a saved runway heading is shown as text.
// In Flight Prep the wind reference is an ordinary entry of the Conditions step, not an override made here.
const referencesActive = computed(() => !!input.value.runwayHeading.trim() || (!props.weatherOnPage && weather.windReference !== 'not-stated'))
// Flight Prep shows the derived wind as text and keeps every input closed until the pilot types one; the standalone page keeps them open.
const folded = computed(() => !!props.weatherOnPage)
const reference = computed(() => result.value.status === 'valid' ? result.value.reference : null)
const referenceLower = (ref: 'true' | 'magnetic') => t(ref === 'true' ? 'perf.wind.refTrueLower' : 'perf.wind.refMagneticLower')
const referenceLabel = (ref: WindReference) => t(ref === 'true' ? 'perf.wind.refTrue' : ref === 'magnetic' ? 'perf.wind.refMagnetic' : 'perf.wind.refNotStated')
const windReferenceModel = computed({ get: () => windReference.value, set: (value: WindReference) => { weather.windReference = value } })
const provenance = computed(() => {
  if (wind.value.source === 'manual') return t('perf.wind.provManual')
  if (wind.value.source === 'metar') return t('perf.prov.metar', { station: weather.currentMetarWind!.station, time: formatWhen(weather.currentMetarWind!.time) })
  if (wind.value.source === 'none') return t('perf.wind.provNone')
  const note = describeSource(weather.sourceOf('wind'), useFlightPlanStore().departureTime)
  return t('perf.wind.provWeather', { source: note ?? t('perf.prov.manualEntry'), state: note ? t(weather.verified.windDirection && weather.verified.windSpeed ? 'perf.prov.verified' : 'perf.prov.unverified') : '' })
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
/** The core words the limit sentence in English; the key lets the shared list render it in the chosen language. */
function limitKeyed(message: string): Pick<Notification, 'messageKey' | 'params'> {
  const hit = coreTextKey(message)
  return hit ? { messageKey: hit.key, params: hit.params as Record<string, string | number> } : {}
}
watch(notifications, list => shared.replace('wind', list.map(({ id, severity, message }) => ({ id, severity: severity as Notification['severity'], message, ...limitKeyed(message), context: 'Wind.Limits', persistent: false, dismissible: true }))), { immediate: true, flush: 'sync' })
onScopeDispose(() => shared.clear('wind'))
// A heading typed for one runway must not silently apply to another selected runway.
watch(() => runwayStore.current?.record.runway && [runwayStore.current.record.runway.aerodrome, runwayStore.current.record.runway.designator, runwayStore.current.record.runway.heading], () => { input.value.runwayHeading = '' }, { flush: 'sync' })
watch(() => [input.value.windDirection, input.value.windSpeed, input.value.unit], () => { input.value.gustSpeed = '' }, { flush: 'sync' })
watch([() => wind.value.source, () => wind.value.value.windDirection, () => wind.value.value.windSpeed, () => wind.value.value.unit], () => { input.value.gustSpeed = '' }, { flush: 'sync' })
const gustResult = computed(() => { const gust = gustWindInput(effective.value); return gust ? computeWindComponents(gust) : null })
// Computed, so results recompute or clear synchronously with every edit.
const result = computed(() => computeWindComponents(effective.value))
// Reported from the comparison inputs themselves: input errors can be suppressed or never raised.
watch(() => result.value.status === 'valid' && !uncertain.value && gustResult.value?.status !== 'invalid', complete => emit('compared', complete), { immediate: true, flush: 'sync' })
const overridden = computed(() => [input.value.windDirection, input.value.windSpeed, input.value.gustSpeed].some(text => !!text?.trim()))
const usedWind = computed(() => {
  const { windDirection, windSpeed, unit, gustSpeed } = effective.value
  if (!windDirection.trim() && !windSpeed.trim()) return t('perf.common.notEntered')
  const range = rangeText(effective.value.directionRange)
  const direction = windDirection.trim() ? `${t('perf.wind.from', { value: windDirection.trim() })}${range ? ` (${range})` : ''}` : range || t('perf.wind.directionNotEntered')
  const speed = windSpeed.trim() ? `${windSpeed.trim()} ${unit}` : t('perf.wind.speedNotEntered')
  return `${direction}, ${speed}${gustSpeed?.trim() ? t('perf.wind.gustPart', { value: gustSpeed.trim(), unit }) : ''}`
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
const componentLabel = (component: 'MaxTotalWind' | 'MaxTailwind' | 'MaxCrosswind' | 'MaxGust') => t(component === 'MaxTotalWind' ? 'perf.wind.totalWind' : component === 'MaxTailwind' ? 'perf.wind.tailwindLower' : component === 'MaxCrosswind' ? 'perf.wind.crosswindLower' : 'perf.wind.gust')
const abs = (value: number) => localiseDecimal(Math.abs(value).toFixed(1))
</script>

<template>
  <section :class="{ panel: !folded }" :aria-labelledby="folded ? undefined : 'manual-wind-heading'" :aria-label="folded ? t('perf.wind.manual') : undefined">
    <p v-if="notChecked && folded" class="advisory" data-advisory="wind-limits-not-checked"><strong>{{ t('perf.wind.limitsNotChecked') }}</strong> {{ localizeCoreText(notChecked) }}. {{ localizeCoreText(WIND_LIMITS_NOT_CHECKED_NOTE) }}</p>
    <div class="body">
    <div class="help-head"><h3 v-if="!folded" id="manual-wind-heading">{{ t('perf.wind.manual') }}</h3><strong v-else>{{ t('perf.corr.wind') }}</strong>
    <InfoPopover term="windComponents" />
    <InputHelp :label="t('perf.wind.componentsLabel')">{{ t('perf.wind.help') }}</InputHelp>
    </div>
    <p v-if="!missingInWeather && (!weatherOnPage || wind.source === 'manual' || wind.source === 'metar')"><strong>{{ wind.source === 'metar' ? t('perf.wind.retrieved') : t('perf.wind.userEntered') }} — {{ t('perf.wind.advisory') }}</strong></p>
    <p v-if="variationMissing" class="field-error" id="wind-variation-missing" role="alert">
      <WeatherLink target="manual-runway-variation" :runway="runwayStore.saved">{{ t('perf.wind.missingVariation', { aerodrome: saved!.aerodrome }) }}</WeatherLink>
    </p>
    <div class="used-wind">
      <template v-if="runwayHeading && !input.runwayHeading.trim() && !weatherOnPage">
        <p id="wind-runway-used">{{ t('perf.wind.runwayUsed', { heading: runwayHeading.text, label: runwayHeading.label }) }}</p>
        <p v-if="saved" class="hint" id="wind-runway-stored">{{ t('perf.wind.storedRefs', { reference: saved.headingReference ? referenceLower(saved.headingReference) : t('perf.wind.notStatedLower'), variation: saved.magneticVariation ? `${plain(saved.magneticVariation.degrees)}° ${saved.magneticVariation.direction}` : t('perf.wind.notStatedLower'), label: runwayHeading?.label ?? '' }) }}</p>
      </template>
      <p v-if="!weatherOnPage || missingInWeather" id="wind-used">{{ t('perf.wind.used') }} <strong>{{ usedWind }}</strong><template v-if="missingInWeather"> · <WeatherLink target="weather-wind-direction">{{ t('perf.wind.editInWeather') }}</WeatherLink></template></p>
      <p v-if="!missingInWeather && !weatherOnPage" class="source-note">{{ provenance }}</p>
      <p v-if="gustSource === 'retrieved'" id="wind-gust-help">{{ t(weather.verified.gustSpeed && wind.source === 'weather' ? 'perf.wind.gustVerified' : 'perf.wind.gustMetar') }}{{ t('perf.wind.gustReplace') }}</p>
      <p v-if="errors.windDirection" id="wind-windDirection-error" class="field-error">{{ localizeCoreText(errors.windDirection) }}</p>
      <p v-if="errors.windSpeed" id="wind-windSpeed-error" class="field-error">{{ localizeCoreText(errors.windSpeed) }}</p>
      <p v-if="errors.unit" id="wind-unit-error" class="field-error">{{ localizeCoreText(errors.unit) }}</p>
      <p v-if="gustResult?.status === 'invalid'" class="field-error">{{ t('perf.wind.gustUnavailable') }}</p>
      </div>
    <component :is="weatherOnPage ? AdvancedSection : 'div'" v-bind="weatherOnPage ? { summary: t('perf.wind.overrideSummary'), active: referencesActive || overridden, stack: true } : {}" class="wind-inputs">
    <AdvancedSection :summary="t('perf.wind.refsSummary')" :active="referencesActive" :start-open="!weatherOnPage" :flat="weatherOnPage">
    <div class="fields">
      <div class="field">
        <label for="wind-runway-heading">{{ t('perf.wind.runwayHeading') }}</label> <InfoPopover term="runwayHeading" />
        <input id="wind-runway-heading" v-model="input.runwayHeading" type="text" inputmode="decimal" autocomplete="off"
          :placeholder="runwayHeading?.text ?? ''" :aria-invalid="!!errors.runwayHeading" :aria-describedby="describedBy('runwayHeading')" />
        <p v-if="errors.runwayHeading" id="wind-runwayHeading-error" class="field-error">{{ localizeCoreText(errors.runwayHeading) }}</p>
        <p v-if="input.runwayHeading.trim()" class="hint">{{ t('perf.wind.typedNoRef') }}</p>
      </div>
      <div v-if="!weatherOnPage || wind.source === 'manual'" class="field">
        <div class="help-head"><label for="wind-reference">{{ t('perf.wind.windRef') }}</label> <InfoPopover term="windReference" /></div>
        <select id="wind-reference" v-model="windReferenceModel" :disabled="retrieved">
          <option v-for="ref in (['not-stated', 'magnetic', 'true'] as const)" :key="ref" :value="ref">{{ referenceLabel(ref) }}</option>
        </select>
        <p v-if="retrieved" class="hint">{{ t('perf.wind.trueHint') }}</p>
      </div>
    </div>
    </AdvancedSection>
    <AdvancedSection :summary="t('perf.wind.overrideSummary')" :active="overridden" :start-open="!weatherOnPage" :flat="weatherOnPage">
      <div class="field">
        <label for="wind-direction">{{ t('perf.wind.windFrom') }}</label> <InfoPopover term="windDirection" />
        <input id="wind-direction" v-model="input.windDirection" type="text" inputmode="decimal" autocomplete="off" :placeholder="wind.source !== 'manual' && wind.source !== 'none' ? wind.value.windDirection : ''"
          :aria-invalid="!!errors.windDirection" :aria-describedby="describedBy('windDirection')" />
      </div>
      <div class="field value-unit">
        <div class="field">
          <label for="wind-speed">{{ t('perf.wind.speed') }}</label> <InfoPopover term="windSpeed" />
          <input id="wind-speed" v-model="input.windSpeed" type="text" inputmode="decimal" autocomplete="off" :placeholder="wind.source !== 'manual' && wind.source !== 'none' ? wind.value.windSpeed : ''"
            :aria-invalid="!!errors.windSpeed" :aria-describedby="describedBy('windSpeed')" />
        </div>
        <div class="field">
          <label class="sr-only" for="wind-speed-unit">{{ t('perf.wind.speedUnit') }}</label>
          <select id="wind-speed-unit" v-model="unitModel" :disabled="wind.source === 'weather' || wind.source === 'metar'" :aria-invalid="!!errors.unit" :aria-describedby="describedBy('unit')">
            <option v-for="unit in WIND_SPEED_UNITS" :key="unit" :value="unit">{{ unit }}</option>
          </select>
        </div>
      </div>
      <div class="field">
        <div class="help-head"><label for="wind-gust">{{ t('perf.wind.gustSpeed') }}</label> <InfoPopover term="windGust" /></div>
        <div class="value-unit">
          <input id="wind-gust" v-model="input.gustSpeed" type="text" inputmode="decimal" autocomplete="off" :placeholder="wind.source === 'weather' ? wind.value.gustSpeed : ''" :aria-invalid="gustResult?.status === 'invalid'" aria-describedby="wind-gust-help" />
          <span class="unit-note">{{ unitModel }}</span>
        </div>
        <p v-if="gustSource !== 'retrieved'" id="wind-gust-help">{{ t('perf.wind.gustPilot') }}</p>
      </div>
    </AdvancedSection>
    </component>
    <div role="status" :aria-label="t('perf.wind.componentsLabel')" class="result" :class="{ 'result--compact': folded }">
      <p v-if="notChecked && !folded" class="advisory" data-advisory="wind-limits-not-checked"><strong>{{ t('perf.wind.limitsNotChecked') }}</strong> {{ localizeCoreText(notChecked) }}. {{ localizeCoreText(WIND_LIMITS_NOT_CHECKED_NOTE) }}</p>
      <template v-if="result.status === 'valid' && uncertain">
        <p v-if="conservative.status === 'missing-variation'">{{ t('perf.wind.missingVariation', { aerodrome: saved?.aerodrome ?? t('perf.wind.theAerodrome') }) }}</p>
        <p v-else-if="conservative.status === 'valid'">{{ t('perf.wind.conservative', { kind: conservative.headwind >= 0 ? t('perf.wind.headwindLower') : t('perf.wind.tailwindWord'), head: plain(Math.abs(conservative.headwind)), cross: plain(conservative.crosswind) }) }}</p>
      </template>
      <template v-else-if="result.status === 'valid'">
        <p v-if="effective.otherWinds?.length">{{ t('wx.panel.leastFavourable') }}</p>
        <p v-if="effective.directionRange">{{ t('wx.range.note', { range: rangeText(effective.directionRange) }) }}</p>
        <p v-if="Number(effective.windSpeed.replace(',', '.')) === 0">{{ t('perf.wind.calm', { unit: result.unit }) }}</p>
        <InfoPopover v-if="shown && !folded" term="windComponentResult" />
        <dl v-if="shown">
          <div>
            <dt>{{ t(shown.headwind >= 0 ? 'perf.wind.headwind' : 'perf.wind.tailwind') }}</dt>
            <dd>{{ abs(shown.headwind) }} {{ shown.unit }}</dd>
          </div>
          <div>
            <dt>{{ t('perf.wind.crosswind') }}</dt>
            <dd v-if="shown.crosswind === 0">{{ abs(0) }} {{ shown.unit }}</dd>
            <dd v-else>{{ t(shown.crosswind > 0 ? 'perf.wind.fromRight' : 'perf.wind.fromLeft', { value: abs(shown.crosswind), unit: shown.unit }) }}</dd>
          </div>
        </dl>
        <InfoPopover v-if="gustShown && !folded" term="windGustResult" />
        <dl v-if="gustShown" :aria-label="t('perf.wind.gustComponents')">
          <div>
            <dt>{{ t(gustShown.headwind >= 0 ? 'perf.wind.gustHeadwind' : 'perf.wind.gustTailwind') }}</dt>
            <dd>{{ abs(gustShown.headwind) }} {{ gustShown.unit }}</dd>
          </div>
          <div>
            <dt>{{ t('perf.wind.gustCrosswind') }}</dt>
            <dd v-if="gustShown.crosswind === 0">{{ abs(0) }} {{ gustShown.unit }}</dd>
            <dd v-else>{{ t(gustShown.crosswind > 0 ? 'perf.wind.fromRight' : 'perf.wind.fromLeft', { value: abs(gustShown.crosswind), unit: gustShown.unit }) }}</dd>
          </div>
        </dl>
        <template v-for="(note, index) in notifications" :key="index">
          <p v-if="note.severity === 'CRITICAL'" role="alert" class="critical banner--critical banner--flashing">{{ note.severity }} {{ note.id }}: {{ localizeCoreText(note.message) }}</p>
          <DismissibleWarning v-else :key="warningKey(note)" data-warning="WARN-WX-001" :message="`${note.id}: ${localizeCoreText(note.message)}`"
            :dismiss-label="t('perf.wind.dismiss', { component: componentLabel(note.component), provenance: localizeCoreText(note.provenance) })" />
        </template>
        <p v-if="reference?.status === 'unreconciled'" class="warning" role="alert">{{ t(folded ? 'perf.wind.unreconciledShort' : 'perf.wind.unreconciled') }}</p>
        <p v-else-if="reference?.status === 'converted'" v-show="!folded" class="hint">{{ t('perf.wind.converted', { from: referenceLower(reference.from), to: referenceLower(reference.to), variation: plain(reference.variation), direction: reference.direction }) }}</p>
        <p v-else-if="reference" v-show="!folded" class="hint">{{ t('perf.wind.sameRef', { reference: referenceLower(reference.reference) }) }}</p>
      </template>
      <p v-else-if="result.status === 'invalid'">{{ t('perf.wind.invalid') }}<template v-if="errors.runwayHeading && !referencesActive"> {{ t('perf.wind.enterHeadingUnder') }}</template></p>
      <p v-else-if="!missingInWeather || referencesUsed">{{ t(referencesUsed ? 'perf.wind.enterAll' : 'perf.wind.enterDirSpeed') }}</p>
    </div>
    </div>
  </section>
</template>

<style scoped>
.wind-inputs { display: contents; }
.result--compact dl { display: flex; flex-wrap: wrap; gap: .25rem 1.5rem; margin: 0; }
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
