<script setup lang="ts">
import { fetchWeatherJson } from '@/shared/utils/bounded-fetch'
import { useConnectivityStore } from '@/modules/connectivity/connectivity.store'

const { online } = useConnectivityStore()
import TafView from './TafView.vue'
import WeatherVerify from './components/WeatherVerify.vue'
import InputHelp from '@/modules/performance/components/InputHelp.vue'
import AdvancedSection from '@/shared/components/AdvancedSection.vue'
import { infoTerm } from '@/shared/i18n/info-terms'
import type { TafWind } from './taf-surface'
import { computed, onMounted, onUnmounted, provide, ref } from 'vue'
import { metarLiquid, metarHeavyRain } from './metar-surface'
import { useWeatherInputsStore, type WeatherField, type WeatherInputsStore } from './stores/weather-inputs.store'
import { WIND_SPEED_UNITS } from '@/core/logic/wind-components'
import { QNH_UNITS } from '@/core/logic/pressure-altitude'
import { metarValues, type MetarValues } from './metar-values'
import { numberEntryError, qnhWarning, temperatureWarning } from '@/core/logic/entry-checks'
import { windEntryErrors } from '@/core/logic/wind-components'
import { parseDecimalNumber } from '@/core/logic/decimal-text'
import type { QnhUnit } from '@/core/logic/pressure-altitude'

const temperatureInput = ref<HTMLInputElement | null>(null)
const clearable = computed(() => [inputs.temperature, inputs.wind.windDirection, inputs.wind.windSpeed, inputs.wind.gustSpeed, inputs.qnh.qnh].some(Boolean)
  || Object.keys(inputs.sources).length > 0 || Object.values(inputs.verified).some(Boolean))
function clearInputs(): void {
  inputs.clear()
  // The button disappears with the entries; keep keyboard focus in the form.
  temperatureInput.value?.focus()
}
const isHpa = computed(() => inputs.qnh.qnhUnit === 'hPa')
const errors = computed(() => ({
  ...windEntryErrors(inputs.wind),
  temperature: numberEntryError(inputs.temperature, 'Temperature'),
  qnh: numberEntryError(inputs.qnh.qnh, 'QNH', isHpa.value),
}))
const warnings = computed(() => {
  const temperature = parseDecimalNumber(inputs.temperature)
  const qnh = parseDecimalNumber(inputs.qnh.qnh, isHpa.value)
  return {
    temperature: temperature === null ? null : temperatureWarning(temperature, inputs.temperatureUnit),
    qnh: qnh === null ? null : qnhWarning(qnh, inputs.qnh.qnhUnit as QnhUnit),
  }
})
// Ties a field to its message for assistive technology.
const checked = (id: string, error: string | null | undefined, warning?: string | null) =>
  ({ 'aria-invalid': !!error, 'aria-describedby': error || warning ? `${id}-check` : undefined })
