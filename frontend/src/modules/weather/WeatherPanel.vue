<script setup lang="ts">
import { formatWhen } from '@/shared/i18n/date-text'
import { fetchWeatherJson } from '@/shared/utils/bounded-fetch'
import { useConnectivityStore } from '@/modules/connectivity/connectivity.store'

const { online } = useConnectivityStore()
import TafView from './TafView.vue'
import WeatherVerify from './components/WeatherVerify.vue'
import InputHelp from '@/modules/performance/components/InputHelp.vue'
import AdvancedSection from '@/shared/components/AdvancedSection.vue'
import UnitChoice from '@/shared/components/UnitChoice.vue'
import { infoTerm } from '@/shared/i18n/info-terms'
import { translate, useI18n } from '@/shared/i18n/translate'
import { entryCheckText, localDecimal, msg, msgText, type Msg } from './weather-text'
import { tafForecast, type TafGroupWind, type TafReading, type TafWindValue } from './taf-forecast'
import { describeSource, fieldList, OBSERVATION_SPAN_MS, planMark } from './plan-time'
import { tafGroupName } from './source-text'
import type { MessageKey } from '@/shared/i18n/catalogue'
import { computed, nextTick, onMounted, onUnmounted, provide, ref, watch } from 'vue'
import { metarLiquid, metarHeavyRain } from './metar-surface'
import { stationNote } from './station-note'
import { normalizeIcaoInput } from '@/core/logic/manual-runway'
import { useWeatherInputsStore, type WeatherField, type WeatherInputsStore } from './stores/weather-inputs.store'
import { VARIABLE_DIRECTION, WIND_SPEED_UNITS } from '@/core/logic/wind-components'
import { rangeText } from './range-text'
import { QNH_UNITS } from '@/core/logic/pressure-altitude'
import { metarGroups, metarValues, type MetarValues } from './metar-values'
import { numberEntryError, qnhWarning, temperatureWarning } from '@/core/logic/entry-checks'
import { windEntryErrors } from '@/core/logic/wind-components'
import { parseDecimalNumber } from '@/core/logic/decimal-text'
import type { QnhUnit } from '@/core/logic/pressure-altitude'

const { t } = useI18n()
const temperatureInput = ref<HTMLInputElement | null>(null)
const clearable = computed(() => [inputs.temperature, inputs.wind.windDirection, inputs.wind.windSpeed, inputs.wind.gustSpeed, inputs.qnh.qnh].some(Boolean)
  || Object.keys(inputs.sources).length > 0 || Object.values(inputs.verified).some(Boolean))
function clearInputs(): void {
  inputs.clear()
  // The button disappears with the entries; keep keyboard focus in the form.
  temperatureInput.value?.focus()
}
// The button disappears with the range; keep keyboard focus at the direction it belonged to.
function removeRange(): void {
  delete inputs.wind.directionRange
  document.getElementById(`${idp}-wind-direction`)?.focus()
}
const isHpa = computed(() => inputs.qnh.qnhUnit === 'hPa')
const rawErrors = computed(() => ({
  ...windEntryErrors(inputs.wind),
  temperature: numberEntryError(inputs.temperature, 'Temperature'),
  qnh: numberEntryError(inputs.qnh.qnh, 'QNH', isHpa.value),
}))
// The core words these checks in English; the display maps each known sentence to the chosen language.
const errors = computed(() => Object.fromEntries(Object.entries(rawErrors.value).map(([field, text]) => [field, entryCheckText(text)])) as Record<keyof typeof rawErrors.value, string | null | undefined>)
const warnings = computed(() => {
  const temperature = parseDecimalNumber(inputs.temperature)
  const qnh = parseDecimalNumber(inputs.qnh.qnh, isHpa.value)
  return {
    temperature: temperature === null ? null : entryCheckText(temperatureWarning(temperature, inputs.temperatureUnit)),
    qnh: qnh === null ? null : entryCheckText(qnhWarning(qnh, inputs.qnh.qnhUnit as QnhUnit)),
  }
})
// Ties a field to its message for assistive technology.
const checked = (id: string, error: string | null | undefined, warning?: string | null) =>
  ({ 'aria-invalid': !!error, 'aria-describedby': error || warning ? `${id}-check` : undefined })
