import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { useLoadedUnitPreferences } from '../stores/unit-preferences.store'
import FlightPrepPerformance from './FlightPrepPerformance.vue'

// Masses used follow the saved result mass unit (REQ-SYS-051); lookup inputs stay in kg.
const PanelStub = { template: '<div><slot name="masses" /></div>' }
function mountWith(takeoffKg: number, landingKg: number) {
  return mount(FlightPrepPerformance, {
    props: {
      wind: {} as never, notesEnabled: false,
      step: { tables: undefined, inputKey: '', manualConfiguration: {} } as never,
      context: { profile: null, ready: false, notReadyReason: 'x',
        takeoff: { status: 'ready', massKg: takeoffKg, origin: 'M&B' },
        landing: { status: 'ready', massKg: landingKg, origin: 'M&B' } } as never,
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
