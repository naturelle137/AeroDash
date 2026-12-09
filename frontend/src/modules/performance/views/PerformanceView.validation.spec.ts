import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { useNotificationsStore } from '@/stores/notifications.store'
import PerformanceView from './PerformanceView.vue'

beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })

const notices = () => useNotificationsStore().byModule.performance.filter(n => n.id === 'ERR-SYS-001')
const render = () => mount(PerformanceView, { global: { stubs: { RouterLink: true } } })

describe('standalone lookup mass validation notification', () => {
  it.each([
    ['abc', 'NOT_A_NUMBER'],
    ['Infinity', 'NOT_FINITE'],
    ['1,000', 'AMBIGUOUS'],
    ['0', 'OUT_OF_RANGE'],
  ])('reports rejected mass %s once, resolved by correction and clearing', async (bad, code) => {
    const view = render()
    expect(notices()).toEqual([])
    await view.get('#performance-mass').setValue(bad)
    expect(notices()).toEqual([expect.objectContaining({ id: 'ERR-SYS-001', context: 'Performance.Validation', message: `Invalid input: performance.mass (${code})` })])
    await view.get('#performance-mass').setValue('900')
    expect(notices()).toEqual([])
    await view.get('#performance-mass').setValue(bad)
    await view.get('#performance-mass').setValue(' ')
    expect(notices()).toEqual([])
  })

  it('shares one notification with the step entries and clears on unmount', async () => {
    const view = render()
    await view.get('#performance-mass').setValue('abc')
    await view.get('#performance-temperature').setValue('abc')
    expect(notices()).toEqual([expect.objectContaining({ message: 'Invalid input: performance.mass (NOT_A_NUMBER), performance.temperature (NOT_A_NUMBER)' })])
    view.unmount()
    expect(notices()).toEqual([])
  })
})
