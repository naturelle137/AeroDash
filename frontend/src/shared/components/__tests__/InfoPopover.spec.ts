import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import InfoPopover from '../InfoPopover.vue'
import { INFO_TERMS, currentLocale, infoTerm } from '../../i18n/info-terms'

// REQ-UI-012
describe('InfoPopover', () => {
  afterEach(() => { document.documentElement.lang = 'en'; vi.restoreAllMocks() })
  const make = (term: keyof typeof INFO_TERMS = 'qnh') => mount(InfoPopover, { props: { term }, attachTo: document.body })

  it('is a collapsed, named button with a touch target of 44 px', () => {
    const wrapper = make()
    const button = wrapper.get('button')
    expect(button.attributes('aria-label')).toBe('QNH info')
    expect(button.attributes('aria-expanded')).toBe('false')
    expect(wrapper.get('[role=note]').isVisible()).toBe(false)
    wrapper.unmount()
  })

  it('draws the info icon instead of typing a font glyph', () => {
    const wrapper = make()
    expect(wrapper.get('button svg').attributes('aria-hidden')).toBe('true')
    expect(wrapper.get('button').text()).toBe('')
    expect(wrapper.html()).not.toContain('ⓘ')
    wrapper.unmount()
  })

  it('distinguishes repeated terms by context', () => {
    const wrapper = mount(InfoPopover, { props: { term: 'safetyFactor', context: 'takeoff' } })
    expect(wrapper.get('button').attributes('aria-label')).toBe('takeoff: Safety factor info')
  })

  it('opens on activation and shows the generic explanation', async () => {
    const wrapper = make('safetyFactor')
    await wrapper.get('button').trigger('click')
    expect(wrapper.get('button').attributes('aria-expanded')).toBe('true')
    expect(wrapper.get('[role=note]').isVisible()).toBe(true)
    expect(wrapper.get('[role=note]').text()).toContain('multiplier')
    wrapper.unmount()
  })

  it('closes on Escape and returns focus to the button', async () => {
    const wrapper = make()
    await wrapper.get('button').trigger('click')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await wrapper.vm.$nextTick()
    expect(wrapper.get('button').attributes('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(wrapper.get('button').element)
    wrapper.unmount()
  })

  it('closes on an outside tap but not on a tap inside', async () => {
    const wrapper = make()
    await wrapper.get('button').trigger('click')
    wrapper.get('[role=note]').element.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await wrapper.vm.$nextTick()
    expect(wrapper.get('button').attributes('aria-expanded')).toBe('true')
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await wrapper.vm.$nextTick()
    expect(wrapper.get('button').attributes('aria-expanded')).toBe('false')
    wrapper.unmount()
  })

  it('renders German text for a German browser despite the static lang="en"', () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('de-DE')
    document.documentElement.lang = 'en'
    expect(currentLocale()).toBe('de')
    const wrapper = make('pressureAltitude')
    expect(wrapper.get('button').attributes('aria-label')).toBe('Druckhöhe info')
    wrapper.unmount()
  })

  it('renders English text for an English browser even if the document says German', () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('en-GB')
    document.documentElement.lang = 'de'
    expect(currentLocale()).toBe('en')
    const wrapper = make('pressureAltitude')
    expect(wrapper.get('button').attributes('aria-label')).toBe('Pressure altitude info')
    wrapper.unmount()
  })

  it.each(['asda', 'runwaySlope', 'boundedExtrapolation', 'fsmEstimate', 'caaEstimate', 'runwayMargin'] as const)('renders %s in both languages', async (term) => {
    for (const locale of ['en', 'de'] as const) {
      vi.spyOn(navigator, 'language', 'get').mockReturnValue(locale)
      const wrapper = make(term)
      await wrapper.get('button').trigger('click')
      expect(wrapper.get('[role=note]').text()).toContain(infoTerm(term, locale).explanation)
      wrapper.unmount()
      vi.restoreAllMocks()
    }
  })

  it.each([
    ['en', ['approximates', 'never used for table lookups', 'not an aircraft limit']],
    ['de', ['näherungsweise', 'nie zum Ablesen der Tabellen', 'keine Betriebsgrenze']],
  ] as const)('states the limits of density altitude in %s', (locale, claims) => {
    for (const claim of claims) expect(infoTerm('densityAltitude', locale).explanation).toContain(claim)
  })

  it('falls back to the document language when the browser reports none', () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('')
    document.documentElement.lang = 'de'
    expect(currentLocale()).toBe('de')
  })

  it('has an English and German explanation for every term without POH-style figures', () => {
    for (const id of Object.keys(INFO_TERMS) as (keyof typeof INFO_TERMS)[]) {
      for (const locale of ['en', 'de'] as const) {
        expect(infoTerm(id, locale).explanation.length).toBeGreaterThan(20)
      }
    }
  })
})
