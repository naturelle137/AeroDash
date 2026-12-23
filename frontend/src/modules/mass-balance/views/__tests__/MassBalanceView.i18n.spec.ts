import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import MassBalanceView from '../MassBalanceView.vue'
import { useFleetStore } from '@/modules/aircraft/stores/fleet.store'
import { useLocale } from '@/shared/i18n/locale'
import { keyed } from '@/shared/i18n/notification-text'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import type { AircraftProfile } from '@/core/adapters/aircraft.schema'
import type { MathCoreResult } from '@/modules/mass-balance/stores/mass-balance.types'

vi.mock('@/core/adapters/mass-balance.adapter', () => ({
  calculateMassBalance: vi.fn<(input: unknown) => MathCoreResult>(),
}))

vi.mock('@/modules/aircraft/services/fleet.repository', () => ({
  fleetRepository: {
    findAll: vi.fn<() => Promise<AircraftProfile[]>>().mockResolvedValue([]),
    create: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
    update: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
    deleteById: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
    findById: vi.fn<() => Promise<AircraftProfile | undefined>>().mockResolvedValue(undefined),
    openDB: vi.fn<() => Promise<IDBDatabase>>().mockResolvedValue({} as IDBDatabase),
  },
}))

const draftProfile = {
  id: 'draft-1',
  ownerId: 'test-owner',
  registration: 'D-ELUX',
  manufacturer: 'Tecnam',
  model: 'P2008 JC',
  icaoTypeDesignator: 'ZZZZ',
  sourceUnit: 'kg',
  referenceDatumDescription: 'Test',
  referenceDatumLocation: 'Station 0',
  shareCode: null,
  status: 'draft',
  schemaVersion: 1,
  powertrain: 'combustion',
  passengerProfiles: [],
  weighingReports: [],
  loadPoints: [],
  certificationCategories: [],
} as unknown as AircraftProfile

function mountView() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: { template: '<div />' } }, { path: '/fleet', name: 'fleet', component: { template: '<div />' } }],
  })
  return mount(MassBalanceView, { global: { plugins: [router] } })
}

function seedFleet(profiles: AircraftProfile[]): void {
  const fleet = useFleetStore()
  fleet.profiles = profiles
  fleet.fleetLoadState = 'READY'
  fleet.fleetLoadError = null
}

describe('MassBalanceView language', () => {
  const { setLocale } = useLocale()

  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    setActivePinia(createPinia())
  })
  afterEach(() => setLocale('en'))

  it('shows the German page, empty-fleet call to action and disclaimer in de', async () => {
    setLocale('de')
    seedFleet([])
    const view = mountView()
    await flushPromises()
    const text = view.text()
    expect(text).toContain('Flugvorbereitung')
    expect(text).toContain('Masse und Schwerpunkt')
    expect(text).toContain('Noch kein Flugzeug in der Flotte')
    expect(text).toContain('+ Flugzeug hinzufügen')
    expect(text).toContain('Nur zur Orientierung')
    expect(text).toContain('kein zertifiziertes Luftfahrtgerät')
    expect(text).not.toContain('Flight Preparation')
    expect(text).not.toContain('No aircraft in your fleet yet')
    expect(text).not.toContain('Advisory only')
    view.unmount()
  })

  it('shows the same page in English in en', async () => {
    setLocale('en')
    seedFleet([])
    const view = mountView()
    await flushPromises()
    const text = view.text()
    expect(text).toContain('Flight Preparation')
    expect(text).toContain('No aircraft in your fleet yet')
    expect(text).toContain('+ Add Aircraft')
    expect(text).toContain('Advisory only')
    expect(text).not.toContain('Flugvorbereitung')
    expect(text).not.toContain('Zuletzt verwendet')
    view.unmount()
  })

  it('localises the aircraft picker, draft tag and acknowledgement', async () => {
    seedFleet([draftProfile])
    for (const [lang, tag, heading, action, absent] of [
      ['de', '[Entwurf]', 'Entwurfsprofil.', 'Trotzdem fortfahren', '[Draft]'],
      ['en', '[Draft]', 'Draft Profile.', 'Continue anyway', '[Entwurf]'],
    ] as const) {
      setLocale(lang)
      const view = mountView()
      await flushPromises()
      const select = view.get('#aircraft-select')
      expect(select.text()).toContain(tag)
      expect(select.text()).not.toContain(absent)
      await select.setValue('draft-1')
      await flushPromises()
      const ack = view.get('.draft-ack')
      expect(ack.text()).toContain(heading)
      expect(ack.text()).toContain(action)
      view.unmount()
    }
  })

  it('shows Mass & Balance notifications in the chosen language', async () => {
    seedFleet([draftProfile])
    for (const [lang, shown, absent] of [['de', 'Entwurfsprofil in Verwendung', 'Draft Profile Active'], ['en', 'Draft Profile Active', 'Entwurfsprofil in Verwendung']] as const) {
      setLocale(lang)
      const view = mountView()
      await flushPromises()
      await view.get('#aircraft-select').setValue('draft-1')
      await flushPromises()
      await view.get('.draft-ack button').trigger('click')
      await flushPromises()
      useMassBalanceStore().$patch({ uiState: 'WARNING', notifications: [{ id: 'WARN-AC-002', severity: 'WARNING', ...keyed('notif.mb.draftProfile'), context: 'Aircraft.Status', persistent: true, dismissible: true }] })
      await flushPromises()
      expect(view.text()).toContain(shown)
      expect(view.text()).not.toContain(absent)
      view.unmount()
    }
  })
})
