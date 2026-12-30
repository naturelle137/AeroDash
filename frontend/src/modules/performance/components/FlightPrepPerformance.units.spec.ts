import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import FlightPrepPerformance from './FlightPrepPerformance.vue'

const PanelStub = { template: '<div />' }
function mountWith(takeoffKg: number, landingKg: number, profile: unknown = null, masses?: object) {
  return mount(FlightPrepPerformance, {
    props: {
      wind: {} as never,
      step: { tables: undefined, inputKey: '', manualConfiguration: {} } as never,
      context: { profile, ready: false, notReadyReason: 'x',
        takeoff: { status: 'ready', massKg: takeoffKg, origin: 'M&B' },
        landing: { status: 'ready', massKg: landingKg, origin: 'M&B' }, ...masses } as never,
    },
    global: { stubs: { PerformanceStepPanel: PanelStub, UnitPreferencesFieldset: true, ManualRunwayPanel: true, ManualWindComponentPanel: true, LegWindLimits: true, CorrectionSourcePanel: true, AnnotationPanel: true, InfoPopover: true, RouterLink: true } },
  })
}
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
