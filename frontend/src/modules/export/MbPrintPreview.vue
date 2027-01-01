<script setup lang="ts">
import { rangeText } from '@/modules/weather/range-text'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import CGEnvelopeChart from '@/modules/mass-balance/components/CGEnvelopeChart.vue'
import { localDecimal } from '@/modules/weather/weather-text'
import { comparisonLine, type RunwayComparison } from '@/modules/performance/services/corrected-distances'
import { renderBriefingPdf } from './briefing-pdf'
import { disclaimerBlocks } from './disclaimer-text'
import { anchorLabel, type Annotation } from '@/modules/annotations/annotations'
import DecisionView from '@/modules/mass-balance/components/DecisionView.vue'
import { assembleMbPrint, canPrintMb, omitUnverifiedTags, unverifiedGate, type MbPrintSnapshot, type MbPrintSource } from './mb-print'

import { WIND_LIMITS_NOT_CHECKED_NOTE } from '@/core/logic/wind-limits'
import { useI18n } from '@/shared/i18n/translate'
import { useLocale } from '@/shared/i18n/locale'
import type { DisplayBlock } from '@/modules/mass-balance/services/decision-view-format'
import { localizeDecision, markerText, noteText, packFuel, packNumber, packText } from './pack-text'
import { coreMessageText } from '@/shared/i18n/localized'

const { t } = useI18n()
const { locale } = useLocale()
// Source text that carries an id prefix ("WARN-UI-001 — …") prints without it.
const stripId = (text: string) => text.replace(/\b(?:WARN|CRIT|ERR|INFO)-[A-Z0-9]+-\d+\b(?:\s*[—·:]\s*|\s+|$)/g, '')
const warningText = (text: string) => stripId(packText(text))
const fuelLine = (text: string) => stripId(packFuel(text))
const SEVERITY_KEYS = { CRITICAL: 'bp.sev.critical', ERROR: 'bp.sev.error', WARNING: 'bp.sev.warning', INFO: 'bp.sev.info' } as const
const severityText = (severity: string) => severity in SEVERITY_KEYS ? t(SEVERITY_KEYS[severity as keyof typeof SEVERITY_KEYS]) : severity
/** Energy rows that carry the limit warning; the labels are the source's English row names. */
const ENERGY_LIMIT_ROWS = ['Estimated remaining energy', 'Difference to reserve floor']
const windLimitsNote = computed(() => packText(WIND_LIMITS_NOT_CHECKED_NOTE))
const refName = (reference: string) => t(reference === 'true' ? 'bp.ref.true' : reference === 'magnetic' ? 'bp.ref.magnetic' : 'bp.ref.notStated')
const legWindTitle = (leg: { role: 'destination' | 'alternate'; place: string }) =>
  `${t('bp.wind.limits')} · ${t(leg.role === 'destination' ? 'bp.role.destination' : 'bp.role.alternate')} ${leg.place}`.trim()
