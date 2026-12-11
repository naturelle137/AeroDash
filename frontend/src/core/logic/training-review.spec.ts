import { describe, expect, it } from 'vitest'
import { canAct, canonicalJson, parseDecisionFile, parseSubmissionFile, reviewedProfile, reviewStatus, type ReviewStatus } from './training-review'
import { MAX_TRAINING_FILE_BYTES } from '../domain/training-review.schema'

const approved = { planText: 'plan', decision: { body: { decision: 'approved' as const } } }
const base = { currentPlanText: 'plan', record: approved, signatureValid: true, keyTrusted: true, ownKey: false }

describe('reviewStatus', () => {
  it('is approved only for the same plan, a valid signature and a trusted key', () => {
    expect(reviewStatus(base)).toBe('approved')
    expect(reviewStatus({ ...base, currentPlanText: 'edited' })).toBe('changed')
    expect(reviewStatus({ ...base, signatureValid: false })).toBe('invalid')
    expect(reviewStatus({ ...base, signatureValid: null })).toBe('submitted')
    expect(reviewStatus({ ...base, keyTrusted: false })).toBe('untrusted')
    expect(reviewStatus({ ...base, ownKey: true })).toBe('own-signature')
  })

  it('never approves without a record or a decision', () => {
    expect(reviewStatus({ ...base, record: null })).toBe('unreviewed')
    expect(reviewStatus({ ...base, record: { planText: 'plan' } })).toBe('submitted')
    expect(reviewStatus({ ...base, record: { planText: 'plan', decision: { body: { decision: 'returned' } } } })).toBe('returned')
  })
})

describe('canAct', () => {
  const states: ReviewStatus[] = ['unreviewed', 'submitted', 'returned', 'approved', 'untrusted', 'invalid', 'changed']

  it('lets only a student submit, and not while a submission or approval stands', () => {
    expect(states.filter((s) => canAct('student', 'submit', s, false, false))).toEqual(['unreviewed', 'returned', 'untrusted', 'invalid', 'changed'])
    for (const state of states) {
      expect(canAct('instructor', 'submit', state, false, false)).toBe(false)
      expect(canAct('none', 'submit', state, false, false)).toBe(false)
    }
  })

  it('lets only an instructor counter-sign, exactly the submitted plan, once', () => {
    expect(states.filter((s) => canAct('instructor', 'approve', s, false, false))).toEqual(['submitted'])
    expect(canAct('student', 'approve', 'submitted', false, false)).toBe(false)
    expect(canAct('none', 'approve', 'submitted', false, false)).toBe(false)
    expect(canAct('instructor', 'approve', 'submitted', true, false)).toBe(false)
  })

  it('lets nobody decide a submission made on the same device', () => {
    for (const state of states) {
      expect(canAct('instructor', 'approve', state, false, true)).toBe(false)
      expect(canAct('instructor', 'return', state, false, true)).toBe(false)
    }
  })

  it('lets an instructor return a changed plan but nothing that was never submitted', () => {
    expect(canAct('instructor', 'return', 'changed', false, false)).toBe(true)
    expect(canAct('instructor', 'return', 'unreviewed', false, false)).toBe(false)
    expect(canAct('student', 'return', 'submitted', false, false)).toBe(false)
  })
})

describe('plan canonicalisation', () => {
  it('ignores key order and undefined values', () => {
    expect(canonicalJson({ b: 1, a: { d: undefined, c: [2, 1] } })).toBe(canonicalJson({ a: { c: [2, 1] }, b: 1 }))
  })

  it('drops device bookkeeping but keeps calculation data and unknown future fields', () => {
    expect(reviewedProfile({ id: 'x', ownerId: null, status: 'draft', verification: {}, checklists: [], registration: 'D-TEST', weighingReports: [{ basicEmptyMass: 600 }], futureInput: 1 }))
      .toEqual({ registration: 'D-TEST', weighingReports: [{ basicEmptyMass: 600 }], futureInput: 1 })
  })
})

describe('review file parsing', () => {
  it.each(['', 'not json', '{}', '{"format":"aerodash-training-decision","approved":true}'])('rejects %j', (text) => {
    expect(parseSubmissionFile(text).ok).toBe(false)
    expect(parseDecisionFile(text).ok).toBe(false)
  })

  it('rejects oversize input before parsing', () => {
    expect(parseDecisionFile(' '.repeat(MAX_TRAINING_FILE_BYTES + 1)).ok).toBe(false)
  })
})
