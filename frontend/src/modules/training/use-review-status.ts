import { computed, ref, watch } from 'vue'
import type { TrainingPlan } from '@/core/domain/training-review.schema'
import { canonicalJson, reviewStatus, type ReviewStatus } from '@/core/logic/training-review'
import { keyFingerprint, sha256Hex, verifyDecision } from './signing'
import { useTrainingStore } from './training.store'
import { translate } from '@/shared/i18n/translate'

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
      case 'unreviewed': return translate('svc.review.unreviewed')
      case 'submitted': return translate('svc.review.submitted', { student: entry!.student, when: utc(entry!.submittedAt) })
      case 'returned': return translate('svc.review.returned', { instructor: body!.instructor, when: utc(body!.decidedAt) })
      case 'approved': return translate('svc.review.approved', { instructor: body!.instructor, student: entry!.student, when: utc(body!.decidedAt), key: verified.value!.fingerprint })
      case 'untrusted': return translate('svc.review.untrusted', { key: verified.value!.fingerprint })
      case 'own-signature': return translate('svc.review.ownSignature', { instructor: body!.instructor, student: entry!.student, when: utc(body!.decidedAt), key: verified.value!.fingerprint })
      case 'invalid': return translate('svc.review.invalid')
      case 'changed': return translate('svc.review.changed')
    }
  })

  return { record, status, label, planText, fingerprint: computed(() => verified.value?.fingerprint ?? null) }
}

export type Review = ReturnType<typeof useReviewStatus>
