import { describe, expect, it } from 'vitest'
import { decisionView, type DecisionViewInput, type RunwayInput } from './decision-view'
import { envelopeLimitsAtMass } from './mb.envelope'

// Synthetic envelope: not an aircraft value.
const ARM_ENVELOPE = [
  { armOrMoment: 0.8, mass: 500 },
  { armOrMoment: 0.8, mass: 700 },
  { armOrMoment: 1.0, mass: 1000 },
  { armOrMoment: 1.2, mass: 1000 },
  { armOrMoment: 1.2, mass: 500 },
]
const MOMENT_ENVELOPE = [
  { armOrMoment: 400, mass: 500 },
  { armOrMoment: 560, mass: 700 },
  { armOrMoment: 1000, mass: 1000 },
  { armOrMoment: 1200, mass: 1000 },
  { armOrMoment: 600, mass: 500 },
]
const cg = (arm: number, mass: number) => ({ arm, moment: arm * mass })
const ok = <T extends object>(value: T) => ({ status: 'ok' as const, ...value })
const gone = (label: string, anchor = 'x') => ({ status: 'missing' as const, input: { label, anchor } })

describe('envelopeLimitsAtMass', () => {
  it('cuts an arm envelope at the mass, including a sloped forward edge', () => {
    const at850 = envelopeLimitsAtMass(ARM_ENVELOPE, 'arm', 850, cg(1.0, 850))!
    expect(at850.forwardArm).toBeCloseTo(0.9, 12)
    expect(at850.aftArm).toBeCloseTo(1.2, 12)
    expect(at850.inside).toBe(true)
    const low = envelopeLimitsAtMass(ARM_ENVELOPE, 'arm', 600, cg(1.0, 600))!
    expect(low.forwardArm).toBeCloseTo(0.8, 12)
  })
  it('returns arm limits for a moment envelope', () => {
    const limits = envelopeLimitsAtMass(MOMENT_ENVELOPE, 'moment', 850, cg(0.9, 850))!
    expect(limits.forwardArm).toBeCloseTo((560 + (1000 - 560) * (850 - 700) / 300) / 850, 9)
    expect(limits.aftArm).toBeCloseTo((600 + (1200 - 600) * (850 - 500) / 500) / 850, 9)
  })
  it('keeps the exact top mass inside the envelope', () => {
    const top = envelopeLimitsAtMass(ARM_ENVELOPE, 'arm', 1000, cg(1.1, 1000))!
    expect(top.inside).toBe(true)
    expect(top.forwardArm).toBeCloseTo(1.0, 6)
    expect(top.aftArm).toBeCloseTo(1.2, 6)
  })
  it('returns null for a mass outside the envelope range', () => {
    expect(envelopeLimitsAtMass(ARM_ENVELOPE, 'arm', 1000.5, cg(1.1, 1000.5))).toBeNull()
    expect(envelopeLimitsAtMass(ARM_ENVELOPE, 'arm', 499, cg(1.1, 499))).toBeNull()
    expect(envelopeLimitsAtMass(ARM_ENVELOPE, 'arm', Number.NaN, cg(1.1, 800))).toBeNull()
  })
  it('flags a CG beyond the limits and still reports the limits', () => {
    const fwd = envelopeLimitsAtMass(ARM_ENVELOPE, 'arm', 850, cg(0.85, 850))!
    expect(fwd.inside).toBe(false)
    expect(fwd.forwardArm).toBeCloseTo(0.9, 12)
  })
  it('uses the interval that holds the CG of a non-convex envelope', () => {
    // U shape: two legs 0.8–1.0 and 1.4–1.6 at mass 700–900, joined below 600.
    const u = [
      { armOrMoment: 0.8, mass: 500 }, { armOrMoment: 0.8, mass: 900 }, { armOrMoment: 1.0, mass: 900 },
      { armOrMoment: 1.0, mass: 600 }, { armOrMoment: 1.4, mass: 600 }, { armOrMoment: 1.4, mass: 900 },
      { armOrMoment: 1.6, mass: 900 }, { armOrMoment: 1.6, mass: 500 },
    ]
    const left = envelopeLimitsAtMass(u, 'arm', 800, cg(0.9, 800))!
    expect([left.forwardArm, left.aftArm, left.inside]).toEqual([0.8, 1.0, true])
    const right = envelopeLimitsAtMass(u, 'arm', 800, cg(1.5, 800))!
    expect([right.forwardArm, right.aftArm, right.inside]).toEqual([1.4, 1.6, true])
    const notch = envelopeLimitsAtMass(u, 'arm', 800, cg(1.2, 800))!
    expect([notch.forwardArm, notch.aftArm, notch.inside]).toEqual([0.8, 1.6, false])
    const below = envelopeLimitsAtMass(u, 'arm', 550, cg(1.2, 550))!
    expect(below.inside).toBe(true)
  })
})

