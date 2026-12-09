import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import CorrectionSourcePanel from './CorrectionSourcePanel.vue'

beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })

describe('CorrectionSourcePanel intro', () => {
  it('opens with a one-line intro of at most 12 words and keeps the no-runway text', () => {
    const view = mount(CorrectionSourcePanel, { props: { configuration: '', profile: undefined, tablesComplete: false, ready: false, inputsRevision: '' } })
    const paragraphs = view.findAll('p').map((p) => p.text())
    expect(paragraphs[0]).toBe('Checks which source supplies wind, surface and slope corrections.')
    expect(paragraphs[0]!.split(/\s+/).length).toBeLessThanOrEqual(12)
    expect(paragraphs[1]).toBe('No saved manual runway. The surface source cannot be matched without a runway condition.')
  })
})
