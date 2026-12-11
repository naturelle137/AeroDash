import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h } from 'vue'
import { beforeEach, describe, expect, it } from 'vitest'
import { testPohAircraft } from '../../../../tests/fixtures/poh-aircraft'
import { usePerformanceStep, type PerformanceStep } from '../composables/performance-step'
import PerformanceStepPanel from './PerformanceStepPanel.vue'

beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })

// REQ-UI-012, REQ-PF-092
describe('calculation basis help', () => {
  it('offers pressure and density altitude help beside an assessed result only, without changing it', async () => {
    let step!: PerformanceStep
    const profile = testPohAircraft()
    const view = mount(defineComponent({
      setup() {
        step = usePerformanceStep(() => ({ ready: true, notReadyReason: '', profile, category: 'Normal', takeoff: { status: 'ready', massKg: 900, origin: 'M&B' }, landing: { status: 'ready', massKg: 900, origin: 'M&B' } }))
        return () => h(PerformanceStepPanel, { step, canCompute: true })
      },
    }), { global: { stubs: { RouterLink: true } } })
    const help = () => view.findAll('button[aria-label="Pressure altitude info"], button[aria-label="Density altitude info"]')
    expect(help()).toHaveLength(0)

    step.pa.method.value = 'direct'
    step.pa.direct.value = '1000'
    step.temperature.value = '15'
    await view.vm.$nextTick()
    expect(help()).toHaveLength(2)

    const line = () => view.findAll('.results p').filter(p => /^(Pressure altitude used|Density altitude):/.test(p.text())).map(p => p.text())
    const before = line()
    expect(before).toHaveLength(2)
    expect(before[1]).toContain('(approximation, not a POH value)')
    for (const button of help()) await button.trigger('click')
    expect(line()).toEqual(before)
    view.unmount()
  })
})
