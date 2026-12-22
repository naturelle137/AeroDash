<script setup lang="ts">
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
import type { MetarValues } from '../metar-values'
import type { WeatherField } from '../stores/weather-inputs.store'
import { looksLikeThousands, normalizeDecimal, parseForecast, parseGlobalForecast } from '../forecast'

defineProps<{ currentQnh?: string; currentQnhUnit?: string; station?: string }>()
const emit = defineEmits<{ apply: [field: WeatherField, values: MetarValues, source: string]; selection: [value: { location: string; time: number; forecast: MetarValues } | null]; active: [value: boolean] }>()
const phase = ref('departure')
const location = ref('')
const time = ref('')
const flightUtcTime = ref('')
const flightUtcMessage = ref('')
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
const qnhUtcMessage = ref('')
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
const forecastMessage = ref('Select a US ICAO station and an exact hour to retrieve a forecast.')
const retrieved = ref('')
const latitude = ref('')
const longitude = ref('')
const globalForecast = ref<ReturnType<typeof parseGlobalForecast>>(null)
const globalRetrieved = ref('')
const globalSource = ref<'global' | 'dwd'>('global')
const globalMessage = ref('Enter coordinates and a future exact UTC forecast hour.')
const now = ref(Date.now())
let forecastRequest = 0
let globalRequest = 0
const refresh = () => { now.value = Date.now(); online.value = navigator.onLine; if (!online.value) { forecastRequest++; globalRequest++; forecast.value = null; globalForecast.value = null; forecastMessage.value = 'Connection lost; retrieve the forecast again.'; globalMessage.value = 'Connection lost; retrieve the forecast again.' } }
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
  flightUtcMessage.value = ''
  temperature.value = ''; clearQnh(); qnhUtcTime.value = ''; qnhUtcMessage.value = ''; direction.value = ''; speed.value = ''
  forecastRequest++; globalRequest++; forecast.value = null; forecastMessage.value = 'Selection changed; retrieve the forecast again.'
  globalForecast.value = null; globalMessage.value = 'Selection changed; retrieve the forecast again.'
}, { flush: 'sync' })
watch(flightUtcTime, () => { flightUtcMessage.value = '' })
watch([latitude, longitude], () => { globalRequest++; globalForecast.value = null; globalMessage.value = 'Coordinates changed; retrieve the forecast again.' }, { flush: 'sync' })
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
function selectionProblem(): string {
  if (location.value.trim() === '') return 'Enter a location.'
  if (!validLocalTime(time.value)) return 'Enter a valid flight time that exists in the device time zone.'
  if (ambiguousFlightTime.value && !confirmFlightTime.value) return 'Confirm the UTC interpretation of the repeated local time.'
  return Date.parse(time.value) > now.value ? '' : 'The selected flight time has passed; choose a future time.'
}
const stale = computed(() => !!forecast.value && (forecast.value.stale || Date.parse(forecast.value.valid) <= now.value || now.value - Date.parse(forecast.value.fetched) > 4 * 60 * 60 * 1000))
const qnhSourceAge = computed(() => {
  const minutes = Math.floor((now.value - Date.parse(qnhSourceTime.value)) / 60000)
  return minutes >= 1440 ? `${Math.floor(minutes / 1440)} days` : `${minutes} minutes`
})
const qnhSourceTimeValid = computed(() => !qnhSourceTime.value || (validLocalTime(qnhSourceTime.value) && Date.parse(qnhSourceTime.value) <= now.value))
const qnhValidityError = computed(() => {
  if (!qnhValidFrom.value && !qnhValidTo.value) return ''
  if (!qnhValidFrom.value || !qnhValidTo.value) return 'Enter both QNH validity times.'
  if (!validLocalTime(qnhValidFrom.value) || !validLocalTime(qnhValidTo.value)) return 'A QNH validity time does not exist in the device time zone; check the clock change.'
  const start = Date.parse(qnhValidFrom.value), end = Date.parse(qnhValidTo.value), selected = Date.parse(time.value)
  if (start >= end) return 'QNH validity must end after it starts.'
  if (!validLocalTime(time.value)) return 'Choose a valid flight time to check QNH validity.'
  if (selected < start) return 'The selected flight time is before QNH validity starts.'
  if (selected >= end) return 'The selected flight time is at or after the QNH validity end, which is excluded.'
  return ''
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
  const selected = Date.parse(time.value)
  const problem = !online.value ? 'You are offline; retrieval needs a connection.' : !/^[A-Z]{4}$/.test(station) ? 'Enter a four-letter ICAO station.' : selectionProblem() || (selected % 3600000 !== 0 ? 'The US forecast covers exact UTC hours only; check the selected UTC time.' : '')
  if (problem) { forecastMessage.value = problem; return }
  const current = ++forecastRequest
  forecast.value = null
  forecastMessage.value = 'Retrieving forecast…'
  try {
    const data = await fetchWeatherJson(`https://wxdecoder.com/api/airports/${station.toLowerCase()}/weather/forecast`, { credentials: 'omit' })
    if (current !== forecastRequest) return
    const now = Date.now()
    forecast.value = parseForecast(data, station, selected, now)
    retrieved.value = new Date(now).toISOString()
    forecastMessage.value = forecast.value ? (forecast.value.stale ? 'Outdated forecast; obtain current weather.' : 'Forecast retrieved; verify with an authorised source.') : 'No forecast available for this station and hour; coverage is limited to US airports.'
  } catch (error) {
    if (current !== forecastRequest) return
    forecastMessage.value = error instanceof SyntaxError || (error instanceof Error && error.message === 'malformed') ? 'Malformed forecast response.' : 'Forecast retrieval failed or is unavailable.'
  }
}
async function retrieveGlobal(source: 'global' | 'dwd'): Promise<void> {
  const selected = Date.parse(time.value)
  const problem = !online.value ? 'You are offline; retrieval needs a connection.' : selectionProblem() || (selected % 3600000 !== 0 ? 'The model forecast covers exact UTC hours only; the selected time is not on a UTC hour (some time zones use :30 or :45 offsets).' : !numberIn(latitudeValue.value, -90, 90) ? 'Enter a latitude from -90 to 90.' : !numberIn(longitudeValue.value, -180, 180) ? 'Enter a longitude from -180 to 180.' : '')
  if (problem) { globalMessage.value = problem; return }
  const current = ++globalRequest
  globalForecast.value = null
  globalSource.value = source
  globalMessage.value = 'Retrieving forecast…'
  const params = new URLSearchParams({ latitude: latitudeValue.value, longitude: longitudeValue.value, hourly: source === 'dwd' ? 'temperature_2m,dew_point_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation,precipitation_probability,cloud_cover,visibility,surface_pressure' : 'temperature_2m,dew_point_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation,precipitation_probability,cloud_cover,visibility,freezing_level_height,cape,boundary_layer_height,cloud_cover_low,cloud_cover_mid,cloud_cover_high,relative_humidity_2m,lifted_index,convective_inhibition,wind_speed_80m,wind_direction_80m,wind_speed_850hPa,wind_direction_850hPa,temperature_850hPa,geopotential_height_850hPa,wind_speed_700hPa,wind_direction_700hPa,geopotential_height_700hPa,wind_speed_500hPa,wind_direction_500hPa,geopotential_height_500hPa,wind_speed_600hPa,wind_direction_600hPa,geopotential_height_600hPa,wind_speed_925hPa,wind_direction_925hPa,geopotential_height_925hPa,wind_speed_800hPa,wind_direction_800hPa,geopotential_height_800hPa,snowfall,snow_depth,pressure_msl,weather_code,is_day', wind_speed_unit: 'kn', timezone: 'GMT', forecast_days: source === 'dwd' ? '7' : '16' })
  if (source === 'dwd') params.set('elevation', 'nan')
  try {
    const data = await fetchWeatherJson(`https://api.open-meteo.com/v1/${source === 'dwd' ? 'dwd-icon' : 'forecast'}?${params}`, { credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' })
    if (current !== globalRequest) return
    globalForecast.value = parseGlobalForecast(data, selected, source === 'dwd')
    globalRetrieved.value = new Date().toISOString()
    globalMessage.value = globalForecast.value ? 'Forecast retrieved; model issue time is unavailable. Verify with an authorised source.' : 'No forecast available for the selected hour.'
  } catch (error) {
    if (current !== globalRequest) return
    globalMessage.value = error instanceof SyntaxError || (error instanceof Error && error.message === 'malformed') ? 'Malformed forecast response.' : 'Forecast retrieval failed or is unavailable.'
  }
}
const globalStale = computed(() => !!globalForecast.value && (Date.parse(time.value) <= now.value || now.value - Date.parse(globalRetrieved.value) > 4 * 60 * 60 * 1000))
watch([selectionValid, location, time, forecast, stale, globalForecast, globalStale, globalRetrieved, online], () => {
  emit('selection', selectionValid.value && online.value ? {
    location: location.value.trim().toUpperCase(), time: Date.parse(time.value),
    forecast: { ...(!stale.value ? forecast.value?.values : {}), ...(!globalStale.value ? globalForecast.value?.values : {}) },
  } : null)
}, { immediate: true, flush: 'sync' })
function applyGlobal(field: 'temperature' | 'wind' | 'qnh'): void {
  if (!online.value || !selectionValid.value || !globalForecast.value || !(field === 'qnh' ? globalForecast.value.modelQnh !== null : globalForecast.value.values[field]) || globalStale.value || Date.parse(time.value) <= Date.now() || Date.now() - Date.parse(globalRetrieved.value) > 4 * 60 * 60 * 1000) return
  emit('apply', field, field === 'qnh' ? { qnh: String(globalForecast.value.modelQnh) } : globalForecast.value.values, `Open-Meteo ${globalSource.value === 'dwd' ? 'DWD ICON forecast' : 'model forecast'} for ${location.value.trim()} (requested ${latitudeValue.value}, ${longitudeValue.value}; model grid ${globalForecast.value.latitude}, ${globalForecast.value.longitude}), valid ${new Date(time.value).toISOString()}, retrieved ${globalRetrieved.value}; model issue time unavailable${field === 'qnh' ? `; ISA-derived model estimate from surface pressure at grid elevation ${globalForecast.value.modelElevation} m, not official QNH` : ''}`)
}

function applyRetrieved(field: 'temperature' | 'wind'): void {
  const current = forecast.value
  if (!online.value || !selectionValid.value || !current || current.stale || Date.parse(current.valid) <= Date.now() || Date.now() - Date.parse(current.fetched) > 4 * 60 * 60 * 1000 || !current.values[field]) return
  emit('apply', field, current.values, `NWS forecast via wxdecoder.com for ${location.value.trim().toUpperCase()}, valid ${current.valid}, source fetched ${current.fetched}, retrieved ${retrieved.value}; source fetch time is not forecast issue time`)
}

function useFlightUtcTime(): void {
  const instant = Date.parse(`${flightUtcTime.value}Z`)
  if (!flightUtcTime.value || !Number.isFinite(instant)) { flightUtcMessage.value = 'Enter a valid UTC date and time.'; return }
  const local = new Date(instant)
  const value = new Date(instant - local.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
  if (Date.parse(value) !== instant) { flightUtcMessage.value = 'This UTC time is the second occurrence of a repeated local time and cannot be represented here.'; return }
  time.value = value
  flightUtcMessage.value = `Selected ${flightUtcTime.value.replace('T', ' ')} UTC as ${value.replace('T', ' ')} device local time.`
}

function useQnhUtcTime(field: 'sourceTime' | 'validFrom' | 'validTo'): void {
  const instant = Date.parse(`${qnhUtcTime.value}Z`)
  if (!qnhUtcTime.value || !Number.isFinite(instant)) { qnhUtcMessage.value = 'Enter a valid UTC date and time.'; return }
  const local = new Date(instant)
  const value = new Date(instant - local.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
  if (Date.parse(value) !== instant) { qnhUtcMessage.value = 'This UTC time is the second occurrence of a repeated local time and cannot be represented here.'; return }
  draft.value[field] = value
  const destination = { sourceTime: 'source time', validFrom: 'valid from', validTo: 'valid until' }[field]
  qnhUtcMessage.value = `Copied ${qnhUtcTime.value.replace('T', ' ')} UTC to QNH ${destination} as ${value.replace('T', ' ')} device local time.`
}

function clearQnh(): void {
  Object.assign(qnhDrafts.hPa, emptyQnhDraft())
  Object.assign(qnhDrafts.inHg, emptyQnhDraft())
  Object.assign(qnhDrafts.mmHg, emptyQnhDraft())
}

const pilotEntryActive = computed(() => [temperature.value, direction.value, speed.value].some(Boolean) || Object.values(qnhDrafts).some(draft => Object.values(draft).some(Boolean)))
const qnhRecordActive = computed(() => !!qnhUtcTime.value || Object.values(qnhDrafts).some(d => [d.source, d.sourceTime, d.timeKind, d.validFrom, d.validTo].some(Boolean)))
// Open whenever any inner fold holds an entry, so closing it cannot hide one.
const forecastActive = computed(() => [location.value, time.value, flightUtcTime.value, latitude.value, longitude.value, forecast.value, globalForecast.value, pilotEntryActive.value, qnhRecordActive.value].some(Boolean))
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
  emit('apply', field, values.value, `Pilot-entered forecast for ${phase.value}, ${location.value.trim()}, ${time.value.replace('T', ' ')} local time (${new Date(time.value).toISOString()})${original}${source}${sourceTime}${timeKind}${validity}`)
}
</script>

<template>
  <section class="forecast" aria-label="Time-specific forecast">
    <AdvancedSection flat summary="Forecast for flight time (optional)">
    <InputHelp :label="infoTerm('timeSpecificForecast').label">{{ infoTerm('timeSpecificForecast').explanation }}</InputHelp>
    <div class="fields">
      <label>Flight phase
        <select v-model="phase"><option value="departure">Departure</option><option value="arrival">Arrival</option></select>
      </label>
      <div>
        <label>Location
          <input v-model="location" type="text" autocomplete="off" placeholder="Airport or location" />
        </label>
        <button v-if="station && /^[A-Z]{4}$/.test(station)" type="button" @click="location = station">Use {{ station }}</button>
        <InputHelp :label="infoTerm('forecastLocation').label">{{ infoTerm('forecastLocation').explanation }}</InputHelp>
      </div>
      <div>
        <label>Local date and time
          <input v-model="time" type="datetime-local" />
        </label>
        <InputHelp :label="infoTerm('forecastTime').label">{{ infoTerm('forecastTime').explanation }}</InputHelp>
      </div>
    </div>
    <AdvancedSection summary="Flight time in UTC (optional)" :active="!!flightUtcTime">
      <div class="stack">
        <label>Flight date and time in UTC<input v-model="flightUtcTime" type="datetime-local" /></label>
        <button type="button" @click="useFlightUtcTime">Use UTC flight time</button>
        <p aria-live="polite">{{ flightUtcMessage }}</p>
      </div>
    </AdvancedSection>
    <label v-if="ambiguousFlightTime"><input v-model="confirmFlightTime" type="checkbox" /> This flight time occurs twice during a clock change. The browser uses {{ new Date(time).toISOString() }}; I checked this UTC time.</label>
    <p v-if="time && !validLocalTime(time)" role="alert">Selected local time does not exist in the device time zone; check the clock change.</p>
    <p v-if="time && Number.isFinite(Date.parse(time)) && Date.parse(time) <= now">Selected time has passed; pilot-entered forecast values are outdated.</p>
    <AdvancedSection summary="US airport forecast (optional)" :active="!!forecast" stack>
    <button type="button" :disabled="!online || (ambiguousFlightTime && !confirmFlightTime)" @click="retrieve">Retrieve US forecast</button>
    <p role="status" aria-live="polite">{{ online ? forecastMessage : 'Browser offline: forecast retrieval is unavailable.' }}</p>
    <div v-if="forecast" class="stack">
      <p>NWS via <a href="https://wxdecoder.com">wxdecoder.com</a> (US airports) · forecast, not an observation · Forecast hour: {{ forecast.valid }} · Source fetched: {{ forecast.fetched }} · Retrieved: {{ retrieved }}{{ stale ? ' · OUTDATED' : '' }}</p>
      <p>Temperature: {{ forecast.values.temperature ?? 'unavailable' }} °C · Wind: {{ forecast.values.wind ? `${forecast.values.wind.direction || 'calm'}° true / ${forecast.values.wind.speed} kt` : 'unavailable' }} · Forecast QNH: unavailable.</p>
      <button type="button" :disabled="!selectionValid || stale || !forecast.values.temperature" @click="applyRetrieved('temperature')">Replace temperature: US forecast</button>
      <button type="button" :disabled="!selectionValid || stale || !forecast.values.wind" @click="applyRetrieved('wind')">Replace wind: US forecast</button>
      <InputHelp :label="infoTerm('usForecastSources').label">{{ infoTerm('usForecastSources').explanation }}</InputHelp>
    </div>
    </AdvancedSection>
    <AdvancedSection summary="Model forecasts by coordinates (optional)" :active="!!latitude || !!longitude || !!globalForecast">
      <div class="stack">
        <div class="fields">
          <div><label>Latitude (°)<input v-model="latitude" type="text" inputmode="decimal" min="-90" max="90" step="any" /></label>
          <InputHelp :label="infoTerm('forecastLatitude').label">{{ infoTerm('forecastLatitude').explanation }}</InputHelp></div>
          <div><label>Longitude (°)<input v-model="longitude" type="text" inputmode="decimal" min="-180" max="180" step="any" /></label>
          <InputHelp :label="infoTerm('forecastLongitude').label">{{ infoTerm('forecastLongitude').explanation }}</InputHelp></div>
        </div>
        <p>Coordinates are sent to Open-Meteo on request; its free API is for non-commercial use.</p>
        <button type="button" :disabled="!online || (ambiguousFlightTime && !confirmFlightTime)" @click="retrieveGlobal('dwd')">Retrieve DWD ICON forecast</button>
        <button type="button" :disabled="!online || (ambiguousFlightTime && !confirmFlightTime)" @click="retrieveGlobal('global')">Retrieve global model forecast</button>
        <p aria-live="polite">{{ online ? globalMessage : 'Browser offline: forecast retrieval is unavailable.' }}</p>
        <div v-if="globalForecast" class="stack">
          <p>Weather data by <a href="https://open-meteo.com/">Open-Meteo</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> · {{ globalSource === 'dwd' ? 'DWD ICON' : 'Global model' }} forecast hour: {{ new Date(time).toISOString() }} · Retrieved: {{ globalRetrieved }} · Model issue time: unavailable · forecast, not an observation{{ globalStale ? ' · OUTDATED' : '' }}</p>
          <p>Temperature: {{ globalForecast.values.temperature ?? 'unavailable' }} °C · Wind: {{ globalForecast.values.wind ? `${globalForecast.values.wind.direction || 'calm'}° true / ${globalForecast.values.wind.speed} kt` : 'unavailable' }}.</p>
          <p v-if="globalSource === 'dwd'">ISA-derived model altimeter-setting estimate: {{ globalForecast.modelQnh === null ? 'unavailable' : `${globalForecast.modelQnh} hPa` }} (model surface elevation: {{ globalForecast.modelElevation ?? 'unavailable' }} m). This is an estimate from model data, not official aviation QNH; verify with an authorised source.</p>
          <p>Model gust maximum during the preceding hour: {{ globalForecast.gust === null ? 'unavailable' : `${globalForecast.gust} kt` }}. Gusts are not applied to calculations.</p>
          <p v-if="globalSource === 'dwd'">Current Flight Prep QNH: {{ currentQnh ? `${currentQnh} ${currentQnhUnit}` : 'empty' }}.</p>
          <InputHelp v-if="globalSource === 'dwd'" :label="infoTerm('modelQnh').label">{{ infoTerm('modelQnh').explanation }}</InputHelp>
          <button v-if="globalSource === 'dwd'" type="button" :disabled="!selectionValid || globalStale || globalForecast.modelQnh === null" @click="applyGlobal('qnh')">Replace QNH: derived model estimate</button>
          <button type="button" :disabled="!selectionValid || globalStale || !globalForecast.values.temperature" @click="applyGlobal('temperature')">Replace temperature: {{ globalSource === 'dwd' ? 'DWD ICON' : 'global' }} forecast</button>
          <button type="button" :disabled="!selectionValid || globalStale || !globalForecast.values.wind" @click="applyGlobal('wind')">Replace wind: {{ globalSource === 'dwd' ? 'DWD ICON' : 'global' }} forecast</button>
          <AdvancedSection summary="Model grid and other values (not applied)">
            <div class="stack">
              <p>Requested coordinates: {{ latitudeValue }}, {{ longitudeValue }} · Model grid coordinates: {{ globalForecast.latitude }}, {{ globalForecast.longitude }}. Grid location may differ from the selected location.</p>
              <p>Model total precipitation in the preceding hour: {{ globalForecast.precipitation === null ? 'unavailable' : `${globalForecast.precipitation} mm` }} (rain, showers and snow water equivalent). This is not a runway condition and is not applied to calculations.</p>
              <p>Model freezing level: {{ globalForecast.freezingLevel === null ? 'unavailable' : `${globalForecast.freezingLevel} m above mean sea level` }}. This is not an icing forecast or an observation and is not applied to calculations.</p>
              <p>Model convective available potential energy (CAPE): {{ globalForecast.cape === null ? 'unavailable' : `${globalForecast.cape} J/kg` }}. It is an instantaneous model value, not a thunderstorm forecast or observation, and is not applied to calculations.</p>
              <p>Model boundary layer height: {{ globalForecast.boundaryLayer === null ? 'unavailable' : `${globalForecast.boundaryLayer} m` }}. It is an instantaneous model value, not a turbulence or thermal forecast or observation, and is not applied to calculations.</p>
              <p>Model relative humidity at 2 m: {{ globalForecast.humidity === null ? 'unavailable' : `${globalForecast.humidity}%` }}. It is an instantaneous model value, not an observation, and is not applied to calculations.</p>
              <p>Model lifted index: {{ globalForecast.liftedIndex === null ? 'unavailable' : globalForecast.liftedIndex }}. It is an instantaneous model stability value, not a thunderstorm or turbulence forecast or observation, and is not applied to calculations.</p>
              <p>Model convective inhibition (CIN): {{ globalForecast.inhibition === null ? 'unavailable' : `${globalForecast.inhibition} J/kg` }}. It is an instantaneous model value, not a thunderstorm forecast or observation, and is not applied to calculations.</p>
              <p>Model wind at 80 m above ground: {{ globalForecast.wind80 === null ? 'unavailable' : globalForecast.wind80.speed === 0 ? 'calm' : globalForecast.wind80.direction === null ? `${globalForecast.wind80.speed} kt, direction unavailable` : `${String(globalForecast.wind80.direction).padStart(3, '0')}° true at ${globalForecast.wind80.speed} kt` }}. It is an instantaneous model value, not a wind-shear forecast or observation, and is not applied to calculations.</p>
              <p>Model wind aloft at 850 hPa{{ globalForecast.wind850?.height == null ? '' : ` (model height ${globalForecast.wind850.height} m)` }}: {{ globalForecast.wind850 === null ? 'unavailable' : globalForecast.wind850.speed === 0 ? 'calm' : globalForecast.wind850.direction === null ? `${globalForecast.wind850.speed} kt, direction unavailable` : `${String(globalForecast.wind850.direction).padStart(3, '0')}° true at ${globalForecast.wind850.speed} kt` }}{{ globalForecast.wind850?.temperature == null ? '' : `, ${globalForecast.wind850.temperature} °C` }}. It is an instantaneous model value on a pressure level, not an altitude-based winds-aloft forecast or observation, and is not applied to calculations.</p>
              <p>Model wind aloft at 700 hPa{{ globalForecast.wind700?.height == null ? '' : ` (model height ${globalForecast.wind700.height} m)` }}: {{ globalForecast.wind700 === null ? 'unavailable' : globalForecast.wind700.speed === 0 ? 'calm' : globalForecast.wind700.direction === null ? `${globalForecast.wind700.speed} kt, direction unavailable` : `${String(globalForecast.wind700.direction).padStart(3, '0')}° true at ${globalForecast.wind700.speed} kt` }}. It is an instantaneous model value on a pressure level, not an altitude-based winds-aloft forecast or observation, and is not applied to calculations.</p>
              <p>Model wind aloft at 500 hPa{{ globalForecast.wind500?.height == null ? '' : ` (model height ${globalForecast.wind500.height} m)` }}: {{ globalForecast.wind500 === null ? 'unavailable' : globalForecast.wind500.speed === 0 ? 'calm' : globalForecast.wind500.direction === null ? `${globalForecast.wind500.speed} kt, direction unavailable` : `${String(globalForecast.wind500.direction).padStart(3, '0')}° true at ${globalForecast.wind500.speed} kt` }}. It is an instantaneous model value on a pressure level, not an altitude-based winds-aloft forecast or observation, and is not applied to calculations.</p>
              <p>Model wind aloft at 600 hPa{{ globalForecast.wind600?.height == null ? '' : ` (model height ${globalForecast.wind600.height} m)` }}: {{ globalForecast.wind600 === null ? 'unavailable' : globalForecast.wind600.speed === 0 ? 'calm' : globalForecast.wind600.direction === null ? `${globalForecast.wind600.speed} kt, direction unavailable` : `${String(globalForecast.wind600.direction).padStart(3, '0')}° true at ${globalForecast.wind600.speed} kt` }}. It is an instantaneous model value on a pressure level, not an altitude-based winds-aloft forecast or observation, and is not applied to calculations.</p>
              <p>Model wind aloft at 925 hPa{{ globalForecast.wind925?.height == null ? '' : ` (model height ${globalForecast.wind925.height} m)` }}: {{ globalForecast.wind925 === null ? 'unavailable' : globalForecast.wind925.speed === 0 ? 'calm' : globalForecast.wind925.direction === null ? `${globalForecast.wind925.speed} kt, direction unavailable` : `${String(globalForecast.wind925.direction).padStart(3, '0')}° true at ${globalForecast.wind925.speed} kt` }}. It is an instantaneous model value on a pressure level, not an altitude-based winds-aloft forecast or observation, and is not applied to calculations.</p>
              <p>Model wind aloft at 800 hPa{{ globalForecast.wind800?.height == null ? '' : ` (model height ${globalForecast.wind800.height} m)` }}: {{ globalForecast.wind800 === null ? 'unavailable' : globalForecast.wind800.speed === 0 ? 'calm' : globalForecast.wind800.direction === null ? `${globalForecast.wind800.speed} kt, direction unavailable` : `${String(globalForecast.wind800.direction).padStart(3, '0')}° true at ${globalForecast.wind800.speed} kt` }}. It is an instantaneous model value on a pressure level, not an altitude-based winds-aloft forecast or observation, and is not applied to calculations.</p>
              <p>Model cloud cover by layer: low {{ globalForecast.cloudLayers.low === null ? 'unavailable' : `${globalForecast.cloudLayers.low}%` }} · mid {{ globalForecast.cloudLayers.mid === null ? 'unavailable' : `${globalForecast.cloudLayers.mid}%` }} · high {{ globalForecast.cloudLayers.high === null ? 'unavailable' : `${globalForecast.cloudLayers.high}%` }}. These are not cloud base, ceiling, METAR or TAF values and are not applied to calculations.</p>
              <p>Model snowfall in the preceding hour: {{ globalForecast.snowfall === null ? 'unavailable' : `${globalForecast.snowfall} cm` }}. It is a model value, not a runway condition or observation, and is not applied to calculations.</p>
              <p>Model snow depth: {{ globalForecast.snowDepth === null ? 'unavailable' : `${globalForecast.snowDepth} m` }}. It is a model value for the grid cell, not a runway condition or observation, and is not applied to calculations.</p>
              <p>Model daylight flag: {{ globalForecast.daylight === null ? 'unavailable' : globalForecast.daylight ? 'day' : 'night' }} at the selected hour. It is a model sun-position flag, not sunrise, sunset or legal night, and is not applied to calculations.</p>
              <p>Model weather: {{ globalForecast.weather ?? 'unavailable' }}. This is a model classification (WMO code) for the selected hour, not an observation or forecast product, and is not applied to calculations.</p>
              <p>Model mean sea-level pressure: {{ globalForecast.seaLevelPressure === null ? 'unavailable' : `${globalForecast.seaLevelPressure} hPa` }}. This is not aviation QNH, is not applied to calculations and is never substituted for QNH.</p>
              <p>Model dew point at 2 m: {{ globalForecast.dewPoint === null ? 'unavailable' : `${globalForecast.dewPoint} °C` }}, temperature–dew point spread: {{ globalForecast.dewPointSpread === null ? 'unavailable' : `${globalForecast.dewPointSpread} °C` }}. This is not an observation and is not applied to calculations.</p>
              <p>Model probability of more than 0.1 mm precipitation during the preceding hour: {{ globalForecast.precipitationProbability === null ? 'unavailable' : `${globalForecast.precipitationProbability}%` }}. This does not establish runway conditions.</p>
              <p>Model total cloud cover: {{ globalForecast.cloudCover === null ? 'unavailable' : `${globalForecast.cloudCover}%` }} · Model visibility: {{ globalForecast.visibility === null ? 'unavailable' : `${globalForecast.visibility} m` }}. These are not ceiling, METAR or TAF values and are not applied to calculations.</p>
            </div>
          </AdvancedSection>
        </div>
      </div>
    </AdvancedSection>
    <AdvancedSection summary="Pilot-entered forecast values (optional)" :active="pilotEntryActive">
      <p>Official forecast QNH is unavailable from these services.</p>
      <button type="button" @click="focusQnh">Enter aviation QNH manually</button>
      <div class="stack">
        <InputHelp :label="infoTerm('pilotForecastValues').label">{{ infoTerm('pilotForecastValues').explanation }}</InputHelp>
        <div class="fields">
          <label>Forecast temperature ({{ temperatureUnit }})<input v-model="temperature" type="text" inputmode="decimal" min="-100" max="100" step="any" /></label>
          <label>Forecast temperature unit<select :value="temperatureUnit" @change="setTemperatureUnit(($event.target as HTMLSelectElement).value as '°C' | '°F')"><option>°C</option><option>°F</option></select></label>
          <div class="value-unit">
            <label>Forecast QNH ({{ qnhUnit }})<input ref="qnhInput" v-model="qnh" type="text" inputmode="decimal" /></label>
            <div class="unit-field"><label class="sr-only" :for="qnhUnitId">QNH unit</label><select :id="qnhUnitId" v-model="qnhUnit"><option v-for="item in QNH_UNITS" :key="item" :value="item">{{ item }}</option></select></div>
          </div>
          <label>Forecast wind direction (° true)<input v-model="direction" type="text" inputmode="decimal" min="1" max="360" step="any" /></label>
          <div class="value-unit">
            <label>Forecast wind speed<input v-model="speed" type="text" inputmode="decimal" min="0" max="200" step="any" /></label>
            <div class="unit-field"><label class="sr-only" :for="windUnitId">Forecast wind unit</label><select :id="windUnitId" v-model="unit"><option v-for="item in WIND_SPEED_UNITS" :key="item" :value="item">{{ item }}</option></select></div>
          </div>
        </div>
        <AdvancedSection summary="QNH source and validity record (optional)" :active="qnhRecordActive">
          <div class="stack">
            <div class="fields">
              <label>QNH source (optional)<input v-model="qnhSource" type="text" autocomplete="off" /></label>
              <label>QNH time type (optional)<select v-model="qnhTimeKind"><option value="">Not specified</option><option value="issue">Issue time</option><option value="retrieval">Retrieval time</option></select></label>
              <label>QNH source time (optional, local)<input v-model="qnhSourceTime" type="datetime-local" /></label>
              <label>QNH valid from (optional, local)<input v-model="qnhValidFrom" type="datetime-local" /></label>
              <label>QNH valid until (optional, local)<input v-model="qnhValidTo" type="datetime-local" /></label>
              <InputHelp :label="infoTerm('qnhSource').label">{{ infoTerm('qnhSource').explanation }}</InputHelp>
            </div>
            <label>QNH source or validity time in UTC<input v-model="qnhUtcTime" type="datetime-local" /></label>
            <div class="fields">
              <button type="button" @click="useQnhUtcTime('sourceTime')">Copy UTC to QNH source time</button>
              <button type="button" @click="useQnhUtcTime('validFrom')">Copy UTC to QNH valid from</button>
              <button type="button" @click="useQnhUtcTime('validTo')">Copy UTC to QNH valid until</button>
            </div>
            <p aria-live="polite">{{ qnhUtcMessage }}</p>
            <p>QNH drafts: hPa {{ Object.values(qnhDrafts.hPa).some(Boolean) ? 'present' : 'empty' }} · inHg {{ Object.values(qnhDrafts.inHg).some(Boolean) ? 'present' : 'empty' }} · mmHg {{ Object.values(qnhDrafts.mmHg).some(Boolean) ? 'present' : 'empty' }}.</p>
            <button type="button" :disabled="!Object.values(draft).some(Boolean)" @click="Object.assign(draft, emptyQnhDraft())">Clear current {{ qnhUnit }} QNH draft</button>
          </div>
        </AdvancedSection>
        <p v-if="qnh.trim() && values.qnh">QNH to apply: {{ values.qnh }} hPa. Applying replaces the current Flight Prep QNH.</p>
        <p v-else-if="qnhUnit === 'hPa' && looksLikeThousands(qnh)" role="alert">QNH in hPa has no thousands separator; a comma is a decimal comma. Enter 1013, not 1,013.</p>
        <p v-else-if="qnh.trim()" role="alert">QNH is outside the supported range or is not a valid number; check the value and unit.</p>
        <p v-if="qnh.trim()">Current Flight Prep QNH: {{ currentQnh?.trim() ? `${currentQnh} ${currentQnhUnit}` : 'not entered' }}.</p>
        <p v-if="qnh.trim() && selectionValid">QNH selection: {{ phase }} · {{ location.trim() }} · {{ time.replace('T', ' ') }} device local time ({{ new Date(time).toISOString() }}). Verify that the source applies to this location and time; check the UTC time when clocks change.</p>
        <button type="button" :disabled="!Object.values(qnhDrafts).some(draft => Object.values(draft).some(Boolean))" @click="clearQnh">Clear QNH entry and source</button>
        <p v-if="qnhSourceTime && qnhSourceTimeValid">QNH source time in UTC: {{ new Date(qnhSourceTime).toISOString() }}.</p>
        <p v-if="qnhValidFrom && qnhValidTo && qnhValidityValid">QNH validity in UTC: {{ new Date(qnhValidFrom).toISOString() }} to {{ new Date(qnhValidTo).toISOString() }} (end excluded).</p>
        <label v-if="ambiguousQnhTimes"><input v-model="confirmQnhTimes" type="checkbox" /> Some QNH times occur twice during a clock change. I checked the displayed UTC interpretations against the source.</label>
        <p v-if="qnhValidityError" role="alert">{{ qnhValidityError }}</p>
        <p v-if="qnh.trim() && !qnhSource.trim()">QNH source not recorded; verify its origin.</p>
        <p v-if="qnh.trim() && !qnhSourceTime">QNH source time not recorded; its age is unknown.</p>
        <p v-else-if="qnh.trim() && qnhSourceTimeValid">Pilot-declared QNH source time was {{ qnhSourceAge }} ago; this does not establish freshness.</p>
        <p v-if="qnh.trim() && qnhSourceTime && !qnhTimeKind">QNH source time type not recorded; issue and retrieval times are different.</p>
        <p v-if="qnh.trim() && !qnhValidFrom && !qnhValidTo">QNH validity not recorded; verify it covers the selected flight time.</p>
        <p v-if="!qnhSourceTimeValid" role="alert">QNH source time must exist in the device time zone and must not be in the future.</p>
        <p v-if="!selectionValid && !(time && Date.parse(time) <= now)">Choose a location and future local time to apply values.</p>
        <p>Available pilot entries: temperature {{ values.temperature ? 'entered' : 'missing or invalid' }}, QNH {{ values.qnh ? 'entered' : 'missing or invalid' }}, wind {{ values.wind ? 'entered' : 'missing or invalid' }}.</p>
        <div class="fields">
          <button type="button" :disabled="!selectionValid || !values.temperature" @click="apply('temperature')">Apply forecast temperature</button>
          <button type="button" :disabled="!selectionValid || !values.qnh || !qnhSourceTimeValid || !qnhValidityValid || (ambiguousQnhTimes && !confirmQnhTimes)" @click="apply('qnh')">Apply forecast QNH</button>
          <button type="button" :disabled="!selectionValid || !values.wind" @click="apply('wind')">Apply forecast wind</button>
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
