import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ref } from 'vue'
import { testPohAircraft } from '../../../../tests/fixtures/poh-aircraft'
import { useLocale } from '@/shared/i18n/locale'
import ChecklistsSection from './ChecklistsSection.vue'
import PerformanceTablesReview from './PerformanceTablesReview.vue'
import PerformanceTablesSection from './PerformanceTablesSection.vue'
import PohCorrectionsSection from './PohCorrectionsSection.vue'
import WindLimitsSection from './WindLimitsSection.vue'
import { draftsFromProfiles } from '../services/performance-table-entry'
import { emptyClimbDraft } from '../services/climb-table-entry'

beforeEach(() => useLocale().setLocale('de'))
afterEach(() => useLocale().setLocale('en'))

describe('Aircraft table editors in German', () => {
  it('shows the performance and climb tables in German', () => {
    const model = ref(draftsFromProfiles(undefined))
    const climb = ref(emptyClimbDraft())
    const w = mount({ components: { PerformanceTablesSection }, setup: () => ({ model, climb }), template: '<PerformanceTablesSection v-model="model" v-model:climb="climb" />' })
    expect(w.text()).toContain('Startrollstrecke (TOR)')
    expect(w.text()).toContain('Steigflug: Steigrate und Steiggeschwindigkeit')
    expect(w.text()).toContain('Nicht erfasst')
    expect(w.text()).not.toContain('Not entered')
    expect(w.text()).not.toContain('Climb: rate of climb')
    expect(w.find('[aria-label="Steigflug Einheit der Druckhöhe"]').exists()).toBe(true)
  })

  it('shows the POH corrections in German', async () => {
    const w = mount(PohCorrectionsSection, { props: { modelValue: undefined, sectionId: 's' } })
    expect(w.text()).toContain('Keine Korrekturen für den Start erfasst.')
    expect(w.text()).toContain('Gegenwind')
    expect(w.text()).toContain('Befestigt: trocken')
    expect(w.text()).not.toContain('Headwind')
    expect(w.text()).not.toContain('Take-off')
  })

  it('shows the wind limits and checklists in German', () => {
    const wind = mount(WindLimitsSection, { props: { modelValue: [{ component: 'MaxCrosswind', value: 15, classification: 'Limit' }], sectionId: 's' } })
    expect(wind.text()).toContain('Seitenwind')
    expect(wind.text()).toContain('Grenzwert (verbindlich)')
    expect(wind.text()).not.toContain('Crosswind')
    const lists = mount(ChecklistsSection, { props: { modelValue: [{ title: 'Vor dem Start', items: ['Gemisch'] }], sectionId: 's' } })
    expect(lists.text()).toContain('Checkliste 1')
    expect(lists.text()).toContain('Checkliste hinzufügen')
    expect(lists.text()).not.toContain('Add checklist')
  })

  it('shows the review of imported tables in German', () => {
    const profile = testPohAircraft()
    profile.performanceProfiles = [{ flightPhase: 'TakeoffRoll', sourceUnits: { mass: 'kg', pressureAltitude: 'ft', temperature: '°C', distance: 'm' },
      dataPoints: [{ mass: 900, pressureAltitude: 0, temperature: 15, distance: 300.5 }] }]
    const w = mount(PerformanceTablesReview, { props: { profile } })
    expect(w.text()).toContain('Importierte Leistungstabellen prüfen')
    expect(w.text()).toContain('300,5')
    expect(w.text()).toContain('Extrapolation: Softwareschätzung')
    expect(w.text()).not.toContain('Review imported')
  })
})
