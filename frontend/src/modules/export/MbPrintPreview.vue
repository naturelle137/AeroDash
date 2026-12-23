<script setup lang="ts">
import { useI18n } from '@/shared/i18n/translate'
import type { MessageKey } from '@/shared/i18n/catalogue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import CGEnvelopeChart from '@/modules/mass-balance/components/CGEnvelopeChart.vue'
import { comparisonLine } from '@/modules/performance/services/corrected-distances'
import { renderBriefingPdf } from './briefing-pdf'
import { disclaimerBlocks } from './disclaimer-text'
import { anchorLabel, type Annotation } from '@/modules/annotations/annotations'
import DecisionView from '@/modules/mass-balance/components/DecisionView.vue'
import { assembleMbPrint, canPrintMb, omitUnverifiedTags, unverifiedGate, type MbPrintSnapshot, type MbPrintSource } from './mb-print'

const { t, n } = useI18n()
const disclaimerContent = disclaimerBlocks()
import { WIND_LIMITS_NOT_CHECKED_NOTE } from '@/core/logic/wind-limits'
/** One decimal in the chosen language's number format; the sign is shown by the Headwind/Tailwind wording. */
const tenths = (value: number) => n(Math.abs(value), { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const POINT_LABELS: Record<string, MessageKey> = { Takeoff: 'bpk.point.takeoff', 'Zero fuel': 'bpk.point.zeroFuel', 'All usable fuel burned': 'bpk.point.tanksEmpty' }
const pointLabel = (label: string) => POINT_LABELS[label] ? t(POINT_LABELS[label]) : label
const SECTION_LABELS: Record<string, MessageKey> = {
  Loading: 'bpk.section.loading', 'M&B results': 'bpk.section.results', 'Weighing reports': 'bpk.section.weighing', Envelope: 'bpk.section.envelope',
  'Fuel plan': 'bpk.section.fuel', 'Energy plan': 'bpk.section.energy', 'Airport runway': 'bpk.section.runway', Weather: 'bpk.section.weather',
  'Pilot entries': 'bpk.section.pilot', Performance: 'bpk.section.perf',
}
const sectionLabel = (section: string) => SECTION_LABELS[section] ? t(SECTION_LABELS[section]) : section
const windRef = (reference: string | undefined) => reference === 'true' ? t('bpk.wind.refTrue') : reference === 'magnetic' ? t('bpk.wind.refMagnetic') : t('bpk.wind.refNotStated')
const runwayRef = (reference: string | undefined) => reference === 'true' ? t('bpk.wind.runwayTrue') : reference === 'magnetic' ? t('bpk.wind.runwayMagnetic') : t('bpk.wind.runwayNotStated')
const warningText = (text: string) => text.replace(/\b(?:WARN|CRIT|ERR|INFO)-[A-Z0-9]+-\d+\b(?:\s*[—·:]\s*|\s+|$)/g, '')
const props = defineProps<{ source: MbPrintSource; readSource?: () => MbPrintSource; annotations?: Annotation[]; canMarkVerified?: boolean; markVerified?: () => string | null; review?: { label: string; approved: boolean } | null }>()
// Read live dependencies even when the parent render has not flushed before native print.
const currentSource = computed(() => props.readSource?.() ?? props.source)
const snapshot = ref<MbPrintSnapshot | null>(null)
const opened = ref(false)
const closeButton = ref<HTMLButtonElement>()
const printRoot = ref<HTMLElement>()
let returnFocus: HTMLElement | null = null
const fingerprint = ref('')
const acknowledged = ref(false)
const lowFactorAcknowledged = ref(false)
const gating = ref(false)
const reviewing = ref(false)
const markError = ref<string | null>(null)
const pendingAction = ref<'print' | 'pdf'>('print')
const exporting = ref(false)
const handover = ref(false)
const studentName = ref('')
const instructorName = ref('')
const handoverNote = ref('')
const gate = computed(() => currentSnapshot.value ? unverifiedGate(currentSnapshot.value) : null)
const currentKey = computed(() => JSON.stringify(currentSource.value))
const eligible = computed(() => canPrintMb(currentSource.value))
// The key check also protects print media before Vue's queued watcher runs.
const currentSnapshot = computed(() => currentKey.value === fingerprint.value ? snapshot.value : null)
/** The pack states unverified data once on page one; values print without per-row tags. */
const page = computed(() => currentSnapshot.value ? omitUnverifiedTags(currentSnapshot.value) : null)
/** Raw distances that a corrected row already carries ("raw X, corrected Y") are not printed twice. */
function rawGroups(performance: NonNullable<MbPrintSnapshot['performance']>) {
  return performance.groups.filter(group => !performance.corrected.some(item => item.operation === group.id && item.status === 'applied'))
}
function invalidate(): void {
  snapshot.value = null
  acknowledged.value = false
  lowFactorAcknowledged.value = false
  gating.value = false
  reviewing.value = false
  markError.value = null
  // Native printing can capture the DOM before Vue flushes its pending render.
  printRoot.value?.setAttribute('data-print-invalid', 'true')
}
watch(currentKey, invalidate, { flush: 'sync' })
// A pack must never keep a counter-signature that no longer holds.
watch(() => props.review?.label, invalidate, { flush: 'sync' })

async function open(): Promise<void> {
  const value = assembleMbPrint(currentSource.value, new Date())
  if (!value) return
  returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
  fingerprint.value = currentKey.value
  snapshot.value = value
  acknowledged.value = false
  lowFactorAcknowledged.value = false
  gating.value = false
  reviewing.value = false
  markError.value = null
  handover.value = false
  studentName.value = ''
  instructorName.value = ''
  handoverNote.value = ''
  printRoot.value?.removeAttribute('data-print-invalid')
  opened.value = true
  await nextTick()
  closeButton.value?.focus()
}
/** Acts on the saved airport declaration only; success changes the source, which invalidates this preview. */
function markAllVerified(): void {
  markError.value = props.markVerified?.() ?? null
}
function close(): void {
  opened.value = false
  snapshot.value = null
  acknowledged.value = false
  lowFactorAcknowledged.value = false
  gating.value = false
  reviewing.value = false
  returnFocus?.focus()
}
function recheck(): boolean {
  const fresh = assembleMbPrint(currentSource.value, new Date())
  // A report can turn stale while the preview is open.
  if (!eligible.value || !currentSnapshot.value || fresh?.status !== snapshot.value?.status || JSON.stringify(fresh?.reports) !== JSON.stringify(snapshot.value?.reports)) {
    invalidate()
    return false
  }
  // Native print (Ctrl+P) must not bypass the acknowledgment.
  if ((gate.value && !acknowledged.value) || (currentSnapshot.value.lowSafetyMargin && !lowFactorAcknowledged.value)) { invalidate(); return false }
  return true
}
function print(): void {
  if ((gate.value && !acknowledged.value) || (currentSnapshot.value?.lowSafetyMargin && !lowFactorAcknowledged.value)) { pendingAction.value = 'print'; gating.value = true; return }
  if (recheck()) window.print()
}
async function downloadPdf(): Promise<void> {
  if (exporting.value) return
  if ((gate.value && !acknowledged.value) || (currentSnapshot.value?.lowSafetyMargin && !lowFactorAcknowledged.value)) { pendingAction.value = 'pdf'; gating.value = true; return }
  if (!recheck() || !printRoot.value) return
  const sheet = printRoot.value.querySelector('.mb-print-sheet')
  const key = currentKey.value
  if (!sheet || !snapshot.value) return
  exporting.value = true
  try {
    const bytes = await renderBriefingPdf(sheet, t('bpk.title'))
    // Inputs may change while the chart is rasterized; a stale snapshot must not be saved.
    if (key !== currentKey.value || !currentSnapshot.value) { invalidate(); return }
    const stamp = snapshot.value.generated.replace(/\D/g, '').slice(0, 12)
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `aerodash-briefing-pack-${stamp}.pdf`
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  } finally {
    exporting.value = false
  }
}
function acknowledge(): void {
  acknowledged.value = true
  gating.value = false
  reviewing.value = false
  if (pendingAction.value === 'pdf') void downloadPdf()
  else print()
}
function acknowledgeLowFactor(): void {
  lowFactorAcknowledged.value = true
  gating.value = false
  reviewing.value = false
  if (pendingAction.value === 'pdf') void downloadPdf()
  else print()
}
function keydown(event: KeyboardEvent): void {
  if (!opened.value) return
  if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); close() }
  if (event.key === 'Tab') {
    const buttons = [...document.querySelectorAll<HTMLButtonElement>('.mb-print-root button:not(:disabled)')]
    const first = buttons[0]
    const last = buttons[buttons.length - 1]
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
  }
}
onMounted(() => {
  document.body.classList.add('mb-print-active')
  window.addEventListener('beforeprint', recheck)
  window.addEventListener('keydown', keydown)
})
onBeforeUnmount(() => {
  document.body.classList.remove('mb-print-active')
  window.removeEventListener('beforeprint', recheck)
  window.removeEventListener('keydown', keydown)
})
</script>

