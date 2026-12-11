import { z } from 'zod'
import { FlightPrepDraftSchema } from './flightprep-draft.schema'
import { HandoverFileSchema } from './handover.schema'
import { ManualRunwaySchema } from '../logic/manual-runway'

/**
 * Offline student → instructor review files and the local training record.
 *
 * Approval is never a stored flag: it is a signed decision over the digest of
 * one exact plan, and is re-derived from signature, trusted key and plan text.
 */
export const SUBMISSION_FORMAT = 'aerodash-training-submission' as const
export const DECISION_FORMAT = 'aerodash-training-decision' as const
export const MAX_TRAINING_FILE_BYTES = 2 * 1024 * 1024

export const TRAINING_ROLES = ['none', 'student', 'instructor'] as const
export type TrainingRole = (typeof TRAINING_ROLES)[number]

const personName = z.string().trim().min(1).max(80)
const digest = z.string().regex(/^[0-9a-f]{64}$/)
const shortText = z.string().max(40)
const freeText = z.string().max(500)

const content = HandoverFileSchema.shape

/** Pilot-entered POH corrections of one operation; headwind and slope travel with the entries. */
const manualCorrection = z.object({
  windFactor: freeText, windAddend: freeText, windSource: freeText,
  surfaceFactor: freeText, surfaceAddend: freeText, surfaceSource: freeText,
  slopeFactor: freeText, slopeAddend: freeText, slopeSource: freeText,
  groundOrder: z.enum(['surface-first', 'slope-first']),
  windOrder: z.enum(['after-ground', 'before-ground']),
}).strict()

/** Everything an instructor's decision covers. */
export const TrainingPlanSchema = z.object({
  aircraft: content.aircraft,
  massBalance: content.massBalance,
  entries: content.entries,
  weatherDetails: FlightPrepDraftSchema.shape.weatherDetails.unwrap(),
  windPanel: z.object({
    runwayHeading: shortText,
    windDirection: shortText,
    windSpeed: shortText,
    unit: shortText,
    gustSpeed: shortText.optional(),
    runwayReference: z.enum(['true', 'magnetic', 'not-stated']).optional(),
    windReference: z.enum(['true', 'magnetic', 'not-stated']).optional(),
    variation: shortText.optional(),
    variationDirection: z.enum(['E', 'W']).optional(),
  }).strict(),
  runway: ManualRunwaySchema.nullable(),
  manual: z.object({
    configuration: z.enum(['', 'basic', 's4', 's9']),
    corrections: z.object({ takeoff: manualCorrection, landing: manualCorrection }).strict(),
  }).strict(),
  /** Calculation-relevant aircraft profile data, compared verbatim between devices. */
  profile: z.record(z.string(), z.unknown()),
}).strict()
export type TrainingPlan = z.infer<typeof TrainingPlanSchema>

export const SubmissionFileSchema = z.object({
  format: z.literal(SUBMISSION_FORMAT),
  version: z.literal(1),
  submissionId: z.string().uuid(),
  student: personName,
  submittedAt: z.string().datetime(),
  plan: TrainingPlanSchema,
}).strict()
export type SubmissionFile = z.infer<typeof SubmissionFileSchema>

export const PublicKeySchema = z.object({
  kty: z.literal('EC'),
  crv: z.literal('P-256'),
  x: z.string().min(40).max(50),
  y: z.string().min(40).max(50),
}).strict()
export type PublicKey = z.infer<typeof PublicKeySchema>

export const DecisionBodySchema = z.object({
  submissionId: z.string().uuid(),
  planDigest: digest,
  registration: z.string().min(1).max(20),
  student: personName,
  instructor: personName,
  decision: z.enum(['approved', 'returned']),
  comment: z.string().max(500),
  /** Non-informational warnings on screen when the instructor decided. */
  warnings: z.array(z.string().max(500)).max(100),
  decidedAt: z.string().datetime(),
  appVersion: z.string().max(40),
}).strict()
export type DecisionBody = z.infer<typeof DecisionBodySchema>

export const DecisionFileSchema = z.object({
  format: z.literal(DECISION_FORMAT),
  version: z.literal(1),
  body: DecisionBodySchema,
  publicKey: PublicKeySchema,
  signature: z.string().min(80).max(120),
}).strict()
export type DecisionFile = z.infer<typeof DecisionFileSchema>

/** The current review of one aircraft's plan on this device. */
export const ReviewRecordSchema = z.object({
  submissionId: z.string().uuid(),
  student: personName,
  submittedAt: z.string().datetime(),
  /** Canonical text of the submitted plan. */
  planText: z.string().max(MAX_TRAINING_FILE_BYTES),
  decision: DecisionFileSchema.optional(),
  /** Submitted from this device, so this device may neither counter-sign nor return it. */
  own: z.boolean(),
}).strict()
export type ReviewRecord = z.infer<typeof ReviewRecordSchema>

export const AuditEventSchema = z.object({
  at: z.string().datetime(),
  event: z.enum(['submitted', 'received', 'approved', 'returned']),
  registration: z.string().max(20),
  submissionId: z.string().uuid(),
  student: personName,
  instructor: personName.optional(),
  planDigest: digest,
  keyFingerprint: z.string().max(100).optional(),
  comment: z.string().max(500).optional(),
}).strict()
export type AuditEvent = z.infer<typeof AuditEventSchema>

export const TrainingStoreSchema = z.object({
  version: z.literal(1),
  role: z.enum(TRAINING_ROLES),
  name: z.string().max(80),
  /** Public half of this device's signing key; the private key is a non-extractable key in IndexedDB. */
  ownKey: PublicKeySchema.optional(),
  /** Instructor keys the user compared: names and public-key fingerprints, no secrets. */
  confirmedKeys: z.array(z.object({ name: personName, fingerprint: z.string().max(100), addedAt: z.string().datetime() }).strict()).max(50),
  /** Keyed by registration. */
  reviews: z.record(z.string(), ReviewRecordSchema),
  audit: z.array(AuditEventSchema),
}).strict()
export type TrainingData = z.infer<typeof TrainingStoreSchema>
