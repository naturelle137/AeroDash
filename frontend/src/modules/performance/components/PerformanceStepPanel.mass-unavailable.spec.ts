import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h } from 'vue'
import { beforeEach, describe, expect, it } from 'vitest'
import { usePerformanceStep, type PerformanceStep } from '../composables/performance-step'
import PerformanceStepPanel from './PerformanceStepPanel.vue'

beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })

const REASON = 'Mass & Balance has an error or limit violation. Resolve it in section 02.'
function render(withMassesSlot: boolean) {
  return mount(defineComponent({
    setup() {
      const step: PerformanceStep = usePerformanceStep(() => ({ ready: true, notReadyReason: '', profile: null, category: null, takeoff: { status: 'unavailable', reason: REASON }, landing: { status: 'unavailable', reason: REASON } }))
      return () => h(PerformanceStepPanel, { step, canCompute: false }, withMassesSlot ? { masses: () => h('p', 'Masses used') } : {})
    },
  }), { global: { stubs: { RouterLink: true } } })
}

describe('base distances with unavailable mass', () => {
  it('points to Masses used instead of repeating the reason when the host shows the masses', () => {
    const text = render(true).text()
    expect(text).toContain('Takeoff unavailable – see Masses used')
    expect(text).toContain('Landing unavailable – see Masses used')
    expect(text).not.toContain(REASON)
  })
  it('keeps the verbatim reason without a masses slot', () => {
    const text = render(false).text()
    expect(text).toContain(`Takeoff unavailable: ${REASON}`)
  })
})