const windRefText = (reference: string) => t(reference === 'true' ? 'bp.wind.refTrue' : reference === 'magnetic' ? 'bp.wind.refMagnetic' : 'bp.wind.refNone')
const runwayRefText = (reference: string | undefined) => reference === 'true' ? t('bp.ref.true') : reference === 'magnetic' ? t('bp.ref.magnetic') : t('bp.wind.runwayRefNone')
const baseRow = (operation: string, label: string) => page.value?.performance?.groups.find(group => group.id === operation)?.rows.find(row => row.label === label)
const disclaimerContent = disclaimerBlocks()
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
const currentKey = computed(() => `${locale.value}|${JSON.stringify(currentSource.value)}`)
const eligible = computed(() => canPrintMb(currentSource.value))
// The key check also protects print media before Vue's queued watcher runs.
const currentSnapshot = computed(() => currentKey.value === fingerprint.value ? snapshot.value : null)
/** The pack states unverified data once on page one; values print without per-row tags. */
const page = computed(() => currentSnapshot.value ? omitUnverifiedTags(currentSnapshot.value) : null)
/** Raw distances that a corrected row already carries ("raw X, corrected Y") are not printed twice. */
function rawGroups(performance: NonNullable<MbPrintSnapshot['performance']>) {
  return performance.groups.filter(group => !performance.corrected.some(item => item.operation === group.id && item.status === 'applied'))
}
/** Page one's decision rows, with the estimate markers they carry in the chosen language. */
const decisionBlocks = computed<readonly DisplayBlock[]>(() => page.value ? localizeDecision(page.value.decision) : [])
const safetyFactorRow = (title: string) => t('perf.in.safetyFactor', { op: title })
/** A benefit that an operation note explains is not named a second time on its comparison line. */
const unexplained = (c: RunwayComparison): RunwayComparison => ({ ...c, uncredited: c.uncredited?.filter(entry => !c.explained?.includes(entry)) ?? [] })
/** An aerodrome section already carries this pressure altitude with its derivation; the basis line then omits it. */
const statedAbove = (pressureAltitude: string) => !!page.value?.appendix?.aerodromes.some(aerodrome => aerodrome.rows.some(row => row.id === 'pressureAltitude' && row.value === pressureAltitude))
const gateItemLabel = (item: { sectionLabel: string; label: string }) => `${item.sectionLabel} · ${item.label}`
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
    const bytes = await renderBriefingPdf(sheet, t('bp.title'), t('bp.pdf.noChart'))
    // Inputs may change while the chart is rasterized; a stale snapshot must not be saved.
    if (key !== currentKey.value || !currentSnapshot.value) { invalidate(); return }
    const stamp = snapshot.value.generatedAt.replace(/\D/g, '').slice(0, 12)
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
    <button type="button" class="cta-btn" :disabled="!eligible" @click="open">{{ t('bp.open') }}</button>
    <InfoPopover v-if="!eligible" term="briefingDisabled" />
  </div>
  <Teleport to="body">
    <div ref="printRoot" class="mb-print-root" :class="{ 'mb-print-root--open': opened }">
      <section v-if="opened" role="dialog" aria-modal="true" :aria-label="t('bp.previewLabel')" class="mb-print-sheet">
        <nav class="mb-print-controls" :aria-label="t('bp.controlsLabel')">
          <button ref="closeButton" type="button" @click="close">{{ t('bp.back') }}</button>
          <button type="button" :disabled="!currentSnapshot || !eligible" @click="print">{{ t('bp.print') }}</button>
          <button type="button" :disabled="!currentSnapshot || !eligible || exporting" @click="downloadPdf">{{ t('bp.pdf') }}</button>
          <InfoPopover term="briefingOutput" />
          <button type="button" :disabled="!currentSnapshot || exporting" :aria-pressed="handover" @click="handover = !handover">{{ handover ? t('bp.handover.remove') : t('bp.handover.prepare') }}</button>
          <InfoPopover term="briefingHandover" />
        </nav>
        <fieldset v-if="handover" class="mb-print-controls">
          <legend>{{ t('bp.handover.names') }}</legend>
          <label>{{ t('bp.handover.student') }} <input v-model.trim="studentName" type="text" maxlength="80" autocomplete="off"></label>
          <label>{{ t('bp.handover.instructor') }} <input v-model.trim="instructorName" type="text" maxlength="80" autocomplete="off"></label>
          <label>{{ t('bp.handover.note') }} <textarea v-model.trim="handoverNote" maxlength="500"></textarea></label>
        </fieldset>
        <section v-if="gating && gate && !acknowledged" role="alertdialog" aria-modal="true" aria-labelledby="crit-ui-001-title" class="briefing-gate">
          <h2 id="crit-ui-001-title">{{ gate.notification.id }} · {{ noteText(gate.notification) }}</h2>
          <p>{{ t('bp.gate.body', { status: coreMessageText(gate.status), action: t(pendingAction === 'pdf' ? 'bp.gate.actionPdf' : 'bp.gate.actionPrint') }) }} <InfoPopover term="briefingUnverified" /></p>
          <ul :aria-label="t('bp.gate.fields')"><li v-for="field in gate.parameters" :key="field"><code>{{ field }}</code></li></ul>
          <button type="button" :aria-expanded="reviewing" aria-controls="unverified-review" @click="reviewing = !reviewing">{{ reviewing ? t('bp.gate.hide') : t('bp.gate.review') }}</button>
          <section v-if="reviewing" id="unverified-review" :aria-label="t('bp.gate.reviewLabel')">
            <p>{{ t(gate.items.length === 1 ? 'bp.gate.countOne' : 'bp.gate.countMany', { count: gate.items.length }) }}</p>
            <table><thead><tr><th>{{ t('bp.gate.parameter') }}</th><th>{{ t('bp.gate.value') }}</th><th>{{ t('bp.gate.unit') }}</th><th>{{ t('bp.gate.source') }}</th></tr></thead><tbody>
              <tr v-for="(item, index) in gate.items" :key="index"><td>{{ gateItemLabel(item) }}</td><td>{{ item.value }}</td><td>{{ item.unit }}</td><td>{{ item.source }}</td></tr>
            </tbody></table>
          </section>
          <template v-if="canMarkVerified && markVerified && currentSnapshot?.runwayUnverified">
            <p>{{ t('bp.gate.reopen') }}</p>
            <button type="button" @click="markAllVerified">{{ t('bp.gate.markAll') }}</button>
            <p v-if="markError" role="alert">{{ markError }}</p>
          </template>
          <button type="button" @click="acknowledge">{{ t(pendingAction === 'pdf' ? 'bp.gate.ackPdf' : 'bp.gate.ackPrint') }}</button>
          <button type="button" @click="gating = false">{{ t('bp.gate.cancel') }}</button>
        </section>
        <section v-else-if="gating && currentSnapshot?.lowSafetyMargin && !lowFactorAcknowledged" role="alertdialog" aria-modal="true" aria-labelledby="crit-ui-002-title" class="briefing-gate">
          <h2 id="crit-ui-002-title">{{ t('bp.low.title') }}</h2>
          <p v-for="item in currentSnapshot.performance?.corrected.filter(item => item.status === 'applied' && item.safetyFactorWarning)" :key="item.operation">{{ item.title }}: {{ item.status === 'applied' ? warningText(item.safetyFactorWarning ?? '') : '' }}</p>
          <button type="button" @click="acknowledgeLowFactor">{{ t('bp.low.continue') }}</button>
          <button type="button" @click="close">{{ t('bp.low.revise') }}</button>
        </section>
        <template v-if="page">
          <div data-pdf-large>
          <h1>{{ t('bp.title') }}</h1>
          <p v-if="review"><strong>{{ t('bp.review', { label: review.label }) }}</strong></p>
          <p v-if="handover && !review?.approved"><strong>{{ t('bp.handover.unapproved') }} {{ t(review ? 'bp.handover.noValid' : 'bp.handover.notRecorded') }}</strong></p>
          <template v-if="handover">
            <p>{{ t('bp.handover.preparedBy') }} {{ studentName || '________________' }}</p>
            <p>{{ t('bp.handover.reviewBy') }} {{ instructorName || '________________' }} · {{ t('bp.handover.date') }} ________ · {{ t('bp.handover.signature') }} ________________</p>
            <p v-if="handoverNote">{{ t('bp.handover.noteLabel') }} {{ handoverNote }}</p>
          </template>
          <p>{{ page.identity }} · {{ page.category }}</p>
          <p>{{ t('bp.generated') }} {{ page.generated }}</p>
          <p v-if="page.lowSafetyMargin"><strong>{{ t('bp.lowMargin') }}</strong></p>
          <p><strong>{{ t(gate ? 'bp.unverifiedBasis' : 'bp.pilotResponsible') }}</strong></p>
          <DecisionView :blocks="decisionBlocks" print />
          </div>
          <h2 class="briefing-appendix">{{ t('bp.appendix') }}</h2>
          <template v-if="page.appendix">
            <h2>{{ t('bp.loading') }}</h2>
            <table><thead><tr><th>{{ t('bp.col.station') }}</th><th>{{ t('bp.col.quantity') }}</th><th>{{ t('bp.col.mass') }}</th><th>{{ t('bp.col.cg') }}</th><th>{{ t('bp.col.moment') }}</th></tr></thead><tbody><template v-for="(row, index) in page.loading" :key="index"><tr><th>{{ row.name }}</th><td>{{ markerText(row.quantity) }}</td><td>{{ row.mass }}</td><td>{{ row.arm }}</td><td>{{ row.moment }}</td></tr>
              <!-- A station's warnings take the full width, so the narrow value columns never break them apart in the PDF. -->
              <tr v-if="row.warnings.length"><td colspan="5" class="briefing-warning"><span v-for="(note, i) in row.warnings" :key="i">{{ i ? ' · ' : '' }}{{ severityText(note.severity) }}: {{ noteText(note) }}</span></td></tr></template></tbody></table>
          <h2>{{ t('bp.results') }}</h2>
          <table><thead><tr><th>{{ t('bp.col.endpoint') }}</th><th>{{ t('bp.col.mass') }}</th><th>{{ t('bp.col.cg') }}</th><th>{{ t('bp.col.limit') }}</th></tr></thead><tbody>
            <tr v-for="row in page.points" :key="row.id"><td>{{ row.label }}</td><td :class="{ 'briefing-warning': row.massWarnings.length, 'briefing-critical': row.massWarnings.some(w => w.severity === 'CRITICAL') }">{{ row.mass }}<p v-for="(note, i) in row.massWarnings" :key="i">{{ severityText(note.severity) }}: {{ noteText(note) }}</p></td><td :class="{ 'briefing-warning': row.cgWarnings.length, 'briefing-critical': row.cgWarnings.some(w => w.severity === 'CRITICAL') }">{{ row.cg }}<p v-for="(note, i) in row.cgWarnings" :key="i">{{ severityText(note.severity) }}: {{ noteText(note) }}</p></td><td>{{ row.limit }}</td></tr>
          </tbody></table>
          <section v-if="page.cgTrajectoryWarnings.length" :aria-label="t('bp.cgWarnings')">
            <h3>{{ t('bp.cgWarnings') }}</h3>
            <p v-for="(note, index) in page.cgTrajectoryWarnings" :key="index" class="briefing-warning" :class="{ 'briefing-critical': note.severity === 'CRITICAL' }">{{ severityText(note.severity) }}: {{ noteText(note) }}</p>
          </section>
          <figure class="briefing-chart">
            <h2>{{ t('bp.chart.heading') }}</h2>
            <CGEnvelopeChart :result="page.chart.result" :trip-arrival="page.chart.tripArrival" :envelope="page.chart.envelope" :graph-type="page.graphType" :severity="page.chart.severity" print />
            <figcaption>{{ t('bp.chart.caption', { axis: t(page.graphType === 'arm' ? 'bp.chart.axisArm' : 'bp.chart.axisMoment'), marker: page.resultMarker }) }}</figcaption>
          </figure>
            <p>{{ t('bp.aircraftSource') }} {{ page.appendix.aircraftSource }} · {{ page.status }}<template v-if="page.provenance?.revision"> · {{ t('bp.pohRevision', { revision: page.provenance.revision }) }}</template></p>
            <p>{{ t('bp.massCgBasis') }}</p>
            <section v-if="page.energy" :aria-label="t('bp.energy.label')">
              <h2>{{ t('bp.energy.heading') }}</h2>
              <p>{{ t('bp.energy.intro') }}</p>
              <table><tbody><tr v-for="row in page.energy.rows" :key="row.label"><th>{{ packFuel(row.label) }}</th><td>{{ packFuel(row.value) }}</td></tr></tbody></table>
              <p v-if="page.energy.reason">{{ t('bp.energy.unavailable', { reason: fuelLine(page.energy.reason) }) }}</p>
              <p v-if="page.energy.enduranceReason">{{ fuelLine(page.energy.enduranceReason) }}</p>
              <p v-if="page.energy.reserveReason">{{ fuelLine(page.energy.reserveReason) }}</p>
              <p v-if="page.energy.reserveWarning" class="briefing-warning">{{ fuelLine(page.energy.reserveWarning) }}</p>
              <p v-if="page.energy.warning" class="briefing-warning">{{ fuelLine(page.energy.warning) }}</p>
            </section>
            <section v-else :aria-label="t('bp.fuel.label')">
              <h2>{{ t('bp.fuel.heading') }}</h2>
              <table><tbody><tr v-for="row in page.appendix.fuel" :key="row.label"><th>{{ row.label }}</th><td>{{ row.value }}</td></tr></tbody></table>

              <p>{{ page.appendix.fuelMethod }}</p>
              <p v-if="page.fuel && !page.fuel.reason">{{ t('bp.fuel.pathAssessment', { assessment: fuelLine(page.fuel.pathAssessment).replace(/\.$/, '') }) }}</p>
              <p v-if="page.fuelReason">{{ fuelLine(page.fuelReason) }}</p>
              <p v-for="warning in [...new Set([...(page.fuel?.warnings ?? []), ...(page.fuel?.rows.flatMap(row => row.warnings ?? []) ?? [])])]" :key="warning" class="briefing-warning">{{ fuelLine(warning) }}</p>
              <p v-if="page.fuel?.sequence">{{ t('bp.fuel.sequence', { sequence: packFuel(page.fuel.sequence) }) }}</p>
              <p v-if="page.fuel?.cgReason">{{ t('bp.fuel.cgUnavailable', { reason: fuelLine(page.fuel.cgReason) }) }}</p>
            </section>
            <p v-if="page.appendix.fuelNote">{{ page.appendix.fuelNote }}</p>
            <section v-for="aerodrome in page.appendix.aerodromes" :key="aerodrome.title" :aria-label="aerodrome.title">
              <h2>{{ aerodrome.title }}</h2>
              <table><tbody><tr v-for="row in aerodrome.rows" :key="row.label"><th>{{ row.label }}</th><td>{{ row.value }}</td></tr></tbody></table>
              <p>{{ t('bp.sourceLabel') }} {{ aerodrome.source }}</p>
            </section>
            <p v-if="page.appendix.pressureBasis">{{ page.appendix.pressureBasis }}</p>
            <p v-if="page.appendix.obstacleMethod">{{ page.appendix.obstacleMethod }}</p>
            <p v-for="warning in page.performance?.conditions ? [] : [...new Set(page.performance?.inputs.flatMap(row => row.warnings ?? []) ?? [])]" :key="warning" class="briefing-warning">{{ warningText(warning) }}</p>
            <p v-if="page.windLimitsNotChecked" class="briefing-warning">{{ t('bp.wind.notChecked', { reason: page.windLimitsNotChecked, note: windLimitsNote }) }}</p>
            <p v-if="page.wind?.result.reference.status === 'converted'">{{ t('bp.wind.manualConverted', { from: refName(page.wind.result.reference.from), to: refName(page.wind.result.reference.to), variation: localDecimal(page.wind.result.reference.variation), direction: page.wind.result.reference.direction }) }}</p>
            <p v-else-if="page.wind?.result.reference.status === 'unreconciled'" class="briefing-warning">{{ t('bp.wind.unreconciledShort') }}</p>
            <section v-if="page.wind && !page.appendix.aerodromes.some(a => a.rows.some(row => row.id === 'component' && !row.value.startsWith(t('bp.notEntered'))))" :aria-label="t('bp.wind.label')">
              <p>{{ t('bp.wind.advisory') }}</p>
              <p>{{ t(page.wind.result.headwind >= 0 ? 'bp.headwind' : 'bp.tailwind') }}: {{ packNumber(page.wind.result.headwind) }} {{ page.wind.result.unit }}{{ page.wind.also.headwind }}.</p>
              <p>{{ t('bp.crosswind') }}: {{ packNumber(page.wind.result.crosswind) }} {{ page.wind.result.unit }}{{ page.wind.also.crosswind }}<template v-if="page.wind.result.crosswind">{{' '}}{{ t(page.wind.result.crosswind > 0 ? 'bp.fromRight' : 'bp.fromLeft') }}</template>.</p>
            </section>
            <section v-if="page.wind?.notifications.length" :aria-label="t('bp.wind.advisories')">
              <p v-for="(note, index) in page.wind.notifications" :key="index" class="briefing-warning" :class="{ 'briefing-critical': note.severity === 'CRITICAL' }">{{ severityText(note.severity) }}: {{ noteText(note) }}</p>
            </section>
            <section v-for="leg in page.legWinds" :key="leg.role" :aria-label="legWindTitle(leg)">
              <h3>{{ legWindTitle(leg) }}</h3>
              <p v-if="leg.notChecked" class="briefing-warning">{{ t('bp.wind.notChecked', { reason: leg.notChecked.replace(/\.$/, ''), note: windLimitsNote }) }}</p>
              <p v-for="(note, index) in leg.notifications" :key="index" class="briefing-warning" :class="{ 'briefing-critical': note.severity === 'CRITICAL' }">{{ severityText(note.severity) }}: {{ noteText(note) }}</p>
            </section>
            <p v-for="(note, index) in page.notifications" :key="index" class="briefing-warning">{{ noteText(note) }}</p>
            <section v-if="annotations?.length" :aria-label="t('bp.notes.label')">
              <h2>{{ t('bp.notes.heading') }}</h2>
              <p v-for="a in annotations" :key="a.id">{{ anchorLabel(a.anchor) }} · {{ a.author }}: {{ a.text }}</p>
            </section>
          </template>
          <template v-else>
          <h2>{{ t('bp.current.loading') }}</h2>
          <table><thead><tr><th>{{ t('bp.col.station') }}</th><th>{{ t('bp.col.quantity') }}</th></tr></thead><tbody>
            <tr v-for="(row, index) in page.loading" :key="index"><td>{{ row.name }}</td><td :class="{ 'briefing-warning': row.warnings.length }">{{ markerText(row.quantity) }}<p v-for="(note, i) in row.warnings" :key="i">{{ severityText(note.severity) }}: {{ noteText(note) }}</p></td></tr>
          </tbody></table>
          <h2>{{ t('bp.results') }}</h2>
          <table><thead><tr><th>{{ t('bp.col.endpoint') }}</th><th>{{ t('bp.col.mass') }}</th><th>{{ t('bp.col.cg') }}</th><th>{{ t('bp.col.limit') }}</th></tr></thead><tbody>
            <tr v-for="row in page.points" :key="row.id"><td>{{ row.label }}</td><td :class="{ 'briefing-warning': row.massWarnings.length, 'briefing-critical': row.massWarnings.some(w => w.severity === 'CRITICAL') }">{{ row.mass }}<p v-for="(note, i) in row.massWarnings" :key="i">{{ severityText(note.severity) }}: {{ noteText(note) }}</p></td><td :class="{ 'briefing-warning': row.cgWarnings.length, 'briefing-critical': row.cgWarnings.some(w => w.severity === 'CRITICAL') }">{{ row.cg }}<p v-for="(note, i) in row.cgWarnings" :key="i">{{ severityText(note.severity) }}: {{ noteText(note) }}</p></td><td>{{ row.limit }}</td></tr>
          </tbody></table>
          <section v-if="page.cgTrajectoryWarnings.length" :aria-label="t('bp.cgWarnings')">
            <h3>{{ t('bp.cgWarnings') }}</h3>
            <p v-for="(note, index) in page.cgTrajectoryWarnings" :key="index" class="briefing-warning" :class="{ 'briefing-critical': note.severity === 'CRITICAL' }">{{ severityText(note.severity) }}: {{ noteText(note) }}</p>
          </section>
          <figure class="briefing-chart">
            <h2>{{ t('bp.chart.heading') }}</h2>
            <CGEnvelopeChart :result="page.chart.result" :trip-arrival="page.chart.tripArrival" :envelope="page.chart.envelope" :graph-type="page.graphType" :severity="page.chart.severity" print />
            <figcaption>{{ t('bp.chart.caption', { axis: t(page.graphType === 'arm' ? 'bp.chart.axisArm' : 'bp.chart.axisMoment'), marker: page.resultMarker }) }}</figcaption>
          </figure>
          <section v-if="page.notifications.length" :aria-label="t('bp.mbNotifications')">
            <h2>{{ t('bp.mbNotifications') }}</h2>
            <ul><li v-for="(note, index) in page.notifications" :key="index"><strong>{{ severityText(note.severity) }} · {{ note.context ?? 'MassBalance' }}</strong>: {{ noteText(note) }}</li></ul>
          </section>
          <section v-if="annotations?.length" :aria-label="t('bp.notes.label')">
            <h2>{{ t('bp.notes.headingAdvisory') }}</h2>
            <ul><li v-for="a in annotations" :key="a.id"><strong>{{ t('bp.notes.on', { anchor: anchorLabel(a.anchor) }) }}</strong> · {{ a.author }} {{ t('bp.notes.selfDeclared') }}: {{ a.text }}</li></ul>
            <p>{{ t('bp.notes.noEffect') }}</p>
          </section>
          <section v-if="page.energy" :aria-label="t('bp.energy.label')">
            <h2>{{ t('bp.energy.headingEstimated') }}</h2>
            <p>{{ t('bp.energy.manual') }}</p>
            <p v-if="page.energy.enduranceReason">{{ t('bp.energy.enduranceUnavailable', { reason: fuelLine(page.energy.enduranceReason) }) }}</p>
            <p v-if="page.energy.reason">{{ t('bp.energy.unavailable', { reason: fuelLine(page.energy.reason) }) }}</p>
            <p v-if="page.energy.reserveReason">{{ t('bp.energy.reserveUnavailable', { reason: fuelLine(page.energy.reserveReason) }) }}</p>
            <table v-if="page.energy.rows.length"><tbody><tr v-for="row in page.energy.rows" :key="row.label"><td>{{ packFuel(row.label) }}</td><td :class="{ 'briefing-warning': page.energy.warning && ENERGY_LIMIT_ROWS.includes(row.label) }">{{ packFuel(row.value) }}<p v-if="page.energy.warning && ENERGY_LIMIT_ROWS.includes(row.label)">{{ fuelLine(page.energy.warning) }}</p></td></tr></tbody></table>
            <p v-if="page.energy.reserveWarning">{{ fuelLine(page.energy.reserveWarning) }}</p>
            <p v-if="page.energy.warning">{{ fuelLine(page.energy.warning) }}</p>
          </section>
          <section v-if="page.fuel" :aria-label="t('bp.fuel.planLabel')">
            <h2>{{ t('bp.fuel.planHeading') }}</h2>
            <p v-if="page.fuel.method">{{ t('bp.fuel.manualMethod', { method: t(page.fuel.method === 'duration' ? 'bp.fuel.byDuration' : 'bp.fuel.byDirect') }) }}</p>
            <p v-if="page.fuelReason">{{ t('bp.fuel.planUnavailableReason', { reason: fuelLine(page.fuelReason) }) }}</p>
            <table v-if="page.fuel.rows.length"><thead><tr><th>{{ t('bp.gate.parameter') }}</th><th>{{ t('bp.gate.value') }}</th></tr></thead><tbody>
              <tr v-for="row in page.fuel.rows" :key="row.label"><td>{{ packFuel(row.label) }}</td><td :class="{ 'briefing-warning': row.warnings?.length }">{{ packFuel(row.value) }}<p v-for="warning in row.warnings" :key="warning">{{ fuelLine(warning) }}</p></td></tr>
            </tbody></table>
            <p>{{ t('bp.fuel.pathAssessment', { assessment: fuelLine(page.fuel.pathAssessment).replace(/\.$/, '') }) }}</p>
            <p v-if="page.fuel.sequence">{{ t('bp.fuel.sequence', { sequence: packFuel(page.fuel.sequence) }) }}</p>
            <p v-if="page.fuel.cgReason">{{ t('bp.fuel.cgUnavailable', { reason: fuelLine(page.fuel.cgReason) }) }}</p>
            <ul v-if="page.fuel.warnings.length"><li v-for="warning in page.fuel.warnings" :key="warning">{{ fuelLine(warning) }}</li></ul>
            <p v-if="page.fuel.method === 'duration'">{{ t('bp.fuel.assumeConstant') }}</p>
            <p v-else-if="page.fuel.method === 'direct'">{{ t('bp.fuel.directExplained') }}</p>
          </section>
          <p v-if="!page.fuel && !page.energy">{{ t('bp.fuel.planUnavailableReason', { reason: fuelLine(page.fuelReason ?? '') }) }}</p>
          <section :aria-label="t('bp.wx.label')">
            <h2>{{ t('bp.wx.heading') }}</h2>
            <p>{{ t('bp.wx.intro') }}</p>
            <table><tbody><tr v-for="row in page.weather.filter(row => !row.value.startsWith(t('bp.unavailable')))" :key="row.label"><th>{{ row.label }}</th><td>{{ row.value }}<p>{{ t('bp.wx.sourceTime', { source: row.source }) }}</p></td></tr></tbody></table>
            <p v-if="page.weather.some(row => row.value.startsWith(t('bp.unavailable')))">{{ t('bp.wx.unavailable', { labels: page.weather.filter(row => row.value.startsWith(t('bp.unavailable'))).map(row => row.label).join(', ') }) }}</p>
            <p v-if="!page.weather.length">{{ t('bp.wx.none') }}</p>
            <h3>{{ t('bp.wx.reports') }}</h3>
            <p v-if="!page.reports.length">{{ t('bp.wx.noneRetrieved') }}</p>
            <template v-else>
              <template v-for="report in page.reports" :key="report.type">
                <p><strong>{{ report.heading }}</strong></p>
                <p>{{ report.raw }}</p>
              </template>
              <p v-for="type in (['METAR', 'TAF'] as const).filter(type => !page?.reports.some(report => report.type === type))" :key="type">{{ t('bp.wx.noType', { type }) }}</p>
              <p>{{ t('bp.wx.via') }}</p>
            </template>
          </section>
          <section v-if="page.windLimitsNotChecked" :aria-label="t('bp.wind.notCheckedLabel')">
            <h2>{{ t('bp.wind.limits') }}</h2>
            <p class="briefing-warning">{{ t('bp.wind.notChecked', { reason: page.windLimitsNotChecked, note: windLimitsNote }) }}</p>
          </section>
          <section v-for="leg in page.legWinds" :key="leg.role" :aria-label="legWindTitle(leg)">
            <h3>{{ legWindTitle(leg) }}</h3>
            <p v-if="leg.notChecked" class="briefing-warning">{{ t('bp.wind.notChecked', { reason: leg.notChecked.replace(/\.$/, ''), note: windLimitsNote }) }}</p>
            <p v-for="(note, index) in leg.notifications" :key="index" class="briefing-warning" :class="{ 'briefing-critical': note.severity === 'CRITICAL' }">{{ severityText(note.severity) }}: {{ noteText(note) }}</p>
          </section>
          <section v-if="page.wind" :aria-label="t('bp.wind.label')">
            <h2>{{ t('bp.wind.label') }}</h2>
            <p>{{ t('bp.wind.advisory') }}</p>
            <p v-if="page.wind.result.reference.status === 'same'">{{ t('bp.wind.same', { reference: refName(page.wind.result.reference.reference) }) }}</p>
            <p v-else-if="page.wind.result.reference.status === 'converted'">{{ t('bp.wind.converted', { from: refName(page.wind.result.reference.from), to: refName(page.wind.result.reference.to), variation: page.wind.result.reference.variation, direction: page.wind.result.reference.direction }) }}</p>
            <p v-else class="briefing-warning">{{ t('bp.wind.unreconciled') }}</p>
            <p>{{ t('bp.wind.references', { wind: windRefText(page.wind.input.windReference ?? ''), runway: runwayRefText(page.wind.input.runwayReference) }) }}</p>
            <p>{{ t('bp.wind.inputs', { heading: page.wind.input.runwayHeading, headingMark: page.wind.markers.heading, direction: page.wind.input.windDirection || rangeText(page.wind.input.directionRange) || t('bp.calmLower'), directionMark: page.wind.markers.direction, speed: page.wind.input.windSpeed, unit: page.wind.result.unit, speedMark: page.wind.markers.speed }) }}</p>
            <p v-for="(note, index) in page.wind.notifications.filter(n => n.provenance === 'manual wind' && n.component === 'MaxTotalWind')" :key="index" class="briefing-warning" :class="{ 'briefing-critical': note.severity === 'CRITICAL' }">{{ severityText(note.severity) }}: {{ noteText(note) }}</p>
            <p v-if="page.wind.input.gustSpeed">{{ t(page.wind.gustSource === 'retrieved' ? 'bp.wind.gustRetrieved' : 'bp.wind.gustPilot') }} {{ page.wind.input.gustSpeed }} {{ page.wind.result.unit }}{{ page.wind.markers.gust }}.</p>
            <p v-if="page.wind.input.directionRange">{{ t('wx.range.note', { range: rangeText(page.wind.input.directionRange) }) }}</p>
            <p v-if="page.wind.input.otherWinds?.length">{{ t('wx.panel.leastFavourable') }}</p>
            <p v-for="(note, index) in page.wind.notifications.filter(n => n.provenance.endsWith(' gust'))" :key="index" class="briefing-warning" :class="{ 'briefing-critical': note.severity === 'CRITICAL' }">{{ severityText(note.severity) }}: {{ noteText(note) }}</p>
            <p v-if="Number(page.wind.input.windSpeed.replace(',', '.')) === 0">{{ t('bp.wind.calm') }}</p>
            <p>{{ t(page.wind.result.headwind >= 0 ? 'bp.headwind' : 'bp.tailwind') }}: {{ packNumber(page.wind.result.headwind) }} {{ page.wind.result.unit }}{{ page.wind.also.headwind }}.</p>
            <p v-for="(note, index) in page.wind.notifications.filter(n => n.provenance === 'manual wind' && n.component === 'MaxTailwind')" :key="index" class="briefing-warning" :class="{ 'briefing-critical': note.severity === 'CRITICAL' }">{{ severityText(note.severity) }}: {{ noteText(note) }}</p>
            <p>{{ t('bp.crosswind') }}: {{ packNumber(page.wind.result.crosswind) }} {{ page.wind.result.unit }}{{ page.wind.also.crosswind }}<template v-if="page.wind.result.crosswind">{{' '}}{{ t(page.wind.result.crosswind > 0 ? 'bp.fromRight' : 'bp.fromLeft') }}</template>.</p>
            <p v-for="(note, index) in page.wind.notifications.filter(n => n.provenance === 'manual wind' && n.component === 'MaxCrosswind')" :key="index" class="briefing-warning" :class="{ 'briefing-critical': note.severity === 'CRITICAL' }">{{ severityText(note.severity) }}: {{ noteText(note) }}</p>
            <p>{{ t('bp.wind.rounding') }}</p>
          </section>
          </template>
          <section :aria-label="t('bp.perf.label')">
            <h2>{{ t('bp.perf.label') }}</h2>
            <template v-if="page.performance">
              <p v-if="page.performance.reason">{{ page.performance.reason }}</p>
              <section v-if="page.performance.notifications.length" :aria-label="t('bp.perf.notifications')">
                <h3>{{ t('bp.perf.notifications') }}</h3>
                <p v-for="note in page.performance.notifications" :key="note.id" class="briefing-warning" :class="{ 'briefing-critical': note.severity === 'CRITICAL' }"><strong>{{ severityText(note.severity) }}</strong>: {{ noteText(note) }}</p>
              </section>
              <section v-if="page.performance.extrapolation" :aria-label="t('bp.perf.extrapolated')">
                <h3>{{ t('bp.perf.extrapolated') }}</h3>
                <p class="briefing-warning"><strong>{{ warningText(page.performance.extrapolation.warning) }}</strong></p>
                <p>{{ t(page.performance.extrapolation.acknowledged ? 'bp.perf.acknowledged' : 'bp.perf.notAcknowledged') }}</p>
                <ul><li v-for="detail in page.performance.extrapolation.details" :key="detail">{{ detail }}</li></ul>
              </section>
              <table v-if="!page.appendix"><tbody><tr v-for="row in page.performance.inputs" :key="row.label"><th>{{ row.label }}</th><td :class="{ 'briefing-warning': row.warnings?.length || page.performance.corrected.some(item => item.status === 'applied' && row.label === safetyFactorRow(item.title) && item.safetyFactorWarning) }">{{ markerText(row.value) }}<p v-for="warning in row.warnings" :key="warning">{{ warningText(warning) }}</p><p v-for="item in page.performance.corrected.filter(item => item.status === 'applied' && row.label === safetyFactorRow(item.title) && item.safetyFactorWarning)" :key="item.operation">{{ item.status === 'applied' && item.safetyFactorWarning ? warningText(item.safetyFactorWarning) : '' }}</p></td></tr></tbody></table>
              <p v-if="page.performance.conditions" :class="{ 'briefing-warning': page.performance.inputs.some(row => row.warnings?.length) }">{{ t(statedAbove(page.performance.conditions.pressureAltitude) ? 'bp.perf.basisBelow' : 'bp.perf.basis', { pressureAltitude: page.performance.conditions.pressureAltitude, temperature: page.performance.conditions.temperature, densityAltitude: page.performance.conditions.densityAltitude }) }}<span v-for="warning in page.performance.inputs.flatMap(row => row.warnings ?? [])" :key="warning"> · {{ warningText(warning) }}</span></p>
              <p v-if="page.performance.conditions?.landing">{{ t(statedAbove(page.performance.conditions.landing.pressureAltitude) ? 'bp.perf.landingBasisBelow' : 'bp.perf.landingBasis', { place: page.performance.conditions.landing.place, pressureAltitude: page.performance.conditions.landing.pressureAltitude, temperature: page.performance.conditions.landing.temperature, densityAltitude: page.performance.conditions.landing.densityAltitude }) }}</p>
              <section v-for="group in rawGroups(page.performance)" :key="group.id">
                <h3>{{ group.title }}</h3>
                <p v-if="group.mass" :class="{ 'briefing-warning': page.notifications.some(n => n.context === 'FuelEndurance.Density' && n.severity !== 'INFO') }">{{ group.mass }}{{ page.resultMarker }}<span v-for="note in page.notifications.filter(n => n.context === 'FuelEndurance.Density' && n.severity !== 'INFO')" :key="note.message"> · {{ noteText(note) }}</span></p>
                <p v-if="group.reason">{{ group.reason }}</p>
                <p v-else-if="group.status !== 'success'">{{ t('bp.perf.noDistances', { title: group.title.toLowerCase() }) }}</p>
                <table v-if="group.rows.length"><tbody><tr v-for="row in group.rows" :key="row.label"><th>{{ row.label }}</th><td :class="{ 'briefing-warning': row.warnings?.length || row.note?.includes('EXTRAPOLATED') }">{{ markerText(row.value) }}{{ page.resultMarker }}<p v-for="warning in row.warnings" :key="warning">{{ warningText(warning) }}</p><p v-if="row.note">{{ markerText(row.note) }}</p><p v-if="row.note?.includes('EXTRAPOLATED') && page.performance.extrapolation">{{ warningText(page.performance.extrapolation.warning) }}</p></td></tr></tbody></table>
              </section>
              <section v-for="item in page.performance.corrected" :key="item.operation">
                <h3>{{ t(item.status === 'applied' && item.partial ? 'bp.perf.partialHeading' : 'bp.perf.correctedHeading', { title: item.title }) }}</h3>
                <p v-if="item.status === 'unavailable'">{{ t('bp.perf.notCorrected', { reason: item.reason }) }}</p>
                <template v-else>
                  <p>{{ t('bp.sourceLabel') }} {{ item.source }}</p>
                  <table><tbody><tr v-for="row in item.rows" :key="row.label"><th>{{ row.label }}</th><td :class="{ 'briefing-warning': item.safetyFactorWarning || baseRow(item.operation, row.label)?.warnings?.length || baseRow(item.operation, row.label)?.note }">{{ t('bp.perf.rawCorrected', { factored: markerText(row.factored), raw: markerText(row.raw), corrected: markerText(row.corrected), marker: page.resultMarker }) }}<p v-for="warning in baseRow(item.operation, row.label)?.warnings" :key="warning">{{ warningText(warning) }}</p><p v-if="baseRow(item.operation, row.label)?.note">{{ markerText(baseRow(item.operation, row.label)?.note ?? '') }}</p><p v-if="baseRow(item.operation, row.label)?.note?.includes('EXTRAPOLATED') && page.performance.extrapolation">{{ warningText(page.performance.extrapolation.warning) }}</p><p v-if="item.safetyFactorWarning">{{ warningText(item.safetyFactorWarning) }}</p></td></tr></tbody></table>
                  <p>{{ t('bp.perf.safetyFactor') }} {{ item.safetyFactor }}</p>
                  <p v-if="item.safetyFactorWarning" class="briefing-warning">{{ warningText(item.safetyFactorWarning) }}</p>
                  <p :class="{ 'briefing-warning': item.comparison.status === 'insufficient' }">{{ markerText(item.comparison.summary) }} {{ markerText(comparisonLine(unexplained(item.comparison))) }}</p>
                  <template v-for="group in page.performance.groups.filter(group => group.id === item.operation)" :key="group.id">
                    <p v-for="warning in [...new Set(group.rows.flatMap(row => row.warnings ?? []))]" :key="warning" class="briefing-warning">{{ warningText(warning) }}</p>
                    <p v-if="group.rows.some(row => row.note?.includes('EXTRAPOLATED')) && page.performance.extrapolation" class="briefing-warning">{{ warningText(page.performance.extrapolation.warning) }}</p>
                  </template>
                  <p v-for="note in item.notes" :key="note">{{ markerText(note) }}</p>
                </template>
              </section>
              <template v-if="page.performance.operationalGaps.length">
                <h3>{{ t(page.performance.corrected.some(item => item.status === 'applied') ? 'bp.perf.withoutSource' : 'bp.perf.operationalUnavailable') }}</h3>
                <p v-for="line in page.performance.operationalGaps" :key="line">{{ line }}</p>
              </template>
              <!-- The obstacle method already stands with the aerodromes. -->
              <p v-for="scope in page.performance.scope.filter(scope => scope !== page?.appendix?.obstacleMethod)" :key="scope">{{ scope }}</p>
            </template>
            <p v-else>{{ t('bp.perf.unavailable') }}</p>
          </section>
          <template v-if="!page.appendix">
          <section :aria-label="t('bp.runway.label')">
            <h2>{{ t('bp.runway.heading') }}</h2>
            <template v-if="page.performance?.runway.status === 'declared'">
              <p>{{ page.performance.runway.label }}</p>
              <table><tbody><tr v-for="row in page.performance.runway.rows" :key="row.label"><th>{{ row.label }}</th><td>{{ row.value }}</td></tr></tbody></table>
              <p>{{ page.performance.runway.note }}</p>
            </template>
            <p v-else>{{ page.performance?.runway.reason ?? t('bp.runway.none') }}</p>
          </section>
          </template>
          <section :aria-label="t('bp.disclaimer')" data-pdf-small>
            <h2>{{ t('bp.disclaimer') }}</h2>
            <template v-for="(block, index) in disclaimerContent" :key="index">
              <h3 v-if="block.kind === 'heading'">{{ block.text }}</h3>
              <p v-else>{{ block.text }}</p>
            </template>
          </section>
        </template>
        <p v-else role="status">{{ t('bp.invalidated') }}</p>
      </section>
      <p class="mb-print-guard">{{ t('bp.guard') }}</p>
      <p v-if="!opened" class="mb-print-blocked">{{ t('bp.blocked') }}</p>
    </div>
  </Teleport>
</template>

<style>
 .briefing-action button { margin: 0; }
 .briefing-action { position: fixed; bottom: 1rem; right: 1.5rem; z-index: 210; max-width: min(30rem, calc(100vw - 2rem)); padding: .5rem 1rem; border: 1px solid var(--color-divider, #888); border-radius: .5rem; background: var(--color-surface, white); box-shadow: 0 2px 12px #0003; }
.briefing-chart { margin: 1rem 0; break-inside: avoid; }
.decision-view-print table th { width: 22%; }
.mb-print-sheet th, .mb-print-sheet td { hyphens: auto; }
@media (max-width: 480px) { .decision-view-print table th { width: 34%; } }
.decision-view-print h3 { margin: .75rem 0 .25rem; }
.briefing-chart figcaption { font-size: .85em; }
@media (max-width: 767.98px) {
  .briefing-action { position: static; display: flex; flex: none; align-items: center; max-width: none; padding: 0; border: 0; background: none; box-shadow: none; }
  .briefing-action .cta-btn { max-width: 6rem; min-height: 48px; padding: .25rem .5rem; font-size: var(--text-sm); line-height: 1.2; white-space: normal; }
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
