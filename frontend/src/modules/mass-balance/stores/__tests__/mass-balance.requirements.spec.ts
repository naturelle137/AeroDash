/**
 * REQ-MB-001/002/004/005/013/014/015 through the real store and adapter.
 * SYNTHETIC profile for tests only; none of these numbers is POH/AFM data.
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useMassBalanceStore } from '../mass-balance.store'
import type { AircraftContext } from '@/core/domain/aircraft.types'

const rect = (aft: number, top: number) => [
  { armOrMoment: 1, mass: 400 },
  { armOrMoment: aft, mass: 400 },
  { armOrMoment: aft, mass: top },
  { armOrMoment: 1, mass: top },
]

const synthetic: AircraftContext = {
  id: 'synthetic-mb-req',
  registration: 'SYN-001',
  manufacturer: 'Synthetic',
  model: 'Test only',
  sourceUnit: 'kg-m',
  weighingReports: [
    { basicEmptyMass: 500, emptyCg: 2, weighingDate: '2025-01-01', validFrom: '2025-01-01' },
  ],
  loadPoints: [
    { name: 'Front', arm: 2, armLookup: [], operationalLimit: null, defaultQuantity: 80, unit: 'kg', allowableCategories: null, fuelTank: null },
    { name: 'Rear', arm: 3, armLookup: [], operationalLimit: null, defaultQuantity: 0, unit: 'kg', allowableCategories: null, fuelTank: null },
    { name: 'Baggage', arm: 3, armLookup: [], operationalLimit: null, defaultQuantity: 0, unit: 'kg', allowableCategories: ['Normal'], fuelTank: null },
  ],
  certificationCategories: [
    { category: 'Normal', maxTakeoffMass: 800, maxZeroFuelMass: null, graphType: 'arm', envelope: rect(2.5, 800) },
    { category: 'Utility', maxTakeoffMass: 650, maxZeroFuelMass: null, graphType: 'arm', envelope: rect(2.2, 650) },
  ],
} as AircraftContext

describe('mass and balance category and recalculation requirements (real store)', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('REQ-MB-002/015: a station change recalculates total mass and CG', () => {
    const store = useMassBalanceStore()
    store.loadProfile(synthetic)
    store.updateStationWeight(0, 80)
    store.updateStationWeight(1, 0)
    const before = store.lastResult!.takeoffCenterOfGravityPoint
    expect(before.mass).toBeCloseTo(580, 9)
    expect(before.arm).toBeCloseTo((500 * 2 + 80 * 2) / 580, 9)
    store.updateStationWeight(1, 100)
    const after = store.lastResult!.takeoffCenterOfGravityPoint
    expect(after.mass).toBeCloseTo(680, 9)
    expect(after.arm).toBeCloseTo((500 * 2 + 80 * 2 + 100 * 3) / 680, 9)
  })

  it('REQ-MB-001: the selected category MTOM is applied (CRIT-MB-002 only above it)', () => {
    const store = useMassBalanceStore()
    store.loadProfile(synthetic)
    store.updateStationWeight(0, 80)
    store.updateStationWeight(1, 100) // TOM 680 kg
    expect(store.notifications.map((n) => n.id)).not.toContain('CRIT-MB-002')
    store.changeCertificationCategory('Utility')
    expect(store.notifications.map((n) => n.id)).toContain('CRIT-MB-002')
    store.changeCertificationCategory('Normal')
    expect(store.notifications.map((n) => n.id)).not.toContain('CRIT-MB-002')
  })

  it('REQ-MB-005: TOM above MTOM raises CRIT-MB-002; exactly MTOM does not', () => {
    const store = useMassBalanceStore()
    store.loadProfile(synthetic)
    store.updateStationWeight(0, 300) // 800 kg = MTOM, arm 2
    expect(store.notifications.map((n) => n.id)).not.toContain('CRIT-MB-002')
    store.updateStationWeight(0, 301)
    expect(store.notifications).toContainEqual(expect.objectContaining({ id: 'CRIT-MB-002', severity: 'CRITICAL' }))
  })

  it('REQ-MB-004/014: the selected category envelope decides CRIT-MB-001', () => {
    const store = useMassBalanceStore()
    store.loadProfile(synthetic)
    store.updateStationWeight(0, 0)
    store.updateStationWeight(1, 100) // TOM 600 kg, CG (1000+300)/600 = 2.1667 m
    expect(store.notifications.map((n) => n.id)).not.toContain('CRIT-MB-001')
    store.updateStationWeight(1, 150) // CG (1000+450)/650 = 2.2308 m: aft of Utility (2.2), inside Normal (2.5)
    expect(store.notifications.map((n) => n.id)).not.toContain('CRIT-MB-001')
    store.changeCertificationCategory('Utility')
    expect(store.activeEnvelopeSI.map((p) => p.armOrMoment)).toEqual([1, 2.2, 2.2, 1])
    expect(store.notifications).toContainEqual(expect.objectContaining({ id: 'CRIT-MB-001', severity: 'CRITICAL' }))
  })

  it('REQ-MB-013: only the category-allowed stations enter the calculation', () => {
    const store = useMassBalanceStore()
    store.loadProfile(synthetic)
    store.updateStationWeight(0, 80)
    store.updateStationWeight(2, 100) // Baggage, Normal only
    expect(store.availableStations.map((s) => s.name)).toEqual(['Front', 'Rear', 'Baggage'])
    expect(store.lastResult!.takeoffCenterOfGravityPoint.mass).toBeCloseTo(680, 9)
    store.changeCertificationCategory('Utility')
    expect(store.availableStations.map((s) => s.name)).toEqual(['Front', 'Rear'])
    expect(store.lastResult!.takeoffCenterOfGravityPoint.mass).toBeCloseTo(580, 9)
  })
})
