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

  it.each([[false, true], [true, false]])('contained=%s opens the parent section: %s', async (contained, parentOpens) => {
    const Host = {
      components: { AdvancedSection },
      props: { active: Boolean },
      template: `<details><summary>Parent</summary><AdvancedSection summary="Obstacle" :active="active" :contained="${contained}"><input /></AdvancedSection></details>`,
    }
    const host = mount(Host, { props: { active: false }, attachTo: document.body })
    await host.setProps({ active: true })

    expect((host.element as HTMLDetailsElement).open).toBe(parentOpens)
    expect(host.get<HTMLDetailsElement>('.advanced-section').element.open).toBe(true)
    host.unmount()
  })
})
