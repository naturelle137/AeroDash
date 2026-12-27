<script setup lang="ts">
import { formatWhen } from '@/shared/i18n/date-text'
import { fetchWeatherJson } from '@/shared/utils/bounded-fetch'
import { useConnectivityStore } from '@/modules/connectivity/connectivity.store'

const { online } = useConnectivityStore()
const { t } = useI18n()
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import InputHelp from '@/modules/performance/components/InputHelp.vue'
import AdvancedSection from '@/shared/components/AdvancedSection.vue'
import { infoTerm } from '@/shared/i18n/info-terms'
import { useI18n } from '@/shared/i18n/translate'
import { msg, msgText, type Msg } from './weather-text'
import { tafLiquid } from './taf-surface'
import type { TafReading } from './taf-forecast'

const props = defineProps<{ embedded?: boolean; station?: string }>()
const emit = defineEmits<{ forecast: [value: { station: string; time: string; source: 'TAF'; validFrom: string; validTo: string; liquid: boolean; heavy?: boolean } | null]; parsed: [value: TafReading | null]; report: [value: { raw: string; station: string; issued: string; to: string } | null] }>()
let request = 0
function clearReport(): void { request++; report.value = null }
function offline(): void { clearReport(); loading.value = false; message.value = msg('wx.taf.offline') }
onMounted(() => window.addEventListener('offline', offline))

const icao = ref('')
const message = ref<Msg>(msg('wx.taf.enter'))
// The embedded card stays hidden until a retrieval was started; the panel states the empty state once.
const started = ref(!props.embedded)
const report = ref<{ raw: string; station: string; issued: string; from: string; to: string; start: number; end: number; body: string } | null>(null)
const loading = ref(false)
const quiet = ref(false)
const now = ref(Date.now())
const timer = setInterval(() => { now.value = Date.now() }, 1000)
onUnmounted(() => { clearInterval(timer); window.removeEventListener('offline', offline); emit('forecast', null); emit('parsed', null); emit('report', null) })
// Sync, so an open Briefing Pack preview is invalidated before it can print.
watch(report, value => {
  emit('report', value && { raw: value.raw, station: value.station, issued: value.issued, to: value.to })
  emit('parsed', value && { station: value.station, issued: value.issued, from: value.from, to: value.to, start: value.start, end: value.end, body: value.body })
}, { flush: 'sync' })
const applicable = computed(() => {
  const r = report.value
  if (!r) return null
  const liquid = tafLiquid(r.body, r.start, r.end, now.value)
  return liquid === null ? null : { station: r.station, time: r.issued, source: 'TAF' as const, validFrom: r.from, validTo: r.to, liquid, heavy: tafLiquid(r.body, r.start, r.end, now.value, 'soft') === true }
})
watch(applicable, value => emit('forecast', value), { flush: 'sync' })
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

/** Takes over the service's TAF for `station`, or throws `malformed`. */
function accept(taf: unknown, station: string): void {
  if (!taf || typeof taf !== 'object' || !('raw' in taf) || typeof taf.raw !== 'string' || !('station' in taf) || taf.station !== station || !('issueTime' in taf) || !('validFrom' in taf) || !('validTo' in taf)) throw new Error('malformed')
  const issued = timestamp(taf.issueTime), from = timestamp(taf.validFrom), to = timestamp(taf.validTo)
  const raw = taf.raw.match(/^TAF\s+(?:(?:AMD|COR)\s+)?([A-Z]{4})\s+(\d{2})(\d{2})(\d{2})Z\s+(\d{2})(\d{2})\/(\d{2})(\d{2})\b/)
  const issueDate = new Date(issued)
  if (!raw || raw[1] !== station || !Number.isFinite(issued) || !Number.isFinite(from) || !Number.isFinite(to) || issued > Date.now() || issued < from - 24 * 60 * 60 * 1000 || issued >= to || from >= to || Number(raw[2]) !== issueDate.getUTCDate() || Number(raw[3]) !== issueDate.getUTCHours() || Number(raw[4]) !== issueDate.getUTCMinutes() || issueDate.getUTCSeconds() !== 0 || Number(raw[6]) > 24 || Number(raw[8]) > 24 || !matchesPeriod(from, raw[5]!, raw[6]!) || !matchesPeriod(to, raw[7]!, raw[8]!)) throw new Error('malformed')
  now.value = Date.now()
  report.value = { raw: taf.raw, station, issued: new Date(issued).toISOString(), from: new Date(from).toISOString(), to: new Date(to).toISOString(), start: from, end: to, body: taf.raw.slice(raw[0].length).trim() }
  message.value = msg('wx.taf.retrieved')
}
/** A TAF that came with another retrieval: only its raw text is shown, the caller words the rest. */
function load(taf: unknown, station: string): void {
  clear()
  quiet.value = true
  started.value = true
  if (taf === null) return
  try { accept(taf, station) } catch { message.value = msg('wx.taf.malformed') }
}
function clear(): void {
  clearReport()
  loading.value = false
  started.value = !props.embedded
  quiet.value = false
  message.value = msg('wx.taf.enter')
}

