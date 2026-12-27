import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import AircraftProfileWizardView from '../AircraftProfileWizardView.vue'
import EnvelopeSection from '../../components/EnvelopeSection.vue'
import LoadPointsSection from '../../components/LoadPointsSection.vue'
import { useLocale } from '@/shared/i18n/locale'
import type { AircraftProfileLoadPoint } from '@/core/adapters/aircraft.schema'

async function mountWizard() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/fleet', name: 'fleet', component: { template: '<div />' } },
      { path: '/fleet/new', name: 'fleet-new', component: AircraftProfileWizardView },
    ],
  })
  router.push('/fleet/new')
  await router.isReady()
  const wrapper = mount({ template: '<router-view />' }, { global: { plugins: [router] } })
  await flushPromises()
  return wrapper
}

const category = {
  category: 'Aerobatic' as const,
  mtom: 650,
  maxZeroFuelMass: null,
  graphType: 'arm' as const,
  envelope: [1, 2, 3, 4].map((i) => ({ armOrMoment: i, mass: 400 + i })),
}

const station: AircraftProfileLoadPoint = {
  name: 'Pilot',
  kind: 'occupant',
  arm: 1.9,
  armLookup: [],
  operationalLimit: null,
  defaultQuantity: 0,
  unit: 'kg',
  allowableCategories: null,
  fuelTank: null,
}

describe('aircraft wizard in German', () => {
  const { setLocale } = useLocale()
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    setLocale('de')
  })
  afterEach(() => setLocale('en'))

  it('shows the identity step in German', async () => {
    const wrapper = await mountWizard()
    const text = wrapper.text()
    expect(text).toContain('Neues Flugzeug hinzufügen')
    expect(text).toContain('Schritt 1: Flugzeugkennung')
    expect(text).toContain('POH-Masseneinheit')
    expect(text).toContain('Weiter →')
    expect(text).not.toContain('Add New Aircraft')
    expect(text).not.toContain('Aircraft Identity')
    expect(text).not.toContain('Continue')
  })

  it('shows the envelope section in German', () => {
    const wrapper = mount(EnvelopeSection, { props: { modelValue: [category], sectionId: 'e', sourceUnit: 'lb-in' } })
    const text = wrapper.text()
    expect(text).toContain('Kategorie 1')
    expect(text).toContain('höchstzulässige Startmasse')
    expect(text).toContain('Kunstflug')
    expect(text).toContain('Hebelarm (lb·in)'.replace('lb·in', 'in'))
    expect(text).not.toContain('Maximum Take-Off Mass')
    expect(text).not.toContain('Add Point')
  })

  it('shows the load stations section in German', () => {
    const wrapper = mount(LoadPointsSection, { props: { modelValue: [station], sectionId: 'l', sourceUnit: 'kg' } })
    const text = wrapper.text()
    expect(text).toContain('Beladestationen beschreiben')
    expect(text).toContain('Stationsname')
    expect(text).toContain('Beladestation hinzufügen')
    expect(text).not.toContain('Station Name')
    expect(text).not.toContain('Add Load Station')
  })
})
