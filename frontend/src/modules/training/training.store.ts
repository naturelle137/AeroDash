import { defineStore } from 'pinia'
import { ref, toRaw } from 'vue'
import {
  TrainingStoreSchema,
  type AuditEvent,
  type DecisionBody,
  type DecisionFile,
  type SubmissionFile,
  type TrainingData,
  type TrainingRole,
} from '@/core/domain/training-review.schema'
import { canonicalJson } from '@/core/logic/training-review'
import { loadSigningKey, loadOrCreateSigningKey } from './key-store'
import { keyFingerprint, sha256Hex, signDecision, verifyDecision } from './signing'

/** Erased by "Delete all local data" through the shared `aerodash` prefix. */
export const TRAINING_STORAGE_KEY = 'aerodash.training.v1'

const empty = (): TrainingData => ({ version: 1, role: 'none', name: '', confirmedKeys: [], reviews: {}, audit: [] })

export const useTrainingStore = defineStore('training', () => {
  const data = ref<TrainingData>(empty())
  const error = ref<string | null>(null)
  /** An unreadable record is kept untouched until the user erases or replaces local data. */
  let readOnly = false

  /** Also run after another tab wrote or all local data was deleted. */
  function load(): void {
    try {
      const raw = localStorage.getItem(TRAINING_STORAGE_KEY)
      data.value = raw === null ? empty() : TrainingStoreSchema.parse(JSON.parse(raw))
      readOnly = false
      error.value = null
    } catch {
      data.value = empty()
      readOnly = true
      error.value = 'The saved training record cannot be read. It was not used; no plan counts as counter-signed.'
    }
  }
  load()

  /** Throws when the record cannot be persisted, so no action reports success without a stored record. */
  function save(next: TrainingData): void {
    if (readOnly) throw new Error(error.value ?? 'Training record is read-only.')
    try {
      localStorage.setItem(TRAINING_STORAGE_KEY, JSON.stringify(TrainingStoreSchema.parse(next)))
    } catch {
      throw new Error('Could not save the training record on this device.')
    }
    data.value = next
  }
  /** Read before every change, so a second tab cannot overwrite the other's record. */
  function snapshot(): TrainingData {
    load()
    return structuredClone(toRaw(data.value))
  }

  function setProfile(role: TrainingRole, name: string): void {
    save({ ...snapshot(), role, name: name.slice(0, 80) })
  }

  function actorName(): string {
    load()
    const name = data.value.name.trim()
    if (!name) throw new Error('Enter your name first.')
    return name
  }

  async function submit(plan: SubmissionFile['plan']): Promise<SubmissionFile> {
    const file: SubmissionFile = {
      format: 'aerodash-training-submission', version: 1, submissionId: crypto.randomUUID(),
      student: actorName(), submittedAt: new Date().toISOString(), plan,
    }
    await store(file, 'submitted')
    return file
  }

  /** The instructor's copy of a submission, or the student's own submission. */
  async function store(file: SubmissionFile, event: 'submitted' | 'received'): Promise<void> {
    const planText = canonicalJson(file.plan)
    const planDigest = await sha256Hex(planText)
    const next = snapshot()
    const registration = file.plan.aircraft.registration
    // Switching the role does not make one's own submission someone else's.
    const own = event === 'submitted'
      || next.audit.some((e) => e.event === 'submitted' && (e.submissionId === file.submissionId || e.planDigest === planDigest))
    next.reviews[registration] = { submissionId: file.submissionId, student: file.student, submittedAt: file.submittedAt, planText, own }
    next.audit.push({ at: new Date().toISOString(), event, registration, submissionId: file.submissionId, student: file.student, planDigest })
    save(next)
  }

  function auditOf(file: DecisionFile, fingerprint: string): AuditEvent {
    const { body } = file
    return {
      at: body.decidedAt, event: body.decision, registration: body.registration, submissionId: body.submissionId,
      student: body.student, instructor: body.instructor, planDigest: body.planDigest, keyFingerprint: fingerprint,
      ...(body.comment ? { comment: body.comment } : {}),
    }
  }

  async function decide(registration: string, decision: DecisionBody['decision'], comment: string, warnings: string[]): Promise<DecisionFile> {
    const instructor = actorName()
    const record = data.value.reviews[registration]
    if (!record || record.decision) throw new Error('There is no open submission for this aircraft.')
    if (record.own) throw new Error('You submitted this plan from this device. Only a second device can counter-sign or return it.')
    const signingKey = await loadOrCreateSigningKey()
    const file = await signDecision({
      submissionId: record.submissionId, planDigest: await sha256Hex(record.planText), registration,
      student: record.student, instructor, decision, comment: comment.trim().slice(0, 500),
      warnings: warnings.slice(0, 100).map((w) => w.slice(0, 500)),
      decidedAt: new Date().toISOString(), appVersion: __APP_VERSION__,
    }, signingKey)
    const fingerprint = await keyFingerprint(file.publicKey)
    const next = snapshot()
    next.ownKey = signingKey.publicKey
    next.reviews[registration] = { ...next.reviews[registration]!, decision: file }
    next.audit.push(auditOf(file, fingerprint))
    save(next)
    return file
  }

  /** Accepts a decision only for the submission made here, with a valid signature, newest first. */
  async function receiveDecision(file: DecisionFile): Promise<void> {
    const registration = file.body.registration
    const record = data.value.reviews[registration]
    if (!record || record.submissionId !== file.body.submissionId || await sha256Hex(record.planText) !== file.body.planDigest) {
      throw new Error('This decision does not belong to the plan submitted from this device.')
    }
    if (!await verifyDecision(file)) throw new Error('The signature is not valid: the file was altered or damaged.')
    if (record.decision && record.decision.body.decidedAt >= file.body.decidedAt) {
      throw new Error('A newer or identical decision is already recorded.')
    }
    const fingerprint = await keyFingerprint(file.publicKey)
    const next = snapshot()
    next.reviews[registration] = { ...next.reviews[registration]!, decision: file }
    next.audit.push(auditOf(file, fingerprint))
    save(next)
  }

  /** The user's statement that they compared this fingerprint with the instructor. Never one's own key. */
  async function trust(file: DecisionFile): Promise<void> {
    const fingerprint = await keyFingerprint(file.publicKey)
    for (const own of [data.value.ownKey, (await loadSigningKey())?.publicKey]) {
      if (own && await keyFingerprint(own) === fingerprint) throw new Error('A key made on this device cannot approve your own plan.')
    }
    const next = snapshot()
    next.confirmedKeys = [...next.confirmedKeys.filter((t) => t.fingerprint !== fingerprint), { name: file.body.instructor, fingerprint, addedAt: new Date().toISOString() }]
    save(next)
  }

  function untrust(fingerprint: string): void {
    const next = snapshot()
    next.confirmedKeys = next.confirmedKeys.filter((t) => t.fingerprint !== fingerprint)
    save(next)
  }

  return { data, error, load, setProfile, submit, receive: (file: SubmissionFile) => store(file, 'received'), decide, receiveDecision, trust, untrust }
})