const props = withDefaults(defineProps<{ selection?: { location: string; time: number; forecast: MetarValues } | null; store?: WeatherInputsStore; idPrefix?: string; title?: string }>(), { idPrefix: 'weather', title: 'Weather inputs for Flight Prep' })
const inputs = props.store ?? useWeatherInputsStore()
provide('weatherInputs', inputs)
const idp = props.idPrefix
const metarId = idp === 'weather' ? 'manual-metar' : `${idp}-manual-metar`
const emit = defineEmits<{ forecast: [value: { station: string; time: string; source: 'TAF'; validFrom: string; validTo: string; liquid: boolean; heavy?: boolean } | null]; observation: [value: { station: string; time: string; source?: 'manual METAR'; liquid: boolean; heavy?: boolean } | null]; apply: [field: WeatherField, values: MetarValues, source: string]; station: [value: string] }>()
type TafSource = { station: string; issued: string; validFrom: string; validTo: string; wind: TafWind }
const taf = ref<TafSource | null>(null)
const applicableTaf = computed(() => taf.value && props.selection && taf.value.station === props.selection.location ? taf.value : null)
const now = ref(Date.now())
const age = (time: string): string => {
  const minutes = Math.ceil((now.value - Date.parse(time)) / 60000)
  return minutes < 1 ? 'less than 1 min ago' : `${minutes} min ago`
}
let ageTimer: ReturnType<typeof setInterval> | undefined
const refreshAge = (): void => { now.value = Date.now() }
function refreshWhenVisible(): void { if (document.visibilityState === 'visible') refreshAge() }
function applyTaf(): void {
  const current = applicableTaf.value
  const selected = props.selection?.time
  if (!current || !selected || selected <= Date.now() || selected < Date.parse(current.validFrom) || selected >= Date.parse(current.validTo)) return
  emit('apply', 'wind', { wind: current.wind }, `TAF ${current.station} via wxdecoder.com, issued ${current.issued}, valid ${current.validFrom} to ${current.validTo}, forecast for ${new Date(selected).toISOString()}`)
}
// METAR values shown only as observations: no applicable TAF or model forecast covers them.
const observationOnly = computed(() => {
  const current = report.value
  if (!current || current.stale) return []
  return (['wind', 'temperature', 'qnh'] as const).filter((field) => values.value[field] && !((field === 'wind' && applicableTaf.value && current.station === applicableTaf.value.station) || (props.selection?.location === current.station && props.selection.forecast[field])))
})
const values = computed(() => report.value && !report.value.stale ? metarValues(report.value.raw) : {})
function apply(field: WeatherField): void {
  const current = report.value
  if (!current || current.stale || Date.now() - Date.parse(current.time) > 60 * 60 * 1000 || !values.value[field]) return
  emit('apply', field, values.value, `METAR ${current.station} via wxdecoder.com, observed ${current.time}`)
}
const manualMetar = ref('')
const manualMessage = ref('')
function useManualMetar(): void {
  clearReport()
  const raw = manualMetar.value.trim().toUpperCase()
  const match = /^(?:METAR |SPECI )?([A-Z]{4}) (\d{2})(\d{2})(\d{2})Z\s+(.+)$/.exec(raw)
  const now = Date.now()
  const observed = new Date(now)
  observed.setUTCSeconds(0, 0)
  observed.setUTCHours(Number(match?.[3]), Number(match?.[4]))
  if (observed.getTime() > now) observed.setUTCDate(observed.getUTCDate() - 1)
  const liquid = match ? metarLiquid(match[5]!) : null
  if (!match || Number(match[2]) !== observed.getUTCDate() || Number(match[3]) > 23 || Number(match[4]) > 59 || now - observed.getTime() > 3600000 || liquid === null) {
    manualMessage.value = 'Invalid or outdated METAR; no surface suggestion. Verify the report and observation time.'
    return
  }
  const time = observed.toISOString()
  emit('observation', { station: match[1]!, time, source: 'manual METAR', liquid, heavy: metarHeavyRain(match[5]!) === true })
  manualMessage.value = `Manual METAR ${match[1]}, observed ${time} UTC (unverified). Verify the actual runway condition.`
  expiry = setTimeout(() => { emit('observation', null); manualMessage.value = 'Manual METAR is outdated; verify current conditions.' }, 3600000 - (now - observed.getTime()) + 1)
}
const icao = ref('')
const tafView = ref<InstanceType<typeof TafView> | null>(null)
const message = ref('')
const report = ref<{ raw: string; station: string; time: string; stale: boolean } | null>(null)
const loading = ref(false)
let expiry: ReturnType<typeof setTimeout> | undefined
let request = 0
function offline(): void {
  clearReport()
  loading.value = false
  message.value = 'Offline: METAR retrieval is unavailable.'
}
onMounted(() => {
  window.addEventListener('offline', offline)
  document.addEventListener('visibilitychange', refreshWhenVisible)
  ageTimer = setInterval(refreshAge, 30000)
})
onUnmounted(() => {
  clearReport()
  window.removeEventListener('offline', offline)
  document.removeEventListener('visibilitychange', refreshWhenVisible)
  clearInterval(ageTimer)
})

function clearReport(): void {
  clearTimeout(expiry)
  request++
  report.value = null
  inputs.currentMetarWind = null
  inputs.currentMetar = null
  inputs.metarReport = null
  emit('observation', null)
}

