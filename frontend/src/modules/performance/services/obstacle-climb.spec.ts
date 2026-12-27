import { describe, expect, it } from 'vitest'
import type { Answer } from '@/core/logic/decision-view'
import type { RunwayObstacle } from '@/core/logic/manual-runway'
import { obstacleClimbInputs, obstacleHeightAboveAerodromeM, type ObstacleClimbContext } from './obstacle-climb'

// Synthetic climb data for the tests; not POH data of any aircraft.
const climbPerformance = {
  sourceUnits: { pressureAltitude: 'ft', temperature: '°C', rateOfClimb: 'ft/min' },
  sourceReference: 'synthetic section 5',
  dataPoints: [{ pressureAltitude: 0, temperature: 15, rateOfClimb: 700 }],
} as const
const climbSpeed = { value: 70, unit: 'kt', basis: 'IAS', reference: 'synthetic section 5' } as const
const tree: RunwayObstacle = { id: 'tree', description: 'Trees', height: { value: 15, unit: 'm', reference: 'aerodrome' }, distance: { value: 300, unit: 'm' } }
const ok = <T extends object>(value: T): Answer<T> => ({ status: 'ok', ...value })
const context = (over: Partial<ObstacleClimbContext> = {}): ObstacleClimbContext => ({
  obstacles: [tree], fieldElevation: { value: 100, unit: 'ft' }, basis: 'TODA', basisLengthM: ok({ distanceM: 400 }), takeoffDistance: ok({ distanceM: 450 }),
  conditions: ok({ conditions: { massKg: 900, pressureAltitudeFt: 0, temperatureC: 15, headwindKt: 8 } }),
  profile: { status: 'verified', climbPerformance, climbSpeed } as unknown as ObstacleClimbContext['profile'],
  ...over,
})