<template>
  <div class="briefing-action">
    <button type="button" class="cta-btn" :disabled="!eligible" @click="open">{{ t('bpk.open') }}</button>
    <InfoPopover v-if="!eligible" term="briefingDisabled" />
  </div>
  <Teleport to="body">
    <div ref="printRoot" class="mb-print-root" :class="{ 'mb-print-root--open': opened }">
      <section v-if="opened" role="dialog" aria-modal="true" :aria-label="t('bpk.previewAria')" class="mb-print-sheet">
        <nav class="mb-print-controls" :aria-label="t('bpk.controlsAria')">
          <button ref="closeButton" type="button" @click="close">{{ t('bpk.back') }}</button>
          <button type="button" :disabled="!currentSnapshot || !eligible" @click="print">{{ t('bpk.print') }}</button>
          <button type="button" :disabled="!currentSnapshot || !eligible || exporting" @click="downloadPdf">{{ t('bpk.pdf') }}</button>
          <InfoPopover term="briefingOutput" />
          <button type="button" :disabled="!currentSnapshot || exporting" :aria-pressed="handover" @click="handover = !handover">{{ handover ? t('bpk.handover.remove') : t('bpk.handover.add') }}</button>
          <InfoPopover term="briefingHandover" />
        </nav>
        <fieldset v-if="handover" class="mb-print-controls">
          <legend>{{ t('bpk.handover.legend') }}</legend>
          <label>{{ t('bpk.handover.student') }} <input v-model.trim="studentName" type="text" maxlength="80" autocomplete="off"></label>
          <label>{{ t('bpk.handover.instructor') }} <input v-model.trim="instructorName" type="text" maxlength="80" autocomplete="off"></label>
          <label>{{ t('bpk.handover.noteLabel') }} <textarea v-model.trim="handoverNote" maxlength="500"></textarea></label>
        </fieldset>
        <section v-if="gating && gate && !acknowledged" role="alertdialog" aria-modal="true" aria-labelledby="crit-ui-001-title" class="briefing-gate">
          <h2 id="crit-ui-001-title">{{ gate.notification.id }} · {{ gate.notification.message }}</h2>
          <p>{{ t(pendingAction === 'pdf' ? 'bpk.gate.introPdf' : 'bpk.gate.introPrint', { status: gate.status }) }} <InfoPopover term="briefingUnverified" /></p>
          <ul :aria-label="t('bpk.gate.fieldsAria')"><li v-for="field in gate.parameters" :key="field"><code>{{ field }}</code></li></ul>
          <button type="button" :aria-expanded="reviewing" aria-controls="unverified-review" @click="reviewing = !reviewing">{{ reviewing ? t('bpk.gate.hide') : t('bpk.gate.review') }}</button>
          <section v-if="reviewing" id="unverified-review" :aria-label="t('bpk.gate.reviewAria')">
            <p>{{ gate.items.length === 1 ? t('bpk.gate.countOne') : t('bpk.gate.countMany', { count: gate.items.length }) }}</p>
            <table><thead><tr><th>{{ t('bpk.gate.colParameter') }}</th><th>{{ t('bpk.gate.colValue') }}</th><th>{{ t('bpk.gate.colUnit') }}</th><th>{{ t('bpk.gate.colSource') }}</th></tr></thead><tbody>
              <tr v-for="(item, index) in gate.items" :key="index"><td>{{ sectionLabel(item.section) }} · {{ item.label }}</td><td>{{ item.value }}</td><td>{{ item.unit }}</td><td>{{ item.source }}</td></tr>
            </tbody></table>
          </section>
          <template v-if="canMarkVerified && markVerified && currentSnapshot?.runwayUnverified">
            <p>{{ t('bpk.gate.reopen') }}</p>
            <button type="button" @click="markAllVerified">{{ t('bpk.gate.markAll') }}</button>
            <p v-if="markError" role="alert">{{ markError }}</p>
          </template>
          <button type="button" @click="acknowledge">{{ pendingAction === 'pdf' ? t('bpk.gate.ackPdf') : t('bpk.gate.ackPrint') }}</button>
          <button type="button" @click="gating = false">{{ t('bpk.gate.cancel') }}</button>
        </section>
        <section v-else-if="gating && currentSnapshot?.lowSafetyMargin && !lowFactorAcknowledged" role="alertdialog" aria-modal="true" aria-labelledby="crit-ui-002-title" class="briefing-gate">
          <h2 id="crit-ui-002-title">{{ t('bpk.low.title') }}</h2>
          <p v-for="item in currentSnapshot.performance?.corrected.filter(item => item.status === 'applied' && item.safetyFactorWarning)" :key="item.operation">{{ item.title }}: {{ item.status === 'applied' ? item.safetyFactorWarning : '' }}</p>
          <button type="button" @click="acknowledgeLowFactor">{{ t('bpk.low.continue') }}</button>
          <button type="button" @click="close">{{ t('bpk.low.revise') }}</button>
        </section>
        <template v-if="page">
          <div data-pdf-large>
          <h1>{{ t('bpk.title') }}</h1>
          <p v-if="review"><strong>{{ t('bpk.review', { label: review.label }) }}</strong></p>
          <p v-if="handover && !review?.approved"><strong>{{ t('bpk.unapproved', { detail: review ? t('bpk.unapprovedReview') : t('bpk.unapprovedNoReview') }) }}</strong></p>
          <template v-if="handover">
            <p>{{ t('bpk.preparedBy', { name: studentName || '________________' }) }}</p>
            <p>{{ t('bpk.instructorReview', { name: instructorName || '________________' }) }}</p>
            <p v-if="handoverNote">{{ t('bpk.handoverNote', { note: handoverNote }) }}</p>
          </template>
          <p>{{ page.identity }} · {{ page.category }}</p>
          <p>{{ t('bpk.generated', { when: page.generated }) }}</p>
          <p v-if="page.lowSafetyMargin"><strong>{{ t('bpk.lowMargin') }}</strong></p>
          <p><strong>{{ gate ? t('bpk.unverifiedResp') : t('bpk.verifyPoh') }}</strong></p>
          <DecisionView :blocks="page.decision" print />
          </div>
          <h2 class="briefing-appendix">{{ t('bpk.appendix') }}</h2>
          <template v-if="page.appendix">
            <h2>{{ t('bpk.loading') }}</h2>
            <table><tbody><tr v-for="(row, index) in page.loading" :key="index"><th>{{ row.name }}</th><td>{{ row.quantity }}<span v-for="(note, n) in row.warnings" :key="n"> · {{ note.severity }}: {{ warningText(note.message) }}</span></td></tr></tbody></table>
          <h2>{{ t('bpk.mbResults') }}</h2>
          <table><thead><tr><th>{{ t('bpk.col.endpoint') }}</th><th>{{ t('bpk.col.mass') }}</th><th>{{ t('bpk.col.cg') }}</th><th>{{ t('bpk.col.limit') }}</th></tr></thead><tbody>
            <tr v-for="row in page.points" :key="row.label"><td>{{ pointLabel(row.label) }}</td><td :class="{ 'briefing-warning': row.massWarnings.length, 'briefing-critical': row.massWarnings.some(n => n.severity === 'CRITICAL') }">{{ row.mass }}<p v-for="(note, n) in row.massWarnings" :key="n">{{ note.severity }}: {{ warningText(note.message) }}</p></td><td :class="{ 'briefing-warning': row.cgWarnings.length, 'briefing-critical': row.cgWarnings.some(n => n.severity === 'CRITICAL') }">{{ row.cg }}<p v-for="(note, n) in row.cgWarnings" :key="n">{{ note.severity }}: {{ warningText(note.message) }}</p></td><td>{{ row.limit }}</td></tr>
          </tbody></table>
          <section v-if="page.cgTrajectoryWarnings.length" :aria-label="t('bpk.cgWarnAria')">
            <h3>{{ t('bpk.cgWarnTitle') }}</h3>
            <p v-for="(note, index) in page.cgTrajectoryWarnings" :key="index" class="briefing-warning" :class="{ 'briefing-critical': note.severity === 'CRITICAL' }">{{ note.severity }}: {{ warningText(note.message) }}</p>
          </section>
          <figure class="briefing-chart">
            <h2>{{ t('bpk.chart.title') }}</h2>
            <CGEnvelopeChart :result="page.chart.result" :trip-arrival="page.chart.tripArrival" :envelope="page.chart.envelope" :graph-type="page.graphType" :severity="page.chart.severity" print />
            <figcaption>{{ t('bpk.chart.caption', { axis: page.graphType === 'arm' ? t('bpk.chart.axisArm') : t('bpk.chart.axisMoment'), marker: page.resultMarker }) }}</figcaption>
          </figure>
            <p>{{ t('bpk.aircraftSource', { source: page.appendix.aircraftSource }) }} · {{ page.status }}<template v-if="page.provenance?.revision"> · {{ t('bpk.pohRevision', { revision: page.provenance.revision }) }}</template></p>
            <p>{{ t('bpk.verifyRecords') }}</p>
            <section v-if="page.energy" :aria-label="t('bpk.energy.aria')">
              <h2>{{ t('bpk.energy.titleShort') }}</h2>
              <p>{{ t('bpk.energy.introShort') }}</p>
              <table><tbody><tr v-for="row in page.energy.rows" :key="row.label"><th>{{ row.label }}</th><td>{{ row.value }}</td></tr></tbody></table>
              <p v-if="page.energy.reason">{{ t('bpk.energy.unavailable', { reason: page.energy.reason }) }}</p>
              <p v-if="page.energy.enduranceReason">{{ page.energy.enduranceReason }}</p>
              <p v-if="page.energy.reserveReason">{{ page.energy.reserveReason }}</p>
              <p v-if="page.energy.reserveWarning" class="briefing-warning">{{ warningText(page.energy.reserveWarning) }}</p>
              <p v-if="page.energy.warning" class="briefing-warning">{{ warningText(page.energy.warning) }}</p>
            </section>
            <section v-else :aria-label="t('bpk.fuel.aria')">
              <h2>{{ t('bpk.fuel.title') }}</h2>
              <table><tbody><tr v-for="row in page.appendix.fuel" :key="row.label"><th>{{ row.label }}</th><td>{{ row.value }}</td></tr></tbody></table>

              <p>{{ page.appendix.fuelMethod }}</p>
              <p v-if="page.fuelReason">{{ page.fuelReason }}</p>
              <p v-for="warning in [...new Set([...(page.fuel?.warnings ?? []), ...(page.fuel?.rows.flatMap(row => row.warnings ?? []) ?? [])])]" :key="warning" class="briefing-warning">{{ warningText(warning) }}</p>
              <p v-if="page.fuel?.sequence">{{ t('bpk.fuel.sequence', { sequence: page.fuel.sequence }) }}</p>
              <p v-if="page.fuel?.cgReason">{{ t('bpk.fuel.cgUnavailable', { reason: page.fuel.cgReason }) }}</p>
            </section>
            <p v-if="page.appendix.fuelNote">{{ page.appendix.fuelNote }}</p>
            <section v-for="aerodrome in page.appendix.aerodromes" :key="aerodrome.title" :aria-label="aerodrome.title">
              <h2>{{ aerodrome.title }}</h2>
              <table><tbody><tr v-for="row in aerodrome.rows" :key="row.label"><th>{{ row.label }}</th><td>{{ row.value }}</td></tr></tbody></table>
              <p>{{ t('bpk.source', { source: aerodrome.source }) }}</p>
            </section>
            <p v-if="page.appendix.pressureBasis">{{ page.appendix.pressureBasis }}</p>
            <p v-if="page.appendix.obstacleMethod">{{ page.appendix.obstacleMethod }}</p>
            <p v-for="warning in [...new Set(page.performance?.inputs.flatMap(row => row.warnings ?? []) ?? [])]" :key="warning" class="briefing-warning">{{ warningText(warning) }}</p>
            <p v-if="page.windLimitsNotChecked" class="briefing-warning">{{ t('bpk.wnc.line', { reason: page.windLimitsNotChecked, note: WIND_LIMITS_NOT_CHECKED_NOTE }) }}</p>
            <p v-if="page.wind?.result.reference.status === 'converted'">{{ t('bpk.wind.convertedManual', { from: page.wind.result.reference.from, to: page.wind.result.reference.to, variation: page.wind.result.reference.variation, direction: page.wind.result.reference.direction }) }}</p>
            <p v-else-if="page.wind?.result.reference.status === 'unreconciled'" class="briefing-warning">{{ t('bpk.wind.unreconciledShort') }}</p>
            <section v-if="page.wind && !page.appendix.aerodromes.some(a => a.rows.some(row => row.label.endsWith(' component') && !row.value.startsWith('Not entered')))" :aria-label="t('bpk.wind.aria')">
              <p>{{ t('bpk.wind.advisory') }}</p>
              <p>{{ t(page.wind.result.headwind >= 0 ? 'bpk.wind.headwind' : 'bpk.wind.tailwind', { value: tenths(page.wind.result.headwind), unit: page.wind.result.unit, also: page.wind.also.headwind }) }}</p>
              <p>{{ t('bpk.wind.crosswind', { value: tenths(page.wind.result.crosswind), unit: page.wind.result.unit, also: page.wind.also.crosswind, side: page.wind.result.crosswind ? ' ' + t(page.wind.result.crosswind > 0 ? 'bpk.wind.fromRight' : 'bpk.wind.fromLeft') : '' }) }}</p>
            </section>
            <section v-if="page.wind?.notifications.length" :aria-label="t('bpk.wind.advisoriesAria')">
              <p v-for="(note, index) in page.wind.notifications" :key="index" class="briefing-warning" :class="{ 'briefing-critical': note.severity === 'CRITICAL' }">{{ note.severity }}: {{ warningText(note.message) }}</p>
            </section>
            <p v-for="note in page.appendix.correctionNotes" :key="note">{{ note }}</p>
            <section v-if="page.performance?.notifications.length" :aria-label="t('bpk.perf.notifAria')">
              <p v-for="note in page.performance.notifications" :key="note.id" class="briefing-warning" :class="{ 'briefing-critical': note.severity === 'CRITICAL' }">{{ note.severity }}: {{ warningText(note.message) }}</p>
            </section>
            <p v-if="page.performance?.extrapolation" class="briefing-warning">{{ warningText(page.performance.extrapolation.warning) }}</p>
            <p v-for="(note, index) in page.notifications" :key="index" class="briefing-warning">{{ warningText(note.message) }}</p>
            <section v-if="annotations?.length" :aria-label="t('bpk.notes.aria')">
              <h2>{{ t('bpk.notes.title') }}</h2>
              <p v-for="n in annotations" :key="n.id">{{ anchorLabel(n.anchor) }} · {{ n.author }}: {{ n.text }}</p>
            </section>
          </template>
          <template v-else>
          <h2>{{ t('bpk.currentLoading') }}</h2>
          <table><thead><tr><th>{{ t('bpk.col.station') }}</th><th>{{ t('bpk.col.quantity') }}</th></tr></thead><tbody>
            <tr v-for="(row, index) in page.loading" :key="index"><td>{{ row.name }}</td><td :class="{ 'briefing-warning': row.warnings.length }">{{ row.quantity }}<p v-for="(note, n) in row.warnings" :key="n">{{ note.severity }}: {{ warningText(note.message) }}</p></td></tr>
          </tbody></table>
          <h2>{{ t('bpk.mbResults') }}</h2>
          <table><thead><tr><th>{{ t('bpk.col.endpoint') }}</th><th>{{ t('bpk.col.mass') }}</th><th>{{ t('bpk.col.cg') }}</th><th>{{ t('bpk.col.limit') }}</th></tr></thead><tbody>
            <tr v-for="row in page.points" :key="row.label"><td>{{ pointLabel(row.label) }}</td><td :class="{ 'briefing-warning': row.massWarnings.length, 'briefing-critical': row.massWarnings.some(n => n.severity === 'CRITICAL') }">{{ row.mass }}<p v-for="(note, n) in row.massWarnings" :key="n">{{ note.severity }}: {{ warningText(note.message) }}</p></td><td :class="{ 'briefing-warning': row.cgWarnings.length, 'briefing-critical': row.cgWarnings.some(n => n.severity === 'CRITICAL') }">{{ row.cg }}<p v-for="(note, n) in row.cgWarnings" :key="n">{{ note.severity }}: {{ warningText(note.message) }}</p></td><td>{{ row.limit }}</td></tr>
          </tbody></table>
          <section v-if="page.cgTrajectoryWarnings.length" :aria-label="t('bpk.cgWarnAria')">
            <h3>{{ t('bpk.cgWarnTitle') }}</h3>
            <p v-for="(note, index) in page.cgTrajectoryWarnings" :key="index" class="briefing-warning" :class="{ 'briefing-critical': note.severity === 'CRITICAL' }">{{ note.severity }}: {{ warningText(note.message) }}</p>
          </section>
          <figure class="briefing-chart">
            <h2>{{ t('bpk.chart.title') }}</h2>
            <CGEnvelopeChart :result="page.chart.result" :trip-arrival="page.chart.tripArrival" :envelope="page.chart.envelope" :graph-type="page.graphType" :severity="page.chart.severity" print />
            <figcaption>{{ t('bpk.chart.caption', { axis: page.graphType === 'arm' ? t('bpk.chart.axisArm') : t('bpk.chart.axisMoment'), marker: page.resultMarker }) }}</figcaption>
          </figure>
          <section v-if="page.notifications.length" :aria-label="t('bpk.mbNotifAria')">
            <h2>{{ t('bpk.mbNotifTitle') }}</h2>
            <ul><li v-for="(note, index) in page.notifications" :key="index"><strong>{{ note.severity }} · {{ note.context ?? 'MassBalance' }}</strong>: {{ warningText(note.message) }}</li></ul>
          </section>
          <section v-if="annotations?.length" :aria-label="t('bpk.notes.aria')">
            <h2>{{ t('bpk.notes.titleLong') }}</h2>
            <ul><li v-for="n in annotations" :key="n.id">{{ t('bpk.notes.item', { anchor: anchorLabel(n.anchor), author: n.author, text: n.text }) }}</li></ul>
            <p>{{ t('bpk.notes.noEffect') }}</p>
          </section>
          <section v-if="page.energy" :aria-label="t('bpk.energy.aria')">
            <h2>{{ t('bpk.energy.title') }}</h2>
            <p>{{ t('bpk.energy.intro') }}</p>
            <p v-if="page.energy.enduranceReason">{{ t('bpk.energy.enduranceUnavailable', { reason: page.energy.enduranceReason }) }}</p>
            <p v-if="page.energy.reason">{{ t('bpk.energy.unavailable', { reason: page.energy.reason }) }}</p>
            <p v-if="page.energy.reserveReason">{{ t('bpk.energy.reserveUnavailable', { reason: page.energy.reserveReason }) }}</p>
            <table v-if="page.energy.rows.length"><tbody><tr v-for="row in page.energy.rows" :key="row.label"><td>{{ row.label }}</td><td :class="{ 'briefing-warning': page.energy.warning && ['Estimated remaining energy', 'Difference to reserve floor'].includes(row.label) }">{{ row.value }}<p v-if="page.energy.warning && ['Estimated remaining energy', 'Difference to reserve floor'].includes(row.label)">{{ warningText(page.energy.warning) }}</p></td></tr></tbody></table>
            <p v-if="page.energy.reserveWarning">{{ warningText(page.energy.reserveWarning) }}</p>
            <p v-if="page.energy.warning">{{ warningText(page.energy.warning) }}</p>
          </section>
          <section v-if="page.fuel" :aria-label="t('bpk.fuel.planAria')">
            <h2>{{ t('bpk.fuel.planTitle') }}</h2>
            <p v-if="page.fuel.method">{{ t('bpk.fuel.method', { method: page.fuel.method === 'duration' ? t('bpk.fuel.methodDuration') : t('bpk.fuel.methodDirect') }) }}</p>
            <p v-if="page.fuelReason">{{ t('bpk.fuel.planUnavailable', { reason: page.fuelReason ?? '' }) }}</p>
            <table v-if="page.fuel.rows.length"><thead><tr><th>{{ t('bpk.col.parameter') }}</th><th>{{ t('bpk.col.value') }}</th></tr></thead><tbody>
              <tr v-for="row in page.fuel.rows" :key="row.label"><td>{{ row.label }}</td><td :class="{ 'briefing-warning': row.warnings?.length }">{{ row.value }}<p v-for="warning in row.warnings" :key="warning">{{ warningText(warning) }}</p></td></tr>
            </tbody></table>
            <p>{{ t('bpk.fuel.pathAssessment', { path: page.fuel.pathAssessment.replace(/\.$/, '') }) }}</p>
            <p v-if="page.fuel.sequence">{{ t('bpk.fuel.sequence', { sequence: page.fuel.sequence }) }}</p>
            <p v-if="page.fuel.cgReason">{{ t('bpk.fuel.cgUnavailable', { reason: page.fuel.cgReason }) }}</p>
            <ul v-if="page.fuel.warnings.length"><li v-for="warning in page.fuel.warnings" :key="warning">{{ warningText(warning) }}</li></ul>
            <p v-if="page.fuel.method === 'duration'">{{ t('bpk.fuel.durationNote') }}</p>
            <p v-else-if="page.fuel.method === 'direct'">{{ t('bpk.fuel.directNote') }}</p>
          </section>
          <p v-if="!page.fuel && !page.energy">{{ t('bpk.fuel.planUnavailable', { reason: page.fuelReason ?? '' }) }}</p>
          <section :aria-label="t('bpk.weather.aria')">
            <h2>{{ t('bpk.weather.title') }}</h2>
            <p>{{ t('bpk.weather.intro') }}</p>
            <table><tbody><tr v-for="row in page.weather.filter(row => !row.value.startsWith('Unavailable'))" :key="row.label"><th>{{ row.label }}</th><td>{{ row.value }}<p>{{ t('bpk.weather.sourceTime', { source: row.source }) }}</p></td></tr></tbody></table>
            <p v-if="page.weather.some(row => row.value.startsWith('Unavailable'))">{{ t('bpk.weather.unavailableList', { labels: page.weather.filter(row => row.value.startsWith('Unavailable')).map(row => row.label).join(', ') }) }}</p>
            <p v-if="!page.weather.length">{{ t('bpk.weather.none') }}</p>
            <h3>{{ t('bpk.weather.reports') }}</h3>
            <p v-if="!page.reports.length">{{ t('bpk.weather.noReports') }}</p>
            <template v-else>
              <template v-for="report in page.reports" :key="report.type">
                <p><strong>{{ report.heading }}</strong></p>
                <p>{{ report.raw }}</p>
              </template>
              <p v-for="type in (['METAR', 'TAF'] as const).filter(type => !page?.reports.some(report => report.type === type))" :key="type">{{ t('bpk.weather.noType', { type }) }}</p>
              <p>{{ t('bpk.weather.via') }}</p>
            </template>
          </section>
          <section v-if="page.windLimitsNotChecked" :aria-label="t('bpk.wnc.aria')">
            <h2>{{ t('bpk.wnc.title') }}</h2>
            <p class="briefing-warning">{{ t('bpk.wnc.line', { reason: page.windLimitsNotChecked, note: WIND_LIMITS_NOT_CHECKED_NOTE }) }}</p>
          </section>
          <section v-if="page.wind" :aria-label="t('bpk.wind.aria')">
            <h2>{{ t('bpk.wind.title') }}</h2>
            <p>{{ t('bpk.wind.advisory') }}</p>
            <p v-if="page.wind.result.reference.status === 'same'">{{ t('bpk.wind.same', { reference: page.wind.result.reference.reference }) }}</p>
            <p v-else-if="page.wind.result.reference.status === 'converted'">{{ t('bpk.wind.converted', { from: page.wind.result.reference.from, to: page.wind.result.reference.to, variation: page.wind.result.reference.variation, direction: page.wind.result.reference.direction }) }}</p>
            <p v-else class="briefing-warning">{{ t('bpk.wind.unreconciled') }}</p>
            <p>{{ t('bpk.wind.refs', { wind: windRef(page.wind.input.windReference), runway: runwayRef(page.wind.input.runwayReference) }) }}</p>
            <p>{{ t('bpk.wind.values', { heading: page.wind.input.runwayHeading, headingMark: page.wind.markers.heading, direction: page.wind.input.windDirection || t('bpk.wind.calmWord'), directionMark: page.wind.markers.direction, speed: page.wind.input.windSpeed, unit: page.wind.result.unit, speedMark: page.wind.markers.speed }) }}</p>
            <p v-for="(note, index) in page.wind.notifications.filter(n => n.provenance === 'manual wind' && n.component === 'MaxTotalWind')" :key="index" class="briefing-warning" :class="{ 'briefing-critical': note.severity === 'CRITICAL' }">{{ note.severity }}: {{ warningText(note.message) }}</p>
            <p v-if="page.wind.input.gustSpeed">{{ t(page.wind.gustSource === 'retrieved' ? 'bpk.wind.gustRetrieved' : 'bpk.wind.gustPilot', { value: page.wind.input.gustSpeed, unit: page.wind.result.unit, mark: page.wind.markers.gust }) }}</p>
            <p v-for="(note, index) in page.wind.notifications.filter(n => n.provenance.endsWith(' gust'))" :key="index" class="briefing-warning" :class="{ 'briefing-critical': note.severity === 'CRITICAL' }">{{ note.severity }}: {{ warningText(note.message) }}</p>
            <p v-if="Number(page.wind.input.windSpeed.replace(',', '.')) === 0">{{ t('bpk.wind.calm') }}</p>
            <p>{{ t(page.wind.result.headwind >= 0 ? 'bpk.wind.headwind' : 'bpk.wind.tailwind', { value: tenths(page.wind.result.headwind), unit: page.wind.result.unit, also: page.wind.also.headwind }) }}</p>
            <p v-for="(note, index) in page.wind.notifications.filter(n => n.provenance === 'manual wind' && n.component === 'MaxTailwind')" :key="index" class="briefing-warning" :class="{ 'briefing-critical': note.severity === 'CRITICAL' }">{{ note.severity }}: {{ warningText(note.message) }}</p>
            <p>{{ t('bpk.wind.crosswind', { value: tenths(page.wind.result.crosswind), unit: page.wind.result.unit, also: page.wind.also.crosswind, side: page.wind.result.crosswind ? ' ' + t(page.wind.result.crosswind > 0 ? 'bpk.wind.fromRight' : 'bpk.wind.fromLeft') : '' }) }}</p>
            <p v-for="(note, index) in page.wind.notifications.filter(n => n.provenance === 'manual wind' && n.component === 'MaxCrosswind')" :key="index" class="briefing-warning" :class="{ 'briefing-critical': note.severity === 'CRITICAL' }">{{ note.severity }}: {{ warningText(note.message) }}</p>
            <p>{{ t('bpk.wind.rounding') }}</p>
          </section>
          <section :aria-label="t('bpk.perf.aria')">
            <h2>{{ t('bpk.perf.title') }}</h2>
            <template v-if="page.performance">
              <p v-if="page.performance.reason">{{ page.performance.reason }}</p>
              <section v-if="page.performance.notifications.length" :aria-label="t('bpk.perf.notifAria')">
                <h3>{{ t('bpk.perf.notifTitle') }}</h3>
                <p v-for="note in page.performance.notifications" :key="note.id" class="briefing-warning"><strong>{{ note.severity }}</strong>: {{ warningText(note.message) }}</p>
              </section>
              <section v-if="page.performance.extrapolation" :aria-label="t('bpk.perf.extraAria')">
                <h3>{{ t('bpk.perf.extraTitle') }}</h3>
                <p class="briefing-warning"><strong>{{ warningText(page.performance.extrapolation.warning) }}</strong></p>
                <p>{{ page.performance.extrapolation.acknowledged ? t('bpk.perf.acknowledged') : t('bpk.perf.notAcknowledged') }}</p>
                <ul><li v-for="detail in page.performance.extrapolation.details" :key="detail">{{ detail }}</li></ul>
              </section>
              <table><tbody><tr v-for="row in page.performance.inputs" :key="row.label"><th>{{ row.label }}</th><td :class="{ 'briefing-warning': row.warnings?.length || page.performance.corrected.some(item => item.status === 'applied' && row.label === `${item.title} safety factor` && item.safetyFactorWarning) }">{{ row.value }}<p v-for="warning in row.warnings" :key="warning">{{ warningText(warning) }}</p><p v-for="item in page.performance.corrected.filter(item => item.status === 'applied' && row.label === `${item.title} safety factor` && item.safetyFactorWarning)" :key="item.operation">{{ item.status === 'applied' && item.safetyFactorWarning ? warningText(item.safetyFactorWarning) : '' }}</p></td></tr></tbody></table>
              <p v-if="page.performance.conditions" :class="{ 'briefing-warning': page.performance.inputs.some(row => row.warnings?.length) }">{{ t('bpk.perf.basis', { pa: page.performance.conditions.pressureAltitude, temp: page.performance.conditions.temperature, da: page.performance.conditions.densityAltitude }) }}<span v-for="warning in page.performance.inputs.flatMap(row => row.warnings ?? [])" :key="warning"> · {{ warningText(warning) }}</span></p>
              <p v-if="page.performance.conditions?.landing">{{ t('bpk.perf.landingBasis', { place: page.performance.conditions.landing.place, pa: page.performance.conditions.landing.pressureAltitude, temp: page.performance.conditions.landing.temperature, da: page.performance.conditions.landing.densityAltitude }) }}</p>
              <section v-for="group in rawGroups(page.performance)" :key="group.id">
                <h3>{{ group.title }}</h3>
                <p v-if="group.mass" :class="{ 'briefing-warning': page.notifications.some(n => n.context === 'FuelEndurance.Density' && n.severity !== 'INFO') }">{{ group.mass }}{{ page.resultMarker }}<span v-for="note in page.notifications.filter(n => n.context === 'FuelEndurance.Density' && n.severity !== 'INFO')" :key="note.message"> · {{ warningText(note.message) }}</span></p>
                <p v-if="group.reason">{{ group.reason }}</p>
                <p v-else-if="group.status !== 'success'">{{ t('bpk.perf.noDistances', { title: group.title.toLowerCase() }) }}</p>
                <table v-if="group.rows.length"><tbody><tr v-for="row in group.rows" :key="row.label"><th>{{ row.label }}</th><td :class="{ 'briefing-warning': row.warnings?.length || row.note?.includes('EXTRAPOLATED') }">{{ row.value }}{{ page.resultMarker }}<p v-for="warning in row.warnings" :key="warning">{{ warningText(warning) }}</p><p v-if="row.note">{{ row.note }}</p><p v-if="row.note?.includes('EXTRAPOLATED') && page.performance.extrapolation">{{ warningText(page.performance.extrapolation.warning) }}</p></td></tr></tbody></table>
              </section>
              <section v-for="item in page.performance.corrected" :key="item.operation">
                <h3>{{ t(item.status === 'applied' && item.partial ? 'bpk.perf.correctedPartial' : 'bpk.perf.corrected', { title: item.title }) }}</h3>
                <p v-if="item.status === 'unavailable'">{{ t('bpk.perf.notCorrected', { reason: item.reason }) }}</p>
                <template v-else>
                  <p>{{ t('bpk.source', { source: item.source }) }}</p>
                  <table><tbody><tr v-for="row in item.rows" :key="row.label"><th>{{ row.label }}</th><td :class="{ 'briefing-warning': item.safetyFactorWarning || page.performance.groups.find(group => group.id === item.operation)?.rows.find(base => base.label === row.label)?.warnings?.length || page.performance.groups.find(group => group.id === item.operation)?.rows.find(base => base.label === row.label)?.note }">{{ t('bpk.perf.correctedRow', { factored: row.factored, raw: row.raw, corrected: row.corrected, mark: page.resultMarker }) }}<p v-for="warning in page.performance.groups.find(group => group.id === item.operation)?.rows.find(base => base.label === row.label)?.warnings" :key="warning">{{ warningText(warning) }}</p><p v-if="page.performance.groups.find(group => group.id === item.operation)?.rows.find(base => base.label === row.label)?.note">{{ page.performance.groups.find(group => group.id === item.operation)?.rows.find(base => base.label === row.label)?.note }}</p><p v-if="page.performance.groups.find(group => group.id === item.operation)?.rows.find(base => base.label === row.label)?.note?.includes('EXTRAPOLATED') && page.performance.extrapolation">{{ warningText(page.performance.extrapolation.warning) }}</p><p v-if="item.safetyFactorWarning">{{ warningText(item.safetyFactorWarning) }}</p></td></tr></tbody></table>
                  <p>{{ t('bpk.perf.safetyFactor', { factor: item.safetyFactor }) }}</p>
                  <p v-if="item.safetyFactorWarning" class="briefing-warning">{{ warningText(item.safetyFactorWarning) }}</p>
                  <p :class="{ 'briefing-warning': item.comparison.status === 'insufficient' }">{{ item.comparison.summary }} {{ comparisonLine(item.comparison) }}</p>
                  <template v-for="group in page.performance.groups.filter(group => group.id === item.operation)" :key="group.id">
                    <p v-for="warning in [...new Set(group.rows.flatMap(row => row.warnings ?? []))]" :key="warning" class="briefing-warning">{{ warningText(warning) }}</p>
                    <p v-if="group.rows.some(row => row.note?.includes('EXTRAPOLATED')) && page.performance.extrapolation" class="briefing-warning">{{ warningText(page.performance.extrapolation.warning) }}</p>
                  </template>
                  <p v-for="note in item.notes" :key="note">{{ note }}</p>
                </template>
              </section>
              <h3>{{ t('bpk.perf.opUnavailable') }}</h3>
              <p>{{ page.performance.operational.reason }}</p>
              <p v-for="line in page.performance.operationalLines" :key="line">{{ line }}</p>
              <p v-for="scope in page.performance.scope" :key="scope">{{ scope }}</p>
            </template>
            <p v-else>{{ t('bpk.perf.unavailable') }}</p>
          </section>
          <section :aria-label="t('bpk.runway.aria')">
            <h2>{{ t('bpk.runway.title') }}</h2>
            <template v-if="page.performance?.runway.status === 'declared'">
              <p>{{ page.performance.runway.label }}</p>
              <table><tbody><tr v-for="row in page.performance.runway.rows" :key="row.label"><th>{{ row.label }}</th><td>{{ row.value }}</td></tr></tbody></table>
              <p>{{ page.performance.runway.note }}</p>
            </template>
            <p v-else>{{ page.performance?.runway.reason ?? t('bpk.runway.none') }}</p>
          </section>
          </template>
          <section :aria-label="t('bpk.disclaimer.aria')" data-pdf-small>
            <h2>{{ t('bpk.disclaimer.title') }}</h2>
            <template v-for="(block, index) in disclaimerContent" :key="index">
              <h3 v-if="block.kind === 'heading'">{{ block.text }}</h3>
              <p v-else>{{ block.text }}</p>
            </template>
          </section>
        </template>
        <p v-else role="status">{{ t('bpk.invalidated') }}</p>
      </section>
      <p class="mb-print-guard">{{ t('bpk.guard') }}</p>
      <p v-if="!opened" class="mb-print-blocked">{{ t('bpk.blocked') }}</p>
    </div>
  </Teleport>
