import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { AircraftProfileSchema } from '@/core/adapters/aircraft.schema'
import { arrivalCgForPlanning } from '@/modules/fuel-endurance/services/arrival-cg'
import { returnTankLoads } from '@/modules/fuel-endurance/services/return-tank-loads'
import { SEQUENCE, taxiLoads, taxiProfile, type TaxiCase } from '@/modules/fuel-endurance/services/taxi-reference.fixture'
import { useMassBalanceStore } from '../mass-balance.store'

function load(kind: TaxiCase, limits: { mtom?: number; ramp?: number } = {}) {
  setActivePinia(createPinia())
  const store = useMassBalanceStore()
  store.loadProfile(taxiProfile(kind, limits))
  taxiLoads(kind).forEach((weight, index) => store.updateStationWeight(index, weight))
  return store
}
const taxi = (store: ReturnType<typeof useMassBalanceStore>, kg: number, sequence = '') => store.setTaxiFuel({ status: 'ok', kg }, sequence)
const point = (p: { mass: number; moment: number }) => [Number(p.mass.toFixed(6)), Number(p.moment.toFixed(6))]

beforeEach(() => localStorage.clear())

describe('taxi fuel reference cases (REQ-FE-063)', () => {
  // [kind, sequence, loaded, takeoff after 5 kg taxi, landing after a further trip, trip]
  it.each([
    ['fixed', '', [770, 1638], [765, 1623], [735, 1533], 30],
    ['lookup', '', [770, 1598], [765, 1583], [735, 1493], 30],
    ['pair', SEQUENCE, [780, 1568], [775, 1563], [715, 1473], 60],
  ] as const)('%s tank', (kind, sequence, loaded, takeoff, landing, trip) => {
    const store = load(kind)
    const without = JSON.parse(JSON.stringify(store.lastResult))
    expect(point(store.lastResult!.takeoffCenterOfGravityPoint)).toEqual(loaded)
    expect(store.rampCheck).toBeNull()

    taxi(store, 5, sequence)
    expect(point(store.lastResult!.takeoffCenterOfGravityPoint)).toEqual(takeoff)
    expect(point(store.lastResult!.zeroFuelCenterOfGravityPoint)).toEqual([680, 1368])
    expect(point(store.lastResult!.migrationPath[0]!)).toEqual(takeoff)
    // Entries stay as typed; the loading rows plus the taxi deduction still add up to the takeoff mass.
    expect(store.stations.map((s) => s.weight)).toEqual(taxiLoads(kind))
    expect(Number(store.lastResult!.taxiFuel!.mass.toFixed(6))).toBe(5)
    expect(Number(store.lastResult!.taxiFuel!.moment.toFixed(6))).toBe(loaded[1] - takeoff[1])
    const arrival = arrivalCgForPlanning(store.aircraft, store.activeCategory, store.takeoffStations, store.lastResult, trip, sequence)
    expect(arrival.ok && Number(arrival.arrivalMomentKgM.toFixed(6))).toBe(landing[1])

    store.setTaxiFuel({ status: 'none' }, sequence)
    expect(JSON.parse(JSON.stringify(store.lastResult))).toEqual(without)
    expect(store.takeoffStations).toEqual(store.stations)
  })

  it('keeps takeoff values and the failing mass for a tank above its limit', () => {
    const store = load('fixed', { mtom: 780 })
    taxi(store, 5)
    store.updateStationWeight(1, 120)
    expect(point(store.lastResult!.takeoffCenterOfGravityPoint)).toEqual([785, 1683])
    expect(store.notifications.map((n) => n.id)).toEqual(expect.arrayContaining(['CRIT-MB-002', 'CRIT-MB-005', 'WARN-MB-005']))
  })

  it('leaves the estimated return loads at the arrival quantity', () => {
    const store = load('fixed')
    taxi(store, 5)
    expect(returnTankLoads(store.aircraft, store.activeCategory, store.takeoffStations, 30, '')).toEqual({ ok: true, loads: [{ index: 1, quantity: 65 }] })
  })

  it('does not hand the taxi fuel to another aircraft', () => {
    const store = load('fixed')
    taxi(store, 5)
    store.loadProfile(taxiProfile('lookup'))
    taxiLoads('lookup').forEach((weight, index) => store.updateStationWeight(index, weight))
    expect(point(store.lastResult!.takeoffCenterOfGravityPoint)).toEqual([770, 1598])
  })

  it('recalculates from the typed loads when a tank changes', () => {
    const store = load('fixed')
    taxi(store, 5)
    store.updateStationWeight(1, 50)
    expect(point(store.lastResult!.takeoffCenterOfGravityPoint)).toEqual([715, 1473])
  })
})