async function check(): Promise<void> {
  clearReport()
  const currentRequest = request
  const station = icao.value.trim().toUpperCase()
  if (!/^[A-Z]{4}$/.test(station)) {
    message.value = 'Enter a four-letter ICAO station code.'
    return
  }
  if (!navigator.onLine) {
    message.value = 'Offline: METAR retrieval is unavailable.'
    return
  }
  loading.value = true
  message.value = 'Loading METAR…'
  try {
    const data = await fetchWeatherJson(`https://wxdecoder.com/api/wx/${station}`, { credentials: 'omit' })
    if (currentRequest !== request || !navigator.onLine) return
    if (!data || typeof data !== 'object' || !('metar' in data)) throw new Error('malformed')
    const metar: unknown = data.metar
    if (metar === null) {
      message.value = 'No METAR available for this station.'
      return
    }
    if (!metar || typeof metar !== 'object' || !('raw' in metar) || typeof metar.raw !== 'string' || !('station' in metar) || metar.station !== station || !('reportTime' in metar) || typeof metar.reportTime !== 'string' || !('reportTimeKnown' in metar) || metar.reportTimeKnown !== true) throw new Error('malformed')
    const time = Date.parse(metar.reportTime)
    const rawMatch = metar.raw.match(/^(?:METAR |SPECI )?([A-Z]{4}) (\d{2})(\d{2})(\d{2})Z\b/)
    const observed = new Date(time)
    if (!Number.isFinite(time) || time > Date.now() || !rawMatch || rawMatch[1] !== station || Number(rawMatch[2]) !== observed.getUTCDate() || Number(rawMatch[3]) !== observed.getUTCHours() || Number(rawMatch[4]) !== observed.getUTCMinutes()) throw new Error('malformed')
    refreshAge()
    report.value = { raw: metar.raw, station, time: observed.toISOString(), stale: Date.now() - time > 60 * 60 * 1000 }
    inputs.metarReport = { raw: metar.raw, station, time: observed.toISOString() }
    if (!report.value.stale) {
      const parsed = metarValues(metar.raw)
      inputs.currentMetar = { station, time: observed.toISOString(), values: parsed }
      const wind = parsed.wind
      inputs.currentMetarWind = wind ? { station, time: observed.toISOString(), wind } : null
      const liquid = metarLiquid(metar.raw.slice(rawMatch[0].length).trim())
      emit('observation', liquid === null ? null : { station, time: observed.toISOString(), liquid, heavy: metarHeavyRain(metar.raw.slice(rawMatch[0].length).trim()) === true })
    }
    message.value = report.value.stale ? 'Outdated observation: verify current weather with an authorised source.' : 'Observation retrieved; verify with an authorised source.'
    if (!report.value.stale) {
      expiry = setTimeout(() => {
        if (report.value) report.value.stale = true
        inputs.currentMetarWind = null
        inputs.currentMetar = null
        emit('observation', null)
        message.value = 'Outdated observation: verify current weather with an authorised source.'
      }, 60 * 60 * 1000 - (Date.now() - time) + 1)
    }
  } catch (error) {
    if (currentRequest !== request) return
    message.value = error instanceof Error && error.message === 'malformed' ? 'Malformed METAR response; no report displayed.' : 'METAR retrieval failed or is unavailable.'
  } finally {
    if (currentRequest === request) loading.value = false
  }
}
</script>

