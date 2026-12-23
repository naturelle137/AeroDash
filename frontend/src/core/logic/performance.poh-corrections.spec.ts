import { describe, expect, it } from 'vitest'
import { AircraftProfileSchema, PerformanceCorrectionsSchema, POH_SURFACE_CONDITIONS } from '../adapters/aircraft.schema'
import { SURFACE_CONDITIONS } from './manual-runway'
import {
  evaluatePohCorrections, hasPohCorrections, pohCoverage, pohReferences, usablePohCorrections,
  type PohConditions, type PohPhaseCorrections,
} from './performance.poh-corrections'
import { assessCorrectionSources, pohProfileCandidates, profileFacts, type ProfileFacts } from './performance.correction-sources'
import { testPohAircraft } from '../../../tests/fixtures/poh-aircraft'

// Synthetic wiring values; not POH data.
const rule = (percent: number, reference: string, appliesTo: 'ground-roll' | 'total' | 'all' = 'ground-roll', perUnits = 1) => ({ percent, perUnits, appliesTo, reference })
const phase: PohPhaseCorrections = {
  headwind: rule(-10, 'SYN p.1', 'total', 10),
  tailwind: rule(20, 'SYN p.2', 'total', 5),
  surfaces: [{ ...rule(15, 'SYN p.3'), perUnits: 1, condition: 'dry-short-grass' }, { ...rule(0, 'SYN p.3b'), perUnits: 1, condition: 'dry' }],
  uphill: rule(10, 'SYN p.4'),
  downhill: rule(-5, 'SYN p.5', 'ground-roll', 2),
}
const cond = (patch: Partial<PohConditions> = {}): PohConditions => ({ headwindKt: 0, slopePercent: 0, surfaceCondition: 'dry', surfaceType: 'paved', ...patch })
const base = { groundRoll: 400, distanceOver50ft: 700 }
const ALL = ['wind', 'surface', 'slope'] as const
function applied(result: ReturnType<typeof evaluatePohCorrections>) {
  if (result.status !== 'applied') throw new Error(result.reason)
  return result
}