describe('mass before taxi (REQ-MB-039)', () => {
  const ids = (store: ReturnType<typeof useMassBalanceStore>) => store.notifications.map((n) => n.id)

  it('fails above MTOM without a ramp mass, although the takeoff mass is within it', () => {
    const store = load('fixed', { mtom: 768 })
    taxi(store, 5)
    expect(store.lastResult!.takeoffCenterOfGravityPoint.mass).toBeCloseTo(765)
    expect(store.rampCheck).toMatchObject({ limitKg: 768, basis: 'mtom', exceeded: true })
    expect(ids(store)).toContain('CRIT-MB-005')
    expect(ids(store)).not.toContain('CRIT-MB-002')
    expect(store.uiState).toBe('ERROR_CRITICAL')
  })

  it('allows a loading up to the ramp mass and checks MTOM after taxi', () => {
    const store = load('fixed', { mtom: 768, ramp: 772 })
    expect(ids(store)).toContain('CRIT-MB-002')
    taxi(store, 5)
    expect(store.rampCheck).toMatchObject({ limitKg: 772, basis: 'ramp', exceeded: false })
    expect(store.uiState).toBe('VERIFIED_SAFE')
  })

  it('still fails the takeoff mass when it stays above MTOM', () => {
    const store = load('fixed', { mtom: 760, ramp: 772 })
    taxi(store, 5)
    expect(ids(store)).toContain('CRIT-MB-002')
    expect(ids(store)).not.toContain('CRIT-MB-005')
  })
})

describe('taxi fuel that cannot be taken out (REQ-FE-064)', () => {
  it.each([
    ['burn sequence', 'pair', { status: 'ok', kg: 5 }],
    ['taxi fuel', 'fixed', { status: 'ok', kg: 91 }],
    ['taxi fuel', 'fixed', { status: 'invalid' }],
  ] as const)('names %s and gives no takeoff values (%s)', (blocker, kind, entry) => {
    const store = load(kind)
    store.setTaxiFuel(entry, '')
    expect(store.taxiBlocker).toBe(blocker)
    expect(store.lastResult).toBeNull()
    expect(store.notifications.map((n) => n.id)).toContain('WARN-FE-005')
    expect(store.uiState).toBe('WARNING')
    store.setTaxiFuel({ status: 'none' }, '')
    expect(store.taxiBlocker).toBeNull()
    expect(store.lastResult).not.toBeNull()
  })

  it('keeps the exceeded mass before taxi stated while the sequence is missing', () => {
    const store = load('pair', { mtom: 770 })
    store.setTaxiFuel({ status: 'ok', kg: 5 }, '')
    expect(store.rampCheck).toMatchObject({ massKg: 780, exceeded: true })
    expect(store.notifications.map((n) => n.id)).toContain('CRIT-MB-005')
  })
})

describe('a loading above a limit without a takeoff mass (REQ-MB-039, REQ-FE-064)', () => {
  // The fixed-tank loading is 770 kg.
  const entries = [
    ['invalid', 'fixed', { status: 'invalid' }],
    ['more than usable', 'fixed', { status: 'ok', kg: 91 }],
    ['no burn sequence', 'pair', { status: 'ok', kg: 5 }],
  ] as const
  const limits = [
    ['MTOM without a ramp mass', { mtom: 750 }, { limitKg: 750, basis: 'mtom' }],
    ['MTOM below the ramp mass', { mtom: 750, ramp: 800 }, { limitKg: 750, basis: 'mtom' }],
    ['the ramp mass', { mtom: 750, ramp: 760 }, { limitKg: 760, basis: 'ramp' }],
  ] as const

  describe.each(entries)('%s', (_entry, kind, entry) => {
    it.each(limits)('keeps %s failing', (_limit, limit, expected) => {
      const store = load(kind, limit)
      store.setTaxiFuel(entry, '')
      expect(store.lastResult).toBeNull()
      expect(store.rampCheck).toMatchObject({ exceeded: true, ...expected })
      expect(store.notifications.filter((n) => n.severity === 'CRITICAL').map((n) => n.id)).toEqual(['CRIT-MB-005'])
      expect(store.uiState).toBe('ERROR_CRITICAL')
    })

    it.each([{}, { ramp: 1005 }])('states no exceedance for a loading within the limits (%o)', (limit) => {
      const store = load(kind, limit)
      store.setTaxiFuel(entry, '')
      expect(store.rampCheck?.exceeded ?? false).toBe(false)
      expect(store.notifications.filter((n) => n.severity === 'CRITICAL')).toEqual([])
    })
  })

  it('does not claim a missing ramp mass for a profile that states one', () => {
    const key = (ramp?: number) => {
      const store = load('fixed', { mtom: 750, ...(ramp ? { ramp } : {}) })
      store.setTaxiFuel({ status: 'invalid' }, '')
      return store.notifications.find((n) => n.id === 'CRIT-MB-005')!.messageKey
    }
    expect(key()).toBe('notif.mb.rampMtom')
    expect(key(800)).toBe('notif.mb.rampMtomLoaded')
  })
})

describe('maximum ramp mass in the profile (REQ-MB-040)', () => {
  const category = (extra: object) => AircraftProfileSchema.shape.certificationCategories.element.safeParse({
    category: 'Normal', mtom: 1000, maxZeroFuelMass: null, graphType: 'arm',
    envelope: [{ mass: 500, armOrMoment: 1 }, { mass: 1000, armOrMoment: 1 }, { mass: 1000, armOrMoment: 3 }, { mass: 500, armOrMoment: 3 }], ...extra,
  })
  it('is optional and needs its source', () => {
    expect(category({}).success).toBe(true)
    expect(category({ maxRampMass: null }).success).toBe(true)
    expect(category({ maxRampMass: 1005, maxRampMassSource: 'Synthetic section 2' }).success).toBe(true)
    expect(category({ maxRampMass: 1005 }).success).toBe(false)
    expect(category({ maxRampMass: 1005, maxRampMassSource: '  ' }).success).toBe(false)
  })
})