<template>
  <div class="weather-panel">
    <p>Not an official briefing or go/no-go authority; use an authorised source.</p>
    <fieldset class="inputs">
      <legend class="help-head">{{ title }}
        <InputHelp :label="infoTerm('weatherInputs').label">{{ infoTerm('weatherInputs').explanation }} {{ infoTerm('windReference').explanation }}</InputHelp>
      </legend>
      <div class="grid">
        <div class="value-unit"><label>Temperature ({{ inputs.temperatureUnit }})<input :id="`${idp}-temperature`" v-bind="checked(`${idp}-temperature`, errors.temperature, warnings.temperature)" ref="temperatureInput" v-model="inputs.temperature" type="text" inputmode="text" autocomplete="off" /></label>
        <div class="unit-field"><label class="sr-only" :for="`${idp}-temperature-unit`">Weather temperature unit</label><select :id="`${idp}-temperature-unit`" :value="inputs.temperatureUnit" @change="inputs.setTemperatureUnit(($event.target as HTMLSelectElement).value as '°C' | '°F')"><option>°C</option><option>°F</option></select></div><div :id="`${idp}-temperature-check`" class="entry-check" aria-live="polite"><p v-if="errors.temperature" class="field-error">{{ errors.temperature }}</p><p v-if="warnings.temperature" data-warning="WARN-UI-001">{{ warnings.temperature }}</p></div><WeatherVerify field="temperature" label="temperature" /><InputHelp :label="infoTerm('temperature').label">{{ infoTerm('temperature').explanation }}</InputHelp></div>
        <div><label>Wind from (°, 1–360)<input :id="`${idp}-wind-direction`" v-bind="checked(`${idp}-wind-direction`, errors.windDirection)" v-model="inputs.wind.windDirection" type="text" inputmode="decimal" autocomplete="off" /></label><div :id="`${idp}-wind-direction-check`" class="entry-check" aria-live="polite"><p v-if="errors.windDirection" class="field-error">{{ errors.windDirection }}</p></div><WeatherVerify field="windDirection" label="wind direction" /><InputHelp :label="infoTerm('windDirection').label">{{ infoTerm('windDirection').explanation }}</InputHelp></div>
        <div><label :for="`${idp}-wind-reference`">Wind direction reference</label>
          <select :id="`${idp}-wind-reference`" :value="inputs.effectiveWindReference" :disabled="!!inputs.windFieldSource('windDirection')" @change="inputs.windReference = ($event.target as HTMLSelectElement).value as typeof inputs.windReference">
            <option value="not-stated">Not stated</option><option value="true">True</option><option value="magnetic">Magnetic</option>
          </select>
          <p v-if="inputs.windFieldSource('windDirection')">Retrieved wind direction is true.</p>
        </div>
        <div class="value-unit">
          <label>Wind speed<input :id="`${idp}-wind-speed`" v-bind="checked(`${idp}-wind-speed`, errors.windSpeed)" v-model="inputs.wind.windSpeed" type="text" inputmode="decimal" autocomplete="off" /></label>
          <div class="unit-field"><label class="sr-only" :for="`${idp}-wind-unit`">Wind speed unit</label><select :id="`${idp}-wind-unit`" :value="inputs.wind.unit" @change="inputs.setWindUnit(($event.target as HTMLSelectElement).value)"><option v-for="unit in WIND_SPEED_UNITS" :key="unit" :value="unit">{{ unit }}</option></select></div>
          <div :id="`${idp}-wind-speed-check`" class="entry-check" aria-live="polite"><p v-if="errors.windSpeed" class="field-error">{{ errors.windSpeed }}</p></div><WeatherVerify field="windSpeed" label="wind speed" /><InputHelp :label="infoTerm('windSpeed').label">{{ infoTerm('windSpeed').explanation }}</InputHelp>
        </div>
        <AdvancedSection summary="Gust (optional)" :active="!!inputs.wind.gustSpeed || !!errors.gustSpeed">
        <div class="value-unit">
          <label>Gust speed (optional)<input :id="`${idp}-wind-gust`" v-bind="checked(`${idp}-wind-gust`, errors.gustSpeed)" v-model="inputs.wind.gustSpeed" type="text" inputmode="decimal" autocomplete="off" /></label>
          <span class="unit-note" data-testid="weather-gust-unit">{{ inputs.wind.unit }}</span>
          <div :id="`${idp}-wind-gust-check`" class="entry-check" aria-live="polite"><p v-if="errors.gustSpeed" class="field-error">{{ errors.gustSpeed }}</p></div><WeatherVerify field="gustSpeed" label="gust speed" />
        </div>
        </AdvancedSection>
        <div class="value-unit">
          <label>QNH<input :id="`${idp}-qnh`" v-bind="checked(`${idp}-qnh`, errors.qnh, warnings.qnh)" v-model="inputs.qnh.qnh" type="text" inputmode="decimal" autocomplete="off" /></label>
          <div class="unit-field"><label class="sr-only" :for="`${idp}-qnh-unit`">QNH unit</label><select :id="`${idp}-qnh-unit`" :value="inputs.qnh.qnhUnit" @change="inputs.setQnhUnit(($event.target as HTMLSelectElement).value)"><option v-for="unit in QNH_UNITS" :key="unit" :value="unit">{{ unit }}</option></select></div>
          <div :id="`${idp}-qnh-check`" class="entry-check" aria-live="polite"><p v-if="errors.qnh" class="field-error">{{ errors.qnh }}</p><p v-if="warnings.qnh" data-warning="WARN-UI-001">{{ warnings.qnh }}</p></div><WeatherVerify field="qnh" label="QNH" /><InputHelp :label="infoTerm('qnh').label">{{ infoTerm('qnh').explanation }}</InputHelp>
        </div>
      </div>
      <p v-for="field in (['wind', 'temperature', 'qnh'] as const)" :key="field">
        <template v-if="inputs.sourceOf(field)">{{ field }} source: {{ inputs.sourceOf(field) }} (retrieved)<template v-if="field === 'wind' && inputs.windFieldSource('windDirection')"> — wind direction is true (reference of METAR, TAF and model wind)</template></template>
      </p>
      <button v-if="clearable" type="button" @click="clearInputs">Clear weather inputs</button>
    </fieldset>
    <AdvancedSection summary="Retrieve METAR and TAF" :active="!!icao || !!report || loading">
      <form @submit.prevent="check">
        <div class="help-head">
          <label :for="`${idp}-icao`">ICAO station code</label>
          <InputHelp :label="infoTerm('metar').label">{{ infoTerm('metar').explanation }}</InputHelp>
        </div>
        <div class="entry station-row">
          <input :id="`${idp}-icao`" v-model="icao" type="text" maxlength="4" autocomplete="off" :disabled="loading || tafView?.loading" @input="clearReport(); emit('station', icao.trim().toUpperCase())" />
          <button type="submit" :disabled="loading || !online">Check METAR</button>
          <button type="button" :disabled="tafView?.loading || !online" @click="tafView?.check()">Check TAF</button>
        </div>
      </form>
    </AdvancedSection>
    <p role="status">{{ online ? message : 'Offline: METAR retrieval is unavailable.' }}</p>
    <div v-if="report">
      <p>METAR {{ report.station }} via wxdecoder.com · Observed: {{ report.time }} UTC ({{ age(report.time) }}){{ report.stale ? ' · OUTDATED' : '' }}</p>
      <div v-if="!report.stale" class="entry" aria-label="Apply observation to Flight Prep">
        <button v-if="values.wind && !(applicableTaf && report.station === applicableTaf.station)" type="button" @click="apply('wind')">Replace wind: METAR {{ values.wind.direction || 'calm' }} / {{ values.wind.speed }} {{ values.wind.unit }}</button>
        <button v-if="values.temperature" type="button" @click="apply('temperature')">Replace temperature: METAR {{ values.temperature }} °C</button>
        <button v-if="values.qnh" type="button" @click="apply('qnh')">Replace QNH: METAR {{ values.qnh }} hPa</button>
      </div>
      <p v-if="observationOnly.length">No forecast for {{ observationOnly.join(', ') }}: METAR observation only.</p>
      <AdvancedSection summary="Raw METAR and sources">
        <div class="details">
          <p>{{ report.raw }}</p>
          <p>Weather data via <a href="https://wxdecoder.com">wxdecoder.com</a>. Sources: NOAA/NWS Aviation Weather Center, National Weather Service and FAA.</p>
        </div>
      </AdvancedSection>
    </div>
    <div v-if="applicableTaf" class="taf-applicable" aria-label="Apply forecast wind to Flight Prep">
      <p>TAF {{ applicableTaf.station }} wind · issued {{ applicableTaf.issued }} UTC ({{ age(applicableTaf.issued) }}) · valid {{ applicableTaf.validFrom }} to {{ applicableTaf.validTo }} UTC · forecast, not an observation</p>
      <button type="button" @click="applyTaf">Replace wind: TAF {{ applicableTaf.wind.direction || 'calm' }} / {{ applicableTaf.wind.speed }} {{ applicableTaf.wind.unit }}</button>
      <AdvancedSection summary="TAF wind details">
        <p class="details">Forecast wind for selected flight time {{ new Date(props.selection!.time).toISOString() }}. Temperature and QNH are not taken from the TAF.</p>
      </AdvancedSection>
    </div>
    <p v-if="report && taf && report.station !== taf.station" role="alert">The METAR station {{ report.station }} differs from the TAF station {{ taf.station }}.</p>
    <TafView ref="tafView" embedded :station="icao" :flight-time="props.selection?.time" @forecast="emit('forecast', $event)" @wind="taf = $event" @report="inputs.tafReport = $event" />
    <AdvancedSection summary="Runway surface from pasted METAR (optional)" :active="!!manualMetar || !!manualMessage">
      <form class="details" @submit.prevent="useManualMetar">
        <label :for="metarId">Paste METAR for runway surface</label>
        <textarea :id="metarId" v-model="manualMetar" rows="3" @input="clearReport(); manualMessage = ''" @focus="($event.target as HTMLTextAreaElement).scrollIntoView({ block: 'nearest' })" />
        <button type="submit">Use pasted METAR</button>
        <p v-if="manualMessage" role="status">{{ manualMessage }}</p>
        <InputHelp :label="infoTerm('pastedMetar').label">{{ infoTerm('pastedMetar').explanation }}</InputHelp>
      </form>
    </AdvancedSection>
    <p v-if="inputs.wind.gustSpeed.trim() || inputs.currentMetarWind?.wind.gust">Gusts are used for tailwind and crosswind; headwind credit uses the mean wind.</p>
  </div>
