import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { MANUAL_RUNWAY_RECORD_VERSION, type ManualRunwayRecord } from '@/core/logic/manual-runway'
import AnnotationPanel from '@/modules/annotations/AnnotationPanel.vue'
import WindLimitsSummary from '@/modules/aircraft/components/WindLimitsSummary.vue'
import HandoverExchange from '@/modules/export/HandoverExchange.vue'
import FlightPlansPanel from '@/modules/sync/FlightPlansPanel.vue'
import { useLocale } from '@/shared/i18n/locale'
import { useFlightPlanStore } from './stores/flight-plan.store'
import { summarizeAerodrome } from './services/aerodrome-summary'
import FlightSection from './FlightSection.vue'

const record: ManualRunwayRecord = {
  schemaVersion: MANUAL_RUNWAY_RECORD_VERSION,
  savedAt: '2026-11-12T08:00:00.000Z',
  runway: { aerodrome: 'TEST', icao: 'TEST', designator: '27', heading: 270, tora: { value: 800, unit: 'm' }, lda: { value: 700, unit: 'm' }, fieldElevation: { value: 1000, unit: 'ft' }, surface: { type: 'paved', condition: 'dry' } },
}
const empty = { qnh: { qnh: '', qnhUnit: 'hPa' }, wind: { windDirection: '', windSpeed: '', unit: 'kt', gustSpeed: '' } }

beforeEach(() => { setActivePinia(createPinia()); localStorage.clear(); useLocale().setLocale('de') })
afterEach(() => useLocale().setLocale('en'))

describe('Flight Prep extras in German', () => {
  it('renders the Flight section with Abflug, Ziel and Ausweichplatz', () => {
    const view = mount(FlightSection)
    const plan = useFlightPlanStore()
    plan.local = false
    return nextTick().then(() => {
      const text = view.text()
      expect(text).toContain('Abflug')
      expect(text).toContain('Ziel')
      expect(text).toContain('Ausweichplatz (optional)')
      expect(text).toContain('Geplantes Datum und Uhrzeit (Ortszeit)')
      expect(text).toContain('Noch keine Piste. Eine unten unter Manuelle Piste eingeben')
      expect(text).not.toMatch(/Departure|Destination|Alternate|Planned date/)
    })
  })
  it('words the aerodrome summary in German with a decimal comma', () => {
    const conditions = { qnh: { qnh: '1013.25', qnhUnit: 'hPa' }, wind: { windDirection: '270', windSpeed: '10', unit: 'kt', gustSpeed: '' } }
    // Without a stored variation the unstated references derive nothing; the German text names what is missing.
    expect(summarizeAerodrome(record, conditions).wind.text).toBe('fehlt: Missweisung von TEST')
    const stated = { ...record, runway: { ...record.runway, headingReference: 'true' as const } }
    const summary = summarizeAerodrome(stated, conditions, { windReference: 'true' })
    expect(summary.label).toBe('TEST Piste 27')
    expect(summary.pressureAltitude.text).toBe('1000 ft (QNH 1013.25 hPa, Platzhöhe 1000 ft)')
    expect(summary.wind.text).toMatch(/^Gegenwind .* kt, Seitenwind .* kt/)
    expect(summarizeAerodrome(record, empty).pressureAltitude.text).toBe('QNH für diesen Flugplatz eingeben.')
  })
  it('renders the handover exchange, saved plans and wind limits in German', () => {
    expect(mount(HandoverExchange, { props: { notice: null } }).text()).toContain('Übergabedatei speichern')
    expect(mount(FlightPlansPanel, {
      props: { workspaceId: 'w', workspaceName: 'Club', aircraftLabel: () => null, gate: (run: () => void) => run(), build: async () => ({ error: () => 'x' }), open: async () => ({ kind: 'opened' as const, message: () => '' }) },
    }).text()).toContain('Meine Flugpläne in Club')
    const wind = mount(WindLimitsSummary, { props: { windLimits: [{ component: 'MaxCrosswind', value: 12.5, unit: 'kt', classification: 'Limit' }] } }).text()
    expect(wind).toContain('Seitenwind')
    expect(wind).toContain('12,5 kt')
    expect(wind).toContain('Grenzwert (verbindlich)')
  })
  it('renders the instructor notes panel in German', () => {
    const text = mount(AnnotationPanel, { props: { aircraftId: 'a1' } }).text()
    expect(text).toContain('Notizen des Fluglehrers')
    expect(text).toContain('Keine Notizen des Fluglehrers für dieses Flugzeug.')
  })
})