const props = withDefaults(defineProps<{ /** When this aerodrome is used, as planned for the flight. */ plannedTime?: number | null; /** A local flight lands here again at this time. */ returnTime?: number | null; /** ICAO indicator of the flight's aerodrome these inputs belong to. */ station?: string; /** The flight's aerodrome as the library names it. */ aerodrome?: string; /** The station the pilot stored for this aerodrome. */ pickedStation?: string; store?: WeatherInputsStore; idPrefix?: string; title?: string }>(), { idPrefix: 'weather', title: 'Weather inputs for Flight Prep' })
// Callers hand over the English heading; the known ones are shown in the chosen language.
const TITLES: Record<string, MessageKey> = { 'Weather inputs for Flight Prep': 'wx.panel.title', 'Destination weather inputs': 'wx.panel.titleDestination', 'Alternate weather inputs': 'wx.panel.titleAlternate' }
const heading = computed(() => (TITLES[props.title] ? t(TITLES[props.title]!) : props.title))
const inputs = props.store ?? useWeatherInputsStore()
provide('weatherInputs', inputs)
const idp = props.idPrefix
const metarId = idp === 'weather' ? 'manual-metar' : `${idp}-manual-metar`
const emit = defineEmits<{ forecast: [value: { station: string; time: string; source: 'TAF'; validFrom: string; validTo: string; liquid: boolean; heavy?: boolean } | null]; observation: [value: { station: string; time: string; source?: 'manual METAR'; liquid: boolean; heavy?: boolean } | null]; apply: [field: WeatherField, values: MetarValues, source: string]; station: [value: string]; pick: [station: string] }>()
const taf = ref<TafReading | null>(null)
/** The station the service reported no TAF for. */
const tafAbsent = ref('')
const now = ref(Date.now())
const age = (time: string): string => {
  const minutes = Math.ceil((now.value - Date.parse(time)) / 60000)
  return minutes < 1 ? translate('wx.panel.ageLessThanMinute') : translate('wx.panel.ageMinutes', { minutes })
}
let ageTimer: ReturnType<typeof setInterval> | undefined
const refreshAge = (): void => { now.value = Date.now() }
function refreshWhenVisible(): void { if (document.visibilityState === 'visible') refreshAge() }
const values = computed(() => report.value && !report.value.stale ? metarValues(report.value.raw) : {})
const FIELDS = ['wind', 'temperature', 'qnh'] as const
const planned = computed(() => props.plannedTime ?? null)
/** The TAF of the aerodrome on show; one of another station than the METAR is never mixed in. */
const stationTaf = computed(() => taf.value && taf.value.station === icao.value.trim().toUpperCase() && (!report.value || report.value.station === taf.value.station) ? taf.value : null)
/** The planned time lies beyond what an observation can speak for. */
const beyond = computed(() => planned.value !== null && planned.value > (report.value ? Date.parse(report.value.time) : now.value) + OBSERVATION_SPAN_MS)
const forecastAt = (time: number) => stationTaf.value ? tafForecast(stationTaf.value.body, stationTaf.value.start, stationTaf.value.end, time) : null
const forecast = computed(() => beyond.value ? forecastAt(planned.value!) : null)
const taken = computed(() => forecast.value?.status === 'ok' ? forecast.value.take : null)
/** The TAF forecasts a stronger wind than any that could be filled in: no weaker one is offered instead. */
const unusable = computed(() => forecast.value?.status === 'ok' && !forecast.value.take ? forecast.value.strongest : null)
const forecastCovers = computed(() => !!taken.value || !!unusable.value)
const offered = computed(() => FIELDS.filter((field) => field === 'wind' ? !!taken.value || (!unusable.value && !!values.value.wind) : !!values.value[field]))
const fieldName = (field: (typeof FIELDS)[number]) => t(field === 'qnh' ? 'wx.vfield.qnh' : `wx.src.${field}`)
// A field without a value is either absent from the report or in it but not taken over (variable wind, disagreeing groups).
const leftOpen = computed(() => {
  const groups = report.value ? metarGroups(report.value.raw) : {}
  const open = FIELDS.filter((field) => !values.value[field] && !(field === 'wind' && forecastCovers.value))
  return {
    absent: open.filter((field) => !groups[field]).map(fieldName),
    unused: open.filter((field) => groups[field]).map((field) => `${fieldName(field)} (${groups[field]})`),
  }
})
function windText({ direction, speed, unit, gust, range }: TafWindValue): string {
  const mean = direction ? t('wx.panel.proposedWind', { direction, speed, unit }) : range === VARIABLE_DIRECTION ? t('wx.panel.proposedVariable', { speed, unit }) : t('wx.panel.proposedCalm')
  const gusting = gust ? `${mean}, ${t('wx.panel.proposedGust', { gust, unit })}` : mean
  return direction && range ? `${gusting}, ${rangeText(range)}` : gusting
}
const groupText = (wind: TafGroupWind) => wind.group === 'base' ? tafGroupName(wind.group)
  : t('wx.panel.tafGroup', { group: tafGroupName(wind.group), from: formatWhen(new Date(wind.from).toISOString()), to: formatWhen(new Date(wind.to).toISOString()) })
