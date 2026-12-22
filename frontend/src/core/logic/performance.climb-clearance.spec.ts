import { describe, expect, it } from 'vitest'
import { climbClearance, trueAirspeedMs, type ClimbClearanceInput } from './performance.climb-clearance'

// Synthetic fixtures for the unit tests; not POH data of any aircraft.
const SPEED = { value: 70, unit: 'kt', basis: 'IAS', reference: 'synthetic' }
const MS_PER_KT = 1852 / 3600
const point = (pressureAltitude: number, temperature: number, rateOfClimb: number, mass?: number) => ({ pressureAltitude, temperature, rateOfClimb, ...(mass === undefined ? {} : { mass }) })
const table = (dataPoints: object[], units: object = {}) => ({
  sourceUnits: { ...(dataPoints.some((p) => 'mass' in p) ? { mass: 'kg' } : {}), pressureAltitude: 'ft', temperature: '°C', rateOfClimb: 'ft/min', ...units },
  sourceReference: 'synthetic page 1',
  dataPoints,
})
const input = (over: Partial<Omit<ClimbClearanceInput, 'conditions'>> & { conditions?: Partial<ClimbClearanceInput['conditions']> } = {}): ClimbClearanceInput => ({
  table: table([point(0, 15, 700)]),
  speed: SPEED,
  todM: 400,
  obstacles: [{ id: 'tree', distanceM: 700, heightM: 15 }],
  ...over,
  conditions: { massKg: 900, pressureAltitudeFt: 0, temperatureC: 15, tailwindKt: 0, ...over.conditions },
})
const ok = (r: ReturnType<typeof climbClearance>) => { if (r.status !== 'ok') throw new Error(r.message); return r }