const runway = (over: Partial<RunwayInput> = {}): RunwayInput => ({
  id: 'runway-24', title: 'Runway 24', caption: ['Mass 900 kg'],
  takeoffRoll: ok({ distanceM: 300 }), takeoffDistance: ok({ distanceM: 480 }),
  landingDistance: ok({ distanceM: 450 }), landingRoll: ok({ distanceM: 250 }),
  tora: ok({ distanceM: 600 }), toda: { distanceM: 650 }, lda: ok({ distanceM: 500 }), ...over,
})
const input = (over: Partial<DecisionViewInput> = {}): DecisionViewInput => ({
  load: {
    takeoff: ok({ point: { massKg: 900, armM: 1.0, momentKgM: 900 } }),
    landing: ok({ point: { massKg: 850, armM: 1.0, momentKgM: 850 } }),
    mtomKg: 1000, mlmKg: null, envelope: ARM_ENVELOPE, graphType: 'arm', burnPathInside: ok({ inside: true }),
  },
  fuel: { usable: ok({ usableKg: 80 }), required: ok({ requiredKg: 60, reserveMinutes: 45 }) },
  runways: [runway()],
  ...over,
})
const rowsOf = (view: ReturnType<typeof decisionView>, block: string) => view.blocks.find((b) => b.id === block)!.rows

describe('decisionView load block', () => {
  it('pairs TOM with MTOM and landing mass with MTOM when the profile has no MLM', () => {
    const rows = rowsOf(decisionView(input()), 'load')
    expect(rows[0]).toMatchObject({ kind: 'pair', limitLabel: 'MTOM', value: 900, limit: 1000, margin: 100, failing: false })
    expect(rows[1]).toMatchObject({ kind: 'pair', limitLabel: 'MTOM', value: 850, limit: 1000, failing: false })
  })
  it('uses MLM for the landing mass when stated and fails above it', () => {
    const base = input()
    const rows = rowsOf(decisionView(input({ load: { ...base.load, mlmKg: 800 } })), 'load')
    expect(rows[1]).toMatchObject({ limitLabel: 'MLM', limit: 800, margin: -50, failing: true })
    expect(rows[0]).toMatchObject({ failing: false })
  })
  it('fails TOM above MTOM with the exceedance as margin', () => {
    const base = input()
    const load = { ...base.load, takeoff: ok({ point: { massKg: 1058, armM: 1.1, momentKgM: 1163.8 } }) }
    expect(rowsOf(decisionView(input({ load })), 'load')[0]).toMatchObject({ margin: -58, failing: true })
  })
  it('reports the CG with the limits at its own mass, takeoff and landing apart', () => {
    const [, , takeoff, landing] = rowsOf(decisionView(input()), 'load')
    expect(takeoff).toMatchObject({ kind: 'cg', massKg: 900, failing: false })
    expect((takeoff as { forwardLimitM: number }).forwardLimitM).toBeCloseTo(0.9333333, 6)
    expect((landing as { forwardLimitM: number }).forwardLimitM).toBeCloseTo(0.9, 12)
    expect((landing as { margin: number }).margin).toBeCloseTo(0.1, 12)
  })
  it('fails a CG ahead of the forward limit by its distance', () => {
    const base = input()
    const load = { ...base.load, landing: ok({ point: { massKg: 850, armM: 0.85, momentKgM: 722.5 } }) }
    expect(rowsOf(decisionView(input({ load })), 'load')[3]).toMatchObject({ kind: 'cg', failing: true })
    expect((rowsOf(decisionView(input({ load })), 'load')[3] as { margin: number }).margin).toBeCloseTo(-0.05, 12)
  })
  it('judges a moment envelope by moment and reports arm limits', () => {
    const base = input()
    const load = { ...base.load, envelope: MOMENT_ENVELOPE, graphType: 'moment' as const }
    const row = rowsOf(decisionView(input({ load })), 'load')[3] as { failing: boolean; forwardLimitM: number }
    expect(row.failing).toBe(false)
    expect(row.forwardLimitM).toBeCloseTo((560 + (440 * 150) / 300) / 850, 9)
  })
  it('names a mass beyond the envelope range as missing', () => {
    const base = input()
    const load = { ...base.load, landing: ok({ point: { massKg: 400, armM: 1.0, momentKgM: 400 } }) }
    expect(rowsOf(decisionView(input({ load })), 'load')[3]).toMatchObject({ kind: 'missing', input: { label: 'mass within the envelope range' } })
  })
  it('turns the burn path to empty tanks into a statement row', () => {
    const base = input()
    const load = { ...base.load, burnPathInside: ok({ inside: false }) }
    expect(rowsOf(decisionView(input({ load })), 'load')[4]).toMatchObject({ kind: 'burn-path', inside: false, failing: true })
  })
  it('reads missing for every row that needs the trip arrival', () => {
    const base = input()
    const load = { ...base.load, landing: gone('trip fuel', 'prep-card-fuel'), burnPathInside: gone('burn sequence') }
    const rows = rowsOf(decisionView(input({ load })), 'load')
    expect(rows.map((r) => r.kind)).toEqual(['pair', 'missing', 'cg', 'missing', 'missing'])
    expect(rows[1]).toMatchObject({ input: { label: 'trip fuel', anchor: 'prep-card-fuel' } })
  })
})

