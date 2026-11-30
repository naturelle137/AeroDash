import { describe, expect, it } from 'vitest'
import {
  isWeighingReportValidOn,
  selectActiveWeighingReport,
  weighingSelectionReason,
} from './weighing-report-selection'
import { evaluateVerificationFreshness } from './profile-verification'

const r = (validFrom: string) => ({ validFrom })

describe('selectActiveWeighingReport', () => {
  it('selects the latest report on or before today', () => {
    const reports = [r('2025-01-01'), r('2026-03-01'), r('2026-06-01')]
    expect(selectActiveWeighingReport(reports, '2026-03-01')).toMatchObject({ status: 'active', validFrom: '2026-03-01' })
    expect(selectActiveWeighingReport(reports, '2026-02-28')).toMatchObject({ validFrom: '2025-01-01' })
  })

  it('never selects a future report', () => {
    const sel = selectActiveWeighingReport([r('2025-01-01'), r('2999-01-01')], '2026-03-01')
    expect(sel).toMatchObject({ status: 'active', validFrom: '2025-01-01' })
  })

  it('reports the earliest start when all reports are in the future', () => {
    const sel = selectActiveWeighingReport([r('2027-05-01'), r('2027-02-01')], '2026-03-01')
    expect(sel).toEqual({ status: 'not-yet-valid', firstValidFrom: '2027-02-01' })
    expect(weighingSelectionReason(sel as never)).toContain('2027-02-01')
  })

  it('fails closed on equal latest dates, empty lists and invalid dates', () => {
    expect(selectActiveWeighingReport([r('2026-01-01'), r('2026-01-01')], '2026-03-01').status).toBe('ambiguous')
    expect(selectActiveWeighingReport([], '2026-03-01').status).toBe('none')
    expect(selectActiveWeighingReport([r('2026-02-30'), r('2025-01-01')], '2026-03-01').status).toBe('invalid-date')
    expect(selectActiveWeighingReport([r('x')], '2026-03-01').status).toBe('invalid-date')
    expect(selectActiveWeighingReport([r('2026-01-01')], 'bad').status).toBe('invalid-date')
  })

  it('is independent of input order', () => {
    const a = selectActiveWeighingReport([r('2026-01-01'), r('2025-01-01')], '2026-03-01')
    const b = selectActiveWeighingReport([r('2025-01-01'), r('2026-01-01')], '2026-03-01')
    expect(a).toEqual(b)
  })

  it('isWeighingReportValidOn compares UTC calendar dates', () => {
    expect(isWeighingReportValidOn('2026-03-01', '2026-03-01')).toBe(true)
    expect(isWeighingReportValidOn('2026-03-02', '2026-03-01')).toBe(false)
    expect(isWeighingReportValidOn('nope', '2026-03-01')).toBe(false)
  })
})

describe('verification freshness with future reports', () => {
  const profile = {
    status: 'verified' as const,
    verification: { verifiedOn: '2026-01-10', verifiedBy: 'T', pohRevision: 'Synthetic', sourceWeighingDate: '2025-01-01' },
    weighingReports: [r('2025-01-01'), r('2026-03-01')],
  }
  it('stays fresh while the newer report is in the future', () => {
    expect(evaluateVerificationFreshness(profile, new Date('2026-02-01T12:00:00Z')).state).toBe('fresh')
  })
  it('becomes expired-source-changed once the future report is valid', () => {
    expect(evaluateVerificationFreshness(profile, new Date('2026-03-01T00:00:00Z')).state).toBe('expired-source-changed')
  })
  it('is expired-source-changed when every report is in the future', () => {
    const p = { ...profile, weighingReports: [r('2027-01-01')] }
    expect(evaluateVerificationFreshness(p, new Date('2026-02-01T00:00:00Z')).state).toBe('expired-source-changed')
  })
})
