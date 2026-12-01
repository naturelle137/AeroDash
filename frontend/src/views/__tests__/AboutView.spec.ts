import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useAppVersionStore } from '@/stores/app-version.store'
import AboutView from '../AboutView.vue'

beforeEach(() => setActivePinia(createPinia()))
afterEach(() => vi.unstubAllGlobals())

it('shows the semantic version and the release date', () => {
  vi.stubGlobal('__RELEASE_DATE__', '2026-11-30')
  const view = mount(AboutView)
  const version = useAppVersionStore().currentVersion
  expect(view.text()).toContain(`v${version}`)
  expect(view.text()).toContain('2026-11-30')
})

it('shows "unknown" when the release date is unavailable', () => {
  vi.stubGlobal('__RELEASE_DATE__', null)
  expect(mount(AboutView).text()).toContain('unknown')
})