describe('decisionView fuel block', () => {
  it('compares usable fuel with trip plus reserve and names the reserve minutes', () => {
    const block = decisionView(input()).blocks[1]!
    expect(block.rows[0]).toMatchObject({ value: 80, limit: 60, margin: 20, failing: false, limitLabel: 'trip + reserve' })
    expect(block.caption).toEqual(['Reserve: 45 min'])
  })
  it('fails by the shortfall', () => {
    const fuel = { usable: ok({ usableKg: 54 }), required: ok({ requiredKg: 60, reserveMinutes: 30 }) }
    expect(decisionView(input({ fuel })).blocks[1]!.rows[0]).toMatchObject({ margin: -6, failing: true })
  })
  it('compares with the trip alone for a direct trip-fuel entry', () => {
    const fuel = { usable: ok({ usableKg: 54 }), required: ok({ requiredKg: 50, reserveMinutes: null }) }
    const block = decisionView(input({ fuel })).blocks[1]!
    expect(block.rows[0]).toMatchObject({ limitLabel: 'trip' })
    expect(block.caption).toEqual([])
  })
  describe('with a planned alternate', () => {
    const base = { usable: ok({ usableKg: 80 }), required: ok({ requiredKg: 60, reserveMinutes: 30, tripKg: 40, reserveKg: 20 }) }
    it('adds the alternate to trip and reserve and lists the addends', () => {
      const fuel = { ...base, alternate: ok({ alternateKg: 12, minutes: 36 }) }
      const block = decisionView(input({ fuel })).blocks[1]!
      expect(block.rows[0]).toMatchObject({ value: 80, limit: 72, margin: 8, failing: false, limitLabel: 'trip + alternate + reserve' })
      expect(block.rows[0]).toMatchObject({ parts: [{ label: 'trip', value: 40 }, { label: 'alternate', value: 12 }, { label: 'reserve', value: 20 }] })
      expect(block.caption).toEqual(['Time to alternate: 36 min', 'Reserve: 30 min'])
    })
    it('fails when only the alternate makes the fuel short', () => {
      const fuel = { ...base, usable: ok({ usableKg: 65 }), alternate: ok({ alternateKg: 12, minutes: 36 }) }
      expect(decisionView(input({ fuel })).blocks[1]!.rows[0]).toMatchObject({ margin: -7, failing: true })
      expect(decisionView(input({ fuel: { ...fuel, alternate: null } })).blocks[1]!.rows[0]).toMatchObject({ margin: 5, failing: false })
    })
    it('adds no reserve for a direct trip-fuel entry', () => {
      const fuel = { usable: ok({ usableKg: 80 }), required: ok({ requiredKg: 50, reserveMinutes: null }), alternate: ok({ alternateKg: 10, minutes: null }) }
      const row = decisionView(input({ fuel })).blocks[1]!.rows[0]
      expect(row).toMatchObject({ limit: 60, limitLabel: 'trip + alternate', parts: [{ label: 'trip', value: 50 }, { label: 'alternate', value: 10 }] })
    })
    it('names the missing alternate input instead of a partial comparison', () => {
      const fuel = { ...base, alternate: gone('time to alternate', 'fe-alternate-time') }
      expect(decisionView(input({ fuel })).blocks[1]!.rows[0]).toMatchObject({ kind: 'missing', input: { label: 'time to alternate', anchor: 'fe-alternate-time' } })
    })
    it('is unchanged without an alternate', () => {
      expect(decisionView(input({ fuel: { ...base, alternate: null } })).blocks[1]!.rows[0]).toMatchObject({ limit: 60, limitLabel: 'trip + reserve' })
      expect(decisionView(input({ fuel: { ...base, alternate: null } })).blocks[1]!.rows[0]).not.toHaveProperty('parts')
    })
  })
  it('names an entered extra as a part of the need, with its minutes (REQ-FE-059)', () => {
    const fuel = { usable: ok({ usableKg: 80 }), required: ok({ requiredKg: 66, reserveMinutes: null, tripKg: 40, reserveKg: 20, extraKg: 6, extraMinutes: 18 }) }
    const block = decisionView(input({ fuel })).blocks[1]!
    expect(block.rows[0]).toMatchObject({ limit: 66, margin: 14, limitLabel: 'trip + reserve + extra' })
    expect(block.caption).toEqual(['Extra: 18 min'])
    const alternate = ok({ alternateKg: 10, minutes: null })
    expect(decisionView(input({ fuel: { ...fuel, alternate } })).blocks[1]!.rows[0]).toMatchObject({ limit: 76, limitLabel: 'trip + alternate + reserve + extra' })
  })
  it('puts taxi fuel first in the need (REQ-FE-059)', () => {
    const fuel = { usable: ok({ usableKg: 80 }), required: ok({ requiredKg: 65, reserveMinutes: null, taxiKg: 5, tripKg: 40, reserveKg: 20 }) }
    expect(decisionView(input({ fuel })).blocks[1]!.rows[0]).toMatchObject({ limit: 65, margin: 15, limitLabel: 'taxi + trip + reserve' })
  })
  it('states the mass before taxi against its limit ahead of the takeoff mass (REQ-MB-039)', () => {
    const load = { ...input().load, ramp: { massKg: 1003, limitKg: 1000, basis: 'mtom' as const } }
    const rows = decisionView(input({ load })).blocks[0]!.rows
    expect(rows[0]).toMatchObject({ id: 'ramp-mass', limitLabel: 'MTOM', margin: -3, failing: true })
    expect(rows[1]!.id).toBe('tom')
  })
  it('names the one missing input', () => {
    const fuel = { usable: ok({ usableKg: 54 }), required: gone('trip time', 'fuel-trip') }
    expect(decisionView(input({ fuel })).blocks[1]!.rows[0]).toMatchObject({ kind: 'missing', input: { anchor: 'fuel-trip' } })
  })
})

