import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h, nextTick } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { usePerformanceStep, type PerformanceStep } from '../composables/performance-step'
import { INFO_TERMS } from '@/shared/i18n/info-terms'
import PerformanceStepPanel from './PerformanceStepPanel.vue'

// REQ-UI-012
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })

function render() {
  let step!: PerformanceStep
  const view = mount(defineComponent({
    setup() {
      step = usePerformanceStep(() => ({ ready: true, notReadyReason: '', profile: null, category: null, takeoff: { status: 'unavailable', reason: '' }, landing: { status: 'unavailable', reason: '' } }))
      return () => h(PerformanceStepPanel, { step, canCompute: false, weatherOnPage: false })
    },
  }), { global: { stubs: { RouterLink: true } } })
  return { view, step }
}

const buttonNames = (view: ReturnType<typeof render>['view']) => view.findAll('.info-popover__button').map(b => b.attributes('aria-label'))

describe('POH correction help', () => {
  it('offers one help per correction group and keeps a short unverified statement', () => {
    const { view } = render()
    const names = buttonNames(view)
    for (const label of ['POH wind correction', 'POH surface correction', 'POH slope correction']) expect(names.filter(n => n === `${label} info`)).toHaveLength(2)
    expect(view.findAll('p').some(p => /Enter either a multiplier/.test(p.text()))).toBe(false)
    expect(view.text()).toMatch(/Source and applicability are (not verified|unverified)\./)
  })

  it('offers help for each order select without changing its label', async () => {
    const { view, step } = render()
    expect(buttonNames(view)).not.toContain('Ground correction order info')
    Object.assign(step.corrections.takeoff, { windFactor: '1.1', surfaceFactor: '1.1', slopeFactor: '1.1' })
    await nextTick()
    expect(buttonNames(view)).toEqual(expect.arrayContaining(['Ground correction order info', 'Wind correction order info']))
    const labels = view.findAll('label').map(l => l.text())
    expect(labels.some(l => l.startsWith('Pilot-entered ground correction order'))).toBe(true)
    expect(labels.some(l => l.startsWith('Pilot-entered wind correction order'))).toBe(true)
  })

  it('serves German text for every new term', () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('de-DE')
    for (const id of ['windCorrectionInput', 'surfaceCorrectionInput', 'slopeCorrectionInput', 'groundCorrectionOrder', 'windCorrectionOrder'] as const) {
      expect(INFO_TERMS[id].de.label).not.toBe(INFO_TERMS[id].en.label)
    }
  })
})
