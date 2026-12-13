<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { MAX_TRAINING_FILE_BYTES, TrainingPlanSchema, type DecisionFile, type SubmissionFile, type TrainingPlan, type TrainingRole } from '@/core/domain/training-review.schema'
import { canAct, parseDecisionFile, parseSubmissionFile } from '@/core/logic/training-review'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import { downloadTrainingFile } from './download'
import { useTrainingStore } from './training.store'
import type { Review } from './use-review-status'

const props = defineProps<{
  plan: TrainingPlan | null
  /** Why no plan can be taken from the screen right now. */
  blocker: string | null
  warnings: string[]
  review: Review
  /** Puts a received plan on screen; returns the reason when it must not be applied. */
  applyPlan: (plan: TrainingPlan) => Promise<string | null>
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

const notice = ref<{ kind: 'error' | 'info'; text: string } | null>(null)
const comment = ref('')
const reviewed = ref(false)
const compared = ref(false)
watch(() => props.review.planText.value, () => { reviewed.value = false })
watch(decision, () => { compared.value = false })

async function run(action: () => unknown): Promise<void> {
  notice.value = null
  try { await action() } catch (error) {
    notice.value = { kind: 'error', text: error instanceof Error ? error.message : 'The action failed.' }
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
    if (!parsed.success) throw new Error('The plan contains an entry that cannot be submitted. Check the inputs.')
    const file = await training.submit(parsed.data)
    downloadTrainingFile(file, fileName(file.plan.aircraft.registration, 'submission'))
    notice.value = { kind: 'info', text: 'Submission saved. Give the file to your instructor.' }
  })
}