describe('decisionView runway blocks', () => {
  it('pairs the four distances with their declared distances', () => {
    const rows = decisionView(input()).blocks[2]!.rows
    expect(rows.map((r) => [r.id, (r as { limitLabel: string }).limitLabel, (r as { margin: number }).margin])).toEqual([
      ['tor', 'TORA', 300], ['tod', 'TODA', 170], ['ld', 'LDA', 50], ['lr', 'LDA', 250],
    ])
  })
  it('falls back to TORA for the takeoff distance without a clearway', () => {
    const rows = decisionView(input({ runways: [runway({ toda: null })] })).blocks[2]!.rows
    expect(rows[1]).toMatchObject({ limitLabel: 'TORA', limit: 600, margin: 120 })
  })
  it('fails a landing distance beyond LDA while the landing roll still fits', () => {
    const rows = decisionView(input({ runways: [runway({ landingDistance: ok({ distanceM: 558 }) })] })).blocks[2]!.rows
    expect(rows[2]).toMatchObject({ margin: -58, failing: true })
    expect(rows[3]).toMatchObject({ failing: false })
  })
  it('keeps equal distances as zero margin that does not fail', () => {
    const rows = decisionView(input({ runways: [runway({ landingRoll: ok({ distanceM: 500 }) })] })).blocks[2]!.rows
    expect(rows[3]).toMatchObject({ margin: 0, failing: false })
  })
  it('reads missing for the unavailable side and names its input', () => {
    const rows = decisionView(input({ runways: [runway({ takeoffRoll: gone('headwind component', 'perf-wind'), lda: gone('saved runway', 'runway') })] })).blocks[2]!.rows
    expect(rows[0]).toMatchObject({ kind: 'missing', input: { label: 'headwind component' } })
    expect(rows[1]).toMatchObject({ kind: 'pair' })
    expect(rows[2]).toMatchObject({ kind: 'missing', input: { label: 'saved runway' } })
    expect(rows[3]).toMatchObject({ kind: 'missing', input: { label: 'saved runway' } })
  })
  it('builds one block per runway', () => {
    const view = decisionView(input({ runways: [runway(), runway({ id: 'runway-06', title: 'Runway 06' })] }))
    expect(view.blocks.map((b) => b.id)).toEqual(['load', 'fuel', 'runway-24', 'runway-06'])
  })
  it('never carries a verdict', () => {
    expect(JSON.stringify(decisionView(input()))).not.toMatch(/go|caution|verdict/i)
  })
})

