<script setup lang="ts">
import { fetchWeatherJson } from '@/shared/utils/bounded-fetch'
import { useConnectivityStore } from '@/modules/connectivity/connectivity.store'

const { online } = useConnectivityStore()
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import InputHelp from '@/modules/performance/components/InputHelp.vue'
import AdvancedSection from '@/shared/components/AdvancedSection.vue'
import { infoTerm } from '@/shared/i18n/info-terms'
import { tafLiquid, tafWind, type TafWind } from './taf-surface'

const props = defineProps<{ embedded?: boolean; flightTime?: number; station?: string }>()
const emit = defineEmits<{ forecast: [value: { station: string; time: string; source: 'TAF'; validFrom: string; validTo: string; liquid: boolean; heavy?: boolean } | null]; wind: [value: { station: string; issued: string; validFrom: string; validTo: string; wind: TafWind } | null]; report: [value: { raw: string; station: string; issued: string; to: string } | null] }>()
let request = 0
function clearReport(): void { request++; report.value = null }
function offline(): void { clearReport(); loading.value = false; message.value = 'Offline: TAF retrieval is unavailable.' }
onMounted(() => window.addEventListener('offline', offline))

const icao = ref('')
const message = ref('Enter a station to retrieve a TAF.')
// The embedded card stays hidden until a retrieval was started; the panel states the empty state once.
const started = ref(!props.embedded)
const report = ref<{ raw: string; station: string; issued: string; from: string; to: string; start: number; end: number; body: string } | null>(null)
const loading = ref(false)
const now = ref(Date.now())
const timer = setInterval(() => { now.value = Date.now() }, 1000)
onUnmounted(() => { clearInterval(timer); window.removeEventListener('offline', offline); emit('forecast', null); emit('wind', null); emit('report', null) })
// Sync, so an open Briefing Pack preview is invalidated before it can print.
watch(report, value => emit('report', value && { raw: value.raw, station: value.station, issued: value.issued, to: value.to }), { flush: 'sync' })
const applicable = computed(() => {
  const r = report.value
  if (!r) return null
  const liquid = tafLiquid(r.body, r.start, r.end, now.value)
  return liquid === null ? null : { station: r.station, time: r.issued, source: 'TAF' as const, validFrom: r.from, validTo: r.to, liquid, heavy: tafLiquid(r.body, r.start, r.end, now.value, 'soft') === true }
})
watch(applicable, value => emit('forecast', value), { flush: 'sync' })
const wind = computed(() => {
  const r = report.value
  const value = r ? tafWind(r.body, r.start, r.end, props.flightTime ?? NaN) : null
  return r && value ? { station: r.station, issued: r.issued, validFrom: r.from, validTo: r.to, wind: value } : null
})
watch(wind, value => emit('wind', value), { flush: 'sync' })

function timestamp(value: unknown): number {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value)) return NaN
  const time = Date.parse(value)
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 19) === value.slice(0, 19) ? time : NaN
}

function matchesPeriod(time: number, day: string, hour: string): boolean {
  const date = new Date(time)
  if (hour === '24') date.setUTCDate(date.getUTCDate() - 1)
  return date.getUTCDate() === Number(day) && date.getUTCHours() === (Number(hour) % 24) && date.getUTCMinutes() === 0 && date.getUTCSeconds() === 0
}

