import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import { SEQUENCE, taxiLoads, taxiProfile, type TaxiCase } from '../services/taxi-reference.fixture'
import { useFuelPlanning } from '../services/use-fuel-planning'
import FuelEnduranceCard from './FuelEnduranceCard.vue'

beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })

async function setup(kind: TaxiCase, method: 'direct' | 'duration') {
  const store = useMassBalanceStore()
  store.loadProfile(taxiProfile(kind))
  taxiLoads(kind).forEach((weight, index) => store.updateStationWeight(index, weight))
  const planning = useFuelPlanning()
  const wrapper = mount(FuelEnduranceCard, { props: { planning } })
  await wrapper.get('#fe-method').setValue(method)
  const set = async (id: string, text: string) => { await wrapper.get(id).setValue(text); await nextTick() }
  const value = (label: string) => planning.presentation.value.rows.find((row) => row.label === label)?.value
  return { store, planning, wrapper, set, value }
}

describe('taxi fuel in the fuel step (REQ-FE-062, REQ-FE-063)', () => {
  it.each(['direct', 'duration'] as const)('counts in the need and lowers both masses (%s)', async (method) => {
    const { planning, set, value } = await setup('fixed', method)
    if (method === 'direct') await set('#fe-direct-trip', '30')
    else { await set('#fe-consumption', '30'); await set('#fe-trip', '60') }
    await set('#fe-reserve', method === 'direct' ? '15' : '30')
    expect(value('Required fuel')).toBe('45.0 kg')
    expect(value('Takeoff mass')).toBe('770.0 kg')
    await set('#fe-taxi', '5')
    expect(value('Required fuel')).toBe('50.0 kg')
    expect(value('Remaining after required fuel')).toBe('40.0 kg')
    expect(value('Takeoff mass')).toBe('765.0 kg')
    expect(value('Estimated arrival mass')).toBe('735.0 kg')
    expect(value('Usable fuel remaining on arrival')).toBe('55.0 kg')
    expect(planning.need.value).toMatchObject({ taxiKg: 5, requiredKg: 50 })
    await set('#fe-taxi', '')
    expect(value('Required fuel')).toBe('45.0 kg')
    expect(value('Takeoff mass')).toBe('770.0 kg')
  })

  it('withholds the surplus for an unusable entry', async () => {
    const { planning, store, set, value } = await setup('fixed', 'direct')
    await set('#fe-direct-trip', '30')
    await set('#fe-reserve', '0')
    await set('#fe-taxi', '-1')
    expect(planning.need.value).toBeNull()
    expect(value('Required fuel')).toBeUndefined()
    expect(store.taxiBlocker).toBe('taxi fuel')
  })

  it('takes the taxi fuel from the tanks of the chosen burn sequence', async () => {
    const { store, set, value } = await setup('pair', 'direct')
    await set('#fe-direct-trip', '60')
    await set('#fe-reserve', '0')
    await set('#fe-taxi', '5')
    expect(store.lastResult).toBeNull()
    expect(value('Required fuel')).toBe('65.0 kg')
    await set('#fe-sequence', SEQUENCE)
    expect(store.takeoffStations.map((s) => s.weight)).toEqual([80, 45, 50])
    expect(value('Estimated arrival mass')).toBe('715.0 kg')
    expect(value('Estimated arrival CG')).toBe('2.060 m')
  })

  it('keeps a litre entry usable while a tank load is missing', async () => {
    const { store, planning, set } = await setup('fixed', 'direct')
    await set('#fe-taxi', '5')
    planning.taxiUnit.value = 'L'
    await nextTick()
    store.updateStationWeight(1, Number.NaN)
    await nextTick()
    expect(planning.taxiAddend.value).toMatchObject({ status: 'ok' })
    expect(store.notifications.map((n) => n.id)).not.toContain('WARN-FE-005')
  })

  it('clears with the aircraft', async () => {
    const { planning, store, set } = await setup('fixed', 'direct')
    await set('#fe-taxi', '5')
    store.loadProfile(taxiProfile('lookup'))
    await nextTick()
    expect(planning.taxi.value).toBe('')
    expect(store.lastResult?.taxiFuel).toBeUndefined()
  })
})
