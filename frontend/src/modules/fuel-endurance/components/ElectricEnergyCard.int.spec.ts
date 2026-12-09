import { describe, expect, it } from 'vitest'
import { effectScope, toRaw } from 'vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import { useElectricPlanning } from '../services/use-electric-planning'
import ElectricEnergyCard from './ElectricEnergyCard.vue'

describe('electric energy budget', () => {
  it('updates, warns, suppresses invalid results and clears on aircraft switch', async () => {
    setActivePinia(createPinia())
    const store = useMassBalanceStore()
    store.aircraft = { id: 'one', powertrain: 'electric', batteryPack: { usableEnergyKwh: 30, reserveFloorKwh: 5 } } as typeof store.aircraft
    const planning = useElectricPlanning()
    const wrapper = mount(ElectricEnergyCard, { props: { planning } })
    await wrapper.get('#energy-available').setValue('20')
    await wrapper.get('#energy-power').setValue('20')
    expect(wrapper.text()).toContain('Estimated time to depletion60 min')
    expect(wrapper.text()).toContain('Estimated time above reserve floor45 min')
    expect(wrapper.text()).toContain('Energy budget unavailable')
    await wrapper.get('#energy-trip').setValue('45')
    await wrapper.get('#energy-reserve').setValue('0')
    expect(wrapper.text()).toContain('Estimated added reserve energy0 kWh')
    expect(wrapper.text()).toContain('Difference to reserve floor after trip and added reserve0 kWh')
    await wrapper.get('#energy-reserve').setValue('15')
    expect(wrapper.text()).toContain('after trip and added reserve is below the reserve floor')
    await wrapper.get('#energy-reserve').setValue('-1')
    expect(wrapper.text()).toContain('Added reserve budget unavailable')
    expect(wrapper.text()).not.toContain('Estimated added reserve energy')
    expect(wrapper.text()).toContain('Estimated trip energy15 kWh')
    await wrapper.get('#energy-reserve').setValue('0')
    await wrapper.get('#energy-trip').setValue('60')
    expect(wrapper.findAll('[role="alert"]').at(-1)!.text()).toContain('below the reserve floor')
    expect(wrapper.text()).toContain('-5 kWh')
    await wrapper.get('#energy-available').setValue('31')
    expect(wrapper.text()).toContain('Energy budget unavailable')
    expect(wrapper.find('[aria-label="Estimated energy budget"]').exists()).toBe(false)
    store.aircraft = { ...store.aircraft!, id: 'two' }
    expect(planning.available.value).toBe('')
    expect(planning.power.value).toBe('')
    expect(planning.minutes.value).toBe('')
    expect(planning.reserveMinutes.value).toBe('')
  })

  const setup = () => {
    setActivePinia(createPinia())
    const store = useMassBalanceStore()
    store.aircraft = { id: 'one', powertrain: 'electric', batteryPack: { usableEnergyKwh: 30, reserveFloorKwh: 5 } } as typeof store.aircraft
    const scope = effectScope()
    const planning = scope.run(() => useElectricPlanning())!
    const wrapper = mount(ElectricEnergyCard, { props: { planning } })
    const ids = () => store.notifications.map(n => n.id)
    return { store, planning, wrapper, ids, scope }
  }
  const fill = async (wrapper: ReturnType<typeof setup>['wrapper'], values: [string, string, string, string]) => {
    for (const [id, v] of [['#energy-available', values[0]], ['#energy-power', values[1]], ['#energy-trip', values[2]], ['#energy-reserve', values[3]]] as const) await wrapper.get(id).setValue(v)
  }

  it('dismisses each reserve alert separately and shows changed or recurring ones again (REQ-UI-030)', async () => {
    const { store, wrapper, ids, scope } = setup()
    const alerts = () => wrapper.findAll('.dismissible-warning')
    const dismiss = (label: string) => wrapper.findAll('button').find(b => b.text() === label)!.trigger('click')
    await fill(wrapper, ['20', '20', '60', '15'])
    expect(alerts().map(a => a.get('strong').text())).toEqual(['WARNING', 'WARNING'])
    await dismiss('Dismiss energy reserve warning')
    expect(alerts()).toHaveLength(1)
    expect(alerts()[0]!.text()).toContain('after trip and added reserve')
    await dismiss('Dismiss added reserve warning')
    expect(alerts()).toHaveLength(0)
    expect(ids().sort()).toEqual(['WARN-FE-003', 'WARN-FE-004'])
    expect(store.hasCriticalNotification || store.hasErrorNotification).toBe(false)
    await wrapper.get('#energy-reserve').setValue('30')
    expect(alerts()).toHaveLength(1)
    await wrapper.get('#energy-trip').setValue('63')
    expect(alerts()).toHaveLength(2)
    await dismiss('Dismiss energy reserve warning')
    await wrapper.get('#energy-trip').setValue('30')
    await wrapper.get('#energy-trip').setValue('63')
    expect(alerts()).toHaveLength(2)
    scope.stop()
  })

  it('emits each electric shortfall once as a cloneable WARNING and clears it on correction', async () => {
    const { store, wrapper, ids } = setup()
    await fill(wrapper, ['20', '20', '45', '15'])
    expect(ids()).toEqual(['WARN-FE-004'])
    expect(store.notifications[0]).toMatchObject({ severity: 'WARNING', context: 'FuelEndurance.ElectricAddedReserve' })
    await wrapper.get('#energy-trip').setValue('60')
    expect(ids().sort()).toEqual(['WARN-FE-003', 'WARN-FE-004'])
    expect(() => structuredClone(toRaw(store.notifications))).not.toThrow()
    await wrapper.get('#energy-reserve').setValue('0')
    expect(ids().sort()).toEqual(['WARN-FE-003', 'WARN-FE-004'])
    await wrapper.get('#energy-trip').setValue('45')
    expect(ids()).toEqual([])
    await wrapper.get('#energy-trip').setValue('60')
    await wrapper.get('#energy-power').setValue('')
    expect(ids()).toEqual([])
  })

  it('keeps an active warning through independent recomputation and clears it on aircraft switch, method loss and unmount', async () => {
    const { store, planning, wrapper, ids, scope } = setup()
    await fill(wrapper, ['20', '20', '60', '0'])
    store.notifications = [{ id: 'WARN-AC-002', severity: 'WARNING', message: 'Draft', persistent: true, dismissible: true }]
    expect(ids().sort()).toEqual(['WARN-AC-002', 'WARN-FE-003', 'WARN-FE-004'])
    store.notifications = store.notifications.filter(n => n.id !== 'WARN-FE-003')
    expect(ids().sort()).toEqual(['WARN-AC-002', 'WARN-FE-003', 'WARN-FE-004'])
    store.aircraft = { ...store.aircraft!, batteryPack: undefined } as typeof store.aircraft
    expect(ids()).toEqual(['WARN-AC-002'])
    store.aircraft = { ...store.aircraft!, batteryPack: { usableEnergyKwh: 30, reserveFloorKwh: 5 } } as typeof store.aircraft
    expect(ids()).toEqual(['WARN-AC-002', 'WARN-FE-003', 'WARN-FE-004'])
    store.aircraft = { ...store.aircraft!, id: 'two' }
    expect(planning.available.value).toBe('')
    expect(ids()).toEqual(['WARN-AC-002'])
    await fill(wrapper, ['20', '20', '60', '0'])
    expect(ids()).toContain('WARN-FE-003')
    wrapper.unmount()
    scope.stop()
    expect(ids()).toEqual(['WARN-AC-002'])
  })

  it('rounds remainders, margins and times down and trip and reserve energy up', async () => {
    const { wrapper } = setup()
    await fill(wrapper, ['20', '3', '10.0007', '0.0007'])
    const text = wrapper.text()
    expect(text).toContain('Estimated trip energy0.501 kWh')
    expect(text).toContain('Estimated remaining energy19.499 kWh')
    expect(text).toContain('Difference to reserve floor14.499 kWh')
    expect(text).toContain('Estimated added reserve energy0.001 kWh')
    await fill(wrapper, ['10.0007', '3', '0', '0.0007'])
    expect(wrapper.text()).toContain('Estimated time to depletion200.014 min')
    await fill(wrapper, ['5.0001', '3', '0', '0'])
    expect(wrapper.text()).toContain('Estimated time above reserve floor0.002 min')
    await fill(wrapper, ['20', '3', '300.0001', '0'])
    expect(wrapper.text()).toContain('Difference to reserve floor-0.001 kWh')
  })
})

