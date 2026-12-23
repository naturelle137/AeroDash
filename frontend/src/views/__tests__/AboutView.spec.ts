import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { mount, RouterLinkStub } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useAppVersionStore } from '@/stores/app-version.store'
import { useDisclaimerLanguage } from '@/shared/disclaimer/useDisclaimerLanguage'
import AboutView from '../AboutView.vue'

beforeEach(() => setActivePinia(createPinia()))
afterEach(() => vi.unstubAllGlobals())

it('shows the semantic version and the release date', () => {
  vi.stubGlobal('__RELEASE_DATE__', '2026-11-30')
  const view = mount(AboutView, { global: { stubs: { RouterLink: RouterLinkStub } } })
  const version = useAppVersionStore().currentVersion
  expect(view.text()).toContain(`v${version}`)
  expect(view.text()).toContain('2026-11-30')
})

it('shows "unknown" when the release date is unavailable', () => {
  vi.stubGlobal('__RELEASE_DATE__', null)
  expect(mount(AboutView, { global: { stubs: { RouterLink: RouterLinkStub } } }).text()).toContain('unknown')
})

it('links the guide and notification reference of the chosen language', async () => {
  vi.stubGlobal('__RELEASE_DATE__', null)
  const view = mount(AboutView, { global: { stubs: { RouterLink: RouterLinkStub } } })
  const links = () => view.findAllComponents(RouterLinkStub).map((link) => link.props('to'))
  useDisclaimerLanguage().setLanguage('en')
  await nextTick()
  expect(links()).toEqual(['/help', '/help#section-11'])
  useDisclaimerLanguage().setLanguage('de')
  await nextTick()
  expect(links()).toEqual(['/help?lang=de', '/help?lang=de#section-11'])
})

it('shows the disclaimer in English and switches to German', async () => {
  vi.stubGlobal('__RELEASE_DATE__', null)
  localStorage.clear()
  useDisclaimerLanguage().setLanguage('en')
  const view = mount(AboutView, { global: { stubs: { RouterLink: RouterLinkStub } } })
  const section = view.get('[data-testid="about-disclaimer"]')
  expect(section.text()).toContain('NO CERTIFIED AVIATION DEVICE')
  await view.get('[data-testid="disclaimer-language-de"]').trigger('click')
  expect(section.text()).toContain('KEIN ZERTIFIZIERTES LUFTFAHRTGERÄT')
  expect(section.text()).not.toContain('NO CERTIFIED AVIATION DEVICE')
  useDisclaimerLanguage().setLanguage('en')
})
