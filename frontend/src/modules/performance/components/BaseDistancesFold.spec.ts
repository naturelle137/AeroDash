import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h, nextTick } from 'vue'
import { beforeEach, describe, expect, it } from 'vitest'
import { testPohAircraft } from '../../../../tests/fixtures/poh-aircraft'
import { usePerformanceStep, type PerformanceStep } from '../composables/performance-step'
import PerformanceStepPanel from './PerformanceStepPanel.vue'

beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })

function render(weatherOnPage: boolean) {
  let step!: PerformanceStep
  const profile = testPohAircraft()
  const mass = { status: 'ready' as const, massKg: 900, origin: 'synthetic' }
  const view = mount(defineComponent({
    setup() {
      step = usePerformanceStep(() => ({ ready: true, notReadyReason: '', profile, category: null, takeoff: mass, landing: mass }))
      return () => h(PerformanceStepPanel, { step, canCompute: true, weatherOnPage })
    },
  }), { global: { stubs: { RouterLink: true } } })
  return { view, step }
}
const open = (view: ReturnType<typeof render>['view']) =>
  (view.findAll('details').find(d => d.find('summary').text() === 'Uncorrected table distances')!.element as HTMLDetailsElement).open

describe('uncorrected table distances fold', () => {
  it('is absent in Flight Prep, where the Briefing appendix carries the uncorrected distances', async () => {
    const { view } = render(true)
    await view.get('input[value="direct"]').setValue(true)
    await view.get('#pa-direct').setValue('1000')
    await view.get('#performance-temperature').setValue('10')
    await nextTick()
    expect(view.findAll('details').some(d => d.find('summary').text() === 'Uncorrected table distances')).toBe(false)
    expect(view.text()).not.toContain('220.0 m')
  })

  it('stays open on the standalone Performance page without distances', () => {
    expect(open(render(false).view)).toBe(true)
  })
})
