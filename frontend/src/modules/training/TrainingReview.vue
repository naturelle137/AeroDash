<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { MAX_TRAINING_FILE_BYTES, TrainingPlanSchema, type DecisionFile, type SubmissionFile, type TrainingPlan, type TrainingRole } from '@/core/domain/training-review.schema'
import { canAct, parseDecisionFile, parseSubmissionFile } from '@/core/logic/training-review'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import { useI18n } from '@/shared/i18n/translate'
import { downloadTrainingFile } from './download'
import { useTrainingStore } from './training.store'
import type { Review } from './use-review-status'
import { coreMessageText, errorText, textOf } from '@/shared/i18n/localized'

const { t } = useI18n()
const props = defineProps<{
  plan: TrainingPlan | null
  /** Why no plan can be taken from the screen right now. */
  blocker: string | null
  warnings: string[]
  review: Review
  /** Puts a received plan on screen; returns the reason when it must not be applied. */
  applyPlan: (plan: TrainingPlan) => Promise<(() => string) | null>
  /** Runs a file save only after any unverified data has been acknowledged. */
  gateSave: (run: () => void) => void
}>()

const training = useTrainingStore()
const status = computed(() => props.review.status.value)
const record = computed(() => props.review.record.value)
const decision = computed(() => record.value?.decision ?? null)
const role = computed(() => training.data.role)
const own = computed(() => !!record.value?.own)
const allowed = (action: 'submit' | 'approve' | 'return') => !!props.plan && canAct(role.value, action, status.value, !!decision.value, own.value)

/** The text is worded when shown, so a language switch re-words a visible notice. */
const notice = shallowRef<{ kind: 'error' | 'info'; text: () => string } | null>(null)
const noticeText = computed(() => notice.value ? notice.value.text() : training.error ? textOf(training.error) : '')
/** A refusal that is already worded for the current language. */
class Refusal extends Error {
  constructor(readonly text: () => string) { super(text()) }
}
const comment = ref('')
const reviewed = ref(false)
const compared = ref(false)
watch(() => props.review.planText.value, () => { reviewed.value = false })
watch(decision, () => { compared.value = false })

async function run(action: () => unknown): Promise<void> {
  notice.value = null
  try { await action() } catch (error) {
    notice.value = { kind: 'error', text: error instanceof Refusal ? error.text : () => errorText(error, 'fpx.train.failed') }
  }
}

function onRole(event: Event): void {
  const value = (event.target as HTMLSelectElement).value as TrainingRole
  void run(() => training.setProfile(value, training.data.name))
}
function onName(event: Event): void {
  void run(() => training.setProfile(role.value, (event.target as HTMLInputElement).value))
}

const fileName = (registration: string, kind: string) => `${registration.replace(/[^A-Za-z0-9-]+/g, '_')}.${kind}.json`

function submit(): void {
  void run(async () => {
    const parsed = TrainingPlanSchema.safeParse(JSON.parse(props.review.planText.value))
    if (!parsed.success) throw new Refusal(() => t('fpx.train.cannotSubmit'))
    const file = await training.submit(parsed.data)
    downloadTrainingFile(file, fileName(file.plan.aircraft.registration, 'submission'))
    notice.value = { kind: 'info', text: () => t('fpx.train.submitted') }
  })
}

function decide(kind: 'approved' | 'returned'): void {
  void run(async () => {
    if (kind === 'returned' && !comment.value.trim()) throw new Refusal(() => t('fpx.train.needComment'))
    const file = await training.decide(props.plan!.aircraft.registration, kind, comment.value, props.warnings)
    comment.value = ''
    saveDecision(file)
    notice.value = { kind: 'info', text: () => t('fpx.train.decided') }
  })
}
function saveDecision(file: DecisionFile): void {
  downloadTrainingFile(file, fileName(file.body.registration, file.body.decision))
}