describe('evaluatePohCorrections', () => {
  it('leaves distances unchanged without wind, slope or surface rule need', () => {
    const r = applied(evaluatePohCorrections('takeoff', phase, ALL, cond(), base))
    expect([r.groundRoll, r.distanceOver50ft, r.applied.length]).toEqual([400, 700, 1])
  })
  it('applies a total-distance headwind credit per n kt and leaves the roll', () => {
    const r = applied(evaluatePohCorrections('takeoff', phase, ['wind'], cond({ headwindKt: 20 }), base))
    expect(r.distanceOver50ft).toBeCloseTo(700 * 0.8, 9)
    expect(r.groundRoll).toBe(400)
    expect(r.rollBenefitIgnored.map((row) => row.reference)).toEqual(['SYN p.1'])
    expect(r.rollWithheldBy).toEqual([])
  })
  it('withholds the roll for a total-distance penalty instead of leaving it uncorrected', () => {
    const r = applied(evaluatePohCorrections('landing', phase, ['wind'], cond({ headwindKt: -10 }), base))
    expect(r.rollWithheldBy.map((row) => [row.name, row.reference])).toEqual([['tailwind', 'SYN p.2']])
    expect(r.rollBenefitIgnored).toEqual([])
  })
  it('scales roll and airborne part alike for an all-distances rule', () => {
    const all = { tailwind: rule(20, 'SYN all', 'all', 5), headwind: rule(-10, 'SYN hw', 'all', 10) }
    const tail = applied(evaluatePohCorrections('landing', all, ['wind'], cond({ headwindKt: -10 }), base))
    expect(tail.groundRoll).toBeCloseTo(400 * 1.4, 9)
    expect(tail.distanceOver50ft).toBeCloseTo(700 * 1.4, 9)
    expect(tail.rollWithheldBy).toEqual([])
    const head = applied(evaluatePohCorrections('takeoff', all, ['wind'], cond({ headwindKt: 20 }), base))
    expect(head.groundRoll).toBeCloseTo(400 * 0.8, 9)
    expect(head.distanceOver50ft).toBeCloseTo(700 * 0.8, 9)
    expect(head.rollBenefitIgnored).toEqual([])
  })
  it('combines all-distances, ground-roll and total rules without counting any twice', () => {
    const mixed = { ...phase, tailwind: rule(10, 'SYN all', 'all', 1), uphill: rule(20, 'SYN roll', 'ground-roll', 1) }
    const r = applied(evaluatePohCorrections('takeoff', mixed, ['wind', 'slope'], cond({ headwindKt: -1, slopePercent: 1 }), base))
    expect(r.groundRoll).toBeCloseTo(400 * 1.2 * 1.1, 9)
    expect(r.distanceOver50ft).toBeCloseTo((400 * 1.2 * 1.1) + 300 * 1.1, 9)
  })
  it('ignores a favourable slope total-distance rule for the roll and withholds an adverse one', () => {
    const total = { uphill: rule(10, 'SYN up', 'total', 1), downhill: rule(-5, 'SYN down', 'total', 1) }
    const take = applied(evaluatePohCorrections('takeoff', total, ['slope'], cond({ slopePercent: -1 }), base))
    expect(take.rollBenefitIgnored.map((row) => row.name)).toEqual(['downhill slope'])
    const adverse = applied(evaluatePohCorrections('takeoff', total, ['slope'], cond({ slopePercent: 1 }), base))
    expect(adverse.rollWithheldBy.map((row) => row.name)).toEqual(['uphill slope'])
    const landing = applied(evaluatePohCorrections('landing', total, ['slope'], cond({ slopePercent: 1 }), base))
    expect(landing.rollWithheldBy.map((row) => row.name)).toEqual(['uphill slope'])
  })
  it('applies tailwind percent per 5 kt', () => {
    const r = applied(evaluatePohCorrections('landing', phase, ['wind'], cond({ headwindKt: -10 }), base))
    expect(r.distanceOver50ft).toBeCloseTo(700 * 1.4, 9)
  })
  it('applies a ground-roll surface rule and keeps the airborne part', () => {
    const r = applied(evaluatePohCorrections('takeoff', phase, ['surface'], cond({ surfaceCondition: 'dry-short-grass', surfaceType: 'grass' }), base))
    expect(r.groundRoll).toBeCloseTo(460, 9)
    expect(r.distanceOver50ft).toBeCloseTo(760, 9)
    expect(r.applied[0]!.reference).toBe('SYN p.3')
  })
  it('combines rules on one distance multiplicatively', () => {
    const r = applied(evaluatePohCorrections('takeoff', phase, ALL, cond({ surfaceCondition: 'dry-short-grass', surfaceType: 'grass', slopePercent: 2 }), base))
    expect(r.groundRoll).toBeCloseTo(400 * 1.15 * 1.2, 9)
  })
  it('uses the downhill rule per 2 percent', () => {
    const r = applied(evaluatePohCorrections('takeoff', phase, ['slope'], cond({ slopePercent: -4 }), base))
    expect(r.groundRoll).toBeCloseTo(400 * 0.9, 9)
  })
  it('names a missing tailwind rule and never reads it as no correction', () => {
    const r = applied(evaluatePohCorrections('takeoff', { headwind: phase.headwind }, ['wind'], cond({ headwindKt: -5 }), base))
    expect(r.missing.map((m) => m.kind)).toEqual(['wind'])
    expect(r.applied).toEqual([])
  })
  it('does not credit an absent headwind rule and does not withhold', () => {
    const r = applied(evaluatePohCorrections('takeoff', { tailwind: phase.tailwind }, ['wind'], cond({ headwindKt: 8 }), base))
    expect(r.notCredited).toEqual(['headwind'])
    expect(r.missing).toEqual([])
  })
  it('treats a favourable slope without rule as uncredited and an adverse one as missing, per operation', () => {
    const only = { uphill: undefined, downhill: undefined }
    const t = (op: 'takeoff' | 'landing', slope: number) => applied(evaluatePohCorrections(op, { ...only, uphill: rule(5, 'x') , downhill: undefined }, ['slope'], cond({ slopePercent: slope }), base))
    expect(t('takeoff', -1).notCredited).toEqual(['favourable-slope'])
    expect(t('landing', -1).missing.map((m) => m.kind)).toEqual(['slope'])
    const d = (op: 'takeoff' | 'landing', slope: number) => applied(evaluatePohCorrections(op, { downhill: rule(-5, 'x') }, ['slope'], cond({ slopePercent: slope }), base))
    expect(d('landing', 1).notCredited).toEqual(['favourable-slope'])
    expect(d('takeoff', 1).missing.map((m) => m.kind)).toEqual(['slope'])
  })
  it('flags a surface without rule as missing, except dry paved', () => {
    const grass = applied(evaluatePohCorrections('takeoff', { surfaces: [{ ...rule(5, 'x'), perUnits: 1, condition: 'wet-grass' }] }, ['surface'], cond({ surfaceCondition: 'long-grass', surfaceType: 'grass' }), base))
    expect(grass.missing.map((m) => m.kind)).toEqual(['surface'])
    const dry = applied(evaluatePohCorrections('takeoff', { surfaces: [{ ...rule(5, 'x'), perUnits: 1, condition: 'wet-grass' }] }, ['surface'], cond(), base))
    expect(dry.missing).toEqual([])
    const wet = applied(evaluatePohCorrections('takeoff', { surfaces: [{ ...rule(5, 'x'), perUnits: 1, condition: 'wet-grass' }] }, ['surface'], cond({ surfaceCondition: 'wet' }), base))
    expect(wet.missing.map((m) => m.kind)).toEqual(['surface'])
  })
  it('ignores kinds that are not requested', () => {
    const r = applied(evaluatePohCorrections('takeoff', phase, [], cond({ headwindKt: -50, slopePercent: 9 }), base))
    expect(r.applied).toEqual([])
    expect(r.missing).toEqual([])
  })
  it('rejects a correction that drives the distance to zero', () => {
    const r = evaluatePohCorrections('takeoff', { headwind: rule(-50, 'x', 'total') }, ['wind'], cond({ headwindKt: 2 }), base)
    expect(r.status).toBe('invalid')
  })
})