const windEntry = (wind: TafGroupWind) => `${wind.value ? windText(wind.value) : wind.raw} (${groupText(wind)})`
const otherWinds = computed(() => forecast.value?.status === 'ok' ? forecast.value.winds.filter((wind) => wind !== taken.value && wind !== unusable.value).map(windEntry) : [])
/** Why the planned time has no forecast wind; null while it has one or needs none. */
const noForecast = computed(() => {
  if (!beyond.value || forecastCovers.value || !(report.value || taf.value || tafAbsent.value)) return null
  const station = report.value?.station ?? taf.value?.station ?? tafAbsent.value
  const time = formatWhen(new Date(planned.value!).toISOString())
  if (forecast.value?.status === 'outside') return t('wx.panel.tafOutside', { station, time, from: formatWhen(stationTaf.value!.from), to: formatWhen(stationTaf.value!.to) })
  if (forecast.value) return t('wx.panel.tafUnreadable', { station, time })
  return t(tafAbsent.value === station ? 'wx.panel.tafNone' : 'wx.panel.tafNotRetrieved', { station, time })
})
/** A local flight uses one set of conditions for landing too: name the wind forecast for the return. */
const returnWind = computed(() => {
  const time = props.returnTime
  if (!time || !stationTaf.value) return null
  const at = formatWhen(new Date(time).toISOString())
  const result = forecastAt(time)!
  return result.status === 'ok' ? t('wx.panel.returnWind', { time: at, wind: windEntry(result.strongest) }) : t('wx.panel.returnUncovered', { time: at })
})
const observedFields = computed(() => offered.value.filter((field) => !(field === 'wind' && taken.value)))
const offPlanObservation = computed(() => !!report.value && planned.value !== null && Math.abs(planned.value - Date.parse(report.value.time)) > OBSERVATION_SPAN_MS && observedFields.value.length > 0)
const proposed = computed(() => observedFields.value.map((field) => {
  if (field === 'temperature') return `${values.value.temperature} °C`
  if (field === 'qnh') return `QNH ${localDecimal(values.value.qnh!)} hPa`
  return windText(values.value.wind!)
}))
const showProposal = computed(() => (!!report.value && !report.value.stale) || forecastCovers.value || !!noForecast.value)
const missing = computed(() => {
  const gone = inputs.removed
  if (!gone) return null
  const empty = { wind: !inputs.wind.windSpeed.trim(), temperature: !inputs.temperature.trim(), qnh: !inputs.qnh.qnh.trim() }
  const fields = gone.fields.filter((field) => empty[field])
  return fields.length ? t('wx.panel.removed', { fields: fieldList(fields), former: gone.station, station: props.station ?? t('wx.panel.thisAerodrome') }) : null
})
const offPlan = (source: string) => !!planMark(source, planned.value)?.offPlan
/** Values the pilot typed that "Use" would overwrite, a typed gust included: the report's wind replaces it. */
const typed = computed(() => {
  const entries: string[] = []
  const add = (field: MessageKey, value: string) => entries.push(`${t(field)} ${value}`)
  if (offered.value.includes('wind')) {
    const { windDirection, windSpeed, gustSpeed, unit } = inputs.wind
    if (windDirection.trim() && !inputs.windFieldSource('windDirection')) add('wx.vfield.windDirection', `${windDirection}°`)
    if (windSpeed.trim() && !inputs.windFieldSource('windSpeed')) add('wx.vfield.windSpeed', `${windSpeed} ${unit}`)
    if (gustSpeed.trim() && !inputs.windFieldSource('gustSpeed')) add('wx.vfield.gustSpeed', `${gustSpeed} ${unit}`)
  }
  if (offered.value.includes('temperature') && inputs.temperature.trim() && !inputs.sourceOf('temperature')) add('wx.vfield.temperature', `${inputs.temperature} ${inputs.temperatureUnit}`)
  if (offered.value.includes('qnh') && inputs.qnh.qnh.trim() && !inputs.sourceOf('qnh')) add('wx.vfield.qnh', `${inputs.qnh.qnh} ${inputs.qnh.qnhUnit}`)
  return entries
})
function useReport(): void {
  const current = report.value
  const reading = stationTaf.value
  const wind = taken.value
  const fresh = current && !current.stale && Date.now() - Date.parse(current.time) <= OBSERVATION_SPAN_MS ? current : null
  for (const field of offered.value) {
    if (field === 'wind' && wind && reading) {
      if (planned.value! <= Date.now()) continue
      const group = wind.group === 'base' ? '' : `, group ${wind.group}`
      const applicable = forecast.value?.status === 'ok' && forecast.value.winds.length > 1 ? `; applicable winds ${forecast.value.winds.map((item) => item.raw).join(' ')}` : ''
      emit('apply', 'wind', { wind: wind.value! }, `TAF ${reading.station} via wxdecoder.com, issued ${reading.issued}, valid ${reading.from} to ${reading.to}, forecast for ${new Date(planned.value!).toISOString()}${group}${applicable}`)
    } else if (fresh) emit('apply', field, values.value, `METAR ${fresh.station} via wxdecoder.com, observed ${fresh.time}`)
  }
}
const manualMetar = ref('')
const manualMessage = ref<Msg | null>(null)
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
    manualMessage.value = msg('wx.panel.manualInvalid')
    return
  }
  const time = observed.toISOString()
  emit('observation', { station: match[1]!, time, source: 'manual METAR', liquid, heavy: metarHeavyRain(match[5]!) === true })
  manualMessage.value = msg('wx.panel.manualAccepted', { station: match[1]!, time: formatWhen(time) })
  expiry = setTimeout(() => { emit('observation', null); manualMessage.value = msg('wx.panel.manualOutdated') }, 3600000 - (now - observed.getTime()) + 1)
}
/** What the one-tap retrieval asks for: the pilot's station, else the aerodrome's own. */
const lookup = computed(() => props.pickedStation ?? props.station)
const own = computed(() => props.aerodrome ? { aerodrome: props.aerodrome, ...(props.station ? { icao: props.station } : {}) } : null)
/** A looked-up report of another station than the aerodrome itself. */
const otherStation = computed(() => {
  const station = report.value?.station ?? stationTaf.value?.station
  return own.value && station && station !== props.station ? station : null
})
const sourceNote = computed(() => stationNote(inputs, own.value))
/** Set once a retrieval found nothing for this aerodrome: the pilot may name the station to use. */
const asking = ref(false)
const stationEntry = ref('')
const stationError = ref<Msg | null>(null)
async function pickStation(): Promise<void> {
  const value = normalizeIcaoInput(stationEntry.value)
  if (value === null || value === props.station) {
    stationError.value = msg('wx.station.invalid')
    return
  }
  emit('pick', value)
  await nextTick()
  if (props.pickedStation !== value) {
    stationError.value = msg('wx.station.failed')
    return
  }
  fetchStation()
}
const icao = ref('')
/** The report was asked for by the one-tap retrieval: it follows the flight's aerodrome and keeps the lookup folded. */
const fromFlight = ref(false)
const tafView = ref<InstanceType<typeof TafView> | null>(null)
const message = ref<Msg | null>(null)
const report = ref<{ raw: string; station: string; time: string; stale: boolean } | null>(null)
const loading = ref(false)
let expiry: ReturnType<typeof setTimeout> | undefined
let request = 0
function offline(): void {
  clearReport()
  // The TAF view drops its own report and says that it is offline.
  tafAbsent.value = ''
  loading.value = false
  message.value = msg('wx.panel.offline')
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

function clearTaf(): void {
  tafView.value?.clear()
  tafAbsent.value = ''
}
function typeStation(): void {
  fromFlight.value = false
  clearReport()
  clearTaf()
  emit('station', icao.value.trim().toUpperCase())
}
function fetchStation(): void {
  fromFlight.value = true
  if (!lookup.value) {
    clearReport()
    clearTaf()
    icao.value = ''
    asking.value = !!props.aerodrome
    message.value = msg('wx.panel.noIndicator')
    return
  }
  icao.value = lookup.value
  emit('station', lookup.value)
  void check()
}
defineExpose({ fetchStation })
// Another aerodrome on this leg: the report fetched for the former one must not stay on offer.
watch(() => [props.aerodrome, props.station, props.pickedStation], () => {
  asking.value = false
  stationEntry.value = ''
  stationError.value = null
  const former = (other: string | undefined) => !!other && other !== props.station && other !== props.pickedStation
  if (message.value?.key === 'wx.panel.noIndicator') message.value = null
  if (!fromFlight.value && !former(report.value?.station) && !former(taf.value?.station)) return
  fromFlight.value = false
  clearReport()
  clearTaf()
  icao.value = ''
  message.value = null
  loading.value = false
  emit('station', '')
})

async function check(): Promise<void> {
  clearReport()
  clearTaf()
  asking.value = false
  const currentRequest = request
  const station = icao.value.trim().toUpperCase()
  if (!/^[A-Z]{4}$/.test(station)) {
    message.value = msg('wx.icaoInvalid')
    return
  }
  if (!navigator.onLine) {
    message.value = msg('wx.panel.offline')
    return
  }
  loading.value = true
  message.value = msg('wx.panel.loading')
  try {
    const data = await fetchWeatherJson(`https://wxdecoder.com/api/wx/${station}`, { credentials: 'omit' })
    if (currentRequest !== request || !navigator.onLine) return
    if (!data || typeof data !== 'object' || !('metar' in data)) throw new Error('malformed')
    // One response carries both reports: the forecast for the planned time needs no second tap.
    if ('taf' in data) {
      if (data.taf === null) tafAbsent.value = station
      tafView.value?.load(data.taf, station)
    }
    const metar: unknown = data.metar
    if (metar === null) {
      message.value = msg('wx.panel.none')
      // Only the aerodrome's own missing report raises the question, and only until it is answered.
      asking.value = !!props.aerodrome && !props.pickedStation && station === props.station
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
    message.value = msg(report.value.stale ? 'wx.panel.outdatedObservation' : 'wx.panel.retrieved')
    if (!report.value.stale) {
      expiry = setTimeout(() => {
        if (report.value) report.value.stale = true
        inputs.currentMetarWind = null
        inputs.currentMetar = null
        emit('observation', null)
        message.value = msg('wx.panel.outdatedObservation')
      }, 60 * 60 * 1000 - (Date.now() - time) + 1)
    }
  } catch (error) {
    if (currentRequest !== request) return
    message.value = msg(error instanceof Error && error.message === 'malformed' ? 'wx.panel.malformed' : 'wx.panel.failed')
  } finally {
    if (currentRequest === request) loading.value = false
  }
}
</script>

<template>
  <div class="weather-panel">
    <fieldset class="inputs">
      <legend class="help-head"><span class="heading-text">{{ heading }}</span>
        <InputHelp :label="infoTerm('weatherInputs').label">{{ infoTerm('weatherInputs').explanation }} {{ infoTerm('windReference').explanation }}</InputHelp>
      </legend>
      <div class="grid">
        <div class="value-unit"><label>{{ t('wx.panel.temperature', { unit: inputs.temperatureUnit }) }}<input :id="`${idp}-temperature`" v-bind="checked(`${idp}-temperature`, errors.temperature, warnings.temperature)" ref="temperatureInput" v-model="inputs.temperature" type="text" inputmode="text" autocomplete="off" /></label>
        <div class="unit-field"><UnitChoice :id="`${idp}-temperature-unit`" :label="t('wx.panel.temperatureUnit')" :options="['°C', '°F']" :model-value="inputs.temperatureUnit" @update:model-value="inputs.setTemperatureUnit($event as '°C' | '°F')" /></div><InputHelp :label="infoTerm('temperature').label">{{ infoTerm('temperature').explanation }}</InputHelp><div :id="`${idp}-temperature-check`" class="entry-check" aria-live="polite"><p v-if="errors.temperature" class="field-error">{{ errors.temperature }}</p><p v-if="warnings.temperature" data-warning="WARN-UI-001">{{ warnings.temperature }}</p></div><WeatherVerify field="temperature" :label="t('wx.vfield.temperature')" /></div>
        <div class="field half"><label>{{ t('wx.panel.windFrom') }}<input :id="`${idp}-wind-direction`" v-bind="checked(`${idp}-wind-direction`, errors.windDirection)" v-model="inputs.wind.windDirection" type="text" inputmode="decimal" autocomplete="off" /></label><InputHelp :label="infoTerm('windDirection').label">{{ infoTerm('windDirection').explanation }}</InputHelp><div :id="`${idp}-wind-direction-check`" class="entry-check" aria-live="polite"><p v-if="errors.windDirection" class="field-error">{{ errors.windDirection }}</p></div><WeatherVerify field="windDirection" :label="t('wx.vfield.windDirection')" /></div>
        <div class="half"><label :for="`${idp}-wind-reference`">{{ t('wx.panel.windReference') }}</label>
          <select :id="`${idp}-wind-reference`" :value="inputs.effectiveWindReference" :disabled="!!inputs.windFieldSource('windDirection')" @change="inputs.windReference = ($event.target as HTMLSelectElement).value as typeof inputs.windReference">
            <option value="not-stated">{{ t('perf.wind.refNotStated') }}</option><option value="true">{{ t('perf.wind.refTrue') }}</option><option value="magnetic">{{ t('perf.wind.refMagnetic') }}</option>
          </select>
          <p v-if="inputs.windFieldSource('windDirection')">{{ t('wx.panel.retrievedTrue') }}</p>
        </div>
        <div v-if="inputs.wind.directionRange" class="range" :data-testid="`${idp}-wind-range`">
          <p>{{ t('wx.range.note', { range: rangeText(inputs.wind.directionRange) }) }}</p>
          <button type="button" @click="removeRange">{{ t('wx.range.remove') }}</button>
        </div>
        <div class="value-unit">
          <label>{{ t('wx.panel.windSpeed') }}<input :id="`${idp}-wind-speed`" v-bind="checked(`${idp}-wind-speed`, errors.windSpeed)" v-model="inputs.wind.windSpeed" type="text" inputmode="decimal" autocomplete="off" /></label>
          <div class="unit-field"><UnitChoice :id="`${idp}-wind-unit`" :label="t('wx.panel.windSpeedUnit')" :options="WIND_SPEED_UNITS" :model-value="inputs.wind.unit" @update:model-value="inputs.setWindUnit($event)" /></div>
          <InputHelp :label="infoTerm('windSpeed').label">{{ infoTerm('windSpeed').explanation }}</InputHelp><div :id="`${idp}-wind-speed-check`" class="entry-check" aria-live="polite"><p v-if="errors.windSpeed" class="field-error">{{ errors.windSpeed }}</p></div><WeatherVerify field="windSpeed" :label="t('wx.vfield.windSpeed')" />
        </div>
        <AdvancedSection :summary="t('wx.panel.gustOptional')" :active="!!inputs.wind.gustSpeed || !!errors.gustSpeed">
        <div class="value-unit">
          <label>{{ t('wx.panel.gustSpeed') }}<input :id="`${idp}-wind-gust`" v-bind="checked(`${idp}-wind-gust`, errors.gustSpeed)" v-model="inputs.wind.gustSpeed" type="text" inputmode="decimal" autocomplete="off" /></label>
          <span class="unit-note" data-testid="weather-gust-unit">{{ inputs.wind.unit }}</span>
          <div :id="`${idp}-wind-gust-check`" class="entry-check" aria-live="polite"><p v-if="errors.gustSpeed" class="field-error">{{ errors.gustSpeed }}</p></div><WeatherVerify field="gustSpeed" :label="t('wx.vfield.gustSpeed')" />
        </div>
        </AdvancedSection>
        <div class="value-unit">
          <label>QNH<input :id="`${idp}-qnh`" v-bind="checked(`${idp}-qnh`, errors.qnh, warnings.qnh)" v-model="inputs.qnh.qnh" type="text" inputmode="decimal" autocomplete="off" /></label>
          <div class="unit-field"><UnitChoice :id="`${idp}-qnh-unit`" :label="t('wx.panel.qnhUnit')" :options="QNH_UNITS" :model-value="inputs.qnh.qnhUnit" @update:model-value="inputs.setQnhUnit($event)" /></div>
          <InputHelp :label="infoTerm('qnh').label">{{ infoTerm('qnh').explanation }}</InputHelp><div :id="`${idp}-qnh-check`" class="entry-check" aria-live="polite"><p v-if="errors.qnh" class="field-error">{{ errors.qnh }}</p><p v-if="warnings.qnh" data-warning="WARN-UI-001">{{ warnings.qnh }}</p></div><WeatherVerify field="qnh" :label="t('wx.vfield.qnh')" />
        </div>
      </div>
      <template v-for="field in (['wind', 'temperature', 'qnh'] as const)" :key="field">
        <p v-if="inputs.sourceOf(field)" :class="{ 'off-plan': offPlan(inputs.sourceOf(field)!) }">{{ t('wx.panel.source', { field: t(`wx.src.${field}`), source: describeSource(inputs.sourceOf(field)!, planned) }) }}<template v-if="field === 'wind' && inputs.windFieldSource('windDirection')">{{ ' — ' + t('wx.panel.windTrue') }}</template></p>
      </template>
      <p v-if="sourceNote" class="station-note" :data-testid="`${idp}-station-source`">{{ sourceNote }}</p>
      <p v-if="missing" class="off-plan" role="alert">{{ missing }}</p>
      <button v-if="clearable" type="button" @click="clearInputs">{{ t('wx.panel.clear') }}</button>
    </fieldset>
    <AdvancedSection :summary="t('wx.panel.retrieve')" :active="!fromFlight && (!!icao || !!report || loading)">
      <form @submit.prevent="check">
        <div class="help-head">
          <label :for="`${idp}-icao`">{{ t('wx.icao') }}</label>
          <InputHelp :label="infoTerm('metar').label">{{ infoTerm('metar').explanation }}</InputHelp>
        </div>
        <div class="entry station-row">
          <input :id="`${idp}-icao`" v-model="icao" type="text" maxlength="4" autocomplete="off" :disabled="loading || tafView?.loading" @input="typeStation" />
          <button type="submit" :disabled="loading || !online">{{ t('wx.panel.checkMetar') }}</button>
          <button type="button" :disabled="tafView?.loading || !online" @click="tafView?.check()">{{ t('wx.checkTaf') }}</button>
        </div>
      </form>
    </AdvancedSection>
    <p role="status">{{ online ? msgText(message) : t('wx.panel.offline') }}</p>
    <p v-if="otherStation" class="station-note" :data-testid="`${idp}-station-note`">{{ t('wx.station.note', { station: otherStation, aerodrome: aerodrome! }) }}</p>
    <p v-if="pickedStation && message?.key === 'wx.panel.none'">{{ t('wx.station.changeHint') }}</p>
    <form v-if="asking && !pickedStation" class="station-ask" :data-testid="`${idp}-station-ask`" @submit.prevent="pickStation">
      <label :for="`${idp}-picked-station`">{{ t('wx.station.ask', { aerodrome: aerodrome! }) }}</label>
      <p>{{ t('wx.station.why') }}</p>
      <div class="entry station-row">
        <input :id="`${idp}-picked-station`" v-model="stationEntry" type="text" maxlength="4" autocomplete="off" @input="stationError = null" />
        <button type="submit">{{ t('wx.station.save') }}</button>
      </div>
      <p v-if="stationError" class="field-error" role="alert">{{ msgText(stationError) }}</p>
    </form>
    <p v-if="report?.stale">{{ t('wx.panel.metarLine', { station: report.station, time: formatWhen(report.time), age: age(report.time) }) }}{{ ' · ' + t('wx.outdated') }}</p>
    <div v-if="showProposal" class="proposal" role="group" :aria-label="t('wx.panel.applyObservation')">
      <div :id="`${idp}-proposal`" class="proposed" data-testid="weather-proposal">
        <template v-if="taken && stationTaf">
          <p><strong>{{ t('wx.panel.forecastWind', { time: formatWhen(new Date(planned!).toISOString()), wind: windEntry(taken) }) }}</strong></p>
          <p>{{ t('wx.panel.tafLine', { station: stationTaf.station, issued: formatWhen(stationTaf.issued), age: age(stationTaf.issued), from: formatWhen(stationTaf.from), to: formatWhen(stationTaf.to) }) }}</p>
        </template>
        <p v-if="report && !report.stale"><strong v-if="proposed.length">{{ proposed.join(' · ') }} · </strong>{{ t('wx.panel.metarLine', { station: report.station, time: formatWhen(report.time), age: age(report.time) }) }}</p>
      </div>
      <p v-if="unusable" class="typed">{{ t('wx.panel.tafUnusable', { wind: windEntry(unusable) }) }}</p>
      <p v-if="otherWinds.length">{{ t('wx.panel.alsoForecast', { winds: otherWinds.join('; ') }) }}</p>
      <p v-if="taken && otherWinds.length" class="typed">{{ t('wx.panel.leastFavourable') }}</p>
      <p v-if="noForecast" class="typed">{{ noForecast }}</p>
      <p v-if="offPlanObservation" class="typed">{{ t('wx.panel.observedNotPlanned', { fields: fieldList(observedFields), time: formatWhen(new Date(planned!).toISOString()) }) }}</p>
      <template v-if="report && !report.stale">
        <p v-if="leftOpen.unused.length">{{ t('wx.panel.notTaken', { fields: leftOpen.unused.join(', ') }) }}</p>
        <p v-if="leftOpen.absent.length">{{ t('wx.panel.leftOpen', { fields: leftOpen.absent.join(', ') }) }}</p>
      </template>
      <p v-if="typed.length" class="typed">{{ t('wx.panel.replacesTyped', { values: typed.join(', ') }) }}</p>
      <button v-if="offered.length" type="button" :aria-describedby="`${idp}-proposal`" @click="useReport">{{ t('wx.panel.use') }}</button>
    </div>
    <p v-if="stationTaf && planned === null">{{ t('wx.panel.needTime') }}</p>
    <p v-if="returnWind">{{ returnWind }}</p>
    <AdvancedSection v-if="report" :summary="t('wx.panel.rawMetar')">
      <div class="details">
        <p>{{ report.raw }}</p>
        <p>{{ t('wx.dataVia') }} <a href="https://wxdecoder.com">{{ 'wxdecoder.com' }}</a>. {{ t('wx.dataSources') }}</p>
      </div>
    </AdvancedSection>
    <TafView ref="tafView" embedded :station="icao"  @forecast="emit('forecast', $event)" @parsed="taf = $event" @report="inputs.tafReport = $event" />
    <AdvancedSection :summary="t('wx.panel.pasted')" :active="!!manualMetar || !!manualMessage">
      <form class="details" @submit.prevent="useManualMetar">
        <label :for="metarId">{{ t('wx.panel.pasteLabel') }}</label>
        <textarea :id="metarId" v-model="manualMetar" rows="3" @input="clearReport(); manualMessage = null" @focus="($event.target as HTMLTextAreaElement).scrollIntoView({ block: 'nearest' })" />
        <button type="submit">{{ t('wx.panel.usePasted') }}</button>
        <p v-if="manualMessage" role="status">{{ msgText(manualMessage) }}</p>
        <InputHelp :label="infoTerm('pastedMetar').label">{{ infoTerm('pastedMetar').explanation }}</InputHelp>
      </form>
    </AdvancedSection>
    <p v-if="inputs.wind.gustSpeed.trim() || inputs.currentMetarWind?.wind.gust">{{ t('wx.panel.gusts') }}</p>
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
.range { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
.range p { flex: 1 1 14rem; }
.range button { margin: 0; }
.station-note { font-weight: 600; }
.proposal { display: grid; gap: .5rem; justify-items: start; }
.proposal button { min-width: 6rem; margin: 0; }
.proposal .typed, .off-plan { color: var(--color-warning-text); font-weight: 600; }
.proposed { display: grid; gap: .5rem; }
.details { grid-column: 1 / -1; display: grid; gap: .5rem; min-width: 0; }
fieldset.inputs { display: grid; gap: .5rem; border: 1px solid var(--color-border); border-radius: 8px; margin: 0; min-width: 0; }
/* A floated legend is laid out inside the border, which would otherwise cross the opened help. */
fieldset.inputs > legend { float: left; }
/* A long heading wraps beside its help instead of pushing it onto a row of its own. */
.heading-text { min-width: 0; max-width: calc(100% - 44px - .5rem); }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr)); gap: .75rem; }
label { display: grid; gap: .25rem; }
/* Input, unit and help share one line; messages and opened help take their own. */
.value-unit, .field { display: flex; flex-wrap: wrap; column-gap: .5rem; row-gap: .5rem; align-items: flex-end; align-content: flex-start; }
/* A long one-word label may run on above the unit; it never widens its input into it. */
.value-unit > label, .field > label { flex: 1 1 0; grid-template-columns: minmax(0, 1fr); }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
.unit-note { min-height: 44px; display: flex; align-items: center; }
.grid input, .grid select { max-width: none; min-width: 0; width: 100%; box-sizing: border-box; text-transform: none; }
.value-unit > *, .field > * { min-width: 0; }
.value-unit > .verify, .value-unit > .entry-check, .field > .verify, .field > .entry-check { flex-basis: 100%; }
.entry-check { display: grid; gap: .25rem; min-width: 0; }
.entry-check:empty { position: absolute; }
.field-error { color: var(--color-critical, #c0392b); font-weight: 600; }
.field-error::before { content: '⚠ '; }
[data-warning] { border-left: 4px solid var(--color-warning); padding-left: .5rem; color: var(--color-warning-text); font-weight: 600; }
.grid > * { align-self: start; }
input { max-width: 8rem; text-transform: uppercase; }
textarea { width: 100%; padding: .5rem; min-height: 44px; box-sizing: border-box; scroll-margin-bottom: calc(8rem + env(safe-area-inset-bottom, 0px)); }
select, input, button { min-height: 44px; padding: .5rem; }
/* Phones: one aerodrome fits one screen. Short fields pair up, the others keep the full width. */
@media (max-width: 767px) {
  .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .5rem; }
  .grid > * { grid-column: 1 / -1; }
  .grid > .half { grid-column: auto; }
  /* A retrieved wind direction brings its verification line, which needs the full width. */
  .grid > .half:has(.verify), .grid > .half:has(.verify) + .half { grid-column: 1 / -1; }
  .weather-panel { gap: .5rem; }
  fieldset.inputs { padding-block: 0 .5rem; }
  /* A closed fold is only its 44 px toggle. */
  .weather-panel :deep(.advanced-section:not([open])) { padding-block: 0; }
}
/* Narrower than this the longest reference choice does not fit half a row. */
@media (max-width: 359px) {
  .grid > .half { grid-column: 1 / -1; }
}
</style>
