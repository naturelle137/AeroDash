<script setup lang="ts">
import { formatWhen } from '@/shared/i18n/date-text'
import { fetchWeatherJson } from '@/shared/utils/bounded-fetch'
import { convertTemperatureText, temperatureC } from '@/core/logic/temperature'
import type { TemperatureUnit } from '@/core/domain/units'
import { computed, useId, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { QNH_SUPPORTED_HPA, QNH_UNITS, qnhToHpa, type QnhUnit } from '@/core/logic/pressure-altitude'
import { WIND_SPEED_UNITS, type WindSpeedUnit } from '@/core/logic/wind-components'
import { useLoadedUnitPreferences } from '@/modules/performance/stores/unit-preferences.store'
import AdvancedSection from '@/shared/components/AdvancedSection.vue'
import InputHelp from '@/modules/performance/components/InputHelp.vue'
import { infoTerm } from '@/shared/i18n/info-terms'
import { useI18n } from '@/shared/i18n/translate'
import { localDecimal as dec, modelWeatherText, msg, msgText, type Msg } from '../weather-text'
import type { MetarValues } from '../metar-values'
import type { WeatherField } from '../stores/weather-inputs.store'
import { looksLikeThousands, normalizeDecimal, parseForecast, parseGlobalForecast } from '../forecast'

const { t } = useI18n()
const props = defineProps<{
  currentQnh?: string; currentQnhUnit?: string; station?: string
  /** What the flight already has for each phase: it is not asked for again. */
  flight?: { departure: { station?: string; time: number | null }; arrival: { station?: string; time: number | null } }
}>()
const emit = defineEmits<{ apply: [field: WeatherField, values: MetarValues, source: string, phase: string]; active: [value: boolean] }>()
const phase = ref('departure')
const location = ref('')
const time = ref('')
const flightUtcTime = ref('')
const flightStation = computed(() => props.flight?.[phase.value as 'departure' | 'arrival'].station || null)
const flightInstant = computed(() => props.flight?.[phase.value as 'departure' | 'arrival'].time ?? null)
const localValue = (instant: number) => new Date(instant - new Date(instant).getTimezoneOffset() * 60000).toISOString().slice(0, 16)
const flightUtcMessage = ref<Msg | null>(null)
const temperature = ref('')
const temperatureUnit = ref<TemperatureUnit>('°C')
function setTemperatureUnit(unit: TemperatureUnit): void {
  const converted = convertTemperatureText(temperature.value, temperatureUnit.value, unit)
  temperatureUnit.value = unit
  if (converted !== null) temperature.value = converted
}
const qnhUnit = ref<QnhUnit>('hPa')
const qnhInput = ref<HTMLInputElement | null>(null)
const qnhUnitId = useId()
const windUnitId = useId()
const confirmQnhTimes = ref(false)
const confirmFlightTime = ref(false)
const qnhUtcTime = ref('')
const qnhUtcMessage = ref<Msg | null>(null)
const emptyQnhDraft = () => ({ value: '', source: '', sourceTime: '', timeKind: '', validFrom: '', validTo: '' })
const qnhDrafts = reactive({ hPa: emptyQnhDraft(), inHg: emptyQnhDraft(), mmHg: emptyQnhDraft() })
const draft = computed(() => qnhDrafts[qnhUnit.value])
const qnh = computed({ get: () => draft.value.value, set: value => { draft.value.value = value } })
const qnhSource = computed({ get: () => draft.value.source, set: value => { draft.value.source = value } })
const qnhTimeKind = computed({ get: () => draft.value.timeKind, set: value => { draft.value.timeKind = value } })
const qnhSourceTime = computed({ get: () => draft.value.sourceTime, set: value => { draft.value.sourceTime = value } })
const qnhValidFrom = computed({ get: () => draft.value.validFrom, set: value => { draft.value.validFrom = value } })
const qnhValidTo = computed({ get: () => draft.value.validTo, set: value => { draft.value.validTo = value } })
const direction = ref('')
const speed = ref('')
const units = useLoadedUnitPreferences()
const unit = ref<WindSpeedUnit>(units.preferences.windSpeed)
watch(() => units.preferences.windSpeed, (preferred) => {
  if (!speed.value.trim()) unit.value = preferred
}, { flush: 'sync' })
const online = ref(navigator.onLine)
const forecast = ref<ReturnType<typeof parseForecast>>(null)
const forecastMessage = ref<Msg>(msg('wx.fc.initialUs'))
const retrieved = ref('')
const latitude = ref('')
const longitude = ref('')
const globalForecast = ref<ReturnType<typeof parseGlobalForecast>>(null)
const globalRetrieved = ref('')
const globalSource = ref<'global' | 'dwd'>('global')
const globalMessage = ref<Msg>(msg('wx.fc.initialGlobal'))
const now = ref(Date.now())
let forecastRequest = 0
let globalRequest = 0
const refresh = () => { now.value = Date.now(); online.value = navigator.onLine; if (!online.value) { forecastRequest++; globalRequest++; forecast.value = null; globalForecast.value = null; forecastMessage.value = msg('wx.fc.connectionLost'); globalMessage.value = msg('wx.fc.connectionLost') } }
let timer: ReturnType<typeof setInterval>
onMounted(() => {
  timer = setInterval(refresh, 1000)
  window.addEventListener('online', refresh)
  window.addEventListener('offline', refresh)
  window.addEventListener('pageshow', refresh)
  refresh()
})
onBeforeUnmount(() => {
  clearInterval(timer)
  window.removeEventListener('online', refresh)
  window.removeEventListener('offline', refresh)
  window.removeEventListener('pageshow', refresh)
})
watch([phase, location, time], () => {
  flightUtcMessage.value = null
  temperature.value = ''; clearQnh(); qnhUtcTime.value = ''; qnhUtcMessage.value = null; direction.value = ''; speed.value = ''
  forecastRequest++; globalRequest++; forecast.value = null; forecastMessage.value = msg('wx.fc.selectionChanged')
  globalForecast.value = null; globalMessage.value = msg('wx.fc.selectionChanged')
}, { flush: 'sync' })
watch(flightUtcTime, () => { flightUtcMessage.value = null })
watch(flightStation, (station, former) => { if (station) location.value = station; else if (former) location.value = '' }, { immediate: true })
watch(flightInstant, (instant, former) => { if (instant !== null) time.value = localValue(instant); else if (former != null) time.value = '' }, { immediate: true })
/** The hour a forecast service is asked for: a time from the flight takes the nearest full hour. */
const forecastHour = computed(() => flightInstant.value === null ? Date.parse(time.value) : Math.round(flightInstant.value / 3600000) * 3600000)
watch([latitude, longitude], () => { globalRequest++; globalForecast.value = null; globalMessage.value = msg('wx.fc.coordinatesChanged') }, { flush: 'sync' })
const latitudeValue = computed(() => normalizeDecimal(latitude.value))
const longitudeValue = computed(() => normalizeDecimal(longitude.value))
const temperatureValue = computed(() => normalizeDecimal(temperature.value))
const qnhValue = computed(() => looksLikeThousands(qnh.value) && qnhUnit.value === 'hPa' ? '' : normalizeDecimal(qnh.value))
const directionValue = computed(() => normalizeDecimal(direction.value))
const speedValue = computed(() => normalizeDecimal(speed.value))
const numberIn = (value: string, min: number, max: number) => value.trim() !== '' && Number.isFinite(Number(value)) && Number(value) >= min && Number(value) <= max
const validLocalTime = (value: string) => {
  const date = new Date(value)
  return Number.isFinite(date.getTime()) && new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16) === value
}
const ambiguousLocalTime = (value: string) => {
  if (!validLocalTime(value)) return false
  const instant = Date.parse(value)
  const offset = new Date(instant).getTimezoneOffset()
  return [-48, 48].some(hours => {
    const otherOffset = new Date(instant + hours * 3600000).getTimezoneOffset()
    const alternative = new Date(instant + (otherOffset - offset) * 60000)
    return otherOffset !== offset && new Date(alternative.getTime() - alternative.getTimezoneOffset() * 60000).toISOString().slice(0, 16) === value
  })
}
const ambiguousFlightTime = computed(() => ambiguousLocalTime(time.value))
const ambiguousQnhTimes = computed(() => [qnhSourceTime.value, qnhValidFrom.value, qnhValidTo.value].some(ambiguousLocalTime))
watch(time, () => { confirmFlightTime.value = false }, { flush: 'sync' })
watch([time, qnhUnit, qnhSourceTime, qnhValidFrom, qnhValidTo], () => { confirmQnhTimes.value = false }, { flush: 'sync' })
const selectionValid = computed(() => location.value.trim() !== '' && validLocalTime(time.value) && (!ambiguousFlightTime.value || confirmFlightTime.value) && Date.parse(time.value) > now.value)
function selectionProblem(): Msg | null {
  if (location.value.trim() === '') return msg('wx.fc.enterLocation')
  if (!validLocalTime(time.value)) return msg('wx.fc.invalidFlightTime')
  if (ambiguousFlightTime.value && !confirmFlightTime.value) return msg('wx.fc.confirmRepeated')
  return Date.parse(time.value) > now.value ? null : msg('wx.fc.timePassed')
}
const stale = computed(() => !!forecast.value && (forecast.value.stale || Date.parse(forecast.value.valid) <= now.value || now.value - Date.parse(forecast.value.fetched) > 4 * 60 * 60 * 1000))
const qnhSourceAge = computed(() => {
  const minutes = Math.floor((now.value - Date.parse(qnhSourceTime.value)) / 60000)
  return minutes >= 1440 ? t('wx.fc.ageDays', { count: Math.floor(minutes / 1440) }) : t('wx.fc.ageMinutes', { count: minutes })
})
const qnhSourceTimeValid = computed(() => !qnhSourceTime.value || (validLocalTime(qnhSourceTime.value) && Date.parse(qnhSourceTime.value) <= now.value))
const qnhValidityError = computed((): Msg | null => {
  if (!qnhValidFrom.value && !qnhValidTo.value) return null
  if (!qnhValidFrom.value || !qnhValidTo.value) return msg('wx.fc.qnhBoth')
  if (!validLocalTime(qnhValidFrom.value) || !validLocalTime(qnhValidTo.value)) return msg('wx.fc.qnhNotExist')
  const start = Date.parse(qnhValidFrom.value), end = Date.parse(qnhValidTo.value), selected = Date.parse(time.value)
  if (start >= end) return msg('wx.fc.qnhEndAfterStart')
  if (!validLocalTime(time.value)) return msg('wx.fc.qnhChooseTime')
  if (selected < start) return msg('wx.fc.qnhBefore')
  if (selected >= end) return msg('wx.fc.qnhAfter')
  return null
})
const qnhValidityValid = computed(() => !qnhValidityError.value)
const values = computed<MetarValues>(() => {
  const result: MetarValues = {}
  if (temperatureValue.value && numberIn(String(temperatureC(Number(temperatureValue.value), temperatureUnit.value)), -100, 100)) { result.temperature = temperatureValue.value; if (temperatureUnit.value === '°F') result.temperatureUnit = '°F' }
  const pressure = qnhToHpa(Number(qnhValue.value), qnhUnit.value)
  if (qnhValue.value !== '' && Number.isFinite(pressure) && pressure >= QNH_SUPPORTED_HPA.min && pressure <= QNH_SUPPORTED_HPA.max) result.qnh = qnhUnit.value === 'hPa' ? qnhValue.value : String(Number(pressure.toFixed(2)))
  if (numberIn(speedValue.value, 0, 200) && (Number(speedValue.value) === 0 || numberIn(directionValue.value, 1, 360))) {
    result.wind = { direction: Number(speedValue.value) === 0 ? '' : directionValue.value, speed: speedValue.value, unit: unit.value }
  }
  return result
})
async function retrieve(): Promise<void> {
  const station = location.value.trim().toUpperCase()
  const selected = forecastHour.value
  const problem: Msg | null = !online.value ? msg('wx.fc.offlineNeeds') : !/^[A-Z]{4}$/.test(station) ? msg('wx.fc.icaoStation') : selectionProblem() ?? (selected % 3600000 !== 0 ? msg('wx.fc.usHoursOnly') : null)
  if (problem) { forecastMessage.value = problem; return }
  const current = ++forecastRequest
  forecast.value = null
  forecastMessage.value = msg('wx.fc.retrieving')
  try {
    const data = await fetchWeatherJson(`https://wxdecoder.com/api/airports/${station.toLowerCase()}/weather/forecast`, { credentials: 'omit' })
    if (current !== forecastRequest) return
    const now = Date.now()
    forecast.value = parseForecast(data, station, selected, now)
    retrieved.value = new Date(now).toISOString()
    forecastMessage.value = msg(forecast.value ? (forecast.value.stale ? 'wx.fc.outdated' : 'wx.fc.retrieved') : 'wx.fc.noneUs')
  } catch (error) {
    if (current !== forecastRequest) return
    forecastMessage.value = msg(error instanceof SyntaxError || (error instanceof Error && error.message === 'malformed') ? 'wx.fc.malformed' : 'wx.fc.failed')
  }
}
async function retrieveGlobal(source: 'global' | 'dwd'): Promise<void> {
  const selected = forecastHour.value
  const problem: Msg | null = !online.value ? msg('wx.fc.offlineNeeds') : selectionProblem() ?? (selected % 3600000 !== 0 ? msg('wx.fc.modelHoursOnly') : !numberIn(latitudeValue.value, -90, 90) ? msg('wx.fc.latitude') : !numberIn(longitudeValue.value, -180, 180) ? msg('wx.fc.longitude') : null)
  if (problem) { globalMessage.value = problem; return }
  const current = ++globalRequest
  globalForecast.value = null
  globalSource.value = source
  globalMessage.value = msg('wx.fc.retrieving')
  const params = new URLSearchParams({ latitude: latitudeValue.value, longitude: longitudeValue.value, hourly: source === 'dwd' ? 'temperature_2m,dew_point_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation,precipitation_probability,cloud_cover,visibility,surface_pressure' : 'temperature_2m,dew_point_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation,precipitation_probability,cloud_cover,visibility,freezing_level_height,cape,boundary_layer_height,cloud_cover_low,cloud_cover_mid,cloud_cover_high,relative_humidity_2m,lifted_index,convective_inhibition,wind_speed_80m,wind_direction_80m,wind_speed_850hPa,wind_direction_850hPa,temperature_850hPa,geopotential_height_850hPa,wind_speed_700hPa,wind_direction_700hPa,geopotential_height_700hPa,wind_speed_500hPa,wind_direction_500hPa,geopotential_height_500hPa,wind_speed_600hPa,wind_direction_600hPa,geopotential_height_600hPa,wind_speed_925hPa,wind_direction_925hPa,geopotential_height_925hPa,wind_speed_800hPa,wind_direction_800hPa,geopotential_height_800hPa,snowfall,snow_depth,pressure_msl,weather_code,is_day', wind_speed_unit: 'kn', timezone: 'GMT', forecast_days: source === 'dwd' ? '7' : '16' })
  if (source === 'dwd') params.set('elevation', 'nan')
  try {
    const data = await fetchWeatherJson(`https://api.open-meteo.com/v1/${source === 'dwd' ? 'dwd-icon' : 'forecast'}?${params}`, { credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' })
    if (current !== globalRequest) return
    globalForecast.value = parseGlobalForecast(data, selected, source === 'dwd')
    globalRetrieved.value = new Date().toISOString()
    globalMessage.value = msg(globalForecast.value ? 'wx.fc.retrievedModel' : 'wx.fc.noneModel')
  } catch (error) {
    if (current !== globalRequest) return
    globalMessage.value = msg(error instanceof SyntaxError || (error instanceof Error && error.message === 'malformed') ? 'wx.fc.malformed' : 'wx.fc.failed')
  }
}
const globalStale = computed(() => !!globalForecast.value && (Date.parse(time.value) <= now.value || now.value - Date.parse(globalRetrieved.value) > 4 * 60 * 60 * 1000))
function applyGlobal(field: 'temperature' | 'wind' | 'qnh'): void {
  if (!online.value || !selectionValid.value || !globalForecast.value || !(field === 'qnh' ? globalForecast.value.modelQnh !== null : globalForecast.value.values[field]) || globalStale.value || Date.parse(time.value) <= Date.now() || Date.now() - Date.parse(globalRetrieved.value) > 4 * 60 * 60 * 1000) return
  emit('apply', field, field === 'qnh' ? { qnh: String(globalForecast.value.modelQnh) } : globalForecast.value.values, `Open-Meteo ${globalSource.value === 'dwd' ? 'DWD ICON forecast' : 'model forecast'} for ${location.value.trim()} (requested ${latitudeValue.value}, ${longitudeValue.value}; model grid ${globalForecast.value.latitude}, ${globalForecast.value.longitude}), valid ${new Date(forecastHour.value).toISOString()}, retrieved ${globalRetrieved.value}; model issue time unavailable${field === 'qnh' ? `; ISA-derived model estimate from surface pressure at grid elevation ${globalForecast.value.modelElevation} m, not official QNH` : ''}`, phase.value)
}

function applyRetrieved(field: 'temperature' | 'wind'): void {
  const current = forecast.value
  if (!online.value || !selectionValid.value || !current || current.stale || Date.parse(current.valid) <= Date.now() || Date.now() - Date.parse(current.fetched) > 4 * 60 * 60 * 1000 || !current.values[field]) return
  emit('apply', field, current.values, `NWS forecast via wxdecoder.com for ${location.value.trim().toUpperCase()}, valid ${current.valid}, source fetched ${current.fetched}, retrieved ${retrieved.value}; source fetch time is not forecast issue time`, phase.value)
}

function useFlightUtcTime(): void {
  const instant = Date.parse(`${flightUtcTime.value}Z`)
  if (!flightUtcTime.value || !Number.isFinite(instant)) { flightUtcMessage.value = msg('wx.fc.utcInvalid'); return }
  const local = new Date(instant)
  const value = new Date(instant - local.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
  if (Date.parse(value) !== instant) { flightUtcMessage.value = msg('wx.fc.utcRepeated'); return }
  time.value = value
  flightUtcMessage.value = msg('wx.fc.utcSelected', { utc: formatWhen(flightUtcTime.value), local: formatWhen(value) })
}

function useQnhUtcTime(field: 'sourceTime' | 'validFrom' | 'validTo'): void {
  const instant = Date.parse(`${qnhUtcTime.value}Z`)
  if (!qnhUtcTime.value || !Number.isFinite(instant)) { qnhUtcMessage.value = msg('wx.fc.utcInvalid'); return }
  const local = new Date(instant)
  const value = new Date(instant - local.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
  if (Date.parse(value) !== instant) { qnhUtcMessage.value = msg('wx.fc.utcRepeated'); return }
  draft.value[field] = value
  const destination = t(`wx.fc.dest.${field}`)
  qnhUtcMessage.value = msg('wx.fc.utcCopied', { utc: formatWhen(qnhUtcTime.value), destination, local: formatWhen(value) })
}

function clearQnh(): void {
  Object.assign(qnhDrafts.hPa, emptyQnhDraft())
  Object.assign(qnhDrafts.inHg, emptyQnhDraft())
  Object.assign(qnhDrafts.mmHg, emptyQnhDraft())
}

const na = () => t('wx.fc.unavailable')
const withUnit = (value: number | null, unit: string) => (value === null ? na() : `${dec(value)}${unit}`)
type Aloft = { speed: number; direction: number | null; height?: number | null; temperature?: number | null } | null
const windText = (wind: Aloft) => wind === null ? na() : wind.speed === 0 ? t('wx.calm') : wind.direction === null ? t('wx.fc.speedNoDirection', { speed: dec(wind.speed) }) : t('wx.fc.windTrueAt', { direction: String(wind.direction).padStart(3, '0'), speed: dec(wind.speed) })
const ALOFT_LEVELS = [850, 700, 500, 600, 925, 800] as const
function aloftText(level: (typeof ALOFT_LEVELS)[number]): string {
  const wind = (globalForecast.value as unknown as Record<string, Aloft> | null)?.[`wind${level}`] ?? null
  return t('wx.fc.aloft', { level, height: wind?.height == null ? '' : t('wx.fc.aloftHeight', { height: dec(wind.height) }), wind: windText(wind), temp: wind?.temperature == null ? '' : `, ${dec(wind.temperature)} °C` })
}
const fcWind = (wind: { direction: string; speed: string } | undefined) => wind ? t(wind.direction ? 'wx.fc.windTrue' : 'wx.fc.windTrueCalm', { direction: wind.direction, speed: dec(wind.speed) }) : na()
const pilotEntryActive = computed(() => [temperature.value, direction.value, speed.value].some(Boolean) || Object.values(qnhDrafts).some(draft => Object.values(draft).some(Boolean)))
const qnhRecordActive = computed(() => !!qnhUtcTime.value || Object.values(qnhDrafts).some(d => [d.source, d.sourceTime, d.timeKind, d.validFrom, d.validTo].some(Boolean)))
// Open whenever any inner fold holds an entry, so closing it cannot hide one.
const forecastActive = computed(() => [flightStation.value ? '' : location.value, flightInstant.value === null ? time.value : '', flightUtcTime.value, latitude.value, longitude.value, forecast.value, globalForecast.value, pilotEntryActive.value, qnhRecordActive.value].some(Boolean))
// Lets the closed More tools area open itself while any forecast entry exists.
watch(forecastActive, active => emit('active', active), { immediate: true })
function focusQnh(): void {
  const section = qnhInput.value?.closest('details')
  if (section) section.open = true
  qnhInput.value?.focus()
}

function apply(field: WeatherField): void {
  if (!selectionValid.value || Date.parse(time.value) <= Date.now() || !values.value[field] || (field === 'qnh' && ((ambiguousQnhTimes.value && !confirmQnhTimes.value) || !qnhValidityValid.value || (qnhSourceTime.value && (!qnhSourceTimeValid.value || Date.parse(qnhSourceTime.value) > Date.now()))))) return
  const source = field === 'qnh' && qnhSource.value.trim() ? `; pilot-declared QNH source: ${qnhSource.value.trim()}` : ''
  const sourceTime = field === 'qnh' && qnhSourceTime.value ? `; pilot-declared QNH source time: ${qnhSourceTime.value.replace('T', ' ')} local time (${new Date(qnhSourceTime.value).toISOString()})` : ''
  const timeKind = field === 'qnh' && qnhSourceTime.value && qnhTimeKind.value ? `; pilot-declared QNH time type: ${qnhTimeKind.value}` : ''
  const validity = field === 'qnh' && qnhValidFrom.value && qnhValidTo.value ? `; pilot-declared QNH validity: ${qnhValidFrom.value.replace('T', ' ')} to ${qnhValidTo.value.replace('T', ' ')} local time (${new Date(qnhValidFrom.value).toISOString()} to ${new Date(qnhValidTo.value).toISOString()} UTC; end exclusive)` : ''
  const original = field === 'qnh' ? `; pilot-entered QNH: ${qnh.value.trim()} ${qnhUnit.value}` : ''
  emit('apply', field, values.value, `Pilot-entered forecast for ${phase.value}, ${location.value.trim()}, ${time.value.replace('T', ' ')} local time (${new Date(time.value).toISOString()})${original}${source}${sourceTime}${timeKind}${validity}`, phase.value)
}
</script>

<template>
  <section class="forecast" :aria-label="t('wx.fc.aria')">
    <AdvancedSection flat :summary="t('wx.fc.summary')" :active="forecastActive">
    <InputHelp :label="infoTerm('timeSpecificForecast').label">{{ infoTerm('timeSpecificForecast').explanation }}</InputHelp>
    <div class="fields">
      <label>{{ t('wx.fc.phase') }}
        <select v-model="phase"><option value="departure">{{ t('wx.fc.departure') }}</option><option value="arrival">{{ t('wx.fc.arrival') }}</option></select>
      </label>
      <p v-if="flightStation">{{ t('wx.fc.flightStation', { station: flightStation }) }}</p>
      <div v-else>
        <label>{{ t('wx.fc.location') }}
          <input v-model="location" type="text" autocomplete="off" :placeholder="t('wx.fc.locationPlaceholder')" />
        </label>
        <button v-if="station && /^[A-Z]{4}$/.test(station)" type="button" @click="location = station">{{ t('wx.fc.useStation', { station }) }}</button>
        <InputHelp :label="infoTerm('forecastLocation').label">{{ infoTerm('forecastLocation').explanation }}</InputHelp>
      </div>
      <p v-if="flightInstant !== null">{{ t('wx.fc.flightTime', { time: formatWhen(time) }) }}<template v-if="forecastHour !== flightInstant"><br />{{ t('wx.fc.flightHour', { time: formatWhen(localValue(forecastHour)) }) }}</template></p>
      <div v-else>
        <label>{{ t('wx.fc.localTime') }}
          <input v-model="time" type="datetime-local" />
        </label>
        <InputHelp :label="infoTerm('forecastTime').label">{{ infoTerm('forecastTime').explanation }}</InputHelp>
      </div>
    </div>
    <AdvancedSection v-if="flightInstant === null" :summary="t('wx.fc.utcSummary')" :active="!!flightUtcTime">
      <div class="stack">
        <label>{{ t('wx.fc.utcLabel') }}<input v-model="flightUtcTime" type="datetime-local" /></label>
        <button type="button" @click="useFlightUtcTime">{{ t('wx.fc.utcUse') }}</button>
        <p aria-live="polite">{{ msgText(flightUtcMessage) }}</p>
      </div>
    </AdvancedSection>
    <label v-if="ambiguousFlightTime"><input v-model="confirmFlightTime" type="checkbox" /> {{ t('wx.fc.repeatedFlight', { utc: formatWhen(new Date(time).toISOString()) }) }}</label>
    <p v-if="time && !validLocalTime(time)" role="alert">{{ t('wx.fc.localNotExist') }}</p>
    <p v-if="time && Number.isFinite(Date.parse(time)) && Date.parse(time) <= now">{{ t('wx.fc.selectedPassed') }}</p>
    <AdvancedSection :summary="t('wx.fc.usSummary')" :active="!!forecast" stack>
    <button type="button" :disabled="!online || (ambiguousFlightTime && !confirmFlightTime)" @click="retrieve">{{ t('wx.fc.retrieveUs') }}</button>
    <p role="status" aria-live="polite">{{ online ? msgText(forecastMessage) : t('wx.fc.browserOffline') }}</p>
    <div v-if="forecast" class="stack">
      <p>{{ t('wx.fc.nwsPrefix') }} <a href="https://wxdecoder.com">{{ 'wxdecoder.com' }}</a> {{ t('wx.fc.nwsLine', { valid: formatWhen(forecast.valid), fetched: formatWhen(forecast.fetched), retrieved: formatWhen(retrieved) }) }}{{ stale ? ' · ' + t('wx.outdated') : '' }}</p>
      <p>{{ t('wx.fc.usValues', { temperature: forecast.values.temperature ? dec(forecast.values.temperature) : na(), wind: fcWind(forecast.values.wind) }) }}</p>
      <button type="button" :disabled="!selectionValid || stale || !forecast.values.temperature" @click="applyRetrieved('temperature')">{{ t('wx.fc.replaceTempUs') }}</button>
      <button type="button" :disabled="!selectionValid || stale || !forecast.values.wind" @click="applyRetrieved('wind')">{{ t('wx.fc.replaceWindUs') }}</button>
      <InputHelp :label="infoTerm('usForecastSources').label">{{ infoTerm('usForecastSources').explanation }}</InputHelp>
    </div>
    </AdvancedSection>
    <AdvancedSection :summary="t('wx.fc.modelSummary')" :active="!!latitude || !!longitude || !!globalForecast">
      <div class="stack">
        <div class="fields">
          <div><label>{{ t('wx.fc.latitudeLabel') }}<input v-model="latitude" type="text" inputmode="decimal" min="-90" max="90" step="any" /></label>
          <InputHelp :label="infoTerm('forecastLatitude').label">{{ infoTerm('forecastLatitude').explanation }}</InputHelp></div>
          <div><label>{{ t('wx.fc.longitudeLabel') }}<input v-model="longitude" type="text" inputmode="decimal" min="-180" max="180" step="any" /></label>
          <InputHelp :label="infoTerm('forecastLongitude').label">{{ infoTerm('forecastLongitude').explanation }}</InputHelp></div>
        </div>
        <p>{{ t('wx.fc.coordsSent') }}</p>
        <button type="button" :disabled="!online || (ambiguousFlightTime && !confirmFlightTime)" @click="retrieveGlobal('dwd')">{{ t('wx.fc.retrieveDwd') }}</button>
        <button type="button" :disabled="!online || (ambiguousFlightTime && !confirmFlightTime)" @click="retrieveGlobal('global')">{{ t('wx.fc.retrieveGlobal') }}</button>
        <p aria-live="polite">{{ online ? msgText(globalMessage) : t('wx.fc.browserOffline') }}</p>
        <div v-if="globalForecast" class="stack">
          <p>{{ t('wx.fc.dataBy') }} <a href="https://open-meteo.com/">{{ 'Open-Meteo' }}</a> · <a href="https://creativecommons.org/licenses/by/4.0/">{{ 'CC BY 4.0' }}</a> · {{ t(globalSource === 'dwd' ? 'wx.fc.modelHourDwd' : 'wx.fc.modelHourGlobal', { time: formatWhen(new Date(forecastHour).toISOString()), retrieved: formatWhen(globalRetrieved) }) }}{{ globalStale ? ' · ' + t('wx.outdated') : '' }}</p>
          <p>{{ t('wx.fc.globalValues', { temperature: globalForecast.values.temperature ? dec(globalForecast.values.temperature) : na(), wind: fcWind(globalForecast.values.wind) }) }}</p>
          <p v-if="globalSource === 'dwd'">{{ t('wx.fc.modelQnh', { qnh: withUnit(globalForecast.modelQnh, ' hPa'), elevation: globalForecast.modelElevation === null ? na() : dec(globalForecast.modelElevation) }) }}</p>
          <p>{{ t('wx.fc.gust', { value: withUnit(globalForecast.gust, ' kt') }) }}</p>
          <p v-if="globalSource === 'dwd'">{{ t('wx.fc.currentQnh', { value: currentQnh ? `${currentQnh} ${currentQnhUnit}` : t('wx.fc.empty') }) }}</p>
          <InputHelp v-if="globalSource === 'dwd'" :label="infoTerm('modelQnh').label">{{ infoTerm('modelQnh').explanation }}</InputHelp>
          <button v-if="globalSource === 'dwd'" type="button" :disabled="!selectionValid || globalStale || globalForecast.modelQnh === null" @click="applyGlobal('qnh')">{{ t('wx.fc.replaceQnhModel') }}</button>
          <button type="button" :disabled="!selectionValid || globalStale || !globalForecast.values.temperature" @click="applyGlobal('temperature')">{{ t(globalSource === 'dwd' ? 'wx.fc.replaceTempDwd' : 'wx.fc.replaceTempGlobal') }}</button>
          <button type="button" :disabled="!selectionValid || globalStale || !globalForecast.values.wind" @click="applyGlobal('wind')">{{ t(globalSource === 'dwd' ? 'wx.fc.replaceWindDwd' : 'wx.fc.replaceWindGlobal') }}</button>
          <AdvancedSection :summary="t('wx.fc.gridSummary')">
            <div class="stack">
              <p>{{ t('wx.fc.grid', { lat: latitudeValue, lon: longitudeValue, glat: dec(globalForecast.latitude), glon: dec(globalForecast.longitude) }) }}</p>
              <p>{{ t('wx.fc.precip', { value: withUnit(globalForecast.precipitation, ' mm') }) }}</p>
              <p>{{ t('wx.fc.freezing', { value: globalForecast.freezingLevel === null ? na() : t('wx.fc.aboveMsl', { value: dec(globalForecast.freezingLevel) }) }) }}</p>
              <p>{{ t('wx.fc.cape', { value: withUnit(globalForecast.cape, ' J/kg') }) }}</p>
              <p>{{ t('wx.fc.boundary', { value: withUnit(globalForecast.boundaryLayer, ' m') }) }}</p>
              <p>{{ t('wx.fc.humidity', { value: withUnit(globalForecast.humidity, '%') }) }}</p>
              <p>{{ t('wx.fc.lifted', { value: globalForecast.liftedIndex === null ? na() : dec(globalForecast.liftedIndex) }) }}</p>
              <p>{{ t('wx.fc.cin', { value: withUnit(globalForecast.inhibition, ' J/kg') }) }}</p>
              <p>{{ t('wx.fc.wind80', { wind: windText(globalForecast.wind80) }) }}</p>
              <p v-for="level in ALOFT_LEVELS" :key="level">{{ aloftText(level) }}</p>
              <p>{{ t('wx.fc.layers', { low: withUnit(globalForecast.cloudLayers.low, '%'), mid: withUnit(globalForecast.cloudLayers.mid, '%'), high: withUnit(globalForecast.cloudLayers.high, '%') }) }}</p>
              <p>{{ t('wx.fc.snowfall', { value: withUnit(globalForecast.snowfall, ' cm') }) }}</p>
              <p>{{ t('wx.fc.snowDepth', { value: withUnit(globalForecast.snowDepth, ' m') }) }}</p>
              <p>{{ t('wx.fc.daylight', { value: globalForecast.daylight === null ? na() : t(globalForecast.daylight ? 'wx.fc.day' : 'wx.fc.night') }) }}</p>
              <p>{{ t('wx.fc.weather', { value: globalForecast.weather ? modelWeatherText(globalForecast.weather) : na() }) }}</p>
              <p>{{ t('wx.fc.msl', { value: withUnit(globalForecast.seaLevelPressure, ' hPa') }) }}</p>
              <p>{{ t('wx.fc.dewPoint', { value: withUnit(globalForecast.dewPoint, ' °C'), spread: withUnit(globalForecast.dewPointSpread, ' °C') }) }}</p>
              <p>{{ t('wx.fc.probability', { value: withUnit(globalForecast.precipitationProbability, '%') }) }}</p>
              <p>{{ t('wx.fc.cloudVisibility', { cover: withUnit(globalForecast.cloudCover, '%'), visibility: withUnit(globalForecast.visibility, ' m') }) }}</p>
            </div>
          </AdvancedSection>
        </div>
      </div>
    </AdvancedSection>
    <AdvancedSection :summary="t('wx.fc.pilotSummary')" :active="pilotEntryActive">
      <p>{{ t('wx.fc.officialQnh') }}</p>
      <button type="button" @click="focusQnh">{{ t('wx.fc.enterQnh') }}</button>
      <div class="stack">
        <InputHelp :label="infoTerm('pilotForecastValues').label">{{ infoTerm('pilotForecastValues').explanation }}</InputHelp>
        <div class="fields">
          <label>{{ t('wx.fc.fcTemperature', { unit: temperatureUnit }) }}<input v-model="temperature" type="text" inputmode="decimal" min="-100" max="100" step="any" /></label>
          <label>{{ t('wx.fc.fcTemperatureUnit') }}<select :value="temperatureUnit" @change="setTemperatureUnit(($event.target as HTMLSelectElement).value as '°C' | '°F')"><option>°C</option><option>°F</option></select></label>
          <div class="value-unit">
            <label>{{ t('wx.fc.fcQnh', { unit: qnhUnit }) }}<input ref="qnhInput" v-model="qnh" type="text" inputmode="decimal" /></label>
            <div class="unit-field"><label class="sr-only" :for="qnhUnitId">{{ t('wx.panel.qnhUnit') }}</label><select :id="qnhUnitId" v-model="qnhUnit"><option v-for="item in QNH_UNITS" :key="item" :value="item">{{ item }}</option></select></div>
          </div>
          <label>{{ t('wx.fc.fcDirection') }}<input v-model="direction" type="text" inputmode="decimal" min="1" max="360" step="any" /></label>
          <div class="value-unit">
            <label>{{ t('wx.fc.fcSpeed') }}<input v-model="speed" type="text" inputmode="decimal" min="0" max="200" step="any" /></label>
            <div class="unit-field"><label class="sr-only" :for="windUnitId">{{ t('wx.fc.fcWindUnit') }}</label><select :id="windUnitId" v-model="unit"><option v-for="item in WIND_SPEED_UNITS" :key="item" :value="item">{{ item }}</option></select></div>
          </div>
        </div>
        <AdvancedSection :summary="t('wx.fc.recordSummary')" :active="qnhRecordActive">
          <div class="stack">
            <div class="fields">
              <label>{{ t('wx.fc.qnhSource') }}<input v-model="qnhSource" type="text" autocomplete="off" /></label>
              <label>{{ t('wx.fc.qnhTimeType') }}<select v-model="qnhTimeKind"><option value="">{{ t('wx.fc.notSpecified') }}</option><option value="issue">{{ t('wx.fc.issueTime') }}</option><option value="retrieval">{{ t('wx.fc.retrievalTime') }}</option></select></label>
              <label>{{ t('wx.fc.qnhSourceTime') }}<input v-model="qnhSourceTime" type="datetime-local" /></label>
              <label>{{ t('wx.fc.qnhValidFrom') }}<input v-model="qnhValidFrom" type="datetime-local" /></label>
              <label>{{ t('wx.fc.qnhValidUntil') }}<input v-model="qnhValidTo" type="datetime-local" /></label>
              <InputHelp :label="infoTerm('qnhSource').label">{{ infoTerm('qnhSource').explanation }}</InputHelp>
            </div>
            <label>{{ t('wx.fc.qnhUtcLabel') }}<input v-model="qnhUtcTime" type="datetime-local" /></label>
            <div class="fields">
              <button type="button" @click="useQnhUtcTime('sourceTime')">{{ t('wx.fc.copySource') }}</button>
              <button type="button" @click="useQnhUtcTime('validFrom')">{{ t('wx.fc.copyFrom') }}</button>
              <button type="button" @click="useQnhUtcTime('validTo')">{{ t('wx.fc.copyUntil') }}</button>
            </div>
            <p aria-live="polite">{{ msgText(qnhUtcMessage) }}</p>
            <p>{{ t('wx.fc.drafts', { hpa: t(Object.values(qnhDrafts.hPa).some(Boolean) ? 'wx.fc.present' : 'wx.fc.empty'), inhg: t(Object.values(qnhDrafts.inHg).some(Boolean) ? 'wx.fc.present' : 'wx.fc.empty'), mmhg: t(Object.values(qnhDrafts.mmHg).some(Boolean) ? 'wx.fc.present' : 'wx.fc.empty') }) }}</p>
            <button type="button" :disabled="!Object.values(draft).some(Boolean)" @click="Object.assign(draft, emptyQnhDraft())">{{ t('wx.fc.clearDraft', { unit: qnhUnit }) }}</button>
          </div>
        </AdvancedSection>
        <p v-if="qnh.trim() && values.qnh">{{ t('wx.fc.qnhToApply', { value: values.qnh }) }}</p>
        <p v-else-if="qnhUnit === 'hPa' && looksLikeThousands(qnh)" role="alert">{{ t('wx.fc.qnhThousands') }}</p>
        <p v-else-if="qnh.trim()" role="alert">{{ t('wx.fc.qnhRange') }}</p>
        <p v-if="qnh.trim()">{{ t('wx.fc.currentQnh', { value: currentQnh?.trim() ? `${currentQnh} ${currentQnhUnit}` : t('wx.fc.notEntered') }) }}</p>
        <p v-if="qnh.trim() && selectionValid">{{ t('wx.fc.qnhSelection', { phase, location: location.trim(), local: formatWhen(time), utc: formatWhen(new Date(time).toISOString()) }) }}</p>
        <button type="button" :disabled="!Object.values(qnhDrafts).some(draft => Object.values(draft).some(Boolean))" @click="clearQnh">{{ t('wx.fc.clearQnh') }}</button>
        <p v-if="qnhSourceTime && qnhSourceTimeValid">{{ t('wx.fc.sourceUtc', { utc: formatWhen(new Date(qnhSourceTime).toISOString()) }) }}</p>
        <p v-if="qnhValidFrom && qnhValidTo && qnhValidityValid">{{ t('wx.fc.validityUtc', { from: formatWhen(new Date(qnhValidFrom).toISOString()), to: formatWhen(new Date(qnhValidTo).toISOString()) }) }}</p>
        <label v-if="ambiguousQnhTimes"><input v-model="confirmQnhTimes" type="checkbox" /> {{ t('wx.fc.repeatedQnh') }}</label>
        <p v-if="qnhValidityError" role="alert">{{ msgText(qnhValidityError) }}</p>
        <p v-if="qnh.trim() && !qnhSource.trim()">{{ t('wx.fc.noSource') }}</p>
        <p v-if="qnh.trim() && !qnhSourceTime">{{ t('wx.fc.noSourceTime') }}</p>
        <p v-else-if="qnh.trim() && qnhSourceTimeValid">{{ t('wx.fc.sourceAge', { age: qnhSourceAge }) }}</p>
        <p v-if="qnh.trim() && qnhSourceTime && !qnhTimeKind">{{ t('wx.fc.noTimeType') }}</p>
        <p v-if="qnh.trim() && !qnhValidFrom && !qnhValidTo">{{ t('wx.fc.noValidity') }}</p>
        <p v-if="!qnhSourceTimeValid" role="alert">{{ t('wx.fc.sourceTimeInvalid') }}</p>
        <p v-if="!selectionValid && !(time && Date.parse(time) <= now)">{{ t('wx.fc.chooseToApply') }}</p>
        <p>{{ t('wx.fc.available', { temperature: t(values.temperature ? 'wx.fc.entered' : 'wx.fc.missing'), qnh: t(values.qnh ? 'wx.fc.entered' : 'wx.fc.missing'), wind: t(values.wind ? 'wx.fc.entered' : 'wx.fc.missing') }) }}</p>
        <div class="fields">
          <button type="button" :disabled="!selectionValid || !values.temperature" @click="apply('temperature')">{{ t('wx.fc.applyTemperature') }}</button>
          <button type="button" :disabled="!selectionValid || !values.qnh || !qnhSourceTimeValid || !qnhValidityValid || (ambiguousQnhTimes && !confirmQnhTimes)" @click="apply('qnh')">{{ t('wx.fc.applyQnh') }}</button>
          <button type="button" :disabled="!selectionValid || !values.wind" @click="apply('wind')">{{ t('wx.fc.applyWind') }}</button>
        </div>
      </div>
    </AdvancedSection>
  </AdvancedSection>
  </section>
</template>

<style scoped>
.forecast { display: grid; gap: .75rem; min-width: 0; }
h3, p { margin: 0; }
button { min-height: 44px; }
p { line-height: 1.6; }
.stack { grid-column: 1 / -1; display: grid; gap: .75rem; min-width: 0; }
.fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); gap: 1rem; }
label { display: grid; gap: .5rem; min-width: 0; }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
.value-unit { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: .5rem; align-items: end; }
input, select { font: inherit; padding: .75rem; min-height: 44px; border-radius: 6px; border: 1px solid var(--color-border); background: var(--color-surface); color: inherit; min-width: 0; box-sizing: border-box; width: 100%; scroll-margin-bottom: calc(8rem + env(safe-area-inset-bottom, 0px)); }
</style>