describe('coverage and usability', () => {
  it('covers only entered kinds', () => {
    expect(pohCoverage(undefined)).toEqual({ wind: false, surface: false, slope: false })
    expect(pohCoverage({ uphill: rule(1, 'x') })).toEqual({ wind: false, surface: false, slope: true })
    expect(pohCoverage({ surfaces: [] })).toEqual({ wind: false, surface: false, slope: false })
    expect(pohCoverage({ tailwind: rule(1, 'x') }).wind).toBe(true)
    expect(hasPohCorrections({ takeoff: {} })).toBe(false)
    expect(hasPohCorrections({ landing: { downhill: rule(1, 'x') } })).toBe(true)
  })
  it('lists distinct references in entry order', () => {
    expect(pohReferences({ headwind: rule(-1, ' A '), tailwind: rule(1, 'A'), uphill: rule(1, 'B') })).toEqual(['A', 'B'])
  })

  const profile = (patch: Record<string, unknown> = {}) => AircraftProfileSchema.parse({
    ...testPohAircraft(), schemaVersion: 4, status: 'verified',
    verification: { verifiedOn: '2026-12-01', verifiedBy: 'SYN', pohRevision: 'Rev 3', sourceWeighingDate: '2026-01-01' },
    performanceCorrections: { takeoff: phase }, ...patch,
  })
  const now = new Date('2026-12-10T00:00:00Z')
  it('counts the corrections only for a Verified profile with a valid sign-off', () => {
    expect(usablePohCorrections(profile(), now)?.takeoff).toBeDefined()
    expect(usablePohCorrections(profile({ status: 'draft', verification: undefined }), now)).toBeNull()
    expect(usablePohCorrections(profile(), new Date('2027-06-01T00:00:00Z'))).toBeNull()
    expect(usablePohCorrections(profile({ performanceCorrections: undefined }), now)).toBeNull()
    expect(usablePohCorrections(profile({ performanceCorrections: { takeoff: {} } }), now)).toBeNull()
  })

  it('offers an aircraft-manual candidate that wins over generic estimates', () => {
    const facts = profileFacts(profile(), true, now)
    expect(facts.pohVerification).toEqual({ verifiedBy: 'SYN', pohRevision: 'Rev 3' })
    const candidates = pohProfileCandidates(facts)
    expect(candidates.map((c) => c.id)).toEqual(['profile-poh-wind', 'profile-poh-surface', 'profile-poh-slope'])
    expect(candidates.every((c) => c.document.kind === 'aircraft-manual' && c.operations.join() === 'takeoff')).toBe(true)
    const result = assessCorrectionSources(facts, { label: 'T 09', surface: { type: 'grass', condition: 'wet-grass' } })
    if (result.status !== 'assessed') throw new Error('blocked')
    const pick = (kind: string, op: string) => result.corrections.find((c) => c.correction === kind && c.operation === op)!
    expect(pick('surface', 'takeoff')).toMatchObject({ status: 'source-identified', selected: { id: 'profile-poh-surface' } })
    expect(pick('slope', 'takeoff').selected?.id).toBe('profile-poh-slope')
    // Landing has no entered rule, so the FSM take-off estimate cannot apply either and nothing is invented.
    expect(pick('wind', 'landing').status).toBe('unsupported')
  })
  it('yields no candidate for a Draft profile or without corrections', () => {
    expect(pohProfileCandidates({ id: 'p' } as ProfileFacts)).toEqual([])
    const draft = profileFacts(profile({ status: 'draft', verification: undefined }), true, now)
    expect(draft.pohCorrections).toBeUndefined()
    expect(assessCorrectionSources(draft, null)).toMatchObject({ status: 'blocked', reason: 'profile-draft' })
  })
})

