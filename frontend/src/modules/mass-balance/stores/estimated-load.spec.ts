import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { SessionPayloadSchema } from '@/core/domain/session.schema'
import { syntheticFuelContext } from '@/modules/fuel-endurance/services/synthetic-fuel.fixture'
import { useMassBalanceStore } from './mass-balance.store'

beforeEach(() => setActivePinia(createPinia()))

function loaded() {
  const store = useMassBalanceStore()
  store.loadProfile(syntheticFuelContext())
  store.setEstimatedLoads([{ index: 0, quantity: 42 }])
  return store
}

describe('estimated fuel load', () => {
  it('stays marked until the value changes', () => {
    const store = loaded()
    expect(store.stations[0]).toMatchObject({ weight: 42, estimated: true, verified: false })
    store.updateStationWeight(0, 42)
    expect(store.stations[0]!.estimated).toBe(true)
    store.updateStationWeight(0, 45)
    expect(store.stations[0]!.estimated).toBeUndefined()
  })

  it('loses the mark on confirmation and on a payload reset', () => {
    const store = loaded()
    store.confirmEstimatedLoad(0)
    expect(store.stations[0]).toMatchObject({ weight: 42 })
    expect(store.stations[0]!.estimated).toBeUndefined()
    store.setEstimatedLoads([{ index: 0, quantity: 42 }])
    store.resetPayload()
    expect(store.stations[0]!.estimated).toBeUndefined()
  })

  it('survives the stored session', () => {
    const store = loaded()
    const payload = SessionPayloadSchema.parse({
      version: 1, aircraftId: store.aircraft!.id, activeCategory: store.activeCategory, savedAt: '2026-01-01T00:00:00.000Z',
      stations: [{ index: 0, weight: 42, touched: true, verified: false, estimated: true }],
    })
    store.resetPayload()
    store.applyRestoredSession(payload)
    expect(store.stations[0]!.estimated).toBe(true)
  })
})