describe('ambiguous electric inputs', () => {
  it.each(['#energy-available', '#energy-power', '#energy-trip', '#energy-reserve'])('rejects %s and accepts unambiguous decimals', async (field) => {
    setActivePinia(createPinia())
    const store = useMassBalanceStore()
    store.aircraft = { id: 'one', powertrain: 'electric', batteryPack: { usableEnergyKwh: 30, reserveFloorKwh: 5 } } as typeof store.aircraft
    const wrapper = mount(ElectricEnergyCard, { props: { planning: useElectricPlanning() } })
    for (const id of ['#energy-available', '#energy-power', '#energy-trip', '#energy-reserve']) await wrapper.get(id).setValue('12')
    await wrapper.get(field).setValue('1,200')
    expect(wrapper.text()).toContain('decimal separator or a thousands separator')
    expect(wrapper.find('[aria-label="Estimated energy budget"]').exists()).toBe(false)
    for (const value of ['12,5', '12,50', '12.500']) {
      await wrapper.get(field).setValue(value)
      expect(wrapper.text()).not.toContain('decimal separator or a thousands separator')
      expect(wrapper.find('[aria-label="Estimated energy budget"]').exists()).toBe(true)
    }
    wrapper.unmount()
  })
})

describe('electric energy assumptions fold', () => {
  it('keeps the estimate line visible and the assumptions collapsed by default', () => {
    setActivePinia(createPinia())
    const wrapper = mount(ElectricEnergyCard, { props: { planning: useElectricPlanning() } })
    expect(wrapper.text()).toContain('Estimate — verify against POH/AFM.')
    const fold = wrapper.get('details.advanced-section')
    expect(fold.attributes('open')).toBeUndefined()
    expect(fold.get('summary').text()).toBe('Battery assumptions')
    expect(fold.text()).toContain('Battery use does not change aircraft mass')
  })
})