async function check(): Promise<void> {
  started.value = true
  quiet.value = false
  clearReport()
  const currentRequest = request
  const station = (props.embedded ? props.station ?? '' : icao.value).trim().toUpperCase()
  if (!/^[A-Z]{4}$/.test(station)) { message.value = msg('wx.icaoInvalid'); return }
  if (!navigator.onLine) { message.value = msg('wx.taf.offline'); return }
  loading.value = true
  message.value = msg('wx.taf.loading')
  try {
    const data = await fetchWeatherJson(`https://wxdecoder.com/api/wx/${station}`, { credentials: 'omit' })
    if (currentRequest !== request || !navigator.onLine) return
    if (!data || typeof data !== 'object' || !('taf' in data)) throw new Error('malformed')
    const taf = data.taf
    if (taf === null) { message.value = msg('wx.taf.none'); return }
    accept(taf, station)
  } catch (error) {
    if (currentRequest !== request) return
    message.value = msg(error instanceof SyntaxError || (error instanceof Error && error.message === 'malformed') ? 'wx.taf.malformed' : 'wx.taf.failed')
  } finally { if (currentRequest === request) loading.value = false }
}
defineExpose({ check, load, clear, loading })
</script>

<template>
  <component :is="embedded ? 'div' : 'main'" :class="{ 'weather-view': !embedded }">
    <h1 v-if="!embedded">{{ t('wx.taf.title') }}</h1>
    <div v-if="started && quiet" class="quiet">
      <p v-if="!report && message.key === 'wx.taf.malformed'" role="status">{{ msgText(message) }}</p>
      <p v-if="report && now >= report.end" role="alert">{{ t('wx.taf.expired') }}</p>
      <AdvancedSection v-if="report" :summary="t('wx.taf.raw')">
        <div class="details">
          <p>{{ report.raw }}</p>
          <p>{{ t('wx.dataVia') }} <a href="https://wxdecoder.com">{{ 'wxdecoder.com' }}</a>. {{ t('wx.dataSources') }}</p>
        </div>
      </AdvancedSection>
    </div>
    <section v-else-if="started" aria-labelledby="taf-heading">
      <div class="help-head"><h2 id="taf-heading">{{ t('wx.taf.heading') }}</h2>
        <InputHelp :label="infoTerm('taf').label">{{ infoTerm('taf').explanation }} {{ t('wx.taf.help') }}</InputHelp></div>
      <p v-if="!embedded">{{ t('wx.taf.disclaimer') }}</p>
      <form v-if="!embedded" @submit.prevent="check">
        <label for="taf-icao">{{ t('wx.icao') }}</label>
        <div class="entry">
          <input id="taf-icao" v-model="icao" type="text" maxlength="4" autocomplete="off" :disabled="loading" @input="clearReport" />
          <button type="submit" :disabled="loading || !online">{{ t('wx.checkTaf') }}</button>
        </div>
      </form>
      <p role="status">{{ online ? msgText(message) : t('wx.taf.offline') }}</p>
      <div v-if="report">
        <p>{{ t('wx.taf.line', { station: report.station, issued: formatWhen(report.issued), from: formatWhen(report.from), to: formatWhen(report.to) }) }}</p>
        <p v-if="now < report.start">{{ t('wx.taf.notStarted') }}</p>
        <p v-if="now >= report.end" role="alert">{{ t('wx.taf.expired') }}</p>
        <AdvancedSection :summary="t('wx.taf.raw')">
          <div class="details">
            <p>{{ report.raw }}</p>
            <p>{{ t('wx.dataVia') }} <a href="https://wxdecoder.com">{{ 'wxdecoder.com' }}</a>. {{ t('wx.dataSources') }}</p>
          </div>
        </AdvancedSection>
      </div>
      <p v-if="report && !applicable">{{ t('wx.taf.noSuggestion') }}</p>
    </section>
  </component>
</template>

<style scoped>
.weather-view { max-width: 70rem; margin: auto; padding: 2rem 1rem; }
section, form { display: grid; gap: .75rem; }
.quiet { display: grid; gap: .5rem; }
section { padding: 1.25rem; border: 1px solid var(--color-border, #999); border-radius: .5rem; }
p, h2 { margin: 0; line-height: 1.5; overflow-wrap: anywhere; }
.details { grid-column: 1 / -1; display: grid; gap: .5rem; min-width: 0; }
.entry { display: flex; flex-wrap: wrap; gap: .5rem; }
input { max-width: 8rem; text-transform: uppercase; }
input, button { min-height: 44px; padding: .5rem; }
</style>
