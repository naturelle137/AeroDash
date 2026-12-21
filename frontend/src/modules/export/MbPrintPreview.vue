<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import CGEnvelopeChart from '@/modules/mass-balance/components/CGEnvelopeChart.vue'
import { renderBriefingPdf } from './briefing-pdf'
import { disclaimerBlocks } from './disclaimer-text'
import { anchorLabel, type Annotation } from '@/modules/annotations/annotations'
import { assembleMbPrint, canPrintMb, unverifiedGate, type MbPrintSnapshot, type MbPrintSource } from './mb-print'
import { isObstacleRowLabel } from '@/modules/performance/services/obstacle-constraint'

const disclaimerContent = disclaimerBlocks()
import { WIND_LIMITS_NOT_CHECKED_NOTE } from '@/core/logic/wind-limits'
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
    const bytes = await renderBriefingPdf(sheet, 'Flight Preparation Briefing Pack')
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
    <button type="button" class="cta-btn" :disabled="!eligible" @click="open">Briefing Pack</button>
    <InfoPopover v-if="!eligible" term="briefingDisabled" />
  </div>
  <Teleport to="body">
    <div ref="printRoot" class="mb-print-root" :class="{ 'mb-print-root--open': opened }">
      <section v-if="opened" role="dialog" aria-modal="true" aria-label="Briefing Pack preview" class="mb-print-sheet">
        <nav class="mb-print-controls" aria-label="Print controls">
          <button ref="closeButton" type="button" @click="close">Back to preparation</button>
          <button type="button" :disabled="!currentSnapshot || !eligible" @click="print">Print Briefing Pack</button>
          <button type="button" :disabled="!currentSnapshot || !eligible || exporting" @click="downloadPdf">Download PDF</button>
          <InfoPopover term="briefingOutput" />
          <button type="button" :disabled="!currentSnapshot || exporting" :aria-pressed="handover" @click="handover = !handover">{{ handover ? 'Remove handover label' : 'Prepare unapproved handover copy' }}</button>
          <InfoPopover term="briefingHandover" />
        </nav>
        <fieldset v-if="handover" class="mb-print-controls">
          <legend>Handover names (optional, printed as unverified, not stored)</legend>
          <label>Student name <input v-model.trim="studentName" type="text" maxlength="80" autocomplete="off"></label>
          <label>Instructor name <input v-model.trim="instructorName" type="text" maxlength="80" autocomplete="off"></label>
          <label>Handover note (optional, unverified, not stored) <textarea v-model.trim="handoverNote" maxlength="500"></textarea></label>
        </fieldset>
        <section v-if="gating && gate && !acknowledged" role="alertdialog" aria-modal="true" aria-labelledby="crit-ui-001-title" class="briefing-gate">
          <h2 id="crit-ui-001-title">{{ gate.notification.id }} · {{ gate.notification.message }}</h2>
          <p>The Briefing Pack contains unverified data ({{ gate.status }}). {{ pendingAction === 'pdf' ? 'The PDF download' : 'Printing' }} proceeds only after acknowledgment; every unverified value is then marked [UNVERIFIED] inline. <InfoPopover term="briefingUnverified" /></p>
          <ul aria-label="Unverified fields"><li v-for="field in gate.parameters" :key="field"><code>{{ field }}</code></li></ul>
          <button type="button" :aria-expanded="reviewing" aria-controls="unverified-review" @click="reviewing = !reviewing">{{ reviewing ? 'Hide unverified data' : 'Review unverified data' }}</button>
          <section v-if="reviewing" id="unverified-review" aria-label="Unverified data review">
            <p>Reviewing does not acknowledge. {{ gate.items.length }} unverified value{{ gate.items.length === 1 ? '' : 's' }} in this preview:</p>
            <table><thead><tr><th>Parameter</th><th>Value</th><th>Unit</th><th>Source</th></tr></thead><tbody>
              <tr v-for="(item, index) in gate.items" :key="index"><td>{{ item.section }} · {{ item.label }}</td><td>{{ item.value }}</td><td>{{ item.unit }}</td><td>{{ item.source }}</td></tr>
            </tbody></table>
          </section>
          <template v-if="canMarkVerified && markVerified && currentSnapshot?.runwayUnverified">
            <p>The preview closes and must be reopened; nothing is acknowledged.</p>
            <button type="button" @click="markAllVerified">Mark all as Verified</button>
            <p v-if="markError" role="alert">{{ markError }}</p>
          </template>
          <button type="button" @click="acknowledge">{{ pendingAction === 'pdf' ? 'Acknowledge unverified data and download PDF' : 'Acknowledge unverified data and print' }}</button>
          <button type="button" @click="gating = false">Cancel</button>
        </section>
        <section v-else-if="gating && currentSnapshot?.lowSafetyMargin && !lowFactorAcknowledged" role="alertdialog" aria-modal="true" aria-labelledby="crit-ui-002-title" class="briefing-gate">
          <h2 id="crit-ui-002-title">CRITICAL CRIT-UI-002 · Low safety factor</h2>
          <p v-for="item in currentSnapshot.performance?.corrected.filter(item => item.status === 'applied' && item.safetyFactorWarning)" :key="item.operation">{{ item.title }}: {{ item.status === 'applied' ? item.safetyFactorWarning : '' }}</p>
          <button type="button" @click="acknowledgeLowFactor">Continue with low safety factor</button>
          <button type="button" @click="close">Return to preparation to revise</button>
        </section>
        <template v-if="currentSnapshot">
          <h1>Flight Preparation Briefing Pack</h1>
          <p v-if="review"><strong>Training review: {{ review.label }}</strong></p>
          <p v-if="handover && !review?.approved"><strong>Student handover copy — UNAPPROVED. {{ review ? 'No valid instructor counter-signature is recorded for this plan.' : 'Instructor review and authenticated counter-signature are not recorded by AeroDash.' }}</strong></p>
          <template v-if="handover">
            <p>Prepared by (self-declared, unverified): {{ studentName || '________________' }}</p>
            <p>Instructor review outside AeroDash (self-declared, unverified): {{ instructorName || '________________' }} · Date: ________ · Signature: ________________</p>
            <p v-if="handoverNote">Handover note (self-declared, unverified): {{ handoverNote }}</p>
          </template>
          <p>{{ currentSnapshot.identity }}{{ currentSnapshot.marker }} · {{ currentSnapshot.category }}</p>
          <p>Generated: {{ currentSnapshot.generated }}</p>
          <p v-if="gate"><strong>Calculation based on unverified external data. Pilot in Command assumes full responsibility.</strong></p>
          <p v-if="currentSnapshot.lowSafetyMargin"><strong>Calculation based on low safety margin. Pilot in Command assumes full responsibility.</strong></p>
          <section v-if="currentSnapshot.advisory" aria-label="Advisory preparation status">
            <h2>Advisory preparation status</h2>
            <p v-if="currentSnapshot.advisory.status" class="briefing-warning" :class="{ 'briefing-critical': currentSnapshot.advisory.status.severity === 'CRITICAL' }"><strong>Overall status: {{ currentSnapshot.advisory.status.verdict }}</strong> — highest active severity {{ currentSnapshot.advisory.status.severity }}.</p>
            <p v-if="currentSnapshot.advisory.unavailable.length">Unavailable assessments: {{ currentSnapshot.advisory.unavailable.join(', ') }}.</p>
            <p>Advisory only. This summary is not flight approval or a flight-suitability verdict.</p>
          </section>
          <h2>Current loading</h2>
          <table><thead><tr><th>Station</th><th>Quantity</th></tr></thead><tbody>
            <tr v-for="(row, index) in currentSnapshot.loading" :key="index"><td>{{ row.name }}</td><td :class="{ 'briefing-warning': row.warnings.length }">{{ row.quantity }}<p v-for="(note, n) in row.warnings" :key="n">{{ note.severity }}: {{ warningText(note.message) }}</p></td></tr>
          </tbody></table>
          <h2>M&amp;B results</h2>
          <table><thead><tr><th>Endpoint</th><th>Mass</th><th>CG arm</th><th>Applicable limit</th></tr></thead><tbody>
            <tr v-for="row in currentSnapshot.points" :key="row.label"><td>{{ row.label }}</td><td :class="{ 'briefing-warning': row.massWarnings.length, 'briefing-critical': row.massWarnings.some(n => n.severity === 'CRITICAL') }">{{ row.mass }}<p v-for="(note, n) in row.massWarnings" :key="n">{{ note.severity }}: {{ warningText(note.message) }}</p></td><td :class="{ 'briefing-warning': row.cgWarnings.length, 'briefing-critical': row.cgWarnings.some(n => n.severity === 'CRITICAL') }">{{ row.cg }}<p v-for="(note, n) in row.cgWarnings" :key="n">{{ note.severity }}: {{ warningText(note.message) }}</p></td><td>{{ row.limit }}</td></tr>
          </tbody></table>
          <section v-if="currentSnapshot.cgTrajectoryWarnings.length" aria-label="CG trajectory warnings">
            <h3>CG trajectory warnings</h3>
            <p v-for="(note, index) in currentSnapshot.cgTrajectoryWarnings" :key="index" class="briefing-warning" :class="{ 'briefing-critical': note.severity === 'CRITICAL' }">{{ note.severity }}: {{ warningText(note.message) }}</p>
          </section>
          <figure class="briefing-chart">
            <h2>Loading envelope chart</h2>
            <CGEnvelopeChart :result="currentSnapshot.chart.result" :trip-arrival="currentSnapshot.chart.tripArrival" :envelope="currentSnapshot.chart.envelope" :graph-type="currentSnapshot.graphType" :severity="currentSnapshot.chart.severity" print />
            <figcaption>TOM: takeoff · ZFM: zero fuel · LM: all usable fuel burned endpoint. Mass in kg; {{ currentSnapshot.graphType === 'arm' ? 'CG arm in m' : 'moment in kg·m' }}{{ currentSnapshot.resultMarker }}. The line joins calculated burn points.</figcaption>
          </figure>
          <section v-if="currentSnapshot.notifications.length" aria-label="Current M&B notifications">
            <h2>Current M&amp;B notifications</h2>
            <ul><li v-for="(note, index) in currentSnapshot.notifications" :key="index"><strong>{{ note.severity }} · {{ note.context ?? 'MassBalance' }}</strong>: {{ warningText(note.message) }}</li></ul>
          </section>
          <section v-if="annotations?.length" aria-label="Instructor notes">
            <h2>Instructor notes (advisory; not system notifications)</h2>
            <ul><li v-for="n in annotations" :key="n.id"><strong>Instructor note on {{ anchorLabel(n.anchor) }}</strong> · {{ n.author }} (self-declared, unverified): {{ n.text }}</li></ul>
            <p>Instructor notes do not clear, replace or change any warning above.</p>
          </section>
          <section v-if="currentSnapshot.energy" aria-label="Estimated energy budget">
            <h2>Estimated energy budget</h2>
            <p>Manual estimate assumes constant pilot-entered consumption. Verify against the aircraft POH/AFM; this does not determine flight suitability. The pilot-added reserve is separate from the aircraft profile reserve floor; no regulatory reserve is assumed. Battery use does not change aircraft mass.</p>
            <p v-if="currentSnapshot.energy.enduranceReason">Endurance estimate unavailable: {{ currentSnapshot.energy.enduranceReason }}</p>
            <p v-if="currentSnapshot.energy.reason">Energy budget unavailable: {{ currentSnapshot.energy.reason }}</p>
            <p v-if="currentSnapshot.energy.reserveReason">Added reserve budget unavailable: {{ currentSnapshot.energy.reserveReason }}</p>
            <table v-if="currentSnapshot.energy.rows.length"><tbody><tr v-for="row in currentSnapshot.energy.rows" :key="row.label"><td>{{ row.label }}</td><td :class="{ 'briefing-warning': currentSnapshot.energy.warning && ['Estimated remaining energy', 'Difference to reserve floor'].includes(row.label) }">{{ row.value }}<p v-if="currentSnapshot.energy.warning && ['Estimated remaining energy', 'Difference to reserve floor'].includes(row.label)">{{ warningText(currentSnapshot.energy.warning) }}</p></td></tr></tbody></table>
            <p v-if="currentSnapshot.energy.reserveWarning">{{ warningText(currentSnapshot.energy.reserveWarning) }}</p>
            <p v-if="currentSnapshot.energy.warning">{{ warningText(currentSnapshot.energy.warning) }}</p>
          </section>
          <section v-if="currentSnapshot.fuel" aria-label="Current fuel plan and estimated trip arrival">
            <h2>Current fuel plan and estimated trip arrival</h2>
            <p v-if="currentSnapshot.fuel.method">Manual method: {{ currentSnapshot.fuel.method === 'duration' ? 'Duration and consumption' : 'Direct Trip Fuel' }}.</p>
            <p v-if="currentSnapshot.fuelReason">Fuel plan / trip arrival unavailable: {{ currentSnapshot.fuelReason }}</p>
            <table v-if="currentSnapshot.fuel.rows.length"><thead><tr><th>Parameter</th><th>Value</th></tr></thead><tbody>
              <tr v-for="row in currentSnapshot.fuel.rows" :key="row.label"><td>{{ row.label }}</td><td :class="{ 'briefing-warning': row.warnings?.length }">{{ row.value }}<p v-for="warning in row.warnings" :key="warning">{{ warningText(warning) }}</p></td></tr>
            </tbody></table>
            <p>Trip burn path: {{ currentSnapshot.fuel.pathAssessment.replace(/\.$/, '') }}. Based on the selected burn sequence and entered tank geometry; verify against the aircraft POH/AFM. This does not determine operational or landing suitability.</p>
            <p v-if="currentSnapshot.fuel.sequence">Selected arrival CG burn sequence: {{ currentSnapshot.fuel.sequence }}</p>
            <p v-if="currentSnapshot.fuel.cgReason">Estimated arrival CG unavailable: {{ currentSnapshot.fuel.cgReason }}</p>
            <ul v-if="currentSnapshot.fuel.warnings.length"><li v-for="warning in currentSnapshot.fuel.warnings" :key="warning">{{ warningText(warning) }}</li></ul>
            <p v-if="currentSnapshot.fuel.method === 'duration'">User-supplied consumption is assumed constant. Reserve is user chosen; no regulatory minimum is supplied.</p>
            <p v-else-if="currentSnapshot.fuel.method === 'direct'">Direct Trip Fuel is the explicit mass expected to burn during the trip. No duration, consumption, endurance or reserve budget is calculated.</p>
          </section>
          <p v-if="!currentSnapshot.fuel && !currentSnapshot.energy">Fuel plan / trip arrival unavailable: {{ currentSnapshot.fuelReason }}</p>
          <section aria-label="Current manual runway">
            <h2>Manual runway declarations</h2>
            <template v-if="currentSnapshot.performance?.runway.status === 'declared'">
              <p>{{ currentSnapshot.performance.runway.label }}</p>
              <table><tbody><tr v-for="row in currentSnapshot.performance.runway.rows" :key="row.label"><th>{{ row.label }}</th><td>{{ row.value }}</td></tr></tbody></table>
              <p>{{ currentSnapshot.performance.runway.note }}</p>
            </template>
            <p v-else>{{ currentSnapshot.performance?.runway.reason ?? 'No current manual runway declaration is available.' }}</p>
          </section>
          <section aria-label="Current weather">
            <h2>Current weather used in preparation</h2>
            <p>Unverified pilot inputs and retrieved values; obtain an official weather briefing.</p>
            <table><tbody><tr v-for="row in currentSnapshot.weather" :key="row.label"><th>{{ row.label }}</th><td>{{ row.value }}<p>Source and time: {{ row.source }}</p></td></tr></tbody></table>
            <p v-if="!currentSnapshot.weather.length">Weather information unavailable.</p>
            <h3>Retrieved reports</h3>
            <p v-if="!currentSnapshot.reports.length">No METAR/TAF retrieved</p>
            <template v-else>
              <template v-for="report in currentSnapshot.reports" :key="report.type">
                <p><strong>{{ report.heading }}</strong></p>
                <p>{{ report.raw }}</p>
              </template>
              <p v-for="type in (['METAR', 'TAF'] as const).filter(type => !currentSnapshot?.reports.some(report => report.type === type))" :key="type">No {{ type }} retrieved</p>
              <p>Reports via wxdecoder.com; obtain an official weather briefing.</p>
            </template>
          </section>
          <section aria-label="Current Performance">
            <h2>Current Performance</h2>
            <template v-if="currentSnapshot.performance">
              <p v-if="currentSnapshot.performance.reason">{{ currentSnapshot.performance.reason }}</p>
              <section v-if="currentSnapshot.performance.notifications.length" aria-label="Performance notifications">
                <h3>Performance notifications</h3>
                <p v-for="note in currentSnapshot.performance.notifications" :key="note.id" class="briefing-warning"><strong>{{ note.severity }}</strong>: {{ warningText(note.message) }}</p>
              </section>
              <section v-if="currentSnapshot.performance.extrapolation" aria-label="Extrapolated performance data">
                <h3>Extrapolated performance data</h3>
                <p class="briefing-warning"><strong>{{ warningText(currentSnapshot.performance.extrapolation.warning) }}</strong></p>
                <p>{{ currentSnapshot.performance.extrapolation.acknowledged ? 'Acknowledged by the pilot in command.' : 'Not acknowledged by the pilot in command: extrapolated results are withheld.' }}</p>
                <ul><li v-for="detail in currentSnapshot.performance.extrapolation.details" :key="detail">{{ detail }}</li></ul>
              </section>
              <table><tbody><tr v-for="row in currentSnapshot.performance.inputs" :key="row.label"><th>{{ row.label }}</th><td :class="{ 'briefing-warning': row.warnings?.length || currentSnapshot.performance.corrected.some(item => item.status === 'applied' && row.label === `${item.title} safety factor` && item.safetyFactorWarning) || (isObstacleRowLabel(row.label) && currentSnapshot.performance.notifications.some(n => n.context === 'Performance.Obstacles')) }">{{ row.value }}<p v-for="warning in row.warnings" :key="warning">{{ warningText(warning) }}</p><template v-if="isObstacleRowLabel(row.label)"><p v-for="note in currentSnapshot.performance.notifications.filter(n => n.context === 'Performance.Obstacles')" :key="note.id">{{ note.severity }}: {{ warningText(note.message) }}</p></template><p v-for="item in currentSnapshot.performance.corrected.filter(item => item.status === 'applied' && row.label === `${item.title} safety factor` && item.safetyFactorWarning)" :key="item.operation">{{ item.status === 'applied' && item.safetyFactorWarning ? warningText(item.safetyFactorWarning) : '' }}</p></td></tr></tbody></table>
              <p v-if="currentSnapshot.performance.conditions" :class="{ 'briefing-warning': currentSnapshot.performance.inputs.some(row => row.warnings?.length) }">Calculation basis: {{ currentSnapshot.performance.conditions.pressureAltitude }} · {{ currentSnapshot.performance.conditions.temperature }} · Density altitude {{ currentSnapshot.performance.conditions.densityAltitude }}<span v-for="warning in currentSnapshot.performance.inputs.flatMap(row => row.warnings ?? [])" :key="warning"> · {{ warningText(warning) }}</span></p>
              <p v-if="currentSnapshot.performance.conditions?.landing">Landing calculation basis, {{ currentSnapshot.performance.conditions.landing.place }}: {{ currentSnapshot.performance.conditions.landing.pressureAltitude }} · {{ currentSnapshot.performance.conditions.landing.temperature }} · Density altitude {{ currentSnapshot.performance.conditions.landing.densityAltitude }}</p>
              <section v-for="group in currentSnapshot.performance.groups" :key="group.id">
                <h3>{{ group.title }}</h3>
                <p v-if="group.mass" :class="{ 'briefing-warning': currentSnapshot.notifications.some(n => n.context === 'FuelEndurance.Density' && n.severity !== 'INFO') }">{{ group.mass }}{{ currentSnapshot.resultMarker }}<span v-for="note in currentSnapshot.notifications.filter(n => n.context === 'FuelEndurance.Density' && n.severity !== 'INFO')" :key="note.message"> · {{ warningText(note.message) }}</span></p>
                <p v-if="group.reason">{{ group.reason }}</p>
                <p v-else-if="group.status !== 'success'">No current {{ group.title.toLowerCase() }} distances computed.</p>
                <table v-if="group.rows.length"><tbody><tr v-for="row in group.rows" :key="row.label"><th>{{ row.label }}</th><td :class="{ 'briefing-warning': row.warnings?.length || row.note?.includes('EXTRAPOLATED') }">{{ row.value }}{{ currentSnapshot.resultMarker }}<p v-for="warning in row.warnings" :key="warning">{{ warningText(warning) }}</p><p v-if="row.note">{{ row.note }}</p><p v-if="row.note?.includes('EXTRAPOLATED') && currentSnapshot.performance.extrapolation">{{ warningText(currentSnapshot.performance.extrapolation.warning) }}</p></td></tr></tbody></table>
              </section>
              <section v-for="item in currentSnapshot.performance.corrected" :key="item.operation">
                <h3>{{ item.title }} {{ item.status === 'applied' && item.partial ? 'partially corrected' : 'corrected' }} distances</h3>
                <p v-if="item.status === 'unavailable'">Not corrected: {{ item.reason }}</p>
                <template v-else>
                  <p>Source: {{ item.source }}</p>
                  <table><tbody><tr v-for="row in item.rows" :key="row.label"><th>{{ row.label }}</th><td :class="{ 'briefing-warning': item.safetyFactorWarning || currentSnapshot.performance.groups.find(group => group.id === item.operation)?.rows.find(base => base.label === row.label)?.warnings?.length || currentSnapshot.performance.groups.find(group => group.id === item.operation)?.rows.find(base => base.label === row.label)?.note }">{{ row.factored }}{{ currentSnapshot.resultMarker }} (raw {{ row.raw }}{{ currentSnapshot.resultMarker }}, corrected {{ row.corrected }}{{ currentSnapshot.resultMarker }})<p v-for="warning in currentSnapshot.performance.groups.find(group => group.id === item.operation)?.rows.find(base => base.label === row.label)?.warnings" :key="warning">{{ warningText(warning) }}</p><p v-if="currentSnapshot.performance.groups.find(group => group.id === item.operation)?.rows.find(base => base.label === row.label)?.note">{{ currentSnapshot.performance.groups.find(group => group.id === item.operation)?.rows.find(base => base.label === row.label)?.note }}</p><p v-if="currentSnapshot.performance.groups.find(group => group.id === item.operation)?.rows.find(base => base.label === row.label)?.note?.includes('EXTRAPOLATED') && currentSnapshot.performance.extrapolation">{{ warningText(currentSnapshot.performance.extrapolation.warning) }}</p><p v-if="item.safetyFactorWarning">{{ warningText(item.safetyFactorWarning) }}</p></td></tr></tbody></table>
                  <p>Safety factor: {{ item.safetyFactor }}</p>
                  <p v-if="item.safetyFactorWarning" class="briefing-warning">{{ warningText(item.safetyFactorWarning) }}</p>
                  <p :class="{ 'briefing-warning': item.comparison.status === 'insufficient' }">{{ item.comparison.summary }} Required {{ item.comparison.required }}; {{ item.comparison.availableLabel }} {{ item.comparison.available }}; margin {{ item.comparison.margin }}.</p>
                  <template v-for="group in currentSnapshot.performance.groups.filter(group => group.id === item.operation)" :key="group.id">
                    <p v-for="warning in [...new Set(group.rows.flatMap(row => row.warnings ?? []))]" :key="warning" class="briefing-warning">{{ warningText(warning) }}</p>
                    <p v-if="group.rows.some(row => row.note?.includes('EXTRAPOLATED')) && currentSnapshot.performance.extrapolation" class="briefing-warning">{{ warningText(currentSnapshot.performance.extrapolation.warning) }}</p>
                  </template>
                  <p v-for="note in item.notes" :key="note">{{ note }}</p>
                </template>
              </section>
              <h3>Operational assessment unavailable</h3>
              <p>{{ currentSnapshot.performance.operational.reason }}</p>
              <ul v-if="currentSnapshot.performance.operational.rows.length"><li v-for="(row, index) in currentSnapshot.performance.operational.rows" :key="index">{{ row.label }}: {{ row.value }}<ul><li v-for="(reason, n) in row.reasons" :key="n">{{ reason }}</li></ul></li></ul>
              <p v-for="scope in currentSnapshot.performance.scope" :key="scope">{{ scope }}</p>
            </template>
            <p v-else>Current Performance inputs and results are unavailable.</p>
          </section>
          <section v-if="currentSnapshot.windLimitsNotChecked" aria-label="Wind limits not checked">
            <h2>Wind limits</h2>
            <p class="briefing-warning">Wind limits: not checked — {{ currentSnapshot.windLimitsNotChecked }}. {{ WIND_LIMITS_NOT_CHECKED_NOTE }}</p>
          </section>
          <section v-if="currentSnapshot.wind" aria-label="Manual wind components">
            <h2>Manual wind components</h2>
            <p>Advisory limit comparison. See Performance for the wind used in corrections.</p>
            <p v-if="currentSnapshot.wind.result.reference.status === 'same'">Heading and wind direction are both declared {{ currentSnapshot.wind.result.reference.reference }} by the pilot.</p>
            <p v-else-if="currentSnapshot.wind.result.reference.status === 'converted'">Wind direction converted from {{ currentSnapshot.wind.result.reference.from }} to {{ currentSnapshot.wind.result.reference.to }} with pilot-entered, unverified variation {{ currentSnapshot.wind.result.reference.variation }}° {{ currentSnapshot.wind.result.reference.direction }} [UNVERIFIED].</p>
            <p v-else class="briefing-warning">Calculated with unreconciled references: heading and wind direction are not both declared true or magnetic, or no variation was entered. The components may be wrong by the magnetic variation.</p>
            <p>Wind direction reference: {{ currentSnapshot.wind.input.windReference === 'true' ? 'true (retrieved or declared true)' : currentSnapshot.wind.input.windReference === 'magnetic' ? 'magnetic (pilot-declared)' : 'not stated' }}; runway heading reference: {{ currentSnapshot.wind.input.runwayReference ?? 'not-stated' }}.</p>
            <p>Runway heading: {{ currentSnapshot.wind.input.runwayHeading }}°{{ currentSnapshot.wind.markers.heading }}; wind from: {{ currentSnapshot.wind.input.windDirection || 'calm' }}{{ currentSnapshot.wind.markers.direction }}; speed: {{ currentSnapshot.wind.input.windSpeed }} {{ currentSnapshot.wind.result.unit }}{{ currentSnapshot.wind.markers.speed }}.</p>
            <p v-for="(note, index) in currentSnapshot.wind.notifications.filter(n => n.provenance === 'manual wind' && n.component === 'MaxTotalWind')" :key="index" class="briefing-warning" :class="{ 'briefing-critical': note.severity === 'CRITICAL' }">{{ note.severity }}: {{ warningText(note.message) }}</p>
            <p v-if="currentSnapshot.wind.input.gustSpeed">{{ currentSnapshot.wind.gustSource === 'retrieved' ? 'METAR gust (retrieved, unverified):' : 'Pilot-entered gust:' }} {{ currentSnapshot.wind.input.gustSpeed }} {{ currentSnapshot.wind.result.unit }}{{ currentSnapshot.wind.markers.gust }}.</p>
            <p v-for="(note, index) in currentSnapshot.wind.notifications.filter(n => n.provenance.endsWith(' gust'))" :key="index" class="briefing-warning" :class="{ 'briefing-critical': note.severity === 'CRITICAL' }">{{ note.severity }}: {{ warningText(note.message) }}</p>
            <p v-if="Number(currentSnapshot.wind.input.windSpeed.replace(',', '.')) === 0">Calm wind.</p>
            <p>{{ currentSnapshot.wind.result.headwind >= 0 ? 'Headwind' : 'Tailwind' }}: {{ Math.abs(currentSnapshot.wind.result.headwind).toFixed(1) }} {{ currentSnapshot.wind.result.unit }}{{ currentSnapshot.wind.also.headwind }}.</p>
            <p v-for="(note, index) in currentSnapshot.wind.notifications.filter(n => n.provenance === 'manual wind' && n.component === 'MaxTailwind')" :key="index" class="briefing-warning" :class="{ 'briefing-critical': note.severity === 'CRITICAL' }">{{ note.severity }}: {{ warningText(note.message) }}</p>
            <p>Crosswind: {{ Math.abs(currentSnapshot.wind.result.crosswind).toFixed(1) }} {{ currentSnapshot.wind.result.unit }}{{ currentSnapshot.wind.also.crosswind }}<template v-if="currentSnapshot.wind.result.crosswind"> from the {{ currentSnapshot.wind.result.crosswind > 0 ? 'right' : 'left' }}</template>.</p>
            <p v-for="(note, index) in currentSnapshot.wind.notifications.filter(n => n.provenance === 'manual wind' && n.component === 'MaxCrosswind')" :key="index" class="briefing-warning" :class="{ 'briefing-critical': note.severity === 'CRITICAL' }">{{ note.severity }}: {{ warningText(note.message) }}</p>
            <p>Headwind rounds down and tailwind and crosswind round up to 0.1. Check all limits yourself; missing or invalid gusts are not assessed and no suitability verdict is given. Pilot in command remains responsible.</p>
          </section>
          <section aria-label="Disclaimer">
            <h2>Disclaimer</h2>
            <template v-for="(block, index) in disclaimerContent" :key="index">
              <h3 v-if="block.kind === 'heading'">{{ block.text }}</h3>
              <p v-else>{{ block.text }}</p>
            </template>
          </section>
        </template>
        <p v-else role="status">Preview invalidated. Return to preparation, review the current inputs and open a new Briefing Pack preview.</p>
      </section>
      <p class="mb-print-guard">Preview unavailable or invalidated. Return to Flight Preparation and open an eligible current Briefing Pack preview.</p>
      <p v-if="!opened" class="mb-print-blocked">Open an eligible current Briefing Pack preview from Flight Preparation before printing.</p>
    </div>
  </Teleport>
</template>

<style>
 .briefing-action button { margin: 0; }
 .briefing-action { position: fixed; bottom: 1rem; right: 1.5rem; z-index: 210; max-width: min(30rem, calc(100vw - 2rem)); padding: .5rem 1rem; border: 1px solid var(--color-divider, #888); border-radius: .5rem; background: var(--color-surface, white); box-shadow: 0 2px 12px #0003; }
.briefing-chart { margin: 1rem 0; break-inside: avoid; }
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
}
</style>
