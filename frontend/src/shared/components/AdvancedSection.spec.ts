import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import AdvancedSection from './AdvancedSection.vue'

const make = (props: Record<string, unknown>) => mount(AdvancedSection, { props: { summary: 'Safety factor', ...props }, slots: { default: '<input />' } })
const isOpen = (w: ReturnType<typeof make>) => (w.get('details').element as HTMLDetailsElement).open

describe('AdvancedSection', () => {
  it('is collapsed without an active entry', () => {
    expect(isOpen(make({ active: false }))).toBe(false)
  })

  it('opens at mount and shows a marker when it holds an entry', () => {
    const w = make({ active: true })
    expect(isOpen(w)).toBe(true)
    expect(w.get('summary').text()).toContain('active')
  })

  it('opens when an entry appears later', async () => {
    const w = make({ active: false })
    await w.setProps({ active: true })
    await nextTick()
    expect(isOpen(w)).toBe(true)
  })
})
