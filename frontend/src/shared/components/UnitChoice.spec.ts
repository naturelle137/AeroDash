import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import UnitChoice from './UnitChoice.vue'

const props = { modelValue: 'kt', options: ['kt', 'mph'], label: 'Wind speed unit', id: 'u' }

describe('UnitChoice', () => {
  it('shows the unit as text with one change button and no picker', () => {
    const view = mount(UnitChoice, { props })
    expect(view.find('select').exists()).toBe(false)
    expect(view.get('button').text()).toContain('kt')
    expect(view.get('button').attributes('aria-label')).toBe('Wind speed unit: kt. Change')
  })

  it('opens the labelled picker in one tap and emits the chosen unit only', async () => {
    const view = mount(UnitChoice, { props, attachTo: document.body })
    await view.get('button').trigger('click')
    expect(view.find('button').exists()).toBe(false)
    expect(view.get('label[for="u"]').text()).toBe('Wind speed unit')
    expect(document.activeElement).toBe(view.get('select#u').element)
    await view.get('select').setValue('mph')
    expect(view.emitted('update:modelValue')).toEqual([['mph']])
    view.unmount()
  })
})