async function check(): Promise<void> {
  started.value = true
  clearReport()
  const currentRequest = request
  const station = (props.embedded ? props.station ?? '' : icao.value).trim().toUpperCase()
  if (!/^[A-Z]{4}$/.test(station)) { message.value = 'Enter a four-letter ICAO station code.'; return }
  if (!navigator.onLine) { message.value = 'Offline: TAF retrieval is unavailable.'; return }
  loading.value = true
  message.value = 'Loading TAF…'
  try {
    const data = await fetchWeatherJson(`https://wxdecoder.com/api/wx/${station}`, { credentials: 'omit' })
    if (currentRequest !== request || !navigator.onLine) return
    if (!data || typeof data !== 'object' || !('taf' in data)) throw new Error('malformed')
    const taf = data.taf
    if (taf === null) { message.value = 'No TAF available for this station.'; return }
    if (!taf || typeof taf !== 'object' || !('raw' in taf) || typeof taf.raw !== 'string' || !('station' in taf) || taf.station !== station || !('issueTime' in taf) || !('validFrom' in taf) || !('validTo' in taf)) throw new Error('malformed')
    const issued = timestamp(taf.issueTime), from = timestamp(taf.validFrom), to = timestamp(taf.validTo)
    const raw = taf.raw.match(/^TAF\s+(?:(?:AMD|COR)\s+)?([A-Z]{4})\s+(\d{2})(\d{2})(\d{2})Z\s+(\d{2})(\d{2})\/(\d{2})(\d{2})\b/)
    const issueDate = new Date(issued)
    if (!raw || raw[1] !== station || !Number.isFinite(issued) || !Number.isFinite(from) || !Number.isFinite(to) || issued > Date.now() || issued < from - 24 * 60 * 60 * 1000 || issued >= to || from >= to || Number(raw[2]) !== issueDate.getUTCDate() || Number(raw[3]) !== issueDate.getUTCHours() || Number(raw[4]) !== issueDate.getUTCMinutes() || issueDate.getUTCSeconds() !== 0 || Number(raw[6]) > 24 || Number(raw[8]) > 24 || !matchesPeriod(from, raw[5]!, raw[6]!) || !matchesPeriod(to, raw[7]!, raw[8]!)) throw new Error('malformed')
    now.value = Date.now()
    report.value = { raw: taf.raw, station, issued: new Date(issued).toISOString(), from: new Date(from).toISOString(), to: new Date(to).toISOString(), start: from, end: to, body: taf.raw.slice(raw[0].length).trim() }
    message.value = 'Forecast retrieved; verify with an authorised source.'
  } catch (error) {
    if (currentRequest !== request) return
    message.value = error instanceof SyntaxError || (error instanceof Error && error.message === 'malformed') ? 'Malformed TAF response; no forecast displayed.' : 'TAF retrieval failed or is unavailable.'
  } finally { if (currentRequest === request) loading.value = false }
}
defineExpose({ check, loading })
</script>

<template>
  <component :is="embedded ? 'div' : 'main'" :class="{ 'weather-view': !embedded }">
    <h1 v-if="!embedded">Weather</h1>
    <section v-if="started" aria-labelledby="taf-heading">
      <div class="help-head"><h2 id="taf-heading">TAF forecast</h2>
        <InputHelp :label="infoTerm('taf').label">{{ infoTerm('taf').explanation }} Applicable liquid precipitation may suggest Wet for the matching runway in Flight Prep. Verify the actual condition; manual and saved choices take precedence. An eligible forecast wind for the selected station and flight time can be copied to Flight Prep only when you choose to replace it. Copied wind is retrieved and unverified. Temperature and QNH are not taken from the TAF.</InputHelp></div>
      <p v-if="!embedded">For education and situational awareness only, not an official briefing or a go/no-go authority. Obtain required weather from an authorised briefing source.</p>
      <form v-if="!embedded" @submit.prevent="check">
        <label for="taf-icao">ICAO station code</label>
        <div class="entry">
          <input id="taf-icao" v-model="icao" type="text" maxlength="4" autocomplete="off" :disabled="loading" @input="clearReport" />
          <button type="submit" :disabled="loading || !online">Check TAF</button>
        </div>
      </form>
      <p role="status">{{ online ? message : 'Offline: TAF retrieval is unavailable.' }}</p>
      <div v-if="report">
        <p>Unverified · Station: {{ report.station }} · Issued: {{ report.issued }} · Valid: {{ report.from }} to {{ report.to }} · forecast, not an observation</p>
        <p v-if="now < report.start">Forecast validity has not started.</p>
        <p v-if="now >= report.end" role="alert">EXPIRED forecast — obtain current weather.</p>
        <AdvancedSection summary="Raw TAF and sources">
          <div class="details">
            <p>{{ report.raw }}</p>
            <p>Weather data via <a href="https://wxdecoder.com">wxdecoder.com</a>. Sources: NOAA/NWS Aviation Weather Center, National Weather Service and FAA.</p>
          </div>
        </AdvancedSection>
      </div>
      <p v-if="report && !applicable">No applicable surface suggestion: the forecast is outside its validity or contains unsupported or ambiguous groups.</p>
    </section>
  </component>
</template>

<style scoped>
.weather-view { max-width: 70rem; margin: auto; padding: 2rem 1rem; }
section, form { display: grid; gap: .75rem; }
section { padding: 1.25rem; border: 1px solid var(--color-border, #999); border-radius: .5rem; }
p, h2 { margin: 0; line-height: 1.5; overflow-wrap: anywhere; }
.details { grid-column: 1 / -1; display: grid; gap: .5rem; min-width: 0; }
.entry { display: flex; flex-wrap: wrap; gap: .5rem; }
input { max-width: 8rem; text-transform: uppercase; }
input, button { min-height: 44px; padding: .5rem; }
</style>
