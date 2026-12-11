import { computed, ref, watch } from 'vue'
import type { TrainingPlan } from '@/core/domain/training-review.schema'
import { canonicalJson, reviewStatus, type ReviewStatus } from '@/core/logic/training-review'
import { keyFingerprint, sha256Hex, verifyDecision } from './signing'
import { useTrainingStore } from './training.store'

/**
 * Review state of the plan on screen. The plan comparison is synchronous, so an
 * edit withdraws "counter-signed" at once; only the signature check is awaited,
 * and until it answers nothing counts as approved.
 */
export function useReviewStatus(plan: () => TrainingPlan | null, registration: () => string | null) {
  const training = useTrainingStore()
  const record = computed(() => {
    const key = registration()
    return key ? training.data.reviews[key] ?? null : null
  })
  const planText = computed(() => {
    const current = plan()
    return current ? canonicalJson(current) : ''
  })

  const checked = ref<{ signature: string; valid: boolean; fingerprint: string; own: boolean } | null>(null)
  watch(record, async (value) => {
    const decision = value?.decision
    checked.value = null
    if (!decision) return
    const own = training.data.ownKey
    const result = {
      signature: decision.signature,
      valid: await verifyDecision(decision) && await sha256Hex(value.planText) === decision.body.planDigest
        && decision.body.submissionId === value.submissionId,
      fingerprint: await keyFingerprint(decision.publicKey),
      own: !!own && await keyFingerprint(own) === await keyFingerprint(decision.publicKey),
    }
    if (record.value === value) checked.value = result
  }, { immediate: true })

  const verified = computed(() => checked.value && checked.value.signature === record.value?.decision?.signature ? checked.value : null)
  const status = computed<ReviewStatus>(() => reviewStatus({
    currentPlanText: planText.value,
    record: record.value,
    signatureValid: verified.value?.valid ?? null,
    keyTrusted: !!verified.value && training.data.confirmedKeys.some((t) => t.fingerprint === verified.value!.fingerprint),
    // Whatever the role: a signature made here never counts as counter-signed here.
    ownKey: !!verified.value?.own,
  }))

  const utc = (iso: string) => `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`
  const label = computed(() => {
    const entry = record.value
    const body = entry?.decision?.body
    switch (status.value) {
      case 'unreviewed': return 'UNREVIEWED: not submitted to an instructor. Not approved.'
      case 'submitted': return `SUBMITTED by ${entry!.student} on ${utc(entry!.submittedAt)}, awaiting instructor review. Not approved.`
      case 'returned': return `RETURNED FOR CHANGES by ${body!.instructor} on ${utc(body!.decidedAt)}. Not approved.`
      case 'approved': return `COUNTER-SIGNED by ${body!.instructor} for ${entry!.student} on ${utc(body!.decidedAt)} (key ${verified.value!.fingerprint}).`
      case 'untrusted': return `NOT APPROVED: signed with a key this device does not trust (${verified.value!.fingerprint}).`
      case 'own-signature': return `SIGNED ON THIS DEVICE by ${body!.instructor} for ${entry!.student} on ${utc(body!.decidedAt)} (key ${verified.value!.fingerprint}). Counts only on the student's device; not counter-signed here.`
      case 'invalid': return 'NOT APPROVED: the stored signature does not match the stored plan.'
      case 'changed': return 'NOT APPROVED: the plan differs from the one submitted.'
    }
  })

  return { record, status, label, planText, fingerprint: computed(() => verified.value?.fingerprint ?? null) }
}

export type Review = ReturnType<typeof useReviewStatus>
