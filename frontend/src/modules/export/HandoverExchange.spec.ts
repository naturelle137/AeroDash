import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { INFO_TERMS } from '@/shared/i18n/info-terms'
import HandoverExchange from './HandoverExchange.vue'

// REQ-UI-012
describe('handover file help', () => {
  it.each(['handoverSave', 'handoverOpen'] as const)('%s has distinct English and German text', (id) => {
    expect(INFO_TERMS[id].de.explanation).not.toBe(INFO_TERMS[id].en.explanation)
    expect(INFO_TERMS[id].en.label).not.toBe(INFO_TERMS[id].de.label)
    expect(INFO_TERMS[id].en.explanation).toMatch(/no instructor approval/)
    expect(INFO_TERMS[id].de.explanation).toMatch(/Freigabe eines Fluglehrers/)
  })
  it('states the size limit and unverified consequence from existing behaviour', () => {
    expect(INFO_TERMS.handoverOpen.en.explanation).toMatch(/256 KB/)
    expect(INFO_TERMS.handoverOpen.en.explanation).toMatch(/unverified for the Briefing Pack, Save and Export/)
  })
  it('keeps button text, test ids and the visible statement, and adds two opening toggles', async () => {
    const view = mount(HandoverExchange, { props: { notice: null } })
    expect(view.get('[data-testid="handover-export"]').text()).toBe('Save handover file')
    expect(view.get('[data-testid="handover-import"]').text()).toBe('Open handover file')
    expect(view.text()).toContain('unreviewed and unsigned')
    expect(view.text()).toContain('no instructor approval')
    const toggles = view.findAll('button.info-popover__button')
    expect(toggles.map(b => b.attributes('aria-label'))).toEqual(['Handover file contents info', 'Handover file import info'])
    await toggles[1]!.trigger('click')
    expect(toggles[1]!.attributes('aria-expanded')).toBe('true')
    expect(view.get('[role="note"]:not([style*="none"])').text()).toContain('256 KB')
  })
})
