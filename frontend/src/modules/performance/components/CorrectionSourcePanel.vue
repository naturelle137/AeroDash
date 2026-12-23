<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { AircraftProfile } from '@/core/adapters/aircraft.schema'
import {
  CORRECTION_KINDS,
  assessCorrectionSources,
  assessmentBasisKey,
  profileFacts,
  type ManualConfiguration,
  type CorrectionAssessment,
  type RunwayFacts,
  type SourceAssessment,
} from '@/core/logic/performance.correction-sources'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import type { InfoTermId } from '@/shared/i18n/info-terms'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import { useI18n } from '@/shared/i18n/translate'
import {
  BLOCKER_MESSAGES,
  CORRECTION_LABELS,
  INPUT_GAP_MESSAGES,
  OPERATION_LABELS,
  SUMMARY_MESSAGES,
  conditionLabel,
  operationLower,
  surfaceTypeLabel,
  candidateProvenance,
  reasonMessage,
  requirementMessage,
} from '../services/correction-source-messages'

const VERDICT_TERMS = {
  'no-source': 'verdictNoSource',
  'aircraft-candidate-not-applicable': 'verdictAircraftCandidate',
  'generic-candidate-not-applicable': 'verdictGenericCandidate',
  'source-identified': 'verdictSourceIdentified',
} as const satisfies Record<CorrectionAssessment['summary'], InfoTermId>

const props = defineProps<{
  configuration: ManualConfiguration
  profile: AircraftProfile | undefined
  /** All four POH base tables are complete and valid. */
  tablesComplete: boolean
  ready: boolean
  /** Lookup inputs; any change makes a shown assessment stale. */
  inputsRevision: string
}>()

const { t } = useI18n()
const emit = defineEmits<{ 'update:configuration': [value: ManualConfiguration] }>()

const runway = useManualRunwayStore()
if (!runway.loaded) runway.load()

/** Only a saved runway identical to the form is a current declaration. */
const runwayFacts = computed<RunwayFacts | null>(() => {
  const record = runway.current?.record
  if (!record) return null
  return { label: `${record.runway.aerodrome} ${record.runway.designator}`, surface: record.runway.surface }
})
const basisKey = computed(() => assessmentBasisKey(props.profile, runwayFacts.value,
  [props.inputsRevision, props.configuration, props.ready, props.tablesComplete, runway.saved?.savedAt ?? null, { ...runway.draft }]))
const assessment = ref<SourceAssessment | null>(null)

// An assessment belongs to one profile snapshot, runway declaration and input set.
watch(basisKey, () => { assessment.value = null }, { flush: 'sync' })

function assess(): void {
  if (!props.profile || !props.ready) return
  assessment.value = assessCorrectionSources({ ...profileFacts(props.profile, props.tablesComplete), manualConfiguration: props.configuration }, runwayFacts.value)
}

const groups = computed(() => {
  const result = assessment.value
  if (result?.status !== 'assessed') return []
  return CORRECTION_KINDS.map((correction) => ({
    correction,
    rows: result.corrections.filter((entry) => entry.correction === correction),
  }))
})

const anyIdentified = computed(() => assessment.value?.status === 'assessed'
  && assessment.value.corrections.some((entry) => entry.status === 'source-identified'))

function candidatesOf(rows: CorrectionAssessment[]) {
  // One block per document section; reasons listed per operation.
  const byId = new Map<string, { title: string; identifier: string; revision: string; section: string; origin: string; kind: string; perOperation: { operation: string; reasons: string[] }[] }>()
  for (const row of rows) {
    for (const { candidate, reasons } of row.candidates) {
      const entry = byId.get(candidate.id) ?? {
        ...candidateProvenance(candidate),
        kind: t(candidate.document.kind === 'aircraft-manual' ? 'perf.sources.aircraftCandidate' : 'perf.sources.genericCandidate'),
        perOperation: [],
      }
      entry.perOperation.push({ operation: OPERATION_LABELS[row.operation], reasons: reasons.map(reasonMessage) })
      byId.set(candidate.id, entry)
    }
  }
  // Identical takeoff and landing reasons are shown once to keep the list short.
  return [...byId.entries()].map(([id, value]) => {
    const [first, ...rest] = value.perOperation
    const same = first && rest.every((item) => item.reasons.join('\n') === first.reasons.join('\n'))
    const perOperation = same && rest.length ? [{ operation: t('perf.op.takeoffAndLanding'), reasons: first.reasons }] : value.perOperation
    return { id, ...value, perOperation }
  })
}
</script>

