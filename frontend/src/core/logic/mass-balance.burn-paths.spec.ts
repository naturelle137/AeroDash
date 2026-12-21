import { describe, it, expect } from 'vitest'
import { computeMassBalanceCore } from './mass-balance.logic'
import { doesBurnCurveCrossEnvelope } from './mb.envelope'
import type { MathCoreInput } from '../domain/mass-balance.math-types'
import type { ArmLookupEntry, EnvelopePoint } from '../domain/aircraft.types'

// Synthetic data only: no aircraft values.

type Tank = {
  mass: number
  arm: number | null
  armLookup?: ArmLookupEntry[]
  sequences?: Record<string, number>
}

function buildInput(
  tanks: Tank[],
  envelope: EnvelopePoint[],
  graphType: 'arm' | 'moment',
  maxTakeoffMass = 900,
): MathCoreInput {
  return {
    basicEmptyMass: 400,
    emptyCenterOfGravity: 2,
    maxTakeoffMass,
    maxZeroFuelMass: null,
    envelope,
    graphType,
    stations: [],
    fuelStations: tanks.map((t, i) => ({
      index: i,
      mass: t.mass,
      arm: t.arm,
      armLookup: t.armLookup ?? [],
      unusableFuel: 0,
      burnSequences: Object.entries(t.sequences ?? {}).map(([sequenceName, ordinalPosition]) => ({
        sequenceName,
        ordinalPosition,
      })),
    })),
  }
}

/** Rectangle with a thin wedge cut from one horizontal edge towards (x, tipMass). */
function wedgeEnvelope(
  from: 'top' | 'bottom',
  x: number,
  tipMass: number,
  halfWidth: number,
  xRange: [number, number],
  massRange: [number, number],
): EnvelopePoint[] {
  const [x0, x1] = xRange
  const [lo, hi] = massRange
  return from === 'top'
    ? [
        { armOrMoment: x0, mass: lo },
        { armOrMoment: x1, mass: lo },
        { armOrMoment: x1, mass: hi },
        { armOrMoment: x + halfWidth, mass: hi },
        { armOrMoment: x, mass: tipMass },
        { armOrMoment: x - halfWidth, mass: hi },
        { armOrMoment: x0, mass: hi },
      ]
    : [
        { armOrMoment: x0, mass: lo },
        { armOrMoment: x - halfWidth, mass: lo },
        { armOrMoment: x, mass: tipMass },
        { armOrMoment: x + halfWidth, mass: lo },
        { armOrMoment: x1, mass: lo },
        { armOrMoment: x1, mass: hi },
        { armOrMoment: x0, mass: hi },
      ]
}

const migrationViolations = (input: MathCoreInput) =>
  computeMassBalanceCore(input).violations.filter((v) => v.type === 'CG_MIGRATION_EXCEEDED')

/** The same input with only one named sequence left. */
function onlySequence(input: MathCoreInput, name: string): MathCoreInput {
  return {
    ...input,
    fuelStations: input.fuelStations.map((f) => ({
      ...f,
      burnSequences: f.burnSequences.filter((b) => b.sequenceName === name),
    })),
  }
}