describe('decisionView remaining branches', () => {
  it('omits the fuel block and the burn path for an aircraft without tanks', () => {
    const base = input()
    const view = decisionView(input({ fuel: null, load: { ...base.load, burnPathInside: null } }))
    expect(view.blocks.map((b) => b.id)).toEqual(['load', 'runway-24'])
    expect(rowsOf(view, 'load').map((r) => r.id)).not.toContain('burn-path')
  })
  it('names missing usable fuel', () => {
    const fuel = { usable: gone('fuel on board', 'station-1'), required: ok({ requiredKg: 1, reserveMinutes: null }) }
    expect(decisionView(input({ fuel })).blocks[1]!.rows[0]).toMatchObject({ kind: 'missing', input: { anchor: 'station-1' } })
  })
  it('measures a CG aft of the limit and one in a notch', () => {
    const base = input()
    const aft = { ...base.load, landing: ok({ point: { massKg: 850, armM: 1.25, momentKgM: 1062.5 } }) }
    expect((rowsOf(decisionView(input({ load: aft })), 'load')[3] as { margin: number }).margin).toBeCloseTo(-0.05, 12)
    const notch = [
      { armOrMoment: 0.8, mass: 500 }, { armOrMoment: 0.8, mass: 900 }, { armOrMoment: 1.0, mass: 900 },
      { armOrMoment: 1.0, mass: 600 }, { armOrMoment: 1.4, mass: 600 }, { armOrMoment: 1.4, mass: 900 },
      { armOrMoment: 1.6, mass: 900 }, { armOrMoment: 1.6, mass: 500 },
    ]
    const load = { ...base.load, envelope: notch, mtomKg: 900, landing: ok({ point: { massKg: 800, armM: 1.2, momentKgM: 960 } }) }
    expect(rowsOf(decisionView(input({ load })), 'load')[3]).toMatchObject({ failing: true, margin: 0 })
  })
  it('names the missing declared distance of a runway', () => {
    const rows = decisionView(input({ runways: [runway({ tora: gone('TORA', 'a'), takeoffDistance: gone('x', 'b') })] })).blocks[2]!.rows
    expect(rows[0]).toMatchObject({ kind: 'missing' })
    expect(rows[1]).toMatchObject({ kind: 'missing' })
  })
  it('falls back to TORA when a clearway is absent but TORA is missing', () => {
    const rows = decisionView(input({ runways: [runway({ toda: null, tora: gone('TORA', 'a') })] })).blocks[2]!.rows
    expect(rows[1]).toMatchObject({ kind: 'missing', input: { label: 'TORA' } })
  })
})

