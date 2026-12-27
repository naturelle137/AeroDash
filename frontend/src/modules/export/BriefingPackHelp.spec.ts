import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { CATALOGUE } from '@/shared/i18n/catalogue'
import { INFO_TERMS, infoTerm } from '@/shared/i18n/info-terms'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import source from './MbPrintPreview.vue?raw'

// REQ-UI-012
const TERMS = ['briefingOutput', 'briefingUnverified', 'briefingHandover', 'briefingDisabled'] as const

afterEach(() => vi.restoreAllMocks())

describe('Briefing Pack help', () => {
  it.each(TERMS)('%s has distinct English and German text without numbers', (id) => {
    expect(INFO_TERMS[id].de.explanation).not.toBe(INFO_TERMS[id].en.explanation)
    for (const locale of ['en', 'de'] as const) {
      expect(INFO_TERMS[id][locale].explanation).not.toMatch(/\d/)
      expect(INFO_TERMS[id][locale].label).toBeTruthy()
    }
  })

  it('states the substance of each term in both languages', () => {
    expect(INFO_TERMS.briefingOutput.en.explanation).toMatch(/same snapshot.*invalidates/is)
    expect(INFO_TERMS.briefingOutput.de.explanation).toMatch(/denselben Snapshot.*ungültig/is)
    expect(INFO_TERMS.briefingUnverified.en.explanation).toContain('[UNVERIFIED]')
    expect(INFO_TERMS.briefingUnverified.de.explanation).toContain('[UNVERIFIED]')
    expect(INFO_TERMS.briefingHandover.en.explanation).toMatch(/does not store/)
    expect(INFO_TERMS.briefingHandover.de.explanation).toMatch(/speichert diese Eingaben nicht/)
  })

  it('does not contain "Briefing Pack" in a label, which would collide with the dialog button names', () => {
    for (const id of TERMS) for (const l of ['en', 'de'] as const) expect(INFO_TERMS[id][l].label).not.toMatch(/Briefing Pack|Download PDF/)
  })

  it.each([['en-GB', 'Print and PDF info', 'same snapshot'], ['de-DE', 'Drucken und PDF info', 'denselben Snapshot']])('%s opens by button and shows the text', async (lang, name, text) => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue(lang)
    const view = mount(InfoPopover, { props: { term: 'briefingOutput' } })
    expect(view.get('button').attributes('aria-label')).toBe(name)
    await view.get('button').trigger('click')
    expect(view.get('[role="note"]').text()).toContain(text)
    expect(view.get('[role="note"]').isVisible()).toBe(true)
  })

  it('places a help beside each control and keeps the gate text', () => {
    for (const term of TERMS) expect(source).toContain(`term="${term}"`)
    expect(CATALOGUE.en['bp.gate.body']).toContain('page one of the pack then states that it rests on unverified data')
    expect(CATALOGUE.en['bp.handover.names']).toBe('Handover names (optional, printed as unverified, not stored)')
    expect(source).toContain("t('bp.gate.body'")
    expect(source).toContain("t('bp.handover.names')")
    expect(infoTerm('briefingDisabled', 'en').label).toBe('Why unavailable')
  })
})