describe('schema', () => {
  it('keeps the surface condition list identical to the runway condition model', () => {
    const model = new Set(Object.values(SURFACE_CONDITIONS).flatMap((list) => list.map((o) => o.value)))
    expect(new Set(POH_SURFACE_CONDITIONS)).toEqual(model)
  })
  const ok = { takeoff: phase }
  it('accepts the stated forms', () => { expect(PerformanceCorrectionsSchema.safeParse(ok).success).toBe(true) })
  it.each([
    ['missing reference', { takeoff: { uphill: { ...rule(1, ''), reference: '  ' } } }],
    ['headwind that lengthens', { takeoff: { headwind: rule(5, 'x') } }],
    ['tailwind that shortens', { takeoff: { tailwind: rule(-5, 'x') } }],
    ['unknown form (metres per knot)', { takeoff: { uphill: { ...rule(1, 'x'), metresPerKnot: 3 } } }],
    ['zero per-amount', { takeoff: { uphill: rule(1, 'x', 'ground-roll', 0) } }],
    ['unknown target', { takeoff: { uphill: { ...rule(1, 'x'), appliesTo: 'airborne' } } }],
    ['NaN percent', { takeoff: { uphill: rule(Number.NaN, 'x') } }],
    ['unknown condition', { takeoff: { surfaces: [{ ...rule(1, 'x'), condition: 'sand' }] } }],
    ['duplicate condition', { takeoff: { surfaces: [{ ...rule(1, 'x'), condition: 'dry' }, { ...rule(2, 'y'), condition: 'dry' }] } }],
    ['surface per not 1', { takeoff: { surfaces: [{ ...rule(1, 'x', 'ground-roll', 2), condition: 'dry' }] } }],
    ['unknown phase', { cruise: {} }],
  ])('rejects %s', (_, value) => { expect(PerformanceCorrectionsSchema.safeParse(value).success).toBe(false) })
  it('accepts the all-distances target and round-trips it through the profile schema', () => {
    const all = { takeoff: { tailwind: rule(10, 'x', 'all', 2) }, landing: { surfaces: [{ ...rule(5, 'y', 'all'), condition: 'dry' as const }] } }
    expect(PerformanceCorrectionsSchema.safeParse(all).success).toBe(true)
    const profileWithAll = AircraftProfileSchema.parse({ ...testPohAircraft(), schemaVersion: 4, performanceCorrections: all })
    expect(AircraftProfileSchema.parse(JSON.parse(JSON.stringify(profileWithAll))).performanceCorrections).toEqual(all)
  })
  it('round-trips through the profile schema and a v3 profile without corrections stays valid', () => {
    const withC = AircraftProfileSchema.parse({ ...testPohAircraft(), schemaVersion: 4, performanceCorrections: ok })
    expect(AircraftProfileSchema.parse(JSON.parse(JSON.stringify(withC))).performanceCorrections).toEqual(ok)
    expect(AircraftProfileSchema.parse({ ...testPohAircraft(), schemaVersion: 3 }).performanceCorrections).toBeUndefined()
  })
})