describe('decisionView obstacle rows', () => {
  const estimate = (outcome: object) => ok({ outcome }) as never
  const obstacle = (id: string, over: object = {}) => ({ id, description: 'Trees', basis: 'TODA' as const, pastEndM: 300, obstacleHeightM: 15, estimate: estimate({ kind: 'estimated', aircraftHeightM: 41, marginM: 26, above: true }), ...over })
  const rows = (obstacles: object[]) => decisionView(input({ runways: [runway({ obstacles: obstacles as never })] })).blocks[2]!.rows

  it('puts one row per obstacle after the takeoff distance, in the order saved', () => {
    const list = rows([obstacle('a'), obstacle('b')])
    expect(list.map((r) => r.id)).toEqual(['tor', 'tod', 'obstacle-a', 'obstacle-b', 'ld', 'lr'])
    expect(list[2]).toMatchObject({ kind: 'obstacle', description: 'Trees', basis: 'TODA', pastEndM: 300, obstacleHeightM: 15, failing: false })
  })

  it('fails a row whose estimate is not above the obstacle or lies within the TOD, never a missing one', () => {
    const [above, level, within, gone] = rows([
      obstacle('1'),
      obstacle('2', { estimate: estimate({ kind: 'estimated', aircraftHeightM: 15, marginM: 0, above: false }) }),
      obstacle('3', { estimate: estimate({ kind: 'within-tod' }) }),
      obstacle('4', { estimate: { status: 'missing', input: { label: 'POH climb table (aircraft profile)', anchor: 'fleet', to: '/fleet' } } }),
    ]).slice(2, 6)
    expect([above, level, within, gone].map((r) => (r as { failing: boolean }).failing)).toEqual([false, true, true, false])
    expect(gone).toMatchObject({ kind: 'obstacle', outcome: { kind: 'missing', input: { to: '/fleet' } } })
  })

  it('has no obstacle rows without obstacles', () => {
    expect(rows([]).map((r) => r.id)).toEqual(['tor', 'tod', 'ld', 'lr'])
    expect(decisionView(input({ runways: [runway()] })).blocks[2]!.rows).toHaveLength(4)
  })
})

