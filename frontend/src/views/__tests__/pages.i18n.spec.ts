import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { useLocale } from '@/shared/i18n/locale'
import ContributeView from '../ContributeView.vue'
import AboutView from '../AboutView.vue'
import SettingsView from '../SettingsView.vue'
import PrivacyView from '../PrivacyView.vue'

vi.mock('@/modules/aircraft/stores/fleet.store', () => ({
  useFleetStore: () => ({ profiles: [], unreadableProfileCount: 0, fleetLoadState: 'READY', loadAll: vi.fn<() => Promise<void>>().mockResolvedValue(undefined) }),
}))

const router = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: { template: '<i/>' } }] })

beforeEach(() => {
  setActivePinia(createPinia())
  useLocale().setLocale('de')
})
afterEach(() => useLocale().setLocale('en'))

describe('pages in German', () => {
  it('Contribute: category screen, defect form and severity labels', async () => {
    const w = mount(ContributeView)
    expect(w.get('h1').text()).toBe('Hilf uns, AeroDash zu verbessern')
    expect(w.text()).not.toContain('Help us improve')
    expect(w.get('[data-testid="category-defect"]').text()).toContain('Fehler melden')
    expect(w.get('ul').attributes('aria-label')).toBe('Beitragskategorie wählen')
    await w.get('[data-testid="category-defect"]').trigger('click')
    expect(w.get('h1').text()).toBe('Fehler melden')
    expect(w.get('[data-testid="bug-description"]').attributes('placeholder')).toContain('Hebelarm')
    const options = w.findAll('[data-testid="bug-severity"] option').map((o) => o.text())
    expect(options[0]).toBe('Auswählen…')
    expect(options[3]).toContain('KRITISCH')
    // The submitted value stays the English GitHub template option.
    expect(w.findAll('[data-testid="bug-severity"] option')[3]?.element.getAttribute('value')).toContain('CRITICAL')
    expect(w.get('[data-testid="bug-submit"]').attributes('aria-label')).toBe('Fülle alle Pflichtfelder aus, um das Absenden zu ermöglichen')
  })

  it('Contribute: security card', async () => {
    const w = mount(ContributeView)
    await w.get('[data-testid="category-security"]').trigger('click')
    expect(w.get('[data-testid="contribute-security-card"]').text()).toContain('vertraulich')
    expect(w.text()).not.toContain('handled privately')
  })

  it('About and Settings', async () => {
    const about = mount(AboutView, { global: { plugins: [router()] } })
    expect(about.get('h1').text()).toBe('Über AeroDash')
    const settings = mount(SettingsView, { global: { plugins: [router(), createPinia()] } })
    expect(settings.get('h1').text()).toBe('Einstellungen')
    expect(settings.get('[data-testid="account-status"]').text()).toBe('Du bist nicht angemeldet.')
    expect(settings.text()).not.toContain('You are not signed in')
  })

  it('Privacy: headings, lock form and wipe dialog', async () => {
    const w = mount(PrivacyView, { global: { plugins: [router()] } })
    await flushPromises()
    expect(w.get('h1').text()).toBe('Datenschutz und lokale Daten')
    expect(w.get('[data-testid="profile-count"]').text()).toBe('Verfügbare Profile: 0')
    expect(w.text()).not.toContain('Privacy & Local Data')
    await w.get('[data-testid="wipe-request-btn"]').trigger('click')
    expect(w.get('[data-testid="wipe-dialog"]').text()).toContain('Alles löschen')
    expect(w.get('[data-testid="wipe-confirm-input"]').attributes('aria-label')).toContain('Bestätigungsphrase')
  })
})
