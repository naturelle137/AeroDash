import { afterEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'

import { useLocale } from '@/shared/i18n/locale'
import AppLanguageSwitch from '../AppLanguageSwitch.vue'

afterEach(() => useLocale().setLocale('en'))

describe('AppLanguageSwitch', () => {
  it('offers the other language and switches the app, remembering the choice', async () => {
    useLocale().setLocale('en')
    const wrapper = mount(AppLanguageSwitch)
    expect(wrapper.text()).toContain('DE Switch language: Deutsch')
    await wrapper.trigger('click')
    expect(useLocale().locale.value).toBe('de')
    expect(localStorage.getItem('aerodash.disclaimer.lang.v1')).toBe('de')
    expect(wrapper.text()).toContain('EN Sprache wechseln: English')
  })
})