function decide(kind: 'approved' | 'returned'): void {
  void run(async () => {
    if (kind === 'returned' && !comment.value.trim()) throw new Error('Say what has to change before returning the plan.')
    const file = await training.decide(props.plan!.aircraft.registration, kind, comment.value, props.warnings)
    comment.value = ''
    saveDecision(file)
    notice.value = { kind: 'info', text: 'Decision saved. Give the file back to the student.' }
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
  if (!parsed.ok) throw new Error(`${parsed.error} Nothing was opened.`)
  const file: SubmissionFile = parsed.file
  const refusal = await props.applyPlan(file.plan)
  if (refusal) throw new Error(refusal)
  await training.receive(file)
  notice.value = { kind: 'info', text: `Opened the plan of ${file.student}. Review Mass & Balance and performance, then decide.` }
}

async function openDecision(text: string): Promise<void> {
  const parsed = parseDecisionFile(text)
  if (!parsed.ok) throw new Error(`${parsed.error} Nothing was recorded.`)
  await training.receiveDecision(parsed.file)
  notice.value = { kind: 'info', text: 'Instructor decision recorded.' }
}

const audit = computed(() => training.data.audit
  .filter((event) => event.registration === props.plan?.aircraft.registration)
  .slice().reverse())
const EVENT_LABELS = { submitted: 'Submitted', received: 'Opened for review', approved: 'Counter-signed', returned: 'Returned' }
</script>

<template>
  <section class="training" aria-labelledby="training-title" data-testid="training-review">
    <h2 id="training-title" class="training__title">Instructor counter-sign</h2>
    <p class="training__hint">
      Offline file exchange between student and instructor. Roles and names are self-declared. A counter-signature
      shows that the holder of a key approved exactly this plan; it is not a legal signature or certification.
    </p>

    <div class="training__field">
      <span class="training__label"><label for="training-role">My training role</label><InfoPopover term="trainingRole" /></span>
      <select id="training-role" :value="role" data-testid="training-role" @change="onRole">
        <option value="none">Not used</option>
        <option value="student">Student</option>
        <option value="instructor">Instructor</option>
      </select>
    </div>

    <template v-if="role !== 'none'">
      <div class="training__field">
        <span class="training__label"><label for="training-name">My name</label><InfoPopover term="trainingName" /></span>
        <input id="training-name" type="text" maxlength="80" autocomplete="off" :value="training.data.name" data-testid="training-name" @change="onName">
      </div>
      <p v-if="blocker" role="status">{{ blocker }}</p>
      <p>Covers loading, fuel or energy, performance with its correction factors, weather and wind entries, the manual runway and the aircraft data. Fetched METAR or TAF text is not covered; copy values used from it into Weather.</p>
    </template>

    <template v-if="role === 'student'">
      <button type="button" :disabled="!allowed('submit')" data-testid="training-submit" @click="gateSave(submit)">Submit for review</button>
      <div class="training__file">
        <span class="training__label"><label for="training-decision-file">Open instructor decision</label><InfoPopover term="trainingDecisionFile" /></span>
        <input id="training-decision-file" type="file" accept=".json,application/json" data-testid="training-decision-file" @change="readFile($event, openDecision)">
      </div>
      <p v-if="decision?.body.comment" class="training__comment">Instructor comment: {{ decision.body.comment }}</p>
      <div v-if="status === 'untrusted' && decision" class="training__trust" data-testid="training-trust">
        <p>Ask {{ decision.body.instructor }} to read out the key shown on their device. It must be <strong>{{ review.fingerprint.value }}</strong>.</p>
        <div class="training__check">
          <label class="training__check"><input v-model="compared" type="checkbox"> I compared this key with my instructor in person</label>
          <InfoPopover term="trainingKeyCompare" />
        </div>
        <button type="button" :disabled="!compared" @click="run(() => training.trust(decision!))">Trust this instructor key</button>
      </div>
      <ul v-if="training.data.confirmedKeys.length" aria-label="Trusted instructor keys">
        <li v-for="key in training.data.confirmedKeys" :key="key.fingerprint">
          {{ key.name }} · {{ key.fingerprint }}
          <button type="button" @click="run(() => training.untrust(key.fingerprint))">Remove trust</button>
        </li>
      </ul>
    </template>

    <template v-if="role === 'instructor'">
      <label class="training__file">Open student submission
        <input type="file" accept=".json,application/json" data-testid="training-submission-file" @change="readFile($event, openSubmission)">
      </label>
      <p class="training__hint">Opening a submission replaces the entries and the saved manual runway on this device.</p>
      <p v-if="own && !decision" data-testid="training-own-submission">You submitted this plan from this device. Only a second device can counter-sign or return it.</p>
      <template v-else-if="record && !decision">
        <ul v-if="warnings.length" aria-label="Warnings on the reviewed plan">
          <li v-for="warning in warnings" :key="warning">{{ warning }}</li>
        </ul>
        <label class="training__field">Comment (required to return)
          <textarea v-model="comment" maxlength="500" data-testid="training-comment" />
        </label>
        <label class="training__check"><input v-model="reviewed" type="checkbox"> I reviewed Mass &amp; Balance and performance, including warnings and sources</label>
        <button type="button" :disabled="!allowed('approve') || !reviewed" data-testid="training-approve" @click="decide('approved')">Counter-sign</button>
        <button type="button" :disabled="!allowed('return')" data-testid="training-return" @click="decide('returned')">Return for changes</button>
      </template>
      <template v-else-if="decision">
        <p v-if="review.fingerprint.value" data-testid="training-own-key">Key of this decision: <strong>{{ review.fingerprint.value }}</strong></p>
        <button type="button" @click="saveDecision(decision)">Save decision file again</button>
      </template>
    </template>

    <p v-if="notice ?? training.error" class="training__notice" :data-kind="notice?.kind ?? 'error'" role="status" data-testid="training-notice">
      {{ notice?.text ?? training.error }}
    </p>

    <details v-if="audit.length" data-testid="training-audit">
      <summary>Review record ({{ audit.length }})</summary>
      <ul>
        <li v-for="(event, index) in audit" :key="index">
          {{ event.at.slice(0, 16).replace('T', ' ') }} UTC · {{ EVENT_LABELS[event.event] }} · student {{ event.student }}<template v-if="event.instructor"> · instructor {{ event.instructor }} · key {{ event.keyFingerprint }}</template> · plan {{ event.planDigest.slice(0, 12) }}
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
