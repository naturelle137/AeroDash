import {
  DecisionFileSchema,
  MAX_TRAINING_FILE_BYTES,
  SubmissionFileSchema,
  type DecisionFile,
  type SubmissionFile,
  type TrainingRole,
} from '../domain/training-review.schema'

/** JSON with sorted keys and no `undefined`, so equal data always gives equal text. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) =>
    item !== null && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : item)
}

/** Local bookkeeping that differs between two devices holding the same aircraft data. */
const NON_CALCULATION_PROFILE_FIELDS = ['id', 'ownerId', 'shareCode', 'status', 'verification', 'checklists', 'passengerProfiles']

/** Excluding rather than listing fields keeps any future calculation input covered. */
export function reviewedProfile(profile: object): Record<string, unknown> {
  return JSON.parse(canonicalJson(Object.fromEntries(
    Object.entries(profile).filter(([key]) => !NON_CALCULATION_PROFILE_FIELDS.includes(key)),
  ))) as Record<string, unknown>
}

export type ReviewStatus =
  | 'unreviewed'
  | 'submitted'
  | 'returned'
  | 'approved'
  | 'untrusted'
  | 'own-signature'
  | 'invalid'
  | 'changed'

export interface ReviewStatusInput {
  /** Canonical text of the plan on screen. */
  currentPlanText: string
  record: { planText: string; decision?: { body: { decision: 'approved' | 'returned' } } } | null
  /** Signature and signed digest match the stored plan; `null` while still checking. */
  signatureValid: boolean | null
  /** The signing key was explicitly trusted on this device. */
  keyTrusted: boolean
  /** The decision was signed with this device's own key. */
  ownKey: boolean
}

/** `approved` requires all of: same plan, valid signature, a trusted key of another device. */
export function reviewStatus({ currentPlanText, record, signatureValid, keyTrusted, ownKey }: ReviewStatusInput): ReviewStatus {
  if (!record) return 'unreviewed'
  if (record.planText !== currentPlanText) return 'changed'
  if (!record.decision) return 'submitted'
  if (signatureValid === null) return 'submitted'
  if (!signatureValid) return 'invalid'
  if (record.decision.body.decision === 'returned') return 'returned'
  if (ownKey) return 'own-signature'
  return keyTrusted ? 'approved' : 'untrusted'
}

export type ReviewAction = 'submit' | 'approve' | 'return'

/**
 * Submit → review → counter-sign / return. Only a student submits; only an
 * instructor decides, once per submission and never on one made on the same
 * device. A changed plan can still be returned, never approved.
 */
export function canAct(role: TrainingRole, action: ReviewAction, status: ReviewStatus, decided: boolean, own: boolean): boolean {
  if (action === 'submit') return role === 'student' && !(status === 'submitted' || status === 'approved')
  if (role !== 'instructor' || status === 'unreviewed' || decided || own) return false
  return action === 'return' || status === 'submitted'
}

type Parsed<T> = { readonly ok: true; readonly file: T } | { readonly ok: false; readonly error: string }

function parseJson(text: string): unknown {
  if (new TextEncoder().encode(text).byteLength > MAX_TRAINING_FILE_BYTES) return undefined
  try { return JSON.parse(text) as unknown } catch { return undefined }
}

export function parseSubmissionFile(text: string): Parsed<SubmissionFile> {
  const parsed = SubmissionFileSchema.safeParse(parseJson(text))
  return parsed.success ? { ok: true, file: parsed.data } : { ok: false, error: 'This is not a valid AeroDash submission file.' }
}

export function parseDecisionFile(text: string): Parsed<DecisionFile> {
  const parsed = DecisionFileSchema.safeParse(parseJson(text))
  return parsed.success ? { ok: true, file: parsed.data } : { ok: false, error: 'This is not a valid AeroDash review decision file.' }
}
