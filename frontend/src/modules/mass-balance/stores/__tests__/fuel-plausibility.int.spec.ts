import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import * as mathAdapter from '@/core/adapters/mass-balance.adapter'
import type { AircraftContext } from '@/core/domain/aircraft.types'
import { useMassBalanceStore } from '../mass-balance.store'

// Synthetic software fixture: BEM includes unusable fuel; all loads remain inside the envelope.
function profile(lookup: boolean): AircraftContext {
  const occupant = {
    name: 'Pilot',
    kind: 'occupant' as const,
    occupancy: 'required' as const,
    arm: 2,
    armLookup: [],
    operationalLimit: null,
    defaultQuantity: 0,
    unit: 'kg',
    allowableCategories: null,
    fuelTank: null,
  }
  return {
    id: 'fuel-plausibility',
    registration: 'D-TEST',
    manufacturer: 'Synthetic',
    model: 'Warning coexistence',
    sourceUnit: 'kg-m',
    status: 'draft',
    weighingReports: [
      { basicEmptyMass: 560, emptyCg: 2, weighingDate: '2026-01-01', validFrom: '2026-01-01' },
    ],
    loadPoints: [
      {
        name: 'Tank',
        kind: 'fuel',
        arm: lookup ? null : 3,
        armLookup: lookup
          ? [
              { massOrVolume: 0, moment: 0 },
              { massOrVolume: 50, moment: 150 },
            ]
          : [],
        operationalLimit: null,
        defaultQuantity: 30,
        unit: 'kg',
        allowableCategories: null,
        fuelTank: { unusableFuel: 10, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] },
      },
      occupant,
      { ...occupant, name: 'Optional passenger', occupancy: 'optional' },
      { ...occupant, name: 'Excluded occupant', allowableCategories: ['Utility'] },
      {
        ...occupant,
        name: 'Baggage',
        kind: 'baggage',
        operationalLimit: 100,
        defaultQuantity: 120,
      },
    ],
    certificationCategories: [
      {
        category: 'Normal',
        maxTakeoffMass: 1000,
        maxZeroFuelMass: null,
        graphType: 'arm',
        envelope: [
          { mass: 500, armOrMoment: 0 },
          { mass: 1000, armOrMoment: 0 },
          { mass: 1000, armOrMoment: 4 },
          { mass: 500, armOrMoment: 4 },
        ],
      },
    ],
  } as AircraftContext
}

describe.each([true, false])('raw fuel rejection and occupant warnings (lookup: %s)', (lookup) => {
  beforeEach(() => setActivePinia(createPinia()))
  afterEach(() => vi.restoreAllMocks())

  it('preserves independent notices and clears only the corrected warning', () => {
    const store = useMassBalanceStore()
    store.loadProfile(profile(lookup))
    expect(store.lastResult?.success).toBe(true)
    expect(store.lastResult?.violations).toEqual([
      { type: 'STATION_LIMIT_EXCEEDED', stationIndex: 4 },
    ])
    const calculate = vi.spyOn(mathAdapter, 'calculateMassBalance')
    const warnings = () => store.notifications.filter((n) => n.id === 'WARN-UQ-001')
    const notices = () => {
      expect(store.notifications.filter((n) => n.id === 'WARN-AC-002')).toHaveLength(1)
      expect(store.notifications.filter((n) => n.id === 'WARN-MB-005')).toHaveLength(1)
    }
    const blocked = () => {
      expect(store.lastResult).toBeNull()
      expect(store.uiState).toBe('ERROR_CRITICAL')
      expect(calculate).not.toHaveBeenCalled()
      expect(store.notifications).toContainEqual(
        expect.objectContaining({
          id: 'ERR-SYS-001',
          severity: 'ERROR',
          message: expect.stringContaining('Tank — Tank load is below unusable fuel'),
        }),
      )
      notices()
    }
    store.updateStationWeight(0, 9)
    blocked()
    expect(warnings()).toEqual([
      expect.objectContaining({
        severity: 'WARNING',
        message: 'Implausible mass on required station: Pilot — verify input',
      }),
    ])
    store.updateStationWeight(1, 80)
    blocked()
    expect(warnings()).toEqual([])
    store.updateStationWeight(1, 0)
    blocked()
    expect(warnings()).toHaveLength(1)
    store.updateStationWeight(0, 30)
    expect(calculate).toHaveBeenCalledTimes(1)
    expect(store.lastResult?.success).toBe(true)
    expect(warnings()).toHaveLength(1)
    notices()
    store.updateStationWeight(1, 80)
    expect(store.lastResult?.success).toBe(true)
    expect(warnings()).toEqual([])
    notices()
  })
})