</template>

<style scoped>
.weather-panel { display: grid; gap: .75rem; }
p { margin: 0; line-height: 1.5; overflow-wrap: anywhere; }
form { display: grid; gap: .4rem; }
.entry { display: flex; flex-wrap: wrap; gap: .5rem; }
.station-row { flex-wrap: wrap; margin-top: .25rem; }
/* The empty live region stays mounted for announcements without taking a grid gap. */
p[role="status"]:empty { position: absolute; }
.station-row input { margin: 0; flex: 1 1 4.5rem; min-width: 4.5rem; max-width: 8rem; }
.station-row button { margin: 0; flex: 0 0 auto; padding-inline: .6rem; white-space: nowrap; }
.taf-applicable { display: grid; gap: .5rem; justify-items: start; }
.taf-applicable > .advanced-section { justify-self: stretch; }
.details { grid-column: 1 / -1; display: grid; gap: .5rem; min-width: 0; }
fieldset.inputs { display: grid; gap: .5rem; border: 1px solid var(--color-border); border-radius: 8px; margin: 0; min-width: 0; }
/* A floated legend is laid out inside the border, which would otherwise cross the opened help. */
fieldset.inputs > legend { float: left; }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr)); gap: .75rem; }
label { display: grid; gap: .25rem; }
.value-unit { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: .5rem; align-items: end; }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
.unit-note { min-height: 44px; display: flex; align-items: center; }
.grid input, .grid select { max-width: none; min-width: 0; width: 100%; box-sizing: border-box; text-transform: none; }
.value-unit > * { min-width: 0; }
.value-unit > .verify, .value-unit > .entry-check { grid-column: 1 / -1; }
.entry-check { display: grid; gap: .25rem; min-width: 0; margin-top: .25rem; }
.entry-check:empty { position: absolute; }
.field-error { color: var(--color-critical, #c0392b); font-weight: 600; }
.field-error::before { content: '⚠ '; }
[data-warning] { border-left: 4px solid var(--color-warning); padding-left: .5rem; color: var(--color-warning-text); font-weight: 600; }
.grid > * { align-self: start; }
input { max-width: 8rem; text-transform: uppercase; }
textarea { width: 100%; padding: .5rem; min-height: 44px; box-sizing: border-box; scroll-margin-bottom: calc(8rem + env(safe-area-inset-bottom, 0px)); }
select, input, button { min-height: 44px; padding: .5rem; }
</style>
