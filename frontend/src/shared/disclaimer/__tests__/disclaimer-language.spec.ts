import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'

import DisclaimerAcknowledgementModal from '@/shared/components/DisclaimerAcknowledgementModal.vue'
import DisclaimerBody from '@/shared/components/DisclaimerBody.vue'
import { DISCLAIMER_GATE_TEXT } from '../disclaimer-gate-text'
import {
  DISCLAIMER_LANGUAGE_KEY,
  detectDisclaimerLanguage,
  useDisclaimerLanguage,
} from '../useDisclaimerLanguage'

function setNavigatorLanguage(value: string): void {
  vi.spyOn(window.navigator, 'language', 'get').mockReturnValue(value)
}

beforeEach(() => localStorage.clear())
afterEach(() => {
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

describe('disclaimer language default', () => {
  it.each([
    ['de-DE', 'de'],
    ['de', 'de'],
    ['DE-AT', 'de'],
    ['en-US', 'en'],
    ['fr-FR', 'en'],
    ['', 'en'],
  ])('navigator.language %j -> %s', (nav, expected) => {
    setNavigatorLanguage(nav)
    expect(detectDisclaimerLanguage()).toBe(expected)
  })

  it('a stored choice wins over navigator.language', () => {
    setNavigatorLanguage('de-DE')
    localStorage.setItem(DISCLAIMER_LANGUAGE_KEY, 'en')
    expect(detectDisclaimerLanguage()).toBe('en')
  })

  it('ignores an invalid stored value', () => {
    setNavigatorLanguage('de-DE')
    localStorage.setItem(DISCLAIMER_LANGUAGE_KEY, 'fr')
    expect(detectDisclaimerLanguage()).toBe('de')
  })

  it('falls back to the browser language when storage throws', () => {
    setNavigatorLanguage('de-DE')
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    expect(detectDisclaimerLanguage()).toBe('de')
  })

  it('still switches for the session when storage writes throw', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    const { language, setLanguage } = useDisclaimerLanguage()
    setLanguage('de')
    expect(language.value).toBe('de')
  })
})

describe('text parity', () => {
  it('has the same structure in both languages', () => {
    const { en, de } = DISCLAIMER_GATE_TEXT
    expect(Object.keys(de)).toEqual(Object.keys(en))
    expect(de.items.map((i) => i.strongFirst)).toEqual(en.items.map((i) => i.strongFirst))
    expect(de.items.map((i) => i.strong === '')).toEqual(en.items.map((i) => i.strong === ''))
  })
})

describe('gate in both languages', () => {
  function mountGate() {
    return mount(DisclaimerAcknowledgementModal, {
      attachTo: document.body,
      props: { open: true },
    })
  }

  it('switches to German, persists, and keeps accept behaviour identical', async () => {
    setNavigatorLanguage('en-US')
    const { reload } = useDisclaimerLanguage()
    reload()
    const wrapper = mountGate()
    expect(document.body.textContent).toContain('AeroDash is Advisory Only')

    document.querySelector<HTMLButtonElement>('[data-testid="disclaimer-language-de"]')!.click()
    await wrapper.vm.$nextTick()
    expect(localStorage.getItem(DISCLAIMER_LANGUAGE_KEY)).toBe('de')
    expect(document.body.textContent).toContain('AeroDash dient nur der Unterstützung')
    expect(document.body.textContent).not.toContain('Advisory Only')

    document.querySelector<HTMLButtonElement>('[data-testid="disclaimer-gate-accept"]')!.click()
    expect(wrapper.emitted('accept')).toHaveLength(1)
    wrapper.unmount()
  })

  it('opens in German when the browser language is German', async () => {
    setNavigatorLanguage('de-CH')
    useDisclaimerLanguage().reload()
    const wrapper = mountGate()
    expect(document.body.textContent).toContain('KEIN ZERTIFIZIERTES LUFTFAHRTGERÄT')
    expect(
      document.querySelector('[data-testid="disclaimer-language-de"]')!.getAttribute('aria-pressed'),
    ).toBe('true')
    wrapper.unmount()
  })

  it('shows the German storage advisories', async () => {
    useDisclaimerLanguage().setLanguage('de')
    const wrapper = mount(DisclaimerAcknowledgementModal, {
      attachTo: document.body,
      props: { open: true, writeFailed: true },
    })
    expect(document.querySelector('[data-testid="disclaimer-gate-write-failed"]')!.textContent).toContain(
      'konnte nicht gespeichert werden',
    )
    wrapper.unmount()
  })

  it('language buttons are at least 44 px by CSS contract and labelled', () => {
    const wrapper = mountGate()
    const btns = document.querySelectorAll('.disclaimer-lang__btn')
    expect(btns).toHaveLength(2)
    expect(btns[0]!.getAttribute('aria-label')).toBe('English')
    expect(btns[1]!.getAttribute('aria-label')).toBe('Deutsch')
    wrapper.unmount()
  })

  it('keeps the legal links in German', () => {
    useDisclaimerLanguage().setLanguage('de')
    const wrapper = mount(DisclaimerBody)
    const hrefs = wrapper.findAll('a').map((a) => a.attributes('href'))
    expect(hrefs).toEqual(['/DISCLAIMER.md', '/LICENSE.txt'])
    expect(wrapper.text()).toContain('Artikel 7–8')
  })
})
