/**
 * Store ↔ real adapter for variable-geometry fuel tanks. Imported lookup moments are
 * total tank moments; unusable fuel stays in BEM, so the usable contribution is
 * F(q) − F(u). Vectors are synthetic software references, not aircraft data.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import * as mathAdapter from '@/core/adapters/mass-balance.adapter'
import { setActivePinia, createPinia } from 'pinia'
import { useMassBalanceStore } from '../mass-balance.store'
import type { AircraftContext } from '@/core/domain/aircraft.types'
import vectors from './lookup-fuel.vectors.json'

type Row = (typeof vectors.rows)[number]
const LB_IN = 0.45359237 * 0.0254

function profile(row: Row, graphType: 'arm' | 'moment' = 'arm'): AircraftContext {
  const imperial = row.sourceUnit === 'lb-in'
  // BEM 560 kg at 2 m, expressed in the profile source unit.
  const bem = imperial ? 560 / 0.45359237 : 560
  const emptyCg = imperial ? 2 / 0.0254 : 2
  const toMass = (kg: number) => (imperial ? kg / 0.45359237 : kg)
  const toX = (si: number) =>
    graphType === 'arm' ? (imperial ? si / 0.0254 : si) : imperial ? si / LB_IN : si
  const [lo, hi] = graphType === 'arm' ? [0, 4] : [0, 4000]
  return {
    id: `lookup-${row.id}`,
    registration: 'D-TEST',
    manufacturer: 'Synthetic',
    model: 'Lookup tank',
    sourceUnit: row.sourceUnit,
    weighingReports: [
      { basicEmptyMass: bem, emptyCg, weighingDate: '2025-01-01', validFrom: '2025-01-01' },
    ],
    loadPoints: [
      {
        name: 'Lookup tank',
        arm: null,
        armLookup: row.table.map(([massOrVolume, moment]) => ({
          massOrVolume: massOrVolume!,
          moment: moment!,
        })),
        operationalLimit: null,
        defaultQuantity: row.currentQuantity,
        unit: row.tankUnit,
        allowableCategories: null,
        fuelTank: {
          unusableFuel: row.unusable,
          permissibleFuelTypes: [row.fuelType],
          burnSequences: [],
        },
      },
    ],
    certificationCategories: [
      {
        category: 'Normal',
        maxTakeoffMass: toMass(1000),
        maxZeroFuelMass: null,
        graphType,
        envelope: [
          { mass: toMass(500), armOrMoment: toX(lo) },
          { mass: toMass(1000), armOrMoment: toX(lo) },
          { mass: toMass(1000), armOrMoment: toX(hi) },
          { mass: toMass(500), armOrMoment: toX(hi) },
        ],
      },
    ],
  } as unknown as AircraftContext
}

function profileWithStationLimit(): AircraftContext {
  const p = profile(row('nonzero-u-burn-0'))
  const station = {
    name: 'Fixed-arm baggage',
    arm: 2,
    armLookup: [],
    operationalLimit: 100,
    defaultQuantity: 120,
    unit: 'kg',
    allowableCategories: null,
    fuelTank: null,
  }
  // An excluded overloaded station keeps the available station's original index noncontiguous.
  p.loadPoints.push(
    { ...station, name: 'Excluded baggage', allowableCategories: ['Utility'] },
    station,
  )
  return p
}

const stationWarning = {
  id: 'WARN-MB-005',
  severity: 'WARNING',
  message: 'Station 2 limit exceeded',
  messageKey: 'notif.mb.stationLimit',
  params: { index: 2 },
  context: 'MassBalance.Stations',
  persistent: false,
  dismissible: true,
}

const row = (id: string) => vectors.rows.find((r) => r.id === id)!

describe('lookup fuel tank total-moment M&B in the store', () => {
  beforeEach(() => setActivePinia(createPinia()))
  afterEach(() => vi.restoreAllMocks())

  it.each(vectors.rows.map((r) => [r.id, r] as const))(
    '%s gives the reviewed SI takeoff mass and moment',
    (_id, r) => {
      const store = useMassBalanceStore()
      store.loadProfile(profile(r))
      const takeoff = store.lastResult!.takeoffCenterOfGravityPoint
      expect(takeoff.mass).toBeCloseTo(r.expectedMassKg, 9)
      expect(takeoff.moment).toBeCloseTo(r.expectedMomentKgM, 9)
      // Nonzero unusable fuel with a nonlinear table differs from the legacy (q − u)·F(q)/q.
      const legacyGap = Math.abs(takeoff.moment - r.legacyMomentKgM)
      expect(r.legacyMomentKgM === r.expectedMomentKgM || legacyGap > 1).toBe(true)
      expect(store.lastResult!.landingCenterOfGravityPoint.moment).toBeCloseTo(1120, 9)
      expect(store.notifications.filter((n) => n.severity === 'ERROR')).toEqual([])
    },
  )

  it('renders the corrected moment on a moment-graph envelope in lb·in', () => {
    const store = useMassBalanceStore()
    store.loadProfile(profile(row('normalized-USG'), 'moment'))
    expect(store.activeEnvelopeSI[2]!.armOrMoment).toBeCloseTo(4000, 9)
    expect(store.lastResult!.takeoffCenterOfGravityPoint.moment).toBeCloseTo(1170, 9)
    expect(store.lastResult!.violations).toEqual([])
  })

  it('blocks q < u visibly, without a stale result, and recovers on correction', () => {
    const store = useMassBalanceStore()
    store.loadProfile(profile(row('nonzero-u-burn-0')))
    expect(store.lastResult).not.toBeNull()
    store.updateStationWeight(0, 9)
    expect(store.lastResult).toBeNull()
    expect(store.uiState).toBe('ERROR_CRITICAL')
    expect(store.stations[0]!.hasError).toBe(true)
    expect(store.notifications).toContainEqual(
      expect.objectContaining({
        id: 'ERR-SYS-001',
        severity: 'ERROR',
        message: expect.stringContaining('Lookup tank — Tank load is below unusable fuel'),
      }),
    )
    store.updateStationWeight(0, 30)
    expect(store.lastResult!.takeoffCenterOfGravityPoint.moment).toBe(1170)
    expect(store.stations[0]!.hasError).toBe(false)
  })

  it.each([false, true])(
    'preserves an independent station warning while lookup is blocked (draft: %s)',
    (draft) => {
      const store = useMassBalanceStore()
      const p = profileWithStationLimit()
      if (draft) p.status = 'draft'
      store.loadProfile(p)
      expect(store.lastResult!.takeoffCenterOfGravityPoint.mass).toBe(720)
      const calculate = vi.spyOn(mathAdapter, 'calculateMassBalance')

      store.updateStationWeight(0, 9)
      expect(calculate).not.toHaveBeenCalled()
      expect(store.lastResult).toBeNull()
      expect(store.uiState).toBe('ERROR_CRITICAL')
      expect(store.notifications).toContainEqual(
        expect.objectContaining({
          id: 'ERR-SYS-001',
          severity: 'ERROR',
          message: expect.stringContaining('Lookup tank — Tank load is below unusable fuel'),
        }),
      )
      expect(store.notifications.filter((n) => n.id === 'WARN-MB-005')).toEqual([stationWarning])
      expect(store.availableStations.map((s) => s.index)).toEqual([0, 2])
      expect(store.stations.map((s) => s.hasError)).toEqual([true, false, false])
      expect(store.notifications.filter((n) => n.id === 'WARN-AC-002')).toHaveLength(draft ? 1 : 0)

      store.updateStationWeight(2, 80)
      expect(calculate).not.toHaveBeenCalled()
      expect(store.notifications.filter((n) => n.id === 'WARN-MB-005')).toEqual([])
      expect(store.notifications).toContainEqual(
        expect.objectContaining({
          id: 'ERR-SYS-001',
          message: expect.stringContaining('Tank load is below unusable fuel'),
        }),
      )
      expect(store.lastResult).toBeNull()
      expect(store.uiState).toBe('ERROR_CRITICAL')
      expect(store.stations.map((s) => s.hasError)).toEqual([true, false, false])
      expect(store.notifications.filter((n) => n.id === 'WARN-AC-002')).toHaveLength(draft ? 1 : 0)
    },
  )

  it('keeps one station warning and the successful result on valid lookup, then clears it', () => {
    const store = useMassBalanceStore()
    store.loadProfile(profileWithStationLimit())
    expect(store.lastResult!.success).toBe(true)
    expect(store.lastResult!.takeoffCenterOfGravityPoint.mass).toBe(720)
    expect(store.lastResult!.violations).toEqual([
      { type: 'STATION_LIMIT_EXCEEDED', stationIndex: 2 },
    ])
    expect(store.notifications).toEqual([stationWarning])
    expect(store.uiState).toBe('WARNING')
    expect(store.stations.map((s) => s.hasError)).toEqual([false, false, false])

    store.updateStationWeight(2, 80)
    expect(store.lastResult!.success).toBe(true)
    expect(store.lastResult!.takeoffCenterOfGravityPoint.mass).toBe(680)
    expect(store.lastResult!.violations).toEqual([])
    expect(store.notifications).toEqual([])
    expect(store.uiState).toBe('VERIFIED_SAFE')
    expect(store.stations.map((s) => s.hasError)).toEqual([false, false, false])
  })

  it('accepts q = u as zero usable fuel and resets to the unusable floor', () => {
    const store = useMassBalanceStore()
    store.loadProfile(profile(row('nonzero-u-burn-0')))
    store.updateStationWeight(0, 10)
    expect(store.lastResult!.takeoffCenterOfGravityPoint).toEqual({
      arm: 2,
      mass: 560,
      moment: 1120,
    })
    store.updateStationWeight(0, 9)
    store.resetPayload()
    expect(store.stations[0]!.weight).toBe(50)
    expect(store.lastResult!.takeoffCenterOfGravityPoint.moment).toBe(1260)
  })

  it('blocks a load beyond the table without clamping', () => {
    const store = useMassBalanceStore()
    store.loadProfile(profile(row('nonzero-u-burn-0')))
    store.updateStationWeight(0, 60)
    expect(store.lastResult).toBeNull()
    expect(store.notifications).toContainEqual(
      expect.objectContaining({ message: expect.stringContaining('Fuel moment table must cover') }),
    )
  })

  it.each([
    [
      'unknown tank unit',
      (p: AircraftContext) => (p.loadPoints[0]!.unit = 'bucket'),
      'An explicit supported tank unit and fuel type are required',
    ],
    [
      'unknown fuel type',
      (p: AircraftContext) => (p.loadPoints[0]!.fuelTank!.permissibleFuelTypes = ['Mystery']),
      'An explicit supported tank unit and fuel type are required',
    ],
    [
      'negative raw knot',
      (p: AircraftContext) => (p.loadPoints[0]!.armLookup[0]!.massOrVolume = -1),
      'Fuel moment table needs at least two points',
    ],
    [
      'unsorted knots',
      (p: AircraftContext) => p.loadPoints[0]!.armLookup.reverse(),
      'Fuel moment table needs at least two points',
    ],
    [
      'singleton table',
      (p: AircraftContext) => p.loadPoints[0]!.armLookup.splice(0, 3),
      'Fuel moment table needs at least two points',
    ],
    [
      'table missing unusable coverage',
      (p: AircraftContext) => p.loadPoints[0]!.armLookup.splice(0, 2),
      'Fuel moment table must cover both unusable fuel',
    ],
    ['fixed arm plus lookup', (p: AircraftContext) => (p.loadPoints[0]!.arm = 1), '(NOT_ALLOWED)'],
  ])('blocks %s with a visible validation error', (_label, mutate, text) => {
    const store = useMassBalanceStore()
    const p = profile(row('nonzero-u-burn-20'))
    mutate(p)
    store.loadProfile(p)
    expect(store.lastResult).toBeNull()
    expect(store.uiState).toBe('ERROR_CRITICAL')
    expect(store.notifications).toContainEqual(
      expect.objectContaining({ id: 'ERR-SYS-001', message: expect.stringContaining(text) }),
    )
  })

  it('blocks unknown source unit with the critical unsupported-source-unit notification', () => {
    const store = useMassBalanceStore()
    const p = profile(row('nonzero-u-burn-20'))
    p.sourceUnit = 'kg-furlong'
    store.loadProfile(p)
    expect(store.lastResult).toBeNull()
    expect(store.uiState).toBe('ERROR_CRITICAL')
    expect(store.notifications).toContainEqual(
      expect.objectContaining({ id: 'CRIT-SYS-001', severity: 'CRITICAL' }),
    )
  })

  it('preserves a legacy blank-unit profile and quantities until explicit unit correction', () => {
    const store = useMassBalanceStore()
    const r = row('nonzero-u-burn-20')
    const legacy = profile(r)
    legacy.loadPoints[0]!.unit = ''
    const original = structuredClone(legacy)
    const calculate = vi.spyOn(mathAdapter, 'calculateMassBalance')

    store.loadProfile(legacy)
    expect(calculate).not.toHaveBeenCalled()
    expect(store.lastResult).toBeNull()
    expect(store.uiState).toBe('ERROR_CRITICAL')
    expect(store.stations[0]!.hasError).toBe(true)
    expect(store.stations[0]!.weight).toBe(r.currentQuantity)
    expect(store.aircraft).toEqual(original)
    expect(legacy).toEqual(original)
    expect(store.notifications).toContainEqual(
      expect.objectContaining({
        id: 'ERR-SYS-001',
        severity: 'ERROR',
        message:
          "Invalid input: Lookup tank — The tank unit is missing. In the aircraft editor, open Load Stations → Unit and select the unit using the aircraft's approved source data.",
      }),
    )

    const corrected = structuredClone(original)
    corrected.loadPoints[0]!.unit = r.tankUnit
    store.loadProfile(corrected)
    expect(calculate).toHaveBeenCalled()
    expect(store.lastResult!.success).toBe(true)
    expect(store.lastResult!.takeoffCenterOfGravityPoint.mass).toBeCloseTo(r.expectedMassKg, 9)
    expect(store.lastResult!.takeoffCenterOfGravityPoint.moment).toBeCloseTo(r.expectedMomentKgM, 9)
    expect(store.notifications.filter((n) => n.severity === 'ERROR')).toEqual([])
    expect(store.stations[0]!.weight).toBe(r.currentQuantity)
    expect(store.stations[0]!.hasError).toBe(false)
    expect(store.aircraft).toEqual(corrected)
    expect(legacy).toEqual(original)
  })

  it('keeps valid fixed-arm arithmetic unchanged', () => {
    const store = useMassBalanceStore()
    const p = profile(row('nonzero-u-burn-0'))
    p.loadPoints[0]!.arm = 1
    p.loadPoints[0]!.armLookup = []
    store.loadProfile(p)
    expect(store.lastResult!.takeoffCenterOfGravityPoint.moment).toBe(1160)
  })
})