</template>

<style>
 .briefing-action button { margin: 0; }
 .briefing-action { position: fixed; bottom: 1rem; right: 1.5rem; z-index: 210; max-width: min(30rem, calc(100vw - 2rem)); padding: .5rem 1rem; border: 1px solid var(--color-divider, #888); border-radius: .5rem; background: var(--color-surface, white); box-shadow: 0 2px 12px #0003; }
.briefing-chart { margin: 1rem 0; break-inside: avoid; }
.decision-view-print table th { width: 22%; }
.decision-view-print h3 { margin: .75rem 0 .25rem; }
.briefing-chart figcaption { font-size: .85em; }
@media (max-width: 767.98px) {
  .briefing-action { bottom: calc(var(--nav-bottom-height, 56px) + env(safe-area-inset-bottom, 0px)); right: 0; left: 0; max-width: none; border-radius: 0; padding: .5rem 1rem; }
}
.mb-print-controls button, .mb-print-controls input { padding: .75rem; margin: .5rem 0; font: inherit; min-height: 44px; box-sizing: border-box; }
.mb-print-root { display: none; }
.mb-print-root--open { display: block; position: fixed; inset: 0; z-index: 10000; overflow: auto; background: var(--color-surface-alt); color: var(--color-text-primary); padding: 1rem; }
.mb-print-sheet { max-width: 52rem; margin: auto; padding: 1.5rem; background: var(--color-surface); overflow-wrap: anywhere; }
.mb-print-sheet h1 { font-size: 1.5rem; }
.mb-print-sheet h2 { font-size: 1.125rem; margin-top: 1.5rem; }
.mb-print-sheet table { width: 100%; border-collapse: collapse; table-layout: fixed; }
.mb-print-sheet th, .mb-print-sheet td { text-align: left; border-bottom: 1px solid var(--color-border); padding: .4rem; vertical-align: top; }
.briefing-gate { margin: 1rem 0; padding: .75rem; border: 2px solid var(--color-critical); background: var(--color-critical-bg); }
.briefing-gate button { padding: .75rem; margin: .5rem .5rem 0 0; font: inherit; min-height: 44px; }
@media print { .briefing-gate { display: none; } }
.briefing-warning { color: var(--color-warning); border-left: 4px solid var(--color-warning); background: var(--color-warning-bg); }
.briefing-critical { color: var(--color-critical); border-left-color: var(--color-critical); background: var(--color-critical-bg); }
.briefing-warning p { font-size: .85em; font-weight: 600; margin: .4rem 0; }
.mb-print-sheet, .briefing-chart svg { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
.mb-print-sheet dd { margin: 0 0 .5rem; }
.mb-print-controls { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .5rem; }
.mb-print-blocked, .mb-print-guard { display: none; }
@media (max-width: 480px) { .mb-print-root--open { padding: .25rem; } .mb-print-sheet { padding: .75rem; } }
@media print {
  @page { size: A4; margin: 15mm; }
  body.mb-print-active > :not(.mb-print-root) { display: none !important; }
  body > .mb-print-root { display: block; position: static; overflow: visible; padding: 0; background: white; color: black; }
  .mb-print-sheet { max-width: none; padding: 0; margin: 0; background: var(--neutral-0); color: var(--neutral-900); --color-warning: var(--amber-800); --color-warning-bg: var(--amber-50); --color-critical: var(--red-700); --color-critical-bg: var(--red-50); font: 10pt/1.4 sans-serif; }
  .mb-print-controls, .briefing-action { display: none; }
  .briefing-chart .cg-chart { max-height: 100mm; width: 100%; }
  .mb-print-blocked { display: block; }
  .mb-print-root[data-print-invalid] .mb-print-sheet, .mb-print-root[data-print-invalid] .mb-print-blocked { display: none; }
  .mb-print-root[data-print-invalid] .mb-print-guard { display: block; }
  .mb-print-sheet h1, .mb-print-sheet h2, .mb-print-sheet thead { break-after: avoid; }
  .mb-print-sheet thead { display: table-header-group; }
  .mb-print-sheet tr { break-inside: avoid; }
  .mb-print-sheet p, .mb-print-sheet li { orphans: 3; widows: 3; }
  .mb-print-sheet [data-pdf-small] { font-size: 8pt; line-height: 1.25; }
}
</style>