describe('obstacleClimbInputs', () => {
  it('estimates the height at the position counted from the start of the roll and ignores a headwind', () => {
    const [row] = obstacleClimbInputs(context())
    // 400 m TODA + 300 m = 700 m; 50 ft at 450 m; gradient 0.0987473 → 15.24 + 0.0987473 × 250
    expect(row).toMatchObject({ id: 'tree', description: 'Trees', basis: 'TODA', pastEndM: 300, obstacleHeightM: 15 })
    const outcome = (row!.estimate as { outcome: { kind: string; aircraftHeightM: number; marginM: number; above: boolean } }).outcome
    expect(outcome.kind).toBe('estimated')
    expect(outcome.aircraftHeightM).toBeCloseTo(39.92683, 5)
    expect(outcome.marginM).toBeCloseTo(24.92683, 5)
    expect(outcome.above).toBe(true)
  })

  it('adds a tailwind in full', () => {
    const calm = obstacleClimbInputs(context({ conditions: ok({ conditions: { massKg: 900, pressureAltitudeFt: 0, temperatureC: 15, headwindKt: 0 } }) }))
    const tail = obstacleClimbInputs(context({ conditions: ok({ conditions: { massKg: 900, pressureAltitudeFt: 0, temperatureC: 15, headwindKt: -10 } }) }))
    const height = (rows: ReturnType<typeof obstacleClimbInputs>) => (rows[0]!.estimate as { outcome: { aircraftHeightM: number } }).outcome.aircraftHeightM
    expect(height(tail)).toBeLessThan(height(calm))
    expect(height(calm)).toBeCloseTo(39.92683, 5)
  })

  it('reports an obstacle inside the TOD without an estimate', () => {
    const [row] = obstacleClimbInputs(context({ takeoffDistance: ok({ distanceM: 800 }) }))
    expect(row!.estimate).toEqual({ status: 'ok', outcome: { kind: 'within-tod' } })
  })

  it('counts an obstacle from the end of TORA when the basis is TORA', () => {
    const rows = obstacleClimbInputs(context({ basis: 'TORA', basisLengthM: ok({ distanceM: 600 }), takeoffDistance: ok({ distanceM: 550 }) }))
    expect(rows[0]).toMatchObject({ basis: 'TORA' })
    expect((rows[0]!.estimate as { outcome: { aircraftHeightM: number } }).outcome.aircraftHeightM).toBeCloseTo(15.24 + 0.0987473 * 350, 3)
  })

  it('names the profile climb table first, with a link to that profile', () => {
    const none = obstacleClimbInputs(context({ profile: { status: 'verified' } as unknown as ObstacleClimbContext['profile'] }), 'abc')
    expect(none[0]!.estimate).toEqual({ status: 'missing', input: { label: 'POH climb table (aircraft profile)', anchor: 'fleet', to: '/fleet/abc/edit?section=climb' } })
    const noProfile = obstacleClimbInputs(context({ profile: null }))
    expect(noProfile[0]!.estimate).toMatchObject({ status: 'missing', input: { label: 'POH climb table (aircraft profile)', to: '/fleet' } })
    const noSpeed = obstacleClimbInputs(context({ profile: { status: 'verified', climbPerformance } as unknown as ObstacleClimbContext['profile'] }), 'abc')
    expect(noSpeed[0]!.estimate).toMatchObject({ status: 'missing', input: { label: 'POH climb speed (aircraft profile)' } })
  })

  it('never uses the climb data of a Draft profile', () => {
    const draft = obstacleClimbInputs(context({ profile: { status: 'draft', climbPerformance, climbSpeed } as unknown as ObstacleClimbContext['profile'] }), 'abc')
    expect(draft[0]!.estimate).toMatchObject({ status: 'missing', input: { label: 'verified aircraft profile', to: '/fleet/abc/edit' } })
  })

  it('passes on the one missing takeoff input', () => {
    const input = { label: 'temperature', anchor: 'prep-card-performance' }
    expect(obstacleClimbInputs(context({ takeoffDistance: { status: 'missing', input } }))[0]!.estimate).toEqual({ status: 'missing', input })
    expect(obstacleClimbInputs(context({ basisLengthM: { status: 'missing', input } }))[0]!.estimate).toEqual({ status: 'missing', input })
    expect(obstacleClimbInputs(context({ conditions: { status: 'missing', input } }))[0]!.estimate).toEqual({ status: 'missing', input })
  })

  it('gives no estimate when the conditions leave the climb table by more than the guard allows or need extending', () => {
    const tooHot = obstacleClimbInputs(context({ conditions: ok({ conditions: { massKg: 900, pressureAltitudeFt: 1, temperatureC: 15, headwindKt: 0 } }) }), 'abc')
    expect(tooHot[0]!.estimate).toMatchObject({ status: 'missing', input: { label: 'POH climb table covering these conditions (aircraft profile)' } })
    const extended = obstacleClimbInputs(context({ conditions: ok({ conditions: { massKg: 900, pressureAltitudeFt: 0, temperatureC: 15, headwindKt: 0 } }), profile: { status: 'verified', climbSpeed, climbPerformance: { ...climbPerformance, dataPoints: [{ pressureAltitude: 1000, temperature: 15, rateOfClimb: 700 }, { pressureAltitude: 2000, temperature: 15, rateOfClimb: 600 }] } } as unknown as ObstacleClimbContext['profile'] }))
    expect(extended[0]!.estimate.status).toBe('ok')
    const pa = obstacleClimbInputs(context({ conditions: ok({ conditions: { massKg: 900, pressureAltitudeFt: 2150, temperatureC: 15, headwindKt: 0 } }), profile: { status: 'verified', climbSpeed, climbPerformance: { ...climbPerformance, dataPoints: [{ pressureAltitude: 1000, temperature: 15, rateOfClimb: 700 }, { pressureAltitude: 2000, temperature: 15, rateOfClimb: 600 }] } } as unknown as ObstacleClimbContext['profile'] }))
    expect(pa[0]!.estimate).toMatchObject({ status: 'missing' })
  })

  it('reduces an AMSL height by the field elevation and rejects an obstacle that is not above the aerodrome', () => {
    const mast: RunwayObstacle = { id: 'mast', description: 'Mast', height: { value: 400, unit: 'ft', reference: 'amsl' }, distance: { value: 1200, unit: 'm' } }
    expect(obstacleHeightAboveAerodromeM(mast, { value: 100, unit: 'ft' })).toBeCloseTo(300 * 0.3048, 9)
    expect(obstacleHeightAboveAerodromeM(mast, { value: 100, unit: 'm' })).toBeCloseTo(400 * 0.3048 - 100, 9)
    expect(obstacleHeightAboveAerodromeM(tree, { value: 100, unit: 'm' })).toBe(15)
    const below = obstacleClimbInputs(context({ obstacles: [mast], fieldElevation: { value: 400, unit: 'ft' } }))
    expect(below[0]).toMatchObject({ obstacleHeightM: 0 })
    expect(below[0]!.estimate).toMatchObject({ status: 'missing', input: { label: expect.stringContaining('above the aerodrome elevation') } })
  })

  it('answers each obstacle on its own, keeping the order', () => {
    const far: RunwayObstacle = { ...tree, id: 'far', description: 'Mast', distance: { value: 1500, unit: 'ft' } }
    const rows = obstacleClimbInputs(context({ obstacles: [tree, far] }))
    expect(rows.map((r) => r.id)).toEqual(['tree', 'far'])
    expect(rows[1]!.pastEndM).toBeCloseTo(457.2, 9)
  })
})