async function readFile(event: Event, open: (text: string) => unknown): Promise<void> {
  const el = event.target as HTMLInputElement
  const file = el.files?.[0]
  el.value = ''
  // Capped before reading; the parser refuses anything larger.
  if (file) await run(async () => open(await file.slice(0, MAX_TRAINING_FILE_BYTES + 1).text()))
}

async function openSubmission(text: string): Promise<void> {
  const parsed = parseSubmissionFile(text)
  if (!parsed.ok) throw new Refusal(() => t('fpx.train.nothingOpened', { error: coreMessageText(parsed.error) }))
  const file: SubmissionFile = parsed.file
  const refusal = await props.applyPlan(file.plan)
  if (refusal) throw new Refusal(refusal)
  await training.receive(file)
  notice.value = { kind: 'info', text: () => t('fpx.train.opened', { student: file.student }) }
}

async function openDecision(text: string): Promise<void> {
  const parsed = parseDecisionFile(text)
  if (!parsed.ok) throw new Refusal(() => t('fpx.train.nothingRecorded', { error: coreMessageText(parsed.error) }))
  await training.receiveDecision(parsed.file)
  notice.value = { kind: 'info', text: () => t('fpx.train.recorded') }
}

const audit = computed(() => training.data.audit
  .filter((event) => event.registration === props.plan?.aircraft.registration)
  .slice().reverse())
const eventLabel = (event: 'submitted' | 'received' | 'approved' | 'returned') => t(`fpx.train.event.${event}`)
</script>