describe('burn sequences are independent CG paths', () => {
  describe('moment graph', () => {
    // Sequences A (T1, T2) and B (T2, T1); the wedge crosses only B's takeoff leg.
    const bExits = buildInput(
      [
        { mass: 50, arm: 1, sequences: { A: 0, B: 1 } },
        { mass: 50, arm: 3, sequences: { A: 1, B: 0 } },
      ],
      [
        { armOrMoment: 700, mass: 380 },
        { armOrMoment: 1100, mass: 380 },
        { armOrMoment: 1100, mass: 520 },
        { armOrMoment: 935, mass: 520 },
        { armOrMoment: 925, mass: 465 },
        { armOrMoment: 915, mass: 520 },
        { armOrMoment: 700, mass: 520 },
      ],
      'moment',
      600,
    )

    it('flags a non-convex exit that only the second sequence makes', () => {
      expect(migrationViolations(onlySequence(bExits, 'A'))).toHaveLength(0)
      expect(migrationViolations(onlySequence(bExits, 'B'))).toHaveLength(1)
      expect(migrationViolations(bExits)).toHaveLength(1)
    })

    // A is T0, T1, T2; B is T1, T0 and omits T2. Only the invented A-last → B-first segment
    // crosses the wedge.
    const tanks: Tank[] = [
      { mass: 23.8, arm: 2.2, sequences: { A: 0, B: 1 } },
      { mass: 9.6, arm: 1.1, sequences: { A: 1, B: 0 } },
      { mass: 5.1, arm: 2.6, sequences: { A: 2 } },
    ]
    const zfm = { mass: 400, moment: 800 }
    const takeoff = tanks.reduce(
      (acc, t) => ({ mass: acc.mass + t.mass, moment: acc.moment + t.mass * t.arm! }),
      zfm,
    )
    const aLast = { mass: takeoff.mass - 23.8 - 9.6, moment: takeoff.moment - 23.8 * 2.2 - 9.6 * 1.1 }
    const bFirst = { mass: takeoff.mass - 9.6, moment: takeoff.moment - 9.6 * 1.1 }
    const joinedOnly = buildInput(
      tanks,
      wedgeEnvelope(
        'bottom',
        (aLast.moment + bFirst.moment) / 2,
        (aLast.mass + bFirst.mass) / 2 + 0.05,
        2,
        [600, 1400],
        [380, takeoff.mass + 20],
      ),
      'moment',
    )

    it('does not raise a migration violation for a segment between two sequences', () => {
      expect(migrationViolations(joinedOnly)).toHaveLength(0)
      expect(computeMassBalanceCore(joinedOnly).violations).toHaveLength(0)
    })

    it('exposes one path per sequence from Takeoff to Landing', () => {
      const result = computeMassBalanceCore(joinedOnly)
      expect(result.burnPaths?.map((p) => p.sequenceName)).toEqual(['A', 'B'])
      for (const path of result.burnPaths!) {
        expect(path.points[0]!.label).toBe('Takeoff')
        expect(path.points.at(-1)!.label).toBe('Tanks empty')
      }
      expect(result.burnPaths![0]!.points.map((p) => p.label)).toEqual([
        'Takeoff',
        'A #1',
        'A #2',
        'Tanks empty',
      ])
      expect(result.burnPaths![1]!.points.map((p) => p.label)).toEqual(['Takeoff', 'B #1', 'Tanks empty'])
      expect(result.migrationPath).toEqual(result.burnPaths![0]!.points)
    })

    it('checks a lookup tank along its own table, not along the takeoff-landing chord', () => {
      const lookup: ArmLookupEntry[] = [
        { massOrVolume: 0, moment: 0 },
        { massOrVolume: 50, moment: 100 },
        { massOrVolume: 100, moment: 400 },
      ]
      // Table vertex at (900, 450); the wedge from the left reaches only the lower piece.
      const envelope: EnvelopePoint[] = [
        { armOrMoment: 700, mass: 380 },
        { armOrMoment: 1300, mass: 380 },
        { armOrMoment: 1300, mass: 520 },
        { armOrMoment: 700, mass: 520 },
        { armOrMoment: 700, mass: 428 },
        { armOrMoment: 860, mass: 425 },
        { armOrMoment: 700, mass: 422 },
      ]
      const input = buildInput([{ mass: 100, arm: null, armLookup: lookup }], envelope, 'moment')
      expect(migrationViolations(input)).toHaveLength(1)
      const straight = buildInput([{ mass: 100, arm: 4 }], envelope, 'moment')
      expect(migrationViolations(straight)).toHaveLength(0)
    })
  })

  describe('arm graph', () => {
    // A drains T1 then T0; B drains T2 then T0. The wedge is crossed by B only.
    const bExits = buildInput(
      [
        { mass: 26, arm: 2.8, sequences: { A: 1, B: 1 } },
        { mass: 28.1, arm: 2.8, sequences: { A: 0 } },
        { mass: 17.8, arm: 3.1, sequences: { B: 0 } },
      ],
      wedgeEnvelope('top', 2.1, 453.3, 0.02, [1, 4.5], [380, 491.9]),
      'arm',
    )
    it('flags an arm-graph exit that only the second sequence makes', () => {
      expect(migrationViolations(onlySequence(bExits, 'A'))).toHaveLength(0)
      expect(migrationViolations(onlySequence(bExits, 'B'))).toHaveLength(1)
      expect(migrationViolations(bExits)).toHaveLength(1)
    })

    it('does not raise a migration violation for a segment between two sequences', () => {
      const input = buildInput(
        [
          { mass: 29, arm: 1.7, sequences: { A: 2, B: 1 } },
          { mass: 28.5, arm: 3.1, sequences: { A: 0 } },
          { mass: 23.4, arm: 4, sequences: { A: 1, B: 0 } },
        ],
        wedgeEnvelope('top', 2, 435.5, 0.02, [1, 4.5], [380, 500.9]),
        'arm',
      )
      expect(computeMassBalanceCore(input).violations).toHaveLength(0)
    })

    // A fixed-arm drain plots as x = 4 − 800/m: right of its chord. The envelope dent lies
    // between the chord and the curve.
    const dent: EnvelopePoint[] = [
      { armOrMoment: 1.5, mass: 380 },
      { armOrMoment: 2.1, mass: 380 },
      { armOrMoment: 2.1, mass: 400 },
      { armOrMoment: 2.21, mass: 450 },
      { armOrMoment: 2.45, mass: 505 },
      { armOrMoment: 2.5, mass: 520 },
      { armOrMoment: 1.5, mass: 520 },
    ]

    it.each([
      ['no sequence', undefined],
      ['one sequence', { main: 0 }],
    ])('checks the hyperbolic drain curve, not its chord (%s)', (_name, sequences) => {
      const input = buildInput([{ mass: 100, arm: 4, sequences }], dent, 'arm', 600)
      const [first, last] = [
        computeMassBalanceCore(input).takeoffCenterOfGravityPoint,
        computeMassBalanceCore(input).landingCenterOfGravityPoint,
      ]
      expect(first.mass).toBe(500)
      expect(last.mass).toBe(400)
      expect(migrationViolations(input)).toHaveLength(1)
    })

    it('reports a safe fixed-arm drain as safe', () => {
      const wide = [
        { armOrMoment: 1.5, mass: 380 },
        { armOrMoment: 2.6, mass: 380 },
        { armOrMoment: 2.6, mass: 520 },
        { armOrMoment: 1.5, mass: 520 },
      ]
      const input = buildInput([{ mass: 100, arm: 4 }], wide, 'arm', 600)
      expect(computeMassBalanceCore(input).violations).toHaveLength(0)
    })

    it('flags a drain curve that only touches the boundary', () => {
      // The curve x = 4 − 800/m meets the envelope vertex at m = 450 without leaving it.
      const touch: EnvelopePoint[] = [
        { armOrMoment: 1.5, mass: 380 },
        { armOrMoment: 2.6, mass: 380 },
        { armOrMoment: 2.6, mass: 440 },
        { armOrMoment: 4 - 800 / 450, mass: 450 },
        { armOrMoment: 2.6, mass: 460 },
        { armOrMoment: 2.6, mass: 520 },
        { armOrMoment: 1.5, mass: 520 },
      ]
      expect(doesBurnCurveCrossEnvelope(1200, 500, 800, 400, touch)).toBe(true)
    })
  })

  describe('compatibility', () => {
    const wide = [
      { armOrMoment: 700, mass: 380 },
      { armOrMoment: 1300, mass: 380 },
      { armOrMoment: 1300, mass: 520 },
      { armOrMoment: 700, mass: 520 },
    ]

    it('keeps the single-sequence path and exposes it once', () => {
      const input = buildInput(
        [
          { mass: 30, arm: 3, sequences: { main: 0 } },
          { mass: 20, arm: 4, sequences: { main: 1 } },
        ],
        wide,
        'moment',
      )
      const result = computeMassBalanceCore(input)
      expect(result.burnPaths).toHaveLength(1)
      expect(result.migrationPath.map((p) => p.label)).toEqual(['Takeoff', 'main #1', 'Tanks empty'])
      expect(result.burnPaths![0]!.points).toEqual(result.migrationPath)
    })

    it('keeps a direct path and no sequence entries without named sequences', () => {
      const result = computeMassBalanceCore(buildInput([{ mass: 30, arm: 3 }], wide, 'moment'))
      expect(result.burnPaths).toEqual([])
      expect(result.migrationPath.map((p) => p.label)).toEqual(['Takeoff', 'Tanks empty'])
    })

    it('burns tanks left out of a sequence together with its last tank', () => {
      const input = buildInput(
        [
          { mass: 30, arm: 3, sequences: { main: 0 } },
          { mass: 20, arm: 4, sequences: { main: 1 } },
          { mass: 10, arm: 5 },
        ],
        wide,
        'moment',
      )
      const result = computeMassBalanceCore(input)
      expect(result.migrationPath.map((p) => p.label)).toEqual(['Takeoff', 'main #1', 'Tanks empty'])
      expect(result.migrationPath.at(-1)!.mass).toBe(400)
      expect(result.violations).toHaveLength(0)
    })

    it('burns a fixed-arm tank together with a lookup tank on the final leg', () => {
      const lookup: ArmLookupEntry[] = [
        { massOrVolume: 0, moment: 0 },
        { massOrVolume: 20, moment: 60 },
        { massOrVolume: 40, moment: 160 },
      ]
      const input = buildInput(
        [
          { mass: 40, arm: null, armLookup: lookup, sequences: { main: 0 } },
          { mass: 10, arm: 5 },
        ],
        wide,
        'moment',
      )
      const result = computeMassBalanceCore(input)
      expect(result.migrationPath.at(-1)!.mass).toBe(400)
      expect(result.violations).toHaveLength(0)
    })
  })
})