describe('adapter validation failure and independent warnings', () => {
  beforeEach(() => setActivePinia(createPinia()))
  afterEach(() => vi.restoreAllMocks())

  it('retains and independently clears warnings through failure and recovery', () => {
    const store = useMassBalanceStore()
    const fixture = profile(false)
    fixture.loadPoints[3]!.operationalLimit = 1
    fixture.loadPoints[3]!.defaultQuantity = 2
    store.loadProfile(fixture)
    expect(store.lastResult?.success).toBe(true)
    const calculate = vi.spyOn(mathAdapter, 'calculateMassBalance')
    store.aircraft!.weighingReports[0]!.emptyCg = Infinity
    store.changeCertificationCategory('Normal')
    expect(calculate).toHaveBeenCalled()
    expect(store.lastResult).toBeNull()
    expect(store.uiState).toBe('ERROR_CRITICAL')
    expect(store.notifications).toContainEqual(expect.objectContaining({ id: 'ERR-SYS-001', severity: 'ERROR', message: expect.stringContaining('EMPTY_CG') }))
    const warnings = (id: string) => store.notifications.filter((n) => n.id === id)
    expect(warnings('WARN-UQ-001')).toEqual([expect.objectContaining({ message: expect.stringContaining('Pilot') })])
    expect(warnings('WARN-UQ-001')[0]!.message).not.toContain('Optional passenger')
    expect(warnings('WARN-UQ-001')[0]!.message).not.toContain('Excluded occupant')
    expect(warnings('WARN-MB-005')).toEqual([expect.objectContaining({ message: 'Station 4 limit exceeded' })])
    store.updateStationWeight(1, 80)
    expect(warnings('WARN-UQ-001')).toHaveLength(0)
    expect(warnings('WARN-MB-005')).toHaveLength(1)
    store.updateStationWeight(4, 100)
    expect(warnings('WARN-MB-005')).toHaveLength(0)
    expect(store.lastResult).toBeNull()
    store.updateStationWeight(1, 0)
    store.updateStationWeight(4, 120)
    store.aircraft!.weighingReports[0]!.emptyCg = 2
    store.changeCertificationCategory('Normal')
    expect(store.lastResult?.success).toBe(true)
    expect(warnings('WARN-UQ-001')).toHaveLength(1)
    expect(warnings('WARN-MB-005')).toHaveLength(1)
  })
})

describe.each(['missing report', 'injected adapter throw'] as const)('%s and independent warnings', (failure) => {
  beforeEach(() => setActivePinia(createPinia()))
  afterEach(() => vi.restoreAllMocks())

  it('retains, independently clears, and recovers warnings without stale notices', () => {
    const store = useMassBalanceStore()
    const fixture = profile(false)
    fixture.loadPoints[3]!.operationalLimit = 1
    fixture.loadPoints[3]!.defaultQuantity = 2
    fixture.loadPoints[0]!.fuelTank!.permissibleFuelTypes = ['unknown']
    store.loadProfile(fixture)
    const reports = [...store.aircraft!.weighingReports]
    const calculate = vi.spyOn(mathAdapter, 'calculateMassBalance')
    if (failure === 'missing report') store.aircraft!.weighingReports = []
    else calculate.mockImplementation(() => { throw new Error('injected adapter failure') })
    const warnings = (id: string) => store.notifications.filter((n) => n.id === id)
    const blocked = () => {
      expect(store.lastResult).toBeNull()
      expect(store.uiState).toBe('ERROR_CRITICAL')
      expect(warnings(failure === 'missing report' ? 'CRIT-SYS-001' : 'CRIT-SYS-002')).toHaveLength(1)
      expect(warnings('WARN-AC-002')).toHaveLength(1)
      expect(warnings('WARN-FE-002')).toHaveLength(failure === 'missing report' ? 0 : 1)
    }
    store.changeCertificationCategory('Normal')
    blocked()
    expect(warnings('WARN-UQ-001')).toEqual([expect.objectContaining({ message: 'Implausible mass on required station: Pilot — verify input' })])
    expect(warnings('WARN-MB-005')).toEqual([expect.objectContaining({ message: 'Station 4 limit exceeded' })])
    store.updateStationWeight(1, 80)
    blocked()
    expect(warnings('WARN-UQ-001')).toHaveLength(0)
    expect(warnings('WARN-MB-005')).toHaveLength(1)
    store.updateStationWeight(4, 100)
    blocked()
    expect(warnings('WARN-MB-005')).toHaveLength(0)
    store.updateStationWeight(1, 0)
    store.updateStationWeight(4, 120)
    if (failure === 'missing report') store.aircraft!.weighingReports = reports
    else calculate.mockRestore()
    store.changeCertificationCategory('Normal')
    expect(store.lastResult?.success).toBe(true)
    expect(warnings('CRIT-SYS-001')).toHaveLength(0)
    expect(warnings('CRIT-SYS-002')).toHaveLength(0)
    expect(warnings('WARN-UQ-001')).toHaveLength(1)
    expect(warnings('WARN-MB-005')).toHaveLength(1)
    store.updateStationWeight(1, 80)
    store.updateStationWeight(4, 100)
    expect(warnings('WARN-UQ-001')).toHaveLength(0)
    expect(warnings('WARN-MB-005')).toHaveLength(0)
  })
})

