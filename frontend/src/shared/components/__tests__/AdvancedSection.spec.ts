import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import AdvancedSection from '../AdvancedSection.vue'

describe('AdvancedSection', () => {
  it('reopens while active and can be closed once inactive', async () => {
    const wrapper = mount(AdvancedSection, { props: { summary: 'Obstacle', active: true } })
    const details = wrapper.get('details')
    const close = async () => {
      details.element.open = false
      await details.trigger('toggle')
    }

    await close()
    expect(details.element.open).toBe(true)

    await wrapper.setProps({ active: false })
    await close()
    expect(details.element.open).toBe(false)
  })
})
