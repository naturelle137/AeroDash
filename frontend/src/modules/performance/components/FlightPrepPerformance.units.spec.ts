import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { useLoadedUnitPreferences } from '../stores/unit-preferences.store'
import FlightPrepPerformance from './FlightPrepPerformance.vue'
import { flightPrepMassSources, type FlightPrepMassInput } from '../services/flight-prep-masses'
import { RECENT_AIRPORTS_KEY } from '@/modules/airport/services/recent-airports.repository'

// Masses used follow the saved result mass unit (REQ-SYS-051); lookup inputs stay in kg.
const PanelStub = { template: '<div><slot name="masses" /></div>' }
function mountWith(takeoffKg: number, landingKg: number, profile: unknown = null, masses?: object) {
  return mount(FlightPrepPerformance, {
    props: {
      wind: {} as never, notesEnabled: false,
      step: { tables: undefined, inputKey: '', manualConfiguration: {} } as never,
      context: { profile, ready: false, notReadyReason: 'x',
        takeoff: { status: 'ready', massKg: takeoffKg, origin: 'M&B' },
        landing: { status: 'ready', massKg: landingKg, origin: 'M&B' }, ...masses } as never,
    },
    global: { stubs: { PerformanceStepPanel: PanelStub, UnitPreferencesFieldset: true, ManualRunwayPanel: true, ManualWindComponentPanel: true, CorrectionSourcePanel: true, AnnotationPanel: true, InfoPopover: true, RouterLink: true } },
  })
}
describe('Performance masses used', () => {
  beforeEach(() => setActivePinia(createPinia()))
  it('shows kg unchanged by default', () => {
    expect(mountWith(1000.04, 900).findAll('dd').map((d) => d.text())).toEqual(['1,000.1 kg — M&B', '900.0 kg — M&B'])
  })
  it('shows lb rounded up from the unrounded kg value, across a rounding step', () => {
    useLoadedUnitPreferences().set('resultMass', 'lb')
    // 453.59237 kg = 1000 lb exactly; 453.5924 kg is just across the step
    expect(mountWith(453.59237, 453.5924).findAll('dd').map((d) => d.text())).toEqual(['1,000.0 lb — M&B', '1,000.1 lb — M&B'])
  })
})

describe('Unavailable masses', () => {
  beforeEach(() => setActivePinia(createPinia()))
  const lines = (input: Partial<FlightPrepMassInput>) => mountWith(1, 1, null, flightPrepMassSources({
    hasAircraft: true, uiState: 'VERIFIED_SAFE', hasErrorNotification: false, electric: false, arrival: null, fuelReason: 'Enter the trip.',
    lastResult: { success: true, violations: [], takeoffCenterOfGravityPoint: { mass: 900 } } as never, ...input,
  })).findAll('dd').map((d) => d.text())

  it.each([false, true])('states the takeoff reason once when Mass & Balance is invalid (electric: %s)', (electric) => {
    expect(lines({ uiState: 'ERROR_CRITICAL', electric })).toEqual([
      'Unavailable: Mass & Balance has an error or limit violation. Resolve it in section 02.',
      'Unavailable: No trip-arrival mass without a valid takeoff mass.',
    ])
  })
  it('keeps the own landing reason when takeoff is valid and the trip arrival is missing', () => {
    expect(lines({})[1]).toBe('Unavailable: No trip-arrival mass. Enter the trip. The all-usable-fuel-burned endpoint is not used for landing.')
  })
})

describe('Manual runway fold', () => {
  beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })
  const open = () => (mountWith(1, 1).get('details.runway-fold').element as HTMLDetailsElement).open
  it('stays closed without saved data', () => {
    expect(open()).toBe(false)
  })
  it('opens so the storage warning is visible when the recent history is damaged and nothing is saved', () => {
    localStorage.setItem(RECENT_AIRPORTS_KEY, '{broken')
    expect(open()).toBe(true)
  })
})

describe('Aircraft status line', () => {
  beforeEach(() => setActivePinia(createPinia()))
  it('shows only a Draft marker for an unverified profile, without repeating the aircraft', () => {
    const text = mountWith(1, 1, { registration: 'D-XXXX', manufacturer: 'M', model: 'Z', status: 'draft' }).text()
    expect(text).toContain('Draft profile')
    expect(text).not.toContain('D-XXXX')
  })
  it('shows no status line for a verified profile', () => {
    expect(mountWith(1, 1, { registration: 'D-XXXX', status: 'verified' }).text()).not.toContain('Draft profile')
  })
})