<template>
  <section class="training" aria-labelledby="training-title" data-testid="training-review">
    <h2 id="training-title" class="training__title">{{ t('fpx.train.title') }}</h2>
    <p class="training__hint">
      {{ t('fpx.train.hint') }}
    </p>

    <div class="training__field">
      <span class="training__label"><label for="training-role">{{ t('fpx.train.role') }}</label><InfoPopover term="trainingRole" /></span>
      <select id="training-role" :value="role" data-testid="training-role" @change="onRole">
        <option value="none">{{ t('fpx.train.roleNone') }}</option>
        <option value="student">{{ t('fpx.train.roleStudent') }}</option>
        <option value="instructor">{{ t('fpx.train.roleInstructor') }}</option>
      </select>
    </div>

    <template v-if="role !== 'none'">
      <div class="training__field">
        <span class="training__label"><label for="training-name">{{ t('fpx.train.name') }}</label><InfoPopover term="trainingName" /></span>
        <input id="training-name" type="text" maxlength="80" autocomplete="off" :value="training.data.name" data-testid="training-name" @change="onName">
      </div>
      <p v-if="blocker" role="status">{{ blocker }}</p>
      <p>{{ t('fpx.train.covers') }}</p>
    </template>

    <template v-if="role === 'student'">
      <button type="button" :disabled="!allowed('submit')" data-testid="training-submit" @click="gateSave(submit)">{{ t('fpx.train.submit') }}</button>
      <div class="training__file">
        <span class="training__label"><label for="training-decision-file">{{ t('fpx.train.openDecision') }}</label><InfoPopover term="trainingDecisionFile" /></span>
        <input id="training-decision-file" type="file" accept=".json,application/json" data-testid="training-decision-file" @change="readFile($event, openDecision)">
      </div>
      <p v-if="decision?.body.comment" class="training__comment">{{ t('fpx.train.comment', { comment: decision.body.comment }) }}</p>
      <div v-if="status === 'untrusted' && decision" class="training__trust" data-testid="training-trust">
        <p>{{ t('fpx.train.askKey', { name: decision.body.instructor }) }} {{ t('fpx.train.mustBe') }} <strong>{{ review.fingerprint.value }}</strong>.</p>
        <div class="training__check">
          <label class="training__check"><input v-model="compared" type="checkbox"> {{ t('fpx.train.compared') }}</label>
          <InfoPopover term="trainingKeyCompare" />
        </div>
        <button type="button" :disabled="!compared" @click="run(() => training.trust(decision!))">{{ t('fpx.train.trust') }}</button>
      </div>
      <ul v-if="training.data.confirmedKeys.length" :aria-label="t('fpx.train.trustedKeys')">
        <li v-for="key in training.data.confirmedKeys" :key="key.fingerprint">
          {{ key.name }} · {{ key.fingerprint }}
          <button type="button" @click="run(() => training.untrust(key.fingerprint))">{{ t('fpx.train.removeTrust') }}</button>
        </li>
      </ul>
    </template>

    <template v-if="role === 'instructor'">
      <label class="training__file">{{ t('fpx.train.openSubmission') }}
        <input type="file" accept=".json,application/json" data-testid="training-submission-file" @change="readFile($event, openSubmission)">
      </label>
      <p class="training__hint">{{ t('fpx.train.replaces') }}</p>
      <p v-if="own && !decision" data-testid="training-own-submission">{{ t('fpx.train.own') }}</p>
      <template v-else-if="record && !decision">
        <ul v-if="warnings.length" :aria-label="t('fpx.train.warningsAria')">
          <li v-for="warning in warnings" :key="warning">{{ warning }}</li>
        </ul>
        <label class="training__field">{{ t('fpx.train.commentLabel') }}
          <textarea v-model="comment" maxlength="500" data-testid="training-comment" />
        </label>
        <label class="training__check"><input v-model="reviewed" type="checkbox"> {{ t('fpx.train.reviewed') }}</label>
        <button type="button" :disabled="!allowed('approve') || !reviewed" data-testid="training-approve" @click="decide('approved')">{{ t('fpx.train.approve') }}</button>
        <button type="button" :disabled="!allowed('return')" data-testid="training-return" @click="decide('returned')">{{ t('fpx.train.return') }}</button>
      </template>
      <template v-else-if="decision">
        <p v-if="review.fingerprint.value" data-testid="training-own-key">{{ t('fpx.train.ownKey') }} <strong>{{ review.fingerprint.value }}</strong></p>
        <button type="button" @click="saveDecision(decision)">{{ t('fpx.train.saveAgain') }}</button>
      </template>
    </template>

    <p v-if="noticeText" class="training__notice" :data-kind="notice?.kind ?? 'error'" role="status" data-testid="training-notice">
      {{ noticeText }}
    </p>

    <details v-if="audit.length" data-testid="training-audit">
      <summary>{{ t('fpx.train.record', { count: audit.length }) }}</summary>
      <ul>
        <li v-for="(event, index) in audit" :key="index">
          {{ t('fpx.train.auditLine', { at: event.at.slice(0, 16).replace('T', ' '), event: eventLabel(event.event), student: event.student }) }}<template v-if="event.instructor">{{ t('fpx.train.auditInstructor', { instructor: event.instructor, key: event.keyFingerprint ?? '' }) }}</template>{{ t('fpx.train.auditPlan', { digest: event.planDigest.slice(0, 12) }) }}
        </li>
      </ul>
    </details>
  </section>
</template>

<style scoped>
.training { margin: 0.75rem 0; padding: 0.75rem; border: 1px solid var(--color-border, #888); overflow-wrap: anywhere; }
.training__title { font-size: 1rem; margin: 0 0 0.25rem; }
.training__hint { margin: 0 0 0.5rem; }
.training__field, .training__file { display: flex; flex-direction: column; gap: 0.25rem; margin-bottom: 0.5rem; max-width: 24rem; }
.training__label { display: flex; align-items: center; flex-wrap: wrap; }
.training__check { display: flex; gap: 0.5rem; align-items: center; min-height: 44px; }
.training button, .training select, .training input[type='text'], .training input[type='file'] { min-height: 44px; margin-right: 0.5rem; max-width: 100%; }
.training textarea { min-height: 4rem; }
.training__notice[data-kind='error'] { font-weight: 700; }
</style>
