import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { infoTerm } from '@/shared/i18n/info-terms'
import UnitPreferencesFieldset from './UnitPreferencesFieldset.vue'
import CorrectionSourcePanel from './CorrectionSourcePanel.vue'

beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })

describe('unit preferences help', () => {
  it('has one help for the fieldset and keeps the group name', async () => {
    const view = mount(UnitPreferencesFieldset)
    expect(view.get('legend').text()).toBe('Unit preferences')
    const buttons = view.findAll('button.info-popover__button')
    expect(buttons).toHaveLength(1)
    expect(buttons[0]!.attributes('aria-label')).toBe('Unit preferences info')
    await buttons[0]!.trigger('click')
    expect(view.get('[role="note"]').text()).toContain('only the unit of an entry that is still empty')
  })

  it.each(['en', 'de'] as const)('describes the three rules in %s', (locale) => {
    expect(infoTerm('unitPreferences', locale).explanation.length).toBeGreaterThan(60)
    expect(infoTerm('manualConfiguration', locale).explanation.length).toBeGreaterThan(60)
  })
})

describe('manual configuration help', () => {
  const profile = { icaoTypeDesignator: 'P208' } as never
  it('shows a help next to the select for the P2008 only, label unchanged', async () => {
    const view = mount(CorrectionSourcePanel, { props: { configuration: '', profile, tablesComplete: false, ready: false, inputsRevision: '' } })
    expect(view.get('label').text()).toContain('Applicable manual configuration')
    const button = view.get('button[aria-label="Applicable manual configuration info"]')
    await button.trigger('click')
    expect(button.attributes('aria-expanded')).toBe('true')
    const other = mount(CorrectionSourcePanel, { props: { configuration: '', profile: undefined, tablesComplete: false, ready: false, inputsRevision: '' } })
    expect(other.find('button.info-popover__button').exists()).toBe(false)
  })
})
