import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick, reactive } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { testPohAircraft } from '../../../tests/fixtures/poh-aircraft'
import { mapFleetProfileToContext } from '@/modules/mass-balance/services/fleet-profile.mapper'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import { useLocale } from '@/shared/i18n/locale'
import MbPrintPreview from './MbPrintPreview.vue'
import type { MbPrintSource } from './mb-print'

function source(): MbPrintSource {
  setActivePinia(createPinia())
  const profile = testPohAircraft()
  profile.status = 'draft'
  const store = useMassBalanceStore()
  store.loadProfile(mapFleetProfileToContext(profile))
  return reactive({ state: store.uiState, ready: true, profile, aircraft: store.aircraft,
    category: store.activeCategoryDef, result: store.lastResult, chartEnvelope: store.activeEnvelopeSI, stations: store.availableStations,
    notifications: store.notifications })
}

describe('Briefing Pack in German', () => {
  const { setLocale } = useLocale()
  beforeEach(() => setLocale('de'))
  afterEach(() => { setLocale('en'); document.body.innerHTML = ''; vi.restoreAllMocks() })

  it('shows the open button, controls, headings and the unverified gate in German', async () => {
    const wrapper = mount(MbPrintPreview, { props: { source: source() }, attachTo: document.body })
    expect(wrapper.get('button').text()).toBe('Briefing-Paket')
    await wrapper.get('button').trigger('click')
    await nextTick()
    const sheet = document.querySelector('.mb-print-sheet')!
    expect(sheet.querySelector('h1')!.textContent).toBe('Briefing-Paket zur Flugvorbereitung')
    expect(sheet.textContent).toContain('Zurück zur Vorbereitung')
    expect(sheet.textContent).toContain('Anhang')
    expect(sheet.textContent).toContain('Haftungsausschluss')
    expect(sheet.textContent).toContain('Ergebnisse Masse und Schwerpunkt')
    expect(sheet.textContent).not.toContain('Flight Preparation Briefing Pack')
    expect(sheet.textContent).not.toContain('Back to preparation')
    const buttons = [...sheet.querySelectorAll('button')].find(b => b.textContent === 'Briefing-Paket drucken')!
    buttons.click()
    await nextTick()
    expect(document.querySelector('.briefing-gate')!.textContent).toContain('enthält unverifizierte Daten')
    wrapper.unmount()
  })
})
