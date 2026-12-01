import { describe, expect, it } from 'vitest'
import { effectScope } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import { useElectricPlanning } from './use-electric-planning'
import { useFuelPlanning } from './use-fuel-planning'

function setup() {
  setActivePinia(createPinia())
  const store = useMassBalanceStore()
  store.aircraft = { id: 'one', powertrain: 'electric', batteryPack: { usableEnergyKwh: 30, reserveFloorKwh: 5 } } as typeof store.aircraft
  const scope = effectScope()
  return { store, ...scope.run(() => ({ electric: useElectricPlanning(), fuel: useFuelPlanning() }))! }
}

describe('planning input-validation notification', () => {
  it('electric: none when untouched, one named error when invalid, cleared by correction and aircraft switch', () => {
    const { store, electric } = setup()
    expect(electric.validationNotifications.value).toEqual([])
    electric.available.value = '31'
    electric.power.value = 'abc'
    const [n, ...rest] = electric.validationNotifications.value
    expect(rest).toEqual([])
    expect(n).toMatchObject({ id: 'ERR-SYS-001', context: 'FuelEndurance.Validation', message: 'Invalid input: electricEnergy.available (OUT_OF_RANGE), electricEnergy.power (NOT_A_NUMBER)' })
    expect(structuredClone(electric.validationNotifications.value)).toEqual(electric.validationNotifications.value)
    electric.available.value = '20'
    electric.power.value = '20'
    expect(electric.validationNotifications.value).toEqual([])
    electric.minutes.value = '-1'
    expect(electric.validationNotifications.value).toHaveLength(1)
    store.aircraft = { ...store.aircraft!, id: 'two' }
    expect(electric.validationNotifications.value).toEqual([])
  })

  it('fuel: only the selected method counts and the entered text is not echoed', () => {
    const { fuel } = setup()
    expect(fuel.validationNotifications.value).toEqual([])
    fuel.method.value = 'duration'
    fuel.consumption.value = '0'
    fuel.trip.value = '1,200'
    expect(fuel.validationNotifications.value[0]!.message).toBe('Invalid input: fuelEndurance.consumption (OUT_OF_RANGE), fuelEndurance.trip (AMBIGUOUS_DECIMAL)')
    fuel.method.value = 'direct'
    expect(fuel.validationNotifications.value).toEqual([])
    fuel.directTripFuel.value = 'x7'
    expect(fuel.validationNotifications.value[0]!.message).toBe('Invalid input: fuelEndurance.directTripFuel (NOT_A_NUMBER)')
    expect(fuel.validationNotifications.value[0]!.message).not.toContain('x7')
    fuel.directTripFuel.value = ''
    expect(fuel.validationNotifications.value).toEqual([])
  })
})