<template>
  <section class="panel correction-sources" aria-labelledby="correction-sources-heading">
    <h2 id="correction-sources-heading">{{ t('perf.sources.heading') }}</h2>
    <p>{{ t('perf.sources.intro') }}</p>
    <p v-if="runwayFacts">{{ t('perf.sources.runway', { label: runwayFacts.label, type: surfaceTypeLabel(runwayFacts.surface.type), condition: conditionLabel(runwayFacts.surface.condition) }) }}</p>
    <p v-else-if="runway.hasUnsavedChanges">{{ t('perf.sources.runwayUnsaved') }}</p>
    <p v-else>{{ t('perf.sources.runwayNone') }}</p>
    <div v-if="profile?.icaoTypeDesignator.trim().toUpperCase() === 'P208'" class="config-field">
    <label>{{ t('perf.sources.config') }}
      <select :value="configuration" @change="emit('update:configuration', ($event.target as HTMLSelectElement).value as ManualConfiguration)">
        <option value="">{{ t('perf.sources.configUnknown') }}</option>
        <option value="basic">{{ t('perf.sources.configBasic') }}</option>
        <option value="s4">{{ t('perf.sources.configS4') }}</option>
        <option value="s9">{{ t('perf.sources.configS9') }}</option>
      </select>
    </label>
    <InfoPopover term="manualConfiguration" />
    </div>
    <button type="button" :disabled="!profile || !ready" @click="assess">{{ t('perf.sources.assess') }}</button>

    <section v-if="assessment" :aria-label="t('perf.sources.assessmentAria')" aria-live="polite">
      <p v-if="assessment.status === 'blocked'" role="alert">{{ BLOCKER_MESSAGES[assessment.reason] }}</p>
      <template v-else>
        <p v-if="!anyIdentified" class="verdict" role="alert">{{ t('perf.sources.verdictNone', { registration: assessment.profile.registration }) }}</p>
        <p v-else class="verdict" role="alert">{{ t('perf.sources.verdictSome') }}</p>
        <p v-if="assessment.legacyFactorsIgnored">{{ t('perf.sources.legacyIgnored') }}</p>
        <article v-for="group in groups" :key="group.correction" class="correction" :aria-label="t('perf.sources.groupAria', { label: CORRECTION_LABELS[group.correction] })">
          <h3>{{ CORRECTION_LABELS[group.correction] }}</h3>
          <dl>
            <div v-for="row in group.rows" :key="row.operation">
              <dt>{{ OPERATION_LABELS[row.operation] }}</dt>
              <dd>{{ SUMMARY_MESSAGES[row.summary] }} <InfoPopover :term="VERDICT_TERMS[row.summary]" :context="`${CORRECTION_LABELS[group.correction]} ${operationLower(row.operation)}`" /></dd>
            </div>
          </dl>
          <p class="required">{{ requirementMessage(group.rows[0]!.required, group.correction) }}</p>
          <p v-if="group.rows[0]!.inputGap">{{ INPUT_GAP_MESSAGES[group.rows[0]!.inputGap] }}</p>
          <details>
            <summary>{{ t('perf.sources.details') }}</summary>
            <p v-if="!group.rows.some((row) => row.candidates.length)">{{ t('perf.sources.noneInspected') }}</p>
            <div v-for="candidate in candidatesOf(group.rows)" :key="candidate.id" class="candidate">
              <p><strong>{{ candidate.kind }} — {{ candidate.perOperation.every((item) => !item.reasons.length) ? t('perf.sources.identifiedLower') : t('perf.sources.notApplied') }}</strong></p>
              <p>{{ t('perf.sources.document', { title: candidate.title, identifier: candidate.identifier, revision: candidate.revision }) }}</p>
              <p>{{ t('perf.sources.section', { section: candidate.section }) }}</p>
              <p>{{ t('perf.sources.origin', { origin: candidate.origin }) }}</p>
              <div v-for="operation in candidate.perOperation" :key="operation.operation">
                <p>{{ operation.operation }} — {{ operation.reasons.length ? t('perf.sources.whyNot') : t('perf.sources.identifiedDot') }}</p>
                <ul><li v-for="reason in operation.reasons" :key="reason">{{ reason }}</li></ul>
              </div>
            </div>
          </details>
        </article>
        <p>{{ t('perf.sources.verify') }}</p>
      </template>
    </section>
  </section>
</template>

<style scoped>
.panel { padding: 1.25rem; border: 1px solid var(--color-border); border-radius: 12px; background: var(--color-surface-card); min-width: 0; overflow-wrap: anywhere; }
h2, h3 { margin: 0 0 .75rem; }
p { line-height: 1.6; }
.config-field { display: flex; flex-wrap: wrap; align-items: flex-start; column-gap: .25rem; min-width: 0; }
.config-field > label { flex: 1 1 14rem; min-width: 0; }
label { display: grid; grid-template-columns: minmax(0, 1fr); gap: .5rem; margin-bottom: .75rem; }
select { box-sizing: border-box; font: inherit; padding: .75rem; min-height: 44px; width: 100%; min-width: 0; }
button { font: inherit; padding: .75rem; min-height: 44px; border-radius: 6px; border: 1px solid var(--color-border); background: var(--color-surface); color: inherit; cursor: pointer; font-weight: 600; }
button:disabled { opacity: .5; cursor: default; }
.correction { border-top: 1px solid var(--color-border); padding-top: 1rem; margin-top: 1rem; }
dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr)); gap: .75rem; margin: 0; }
dt { font-weight: 700; }
dd { margin: .25rem 0 0; }
.required { font-size: .95rem; }
details { margin-top: .5rem; }
summary { cursor: pointer; min-height: 44px; display: flex; align-items: center; font-weight: 600; }
.candidate { border-left: 3px solid var(--color-border); padding-left: .75rem; margin: .75rem 0; }
.candidate p { margin: .25rem 0; }
ul { margin: .25rem 0 .5rem; padding-left: 1.25rem; }
[role="alert"] { padding: .75rem; border-left: 4px solid var(--color-warning, #ba7b24); }
</style>
