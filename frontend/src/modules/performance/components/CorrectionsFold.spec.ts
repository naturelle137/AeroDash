import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h, nextTick } from 'vue'
import { beforeEach, describe, expect, it } from 'vitest'
import { usePerformanceStep, type PerformanceStep } from '../composables/performance-step'
import PerformanceStepPanel from './PerformanceStepPanel.vue'

beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })

function render(weatherOnPage: boolean) {
  let step!: PerformanceStep
  const view = mount(defineComponent({
    setup() {
      step = usePerformanceStep(() => ({ ready: true, notReadyReason: '', profile: null, category: null, takeoff: { status: 'unavailable', reason: '' }, landing: { status: 'unavailable', reason: '' } }))
      return () => h(PerformanceStepPanel, { step, canCompute: false, weatherOnPage })
    },
  }), { global: { stubs: { RouterLink: true } } })
  return { view, step }
}
const fold = (view: ReturnType<typeof render>['view']) => view.findAll('details').filter(d => d.find('summary').text().startsWith('Corrections and safety factors'))

describe('Flight Prep corrections fold', () => {
  it('shows one collapsed fold with both default summaries and keeps input ids', () => {
    const { view } = render(true)
    const [only = view.find('never'), ...rest] = fold(view)
    expect(rest).toHaveLength(0)
    expect((only.element as HTMLDetailsElement).open).toBe(false)
    expect(only.find('summary').text()).toContain('Takeoff: POH none, safety manual')
    expect(only.find('summary').text()).toContain('Landing: POH none, safety manual')
    expect(view.findAll('details').filter(d => ['POH correction factors (optional)', 'Safety factor'].includes(d.find('summary').text()))).toHaveLength(0)
    for (const op of ['takeoff', 'landing']) {
      for (const id of ['wind-factor', 'wind-addend', 'surface-factor', 'slope-factor', 'safety-factor']) expect(only.find(`#performance-${op}-${id}`).exists()).toBe(true)
    }
  })

  it('opens and reflects non-default values', async () => {
    const { view, step } = render(true)
    Object.assign(step.safetyFactors.takeoff, { preset: 'custom', custom: '1.5' })
    await nextTick()
    const [only = view.find('never')] = fold(view)
    expect((only.element as HTMLDetailsElement).open).toBe(true)
    expect(only.find('summary').text()).toContain('Takeoff: POH none, safety custom 1.5')
    step.corrections.landing.windFactor = '0.9'
    await nextTick()
    expect(only.find('summary').text()).toContain('Landing: POH entered')
  })

  it('keeps the standalone layout without the outer fold', () => {
    const { view } = render(false)
    expect(fold(view)).toHaveLength(0)
    expect(view.findAll('details').some(d => d.find('summary').text().startsWith('Safety factor'))).toBe(true)
  })
})