describe.each([true, false])('missing report and raw fuel blockers (lookup: %s)', (lookup) => {
  beforeEach(() => setActivePinia(createPinia()))
  afterEach(() => vi.restoreAllMocks())

  it.each([
    ['BELOW_UNUSABLE', 9, 'Tank load is below unusable fuel'],
    ['NOT_A_NUMBER', NaN, 'Tank load and unusable fuel must be nonnegative'],
  ] as const)('retains %s through independent corrections in both orders', (_code, quantity, reason) => {
    const store = useMassBalanceStore()
    const fixture = profile(lookup)
    // The excluded tank makes the available tank's original index noncontiguous.
    fixture.loadPoints.unshift({ ...fixture.loadPoints[0]!, name: 'Excluded tank', allowableCategories: ['Utility'] })
    store.loadProfile(fixture)
    expect(store.lastResult?.success).toBe(true)
    store.stations[0]!.weight = NaN
    const reports = [...store.aircraft!.weighingReports]
    const calculate = vi.spyOn(mathAdapter, 'calculateMassBalance')
    const notices = (id: string) => store.notifications.filter((n) => n.id === id)
    const check = (reportMissing: boolean, rawInvalid: boolean) => {
      expect(store.lastResult).toBeNull()
      expect(store.uiState).toBe('ERROR_CRITICAL')
      expect(calculate).not.toHaveBeenCalled()
      expect(notices('CRIT-SYS-001')).toHaveLength(reportMissing ? 1 : 0)
      expect(notices('CRIT-SYS-001').map((n) => n.severity)).toEqual(reportMissing ? ['CRITICAL'] : [])
      expect(notices('ERR-SYS-001')).toHaveLength(rawInvalid ? 1 : 0)
      const rawNotice = expect.objectContaining({
        severity: 'ERROR', message: expect.stringContaining(`Tank — ${reason}`),
      })
      expect(notices('ERR-SYS-001')).toEqual(rawInvalid ? [rawNotice] : [])
      expect(store.stations[1]!.hasError).toBe(rawInvalid)
      expect(store.stations[0]!.hasError).toBe(false)
      expect(notices('WARN-AC-002')).toHaveLength(1)
      expect(notices('WARN-UQ-001')).toEqual([expect.objectContaining({ message: 'Implausible mass on required station: Pilot — verify input' })])
      expect(notices('WARN-MB-005')).toEqual([expect.objectContaining({ message: 'Station 5 limit exceeded' })])
      expect(notices('WARN-FE-002')).toHaveLength(0)
      expect(store.notifications.map((n) => n.id).sort()).toEqual([
        'WARN-AC-002', 'WARN-UQ-001', 'WARN-MB-005',
        ...(reportMissing ? ['CRIT-SYS-001'] : []),
        ...(rawInvalid ? ['ERR-SYS-001'] : []),
      ].sort())
    }
    for (const firstCorrection of ['fuel', 'report']) {
      store.aircraft!.weighingReports = []
      store.updateStationWeight(1, quantity)
      check(true, true)
      if (firstCorrection === 'fuel') {
        store.updateStationWeight(1, 30)
        check(true, false)
        store.aircraft!.weighingReports = reports
      } else {
        store.aircraft!.weighingReports = reports
        store.changeCertificationCategory('Normal')
        check(false, true)
        store.updateStationWeight(1, 30)
      }
      if (firstCorrection === 'fuel') store.changeCertificationCategory('Normal')
      expect(calculate).toHaveBeenCalledTimes(1)
      expect(store.lastResult?.success).toBe(true)
      expect(notices('CRIT-SYS-001')).toHaveLength(0)
      expect(notices('ERR-SYS-001')).toHaveLength(0)
      expect(store.stations.every((s) => !s.hasError)).toBe(true)
      expect(notices('WARN-AC-002')).toHaveLength(1)
      expect(notices('WARN-UQ-001')).toHaveLength(1)
      expect(notices('WARN-MB-005')).toHaveLength(1)
      calculate.mockClear()
    }
  })
})

describe('missing report and raw lookup geometry', () => {
  beforeEach(() => setActivePinia(createPinia()))
  afterEach(() => vi.restoreAllMocks())

  it('retains helper-detectable geometry errors without normalization or adapter math', () => {
    const store = useMassBalanceStore()
    store.loadProfile(profile(true))
    expect(store.lastResult?.success).toBe(true)
    const calculate = vi.spyOn(mathAdapter, 'calculateMassBalance')
    store.aircraft!.weighingReports = []
    store.aircraft!.loadPoints[0]!.armLookup[0]!.massOrVolume = -1
    store.changeCertificationCategory('Normal')
    expect(store.lastResult).toBeNull()
    expect(store.uiState).toBe('ERROR_CRITICAL')
    expect(calculate).not.toHaveBeenCalled()
    expect(store.notifications.filter((n) => n.id === 'CRIT-SYS-001')).toHaveLength(1)
    expect(store.notifications.filter((n) => n.id === 'ERR-SYS-001')).toEqual([
      expect.objectContaining({ severity: 'ERROR', message: expect.stringContaining('Tank — Fuel moment table needs') }),
    ])
    expect(store.stations[0]!.hasError).toBe(true)
    expect(store.aircraft!.loadPoints[0]!.armLookup[0]!.massOrVolume).toBe(-1)
  })
})
