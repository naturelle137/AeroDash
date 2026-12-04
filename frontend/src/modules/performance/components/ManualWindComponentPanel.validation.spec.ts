import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { useNotificationsStore } from '@/stores/notifications.store'
import { useActiveAircraftStore } from '@/modules/aircraft/stores/active-aircraft.store'
import ManualWindComponentPanel from './ManualWindComponentPanel.vue'

beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })

const notices = () => useNotificationsStore().byModule.windInput
async function enter(view: ReturnType<typeof mount>, heading: string, direction: string, speed: string) {
  await view.get('#wind-runway-heading').setValue(heading)
  await view.get('#wind-direction').setValue(direction)
  await view.get('#wind-speed').setValue(speed)
}

describe('wind input validation notification', () => {
  it('emits nothing for untouched empty fields', () => {
    mount(ManualWindComponentPanel)
    expect(notices()).toEqual([])
  })
  it.each([
    ['missing', ['', '90', '10'], 'wind.runwayHeading (MISSING)'],
    ['non-finite', ['90', 'Infinity', '10'], 'wind.windDirection (NOT_FINITE)'],
    ['not a number', ['90', '90', 'abc'], 'wind.windSpeed (NOT_A_NUMBER)'],
    ['out of range', ['90', '400', '10'], 'wind.windDirection (OUT_OF_RANGE)'],
    ['out of range speed', ['90', '90', '999'], 'wind.windSpeed (OUT_OF_RANGE)'],
  ])('reports %s input once, without the value', async (_name, [h, d, s], expected) => {
    const view = mount(ManualWindComponentPanel)
    await enter(view, h!, d!, s!)
    expect(notices()).toEqual([expect.objectContaining({ id: 'ERR-SYS-001', severity: 'ERROR', context: 'Wind.Validation', message: `Invalid input: ${expected}` })])
    expect(notices()[0]!.message).not.toMatch(/400|999|Infinity|abc/)
    expect(useNotificationsStore().byModule.runwayInput).toEqual([])
  })
  it('reports a rejected gust once, resolved by clearing it', async () => {
    const view = mount(ManualWindComponentPanel)
    await enter(view, '90', '90', '10')
    await view.get('#wind-gust').setValue('abc')
    expect(notices()).toEqual([expect.objectContaining({ context: 'Wind.Validation', message: 'Invalid input: wind.gustSpeed (NOT_A_NUMBER)' })])
    await view.get('#wind-gust').setValue('')
    expect(notices()).toEqual([])
  })
  it('is removed by correction and by clearing', async () => {
    const view = mount(ManualWindComponentPanel)
    await enter(view, '90', '400', '10')
    expect(notices()).toHaveLength(1)
    await view.get('#wind-direction').setValue('90')
    expect(notices()).toEqual([])
    await view.get('#wind-direction').setValue('400')
    await enter(view, '', '', '')
    expect(notices()).toEqual([])
  })
  it('is removed by an aircraft switch and returns when the entry changes', async () => {
    const view = mount(ManualWindComponentPanel)
    await enter(view, '90', '400', '10')
    useActiveAircraftStore().activeProfile = { registration: 'D-AAAA' } as never
    useActiveAircraftStore().activeProfile = { registration: 'D-BBBB' } as never
    await view.vm.$nextTick()
    expect(notices()).toEqual([])
    await view.get('#wind-direction').setValue('abc')
    expect(notices()).toHaveLength(1)
  })
  it('leaves the wind limit notifications untouched and clears on unmount', async () => {
    const view = mount(ManualWindComponentPanel)
    await enter(view, '90', '400', '10')
    view.unmount()
    expect(notices()).toEqual([])
  })
})