describe('burn-down region', () => {
  const wide: EnvelopePoint[] = [
    { armOrMoment: 0, mass: 300 },
    { armOrMoment: 3000, mass: 300 },
    { armOrMoment: 3000, mass: 1000 },
    { armOrMoment: 0, mass: 1000 },
  ]
  const twoSequences: Tank[] = [
    { mass: 30, arm: 3, sequences: { A: 0, B: 1 } },
    { mass: 20, arm: 4, sequences: { A: 1, B: 0 } },
  ]

  it('is absent with one sequence or none', () => {
    const one = buildInput([{ mass: 30, arm: 3, sequences: { main: 0 } }], wide, 'moment')
    expect(computeMassBalanceCore(one).burnDownRegion).toBeUndefined()
    expect(computeMassBalanceCore(buildInput([{ mass: 30, arm: 3 }], wide, 'arm')).burnDownRegion).toBeUndefined()
  })

  it('contains every path point of every sequence in moment graphs', () => {
    const result = computeMassBalanceCore(buildInput(twoSequences, wide, 'moment'))
    const region = result.burnDownRegion!
    expect(region.length).toBeGreaterThanOrEqual(3)
    expect(insideConvex(region, result.burnPaths!.flatMap((p) => p.points.map((q) => ({ x: q.moment, mass: q.mass }))))).toBe(true)
  })

  it('contains curved arm-graph sections and lookup-tank pieces', () => {
    const lookup: ArmLookupEntry[] = [
      { massOrVolume: 0, moment: 0 },
      { massOrVolume: 50, moment: 100 },
      { massOrVolume: 100, moment: 400 },
    ]
    const result = computeMassBalanceCore(
      buildInput(
        [
          { mass: 100, arm: null, armLookup: lookup, sequences: { A: 0, B: 1 } },
          { mass: 40, arm: 0.5, sequences: { A: 1, B: 0 } },
        ],
        wide,
        'arm',
      ),
    )
    const region = result.burnDownRegion!
    const pts = result.burnPaths!.flatMap((p) => p.points.map((q) => ({ x: q.arm, mass: q.mass })))
    expect(insideConvex(region, pts)).toBe(true)
    // Mid-leg curve point of the first sequence's first leg lies in the hull too.
    const [t, a1] = result.burnPaths![0]!.points
    const mass = (t!.mass + a1!.mass) / 2
    const moment = (t!.moment + a1!.moment) / 2
    expect(insideConvex(region, [{ x: moment / mass, mass }])).toBe(true)
  })

  it('degrades without error for identical or collinear sequences', () => {
    const same = computeMassBalanceCore(
      buildInput([{ mass: 30, arm: 3, sequences: { A: 0, B: 0 } }], wide, 'moment'),
    )
    expect(same.burnDownRegion!.length).toBeLessThan(3)
    expect(same.burnDownRegion!.every((p) => Number.isFinite(p.x) && Number.isFinite(p.mass))).toBe(true)
  })

  it('never changes the violations decided by the path check', () => {
    const outside = computeMassBalanceCore(buildInput(twoSequences, wide, 'moment'))
    expect(outside.violations).toEqual([])
  })
})

/** Point-in-convex-polygon test (CCW hull), boundary tolerated. */
function insideConvex(hull: { x: number; mass: number }[], pts: { x: number; mass: number }[]): boolean {
  const eps = 1e-6
  return pts.every((p) =>
    hull.every((a, i) => {
      const b = hull[(i + 1) % hull.length]!
      return (b.x - a.x) * (p.mass - a.mass) - (b.mass - a.mass) * (p.x - a.x) >= -eps
    }),
  )
}