describe('landing-only runway group', () => {
  it('omits the takeoff rows and keeps the landing pair against LDA', () => {
    const answer = (distanceM: number) => ({ status: 'ok' as const, distanceM })
    const view = decisionView({
      load: { takeoff: { status: 'ok', point: { massKg: 900, armM: 1, momentKgM: 900 } }, landing: { status: 'ok', point: { massKg: 880, armM: 1, momentKgM: 880 } }, mtomKg: 1000, mlmKg: 900, envelope: [], graphType: 'arm', burnPathInside: null },
      fuel: null,
      runways: [{ id: 'alt', title: 'Alternate · landing: ALTN 09', caption: [], landingOnly: true, takeoffRoll: answer(1), takeoffDistance: answer(1), landingDistance: answer(500), landingRoll: answer(300), tora: answer(1), toda: null, lda: answer(400) }],
    })
    const block = view.blocks.find((b) => b.id === 'alt')!
    expect(block.rows.map((r) => r.id)).toEqual(['ld', 'lr'])
    expect(block.rows[0]).toMatchObject({ kind: 'pair', failing: true, margin: -100 })
    expect(block.rows[1]).toMatchObject({ kind: 'pair', failing: false, margin: 100 })
  })
  it('keys each group\'s conditions to its first row and gives a landing-only group no takeoff note', () => {
    const answer = (distanceM: number) => ({ status: 'ok' as const, distanceM })
    const base = { caption: [], takeoffRoll: answer(1), takeoffDistance: answer(1), landingDistance: answer(500), landingRoll: answer(300), tora: answer(1), toda: null, lda: answer(400) }
    const view = decisionView({
      load: { takeoff: { status: 'ok', point: { massKg: 900, armM: 1, momentKgM: 900 } }, landing: { status: 'ok', point: { massKg: 880, armM: 1, momentKgM: 880 } }, mtomKg: 1000, mlmKg: 900, envelope: [], graphType: 'arm', burnPathInside: null },
      fuel: null,
      runways: [
        { ...base, id: 'runway', title: 'R', takeoffConditions: 'EDXA: grass', landingConditions: 'EDXB: paved' },
        { ...base, id: 'alt', title: 'A', landingOnly: true, takeoffConditions: 'ignored', landingConditions: 'ALTN: paved' },
      ],
    })
    expect(view.blocks.find((b) => b.id === 'runway')!.groupNotes).toEqual({ tor: 'EDXA: grass', ld: 'EDXB: paved' })
    expect(view.blocks.find((b) => b.id === 'alt')!.groupNotes).toEqual({ ld: 'ALTN: paved' })
  })
})

describe('departure direction that is not the planned one', () => {
  const block = (over: Partial<RunwayInput> = {}) =>
    decisionView(input({ runways: [runway({ takeoffAlternative: '06', ...over })] })).blocks[2]!
  const tightest = (over: Partial<RunwayInput> = {}) => block(over).alternative!.tightestRowId
  const tree = (above: boolean) => ({
    id: 'tree', description: 'Trees', basis: 'TODA' as const, pastEndM: 300, obstacleHeightM: 15,
    estimate: ok({ outcome: { kind: 'estimated' as const, aircraftHeightM: above ? 41 : 10, marginM: above ? 26 : -5, above } }),
  })
  const noCorrection = { status: 'missing' as const, input: { label: 'grass correction', anchor: 'fleet', profileCorrection: true as const } }

  it('builds only the takeoff rows and names the direction', () => {
    const result = block()
    expect(result.rows.map((r) => r.id)).toEqual(['tor', 'tod'])
    expect(result.alternative!.name).toBe('06')
  })
  it('gives the planned direction no summary row', () => {
    expect(decisionView(input()).blocks[2]!.alternative).toBeUndefined()
  })
  it('picks the smallest spare share of the runway, not the smallest spare distance', () => {
    // TOR: 90 m of 600 m spare (15 %). TOD: 91 m of 1000 m spare (9.1 %).
    expect(tightest({ takeoffRoll: ok({ distanceM: 510 }), takeoffDistance: ok({ distanceM: 909 }), toda: { distanceM: 1000 } })).toBe('tod')
  })
  it('puts an exceeded distance before a failing obstacle and a missing input', () => {
    expect(tightest({ takeoffDistance: ok({ distanceM: 700 }), obstacles: [tree(false)] })).toBe('tod')
    expect(tightest({ takeoffRoll: gone('wind'), takeoffDistance: ok({ distanceM: 700 }) })).toBe('tod')
  })
  it('puts a failing obstacle before a missing input and the distances within limits', () => {
    expect(tightest({ takeoffRoll: gone('wind'), obstacles: [tree(false)] })).toBe('obstacle-tree')
    expect(tightest({ obstacles: [tree(true)] })).toBe('tod')
  })
  it('puts a missing input before the distances within limits', () => {
    expect(tightest({ takeoffDistance: gone('wind') })).toBe('tod')
    expect(tightest({ takeoffRoll: gone('wind') })).toBe('tor')
  })
  it('prefers a computed pair over a value the aircraft profile lacks a correction for', () => {
    expect(tightest({ takeoffRoll: noCorrection })).toBe('tod')
  })
  it('falls back to the first row when no pair can be computed', () => {
    expect(tightest({ takeoffRoll: noCorrection, takeoffDistance: noCorrection })).toBe('tor')
  })
})