describe('climbClearance', () => {
  it('is 50 ft at the TOD point and climbs at rate ÷ true airspeed (sea-level ISA: TAS = CAS)', () => {
    const r = ok(climbClearance(input({ obstacles: [{ id: 'a', distanceM: 700, heightM: 15 }, { id: 'b', distanceM: 450, heightM: 15 }] })))
    // 700 ft/min = 3.556 m/s; 70 kt = 36.01111 m/s; gradient 0.0987473
    expect(r.rateOfClimbMs).toBeCloseTo(3.556, 9)
    expect(r.groundSpeedMs).toBeCloseTo(36.011111, 5)
    expect(r.gradient).toBeCloseTo(0.0987473, 7)
    expect(r.estimated).toBe(true)
    expect(r.extrapolated).toBe(false)
    expect(r.obstacles[0]).toMatchObject({ status: 'estimated', estimated: true, obstacleHeightM: 15, above: true })
    const a = r.obstacles[0] as { aircraftHeightM: number; marginM: number }
    expect(a.aircraftHeightM).toBeCloseTo(44.86419, 5) // 15.24 + 0.0987473 × 300
    expect(a.marginM).toBeCloseTo(29.86419, 5)
    expect((r.obstacles[1] as { aircraftHeightM: number }).aircraftHeightM).toBeCloseTo(20.17737, 5) // 15.24 + 0.0987473 × 50
  })

  it('reports an obstacle at or before the TOD point without an estimate', () => {
    const r = ok(climbClearance(input({ obstacles: [{ id: 'at', distanceM: 400, heightM: 10 }, { id: 'before', distanceM: 100, heightM: 10 }, { id: 'just-after', distanceM: 400.5, heightM: 10 }] })))
    expect(r.obstacles[0]).toEqual({ id: 'at', status: 'within-tod' })
    expect(r.obstacles[1]).toEqual({ id: 'before', status: 'within-tod' })
    expect(r.obstacles[2]!.status).toBe('estimated')
  })

  it('marks an estimate that is not above the obstacle, including an exact tie', () => {
    const tie = ok(climbClearance(input({ obstacles: [{ id: 'tie', distanceM: 400, heightM: 15.24 }, { id: 'tall', distanceM: 700, heightM: 60 }] })))
    expect(tie.obstacles[1]).toMatchObject({ status: 'estimated', above: false })
    expect((tie.obstacles[1] as { marginM: number }).marginM).toBeLessThan(0)
    const at = ok(climbClearance(input({ obstacles: [{ id: 'level', distanceM: 400.0001, heightM: 15.24 }] })))
    expect((at.obstacles[0] as { above: boolean; marginM: number }).marginM).toBeGreaterThan(0)
    const exact = ok(climbClearance(input({ todM: 400, obstacles: [{ id: 'x', distanceM: 700, heightM: 15.24 + 0.09874730021598271 * 300 }] })))
    expect((exact.obstacles[0] as { above: boolean }).above).toBe(false)
  })

  it('interpolates the rate of climb and uses density altitude for the true airspeed', () => {
    const r = ok(climbClearance(input({ table: table([point(0, 15, 700), point(4000, 15, 500)]), conditions: { pressureAltitudeFt: 2000 } })))
    // 600 ft/min = 3.048 m/s; DA 2470.448 ft → density ratio 0.9296841 → TAS 37.348126 m/s
    expect(r.rateOfClimbMs).toBeCloseTo(3.048, 9)
    expect(r.trueAirspeedMs).toBeCloseTo(37.348126, 5)
    expect((r.obstacles[0] as { aircraftHeightM: number }).aircraftHeightM).toBeCloseTo(39.723156, 5)
  })

  it('adds a tailwind to the ground speed in full and credits no headwind', () => {
    const tail = ok(climbClearance(input({ conditions: { tailwindKt: 10 } })))
    expect(tail.groundSpeedMs).toBeCloseTo(41.155556, 5) // 36.011111 + 10 × 0.514444
    expect((tail.obstacles[0] as { aircraftHeightM: number }).aircraftHeightM).toBeCloseTo(41.161166, 5)
    expect(climbClearance(input({ conditions: { tailwindKt: -5 } }))).toMatchObject({ status: 'failure', reason: 'invalid_input' })
  })

  it('reads mass, lb, °F, m and m/s source units', () => {
    const t = table([
      point(0, 59, 3.556, 680.388555), point(0, 59, 3.048, 1000), point(1219.2, 59, 3.556, 680.388555), point(1219.2, 59, 3.048, 1000),
    ], { mass: 'lb', pressureAltitude: 'm', temperature: '°F', rateOfClimb: 'm/s' })
    // 4000 ft is 1219.2 m; 59 °F is 15 °C. The two mass columns are 1500 lb and 1000 (lb) = 453.59 kg.
    const heavy = { massKg: 680.388555, pressureAltitudeFt: 0, temperatureC: 15, tailwindKt: 0 }
    const withLb = table([point(0, 59, 3.556, 1500), point(0, 59, 3.048, 2000)], { mass: 'lb', pressureAltitude: 'ft', temperature: '°F', rateOfClimb: 'm/s' })
    expect(ok(climbClearance(input({ table: withLb, conditions: heavy }))).rateOfClimbMs).toBeCloseTo(3.556, 9)
    expect(ok(climbClearance(input({ table: t, conditions: { ...heavy, massKg: 453.59237 } }))).status).toBe('ok')
  })

  it('takes the rate at the table mass; a lower mass earns no credit and a mass between rows interpolates', () => {
    const t = table([point(0, 15, 800, 800), point(0, 15, 600, 1000)])
    expect(ok(climbClearance(input({ table: t, conditions: { massKg: 900 } }))).rateOfClimbMs).toBeCloseTo(700 * 0.3048 / 60, 9)
    expect(ok(climbClearance(input({ table: t, conditions: { massKg: 700 } }))).rateOfClimbMs).toBeCloseTo(800 * 0.3048 / 60, 9)
    expect(ok(climbClearance(input({ table: t, conditions: { massKg: 700 } }))).tableHasMass).toBe(true)
    expect(ok(climbClearance(input())).tableHasMass).toBe(false)
    // A table without mass ignores the flight mass entirely.
    expect(ok(climbClearance(input({ conditions: { massKg: 1500 } }))).rateOfClimbMs).toBeCloseTo(3.556, 9)
  })

  it('applies the 20% penalty up to 10% past the worse end and never credits the better side', () => {
    const t = table([point(0, 15, 800, 800), point(0, 15, 600, 1000)])
    const over = ok(climbClearance(input({ table: t, conditions: { massKg: 1050 } })))
    expect(over.extrapolated).toBe(true)
    expect(over.rateOfClimbMs).toBeCloseTo(500 * 0.3048 / 60, 9) // 600 ft/min ÷ 1.2
    expect((over.obstacles[0] as { aircraftHeightM: number }).aircraftHeightM).toBeCloseTo(36.400136, 5)
    expect(ok(climbClearance(input({ table: t, conditions: { massKg: 1100 } }))).extrapolated).toBe(true)
    expect(climbClearance(input({ table: t, conditions: { massKg: 1100.1 } }))).toMatchObject({ status: 'failure', reason: 'extrapolation_exceeds_cap' })
    const cold = ok(climbClearance(input({ table: table([point(1000, 15, 700), point(3000, 15, 500)]), conditions: { pressureAltitudeFt: -500 } })))
    expect(cold.extrapolated).toBe(false)
    expect(cold.rateOfClimbMs).toBeCloseTo(700 * 0.3048 / 60, 9)
  })

  it('blocks a table that rises with an axis when it would have to be extended', () => {
    const t = table([point(0, 15, 500), point(4000, 15, 700)])
    expect(ok(climbClearance(input({ table: t, conditions: { pressureAltitudeFt: 2000 } }))).extrapolated).toBe(false)
    expect(climbClearance(input({ table: t, conditions: { pressureAltitudeFt: 4100 } }))).toMatchObject({ status: 'failure', reason: 'invalid_table' })
  })

  it('fails with a typed reason and no height for unusable tables, speeds and inputs', () => {
    const reasons = (r: ReturnType<typeof climbClearance>) => r.status === 'failure' ? r.reason : r.status
    expect(reasons(climbClearance(input({ table: undefined })))).toBe('invalid_table')
    expect(reasons(climbClearance(input({ table: table([point(0, 15, 700), point(0, 15, 600)]) })))).toBe('invalid_table')
    expect(reasons(climbClearance(input({ table: table([point(0, 15, 700, 800), point(1000, 15, 600)]) })))).toBe('invalid_table')
    expect(reasons(climbClearance(input({ table: table([point(0, 15, 700), point(0, 30, 600), point(1000, 15, 600)]) })))).toBe('invalid_table')
    expect(reasons(climbClearance(input({ speed: undefined })))).toBe('invalid_table')
    expect(reasons(climbClearance(input({ speed: { ...SPEED, basis: 'TAS' } })))).toBe('invalid_table')
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, 0, -1]) {
      expect(reasons(climbClearance(input({ todM: bad })))).toBe('invalid_input')
      expect(reasons(climbClearance(input({ obstacles: [{ id: 'x', distanceM: bad, heightM: 10 }] })))).toBe('invalid_input')
      expect(reasons(climbClearance(input({ obstacles: [{ id: 'x', distanceM: 500, heightM: bad }] })))).toBe('invalid_input')
    }
    expect(reasons(climbClearance(input({ conditions: { massKg: Number.NaN } })))).toBe('invalid_input')
    expect(reasons(climbClearance(input({ conditions: { massKg: 0 } })))).toBe('invalid_input')
    expect(reasons(climbClearance(input({ conditions: { temperatureC: Number.NaN } })))).toBe('invalid_input')
    expect(reasons(climbClearance(input({ conditions: { pressureAltitudeFt: Number.POSITIVE_INFINITY } })))).toBe('invalid_input')
    expect(reasons(climbClearance(input({ conditions: { tailwindKt: Number.NaN } })))).toBe('invalid_input')
    expect(climbClearance(input({ table: undefined }))).toHaveProperty('message')
  })

  it('converts speed units to knots', () => {
    const kmh = ok(climbClearance(input({ speed: { ...SPEED, value: 129.64, unit: 'km/h', basis: 'CAS' } })))
    expect(kmh.trueAirspeedMs).toBeCloseTo(129.64 / 3.6, 6)
    const mph = ok(climbClearance(input({ speed: { ...SPEED, value: 80, unit: 'mph' } })))
    expect(mph.trueAirspeedMs).toBeCloseTo(80 * 1609.344 / 3600, 6)
  })
})

describe('trueAirspeedMs', () => {
  it('equals the calibrated speed at sea level and rises with density altitude', () => {
    expect(trueAirspeedMs(70, 0)).toBeCloseTo(70 * MS_PER_KT, 9)
    expect(trueAirspeedMs(70, 4000)).toBeCloseTo(38.212806, 5) // density ratio 0.8880863
    expect(trueAirspeedMs(70, 4000)).toBeGreaterThan(trueAirspeedMs(70, 2000))
  })
})
