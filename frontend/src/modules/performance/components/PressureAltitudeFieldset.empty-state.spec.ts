import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h } from 'vue'
import { beforeEach, describe, expect, it } from 'vitest'
import { usePerformanceStep, type PerformanceStep } from '../composables/performance-step'
import PerformanceStepPanel from './PerformanceStepPanel.vue'

beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })

describe.each([
  ['Performance', false],
  ['Flight Prep', true],
])('pressure-altitude empty state in %s', (_surface, weatherOnPage) => {
  async function render() {
    let step!: PerformanceStep
    const view = mount(defineComponent({
      setup() {
        step = usePerformanceStep(() => ({ ready: true, notReadyReason: '', profile: null, category: null, takeoff: { status: 'unavailable', reason: '' }, landing: { status: 'unavailable', reason: '' } }))
        return () => h(PerformanceStepPanel, { step, canCompute: false, weatherOnPage })
      },
    }), { global: { stubs: { RouterLink: true } } })
    await view.get('input[value="qnh-elevation"]').setValue(true)
    const section = () => view.get('section[aria-label="QNH and field elevation"]')
    const errors = () => section().findAll('.field-error').map((p) => p.text()).filter(Boolean)
    return { view, step, section, errors }
  }

  it('asks once for both values, without red errors or a copy button', async () => {
    const { view, section, errors } = await render()
    expect(errors()).toEqual([])
    expect(section().findAll('[aria-invalid="true"]')).toHaveLength(0)
    expect(section().text()).toContain('Enter QNH and field elevation.')
    expect(section().text()).not.toMatch(/not entered|No derived|manual runway/i)
    expect(view.get('#pa-qnh').attributes('aria-describedby')).toBe('pa-prompt')
  })

  it.each([
    ['#pa-qnh', '1013', 'Enter field elevation.'],
    ['#pa-elevation', '0', 'Enter QNH.'],
  ])('names only the missing value after %s is entered', async (selector, value, prompt) => {
    const { view, section, errors } = await render()
    await view.get(selector).setValue(value)
    expect(errors()).toEqual([])
    expect(section().get('#pa-prompt').text()).toBe(prompt)
  })

  it('shows the error for invalid text at once', async () => {
    const { view, errors } = await render()
    await view.get('#pa-qnh').setValue('abc')
    expect(errors()).toEqual(['Enter QNH as a finite decimal number.'])
    expect(view.get('#pa-qnh').attributes('aria-invalid')).toBe('true')
  })

  it('derives from a valid pair without a prompt', async () => {
    const { view, section, errors } = await render()
    await view.get('#pa-qnh').setValue('1013.25')
    await view.get('#pa-elevation').setValue('1000')
    expect(errors()).toEqual([])
    expect(section().find('#pa-prompt').exists()).toBe(false)
    expect(section().get('[aria-label="Derived pressure altitude"]').text()).toContain('1000 ft')
    expect(section().get('#pa-qnh-source').text()).toContain('QNH used: 1013.25 hPa')
  })

  it('applies the same rules to a restored draft', async () => {
    const { view, step, section, errors } = await render()
    const restore = async (qnh: string, elevation: string) => {
      step.pa.restore({ ...step.pa.snapshot(), method: 'qnh-elevation', draft: { qnh, qnhUnit: 'hPa', elevation, elevationUnit: 'ft' } })
      await view.vm.$nextTick()
    }
    await restore('abc', '')
    expect(errors()).toEqual(['Enter QNH as a finite decimal number.'])
    expect(section().get('#pa-prompt').text()).toBe('Enter field elevation.')
    await restore('', '')
    expect(errors()).toEqual([])
    expect(section().get('#pa-prompt').text()).toBe('Enter QNH and field elevation.')
  })
})
