import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import ManualRunwayPanel from '@/modules/airport/components/ManualRunwayPanel.vue'
import { useWeatherInputsStore } from '@/modules/weather/stores/weather-inputs.store'
import ManualWindComponentPanel from './ManualWindComponentPanel.vue'

beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })

const isOpen = (view: VueWrapper, summary: string) =>
  (view.findAll('details.advanced-section').find(d => d.get('summary').text().startsWith(summary))!.element as HTMLDetailsElement).open

describe('wind references section', () => {
  const panel = () => mount(ManualWindComponentPanel, { props: { weatherOnPage: true } })
  // The heading and reference fields share the one wind override fold in Flight Prep.
  const NAME = 'Wind override'

  it('starts closed while heading and references are blank', () => {
    expect(isOpen(panel(), NAME)).toBe(false)
  })

  it('opens when a heading is entered', async () => {
    const view = panel()
    ;(view.get('details.advanced-section').element as HTMLDetailsElement).open = true
    await view.get('#wind-runway-heading').setValue('270')
    expect(isOpen(view, NAME)).toBe(true)
    expect(view.get('details.advanced-section summary').text()).toContain('· active')
  })

  it('stays closed when the wind reference is stated in Conditions, which overrides nothing', async () => {
    const view = panel()
    useWeatherInputsStore().windReference = 'magnetic'
    await view.vm.$nextTick()
    expect(isOpen(view, NAME)).toBe(false)
    expect(view.get('details.advanced-section summary').text()).not.toContain('active')
  })

  it('marks a declared reference active on the standalone page, where it is entered', async () => {
    const view = mount(ManualWindComponentPanel)
    useWeatherInputsStore().windReference = 'magnetic'
    await view.vm.$nextTick()
    expect(view.findAll('details.advanced-section summary').map(s => s.text()).join('|')).toContain('· active')
  })
})

describe('runway optional sections', () => {
  const NAME = 'Airport name, bearing and variation'
  const ELEVATION = 'Field elevation (optional)'

  it('start closed when blank', () => {
    const view = mount(ManualRunwayPanel)
    expect(isOpen(view, NAME)).toBe(false)
    expect(isOpen(view, ELEVATION)).toBe(false)
  })

  it('open once a value is entered', async () => {
    const view = mount(ManualRunwayPanel)
    ;(view.findAll('details.advanced-section').find(d => d.get('summary').text().startsWith(NAME))!.element as HTMLDetailsElement).open = true
    await view.get('#manual-runway-bearing').setValue('270')
    expect(view.findAll('details.advanced-section summary').find(s => s.text().startsWith(NAME))!.text()).toContain('· active')
    ;(view.findAll('details.advanced-section').find(d => d.get('summary').text().startsWith(ELEVATION))!.element as HTMLDetailsElement).open = true
    await view.get('#manual-runway-elevation').setValue('100')
    expect(view.findAll('details.advanced-section summary').find(s => s.text().startsWith(ELEVATION))!.text()).toContain('· active')
  })
})
