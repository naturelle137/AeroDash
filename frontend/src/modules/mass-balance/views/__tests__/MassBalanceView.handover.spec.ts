import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import PerformanceStepPanel from '@/modules/performance/components/PerformanceStepPanel.vue'
import MassBalanceView from '../MassBalanceView.vue'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import { useWeatherInputsStore } from '@/modules/weather/stores/weather-inputs.store'
import { useFleetStore } from '@/modules/aircraft/stores/fleet.store'
import { useNotificationsStore } from '@/stores/notifications.store'
import { usePwaUpdateStore } from '@/stores/pwa-update.store'
import { useSessionPersistenceStore } from '@/stores/session-persistence.store'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import MbPrintPreview from '@/modules/export/MbPrintPreview.vue'
import { assembleMbPrint, unverifiedGate } from '@/modules/export/mb-print'
import HandoverExchange from '@/modules/export/HandoverExchange.vue'
import type { MathCoreResult } from '@/modules/mass-balance/stores/mass-balance.types'
import type { AircraftProfile } from '@/core/adapters/aircraft.schema'

// ─── Mocks ──────────────────────────────────────────────────────────────────

const downloaded = vi.hoisted(() => ({ text: '' }))
vi.mock('@/modules/export/flight-prep-json', async (original) => ({
  ...await original<typeof import('@/modules/export/flight-prep-json')>(),
  downloadFlightPrepJson: (text: string) => { downloaded.text = text },
}))
vi.mock('@/modules/export/handover-file', () => ({
  downloadHandoverFile: (text: string) => { downloaded.text = text },
}))

vi.mock('@/core/adapters/mass-balance.adapter', () => ({
  calculateMassBalance: vi.fn<(input: unknown) => MathCoreResult>().mockReturnValue({
    success: true,
    violations: [],
    zeroFuelCenterOfGravityPoint: { arm: 1.9, mass: 500, moment: 950 },
    takeoffCenterOfGravityPoint: { arm: 1.91, mass: 530, moment: 1012.3 },
    landingCenterOfGravityPoint: { arm: 1.9, mass: 500, moment: 950 },
    migrationPath: [],
  }),
}))

// Mock fleet repository — no IndexedDB in jsdom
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

// ─── Fixtures ────────────────────────────────────────────────────────────────

/** Build a minimal valid AircraftProfile for the fleet. */
function buildFleetProfile(overrides: Partial<AircraftProfile> = {}): AircraftProfile {
  return {
    id: 'aaaaaaaa-0000-4000-a000-000000000001',
    ownerId: 'user-test',
    registration: 'D-EBPN',
    manufacturer: 'Tecnam',
    model: 'P2008 JC',
    icaoTypeDesignator: 'P208',
    sourceUnit: 'kg',
    referenceDatumDescription: 'Leading edge',
    referenceDatumLocation: 'Station 0',
    shareCode: null,
    status: 'verified',
    schemaVersion: 1,
    powertrain: 'combustion',
    passengerProfiles: [],
    weighingReports: [
      { bem: 433, emptyCg: 1.877, weighingDate: '2025-01-01', validFrom: '2025-01-01' },
    ],
    loadPoints: [
      {
        name: 'Pilot & Passenger',
        arm: 1.8,
        armLookup: [],
        operationalLimit: 200,
        defaultQuantity: 0,
        unit: 'kg',
        allowableCategories: ['Normal'],
        fuelTank: null,
      },
    ],
    certificationCategories: [
      {
        category: 'Normal',
        mtom: 630,
        maxZeroFuelMass: null,
        graphType: 'arm',
        envelope: [
          { armOrMoment: 1.841, mass: 433 },
          { armOrMoment: 1.841, mass: 630 },
          { armOrMoment: 1.978, mass: 630 },
          { armOrMoment: 1.978, mass: 433 },
        ],
      },
    ],
    ...overrides,
  }
}

function mountWithAircraft(overrides: Partial<AircraftProfile> = {}) {
  const profile = buildFleetProfile(overrides)
  const fleet = useFleetStore()
  fleet.profiles = [profile]
  fleet.fleetLoadState = 'READY'
  const wrapper = mount(MassBalanceView, { global: { plugins: [createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<div />' } }] })] } })
  return { wrapper, profile }
}

type Mounted = ReturnType<typeof mountWithAircraft>['wrapper']
const briefingGate = (wrapper: Mounted) => unverifiedGate(assembleMbPrint(wrapper.findComponent(MbPrintPreview).props('source'), new Date())!)
async function exportAcknowledged(wrapper: Mounted, testId: string): Promise<void> {
  await wrapper.find(`[data-testid="${testId}"]`).trigger('click')
  const ack = wrapper.findAll('[data-testid="export-gate"] button').find(b => b.text().startsWith('Acknowledge'))
  if (ack) await ack.trigger('click')
}

/** Synthetic declaration; verifiable because it names a source. */
function saveRunway() {
  const runway = useManualRunwayStore()
  Object.assign(runway.draft, { icao: 'TEST', designator: '18', tora: '800', toraUnit: 'm', lda: '800', ldaUnit: 'm', fieldElevation: '0', fieldElevationUnit: 'm', surfaceType: 'paved', surfaceCondition: 'dry', source: 'Synthetic' })
  expect(runway.save()).toBe(true)
  return runway
}

describe('MassBalanceView — handover file', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    downloaded.text = ''
  })

  it('exports current entries and unavailable values without verification claims', async () => {
    const { wrapper, profile } = mountWithAircraft()
    await wrapper.find('select#aircraft-select').setValue(profile.id)
    const mb = useMassBalanceStore()
    mb.stations[0]!.weight = 120
    await exportAcknowledged(wrapper, 'flight-prep-export')
    const file = JSON.parse(downloaded.text)
    expect(file).toMatchObject({ format: 'aerodash-flight-preparation', version: 1, aircraft: { registration: 'D-EBPN' }, massBalance: { stations: [{ weight: 120, unit: 'kg' }] }, entries: { fuel: { directTripFuel: '' }, performance: { temperature: '' } }, runway: { saved: null } })
    expect(file.notice).toContain('Unverified')
    expect(downloaded.text).not.toContain('ownerId')
  })

  it('reads the shared Weather inputs in Flight Prep (REQ-WX-055)', async () => {
    const { wrapper, profile } = mountWithAircraft()
    await wrapper.find('select#aircraft-select').setValue(profile.id)
    const weather = useWeatherInputsStore()
    weather.copyRetrieved('wind', { wind: { direction: '240', speed: '12', unit: 'kt' } }, 'METAR TEST')
    await exportAcknowledged(wrapper, 'flight-prep-export')
    const file = JSON.parse(downloaded.text)
    expect(file.wind).toMatchObject({ windDirection: '240', windSpeed: '12', unit: 'kt' })
    expect(file.weatherSources.wind.source).toBe('METAR TEST')
  })

  it('puts retrieved report text in the Briefing Pack but not in the export or storage (REQ-WX-098)', async () => {
    const { wrapper, profile } = mountWithAircraft()
    await wrapper.find('select#aircraft-select').setValue(profile.id)
    const raw = 'METAR EDDF 211620Z 17004KT 12/08 Q1013'
    useWeatherInputsStore().metarReport = { raw, station: 'EDDF', time: '2026-11-21T16:20:00.000Z' }
    await flushPromises()
    expect(wrapper.findComponent(MbPrintPreview).props('source').reports?.metar?.raw).toBe(raw)
    await exportAcknowledged(wrapper, 'flight-prep-export')
    expect(downloaded.text).toContain('massBalance')
    expect(downloaded.text).not.toContain(raw)
    expect(JSON.stringify({ ...localStorage })).not.toContain(raw)
    wrapper.unmount()
  })

  it.each([
    ['lb-in', '', 'lb'],
    ['kg-m', '', 'kg'],
    ['lb-in', 'kg', 'kg'],
  ])('exports the displayed station unit for %s and station unit %s', async (sourceUnit, stationUnit, expected) => {
    const profile = buildFleetProfile({ sourceUnit })
    const { wrapper } = mountWithAircraft(profile)
    await wrapper.find('select#aircraft-select').setValue(profile.id)
    useMassBalanceStore().aircraft!.loadPoints[0]!.unit = stationUnit
    await exportAcknowledged(wrapper, 'flight-prep-export')
    expect(JSON.parse(downloaded.text).massBalance.stations[0].unit).toBe(expected)
  })

  it('is offered only with a loaded aircraft', () => {
    const { wrapper } = mountWithAircraft()
    expect(wrapper.find('[data-testid="handover-exchange"]').exists()).toBe(false)
  })

  it('exports an unreviewed file and re-imports edited weights as unverified', async () => {
    const { wrapper, profile } = mountWithAircraft()
    await wrapper.find('select#aircraft-select').setValue(profile.id)
    const mb = useMassBalanceStore()
    mb.stations[0]!.weight = 120
    mb.stations[0]!.verified = true

    await exportAcknowledged(wrapper, 'handover-export')
    const file = JSON.parse(downloaded.text) as { review: string; massBalance: { stations: { weight: number }[] } }
    expect(file.review).toBe('unreviewed')
    expect(file.massBalance.stations[0]!.weight).toBe(120)

    // The recipient edits the file; the import takes the edited weight but not the verification.
    file.massBalance.stations[0]!.weight = 95
    wrapper.findComponent(HandoverExchange).vm.$emit('import', JSON.stringify(file))
    await wrapper.vm.$nextTick()

    expect(mb.stations[0]!.weight).toBe(95)
    expect(mb.stations[0]!.verified).toBe(false)
    const notice = wrapper.find('[data-testid="handover-notice"]')
    expect(notice.text()).toContain('unreviewed')
    expect(notice.text()).toContain('Not approved')
  })

  it('exports and imports electric entries through the handover controls', async () => {
    const { wrapper, profile } = mountWithAircraft({ powertrain: 'electric', batteryPack: { usableEnergyKwh: 30, reserveFloorKwh: 5 } })
    await wrapper.find('select#aircraft-select').setValue(profile.id)
    await wrapper.find('#energy-available').setValue('22,5')
    await wrapper.find('#energy-power').setValue('12')
    await wrapper.find('#energy-trip').setValue('40')
    await wrapper.find('#energy-reserve').setValue('15')
    await exportAcknowledged(wrapper, 'handover-export')
    const file = JSON.parse(downloaded.text)
    expect(file.entries.electric).toEqual({ available: '22,5', power: '12', minutes: '40', reserveMinutes: '15' })
    expect(file.entries.fuel.consumption).toBe('')
    await wrapper.find('#energy-available').setValue('5')
    wrapper.findComponent(HandoverExchange).vm.$emit('import', downloaded.text)
    await wrapper.vm.$nextTick()
    expect((wrapper.find('#energy-available').element as HTMLInputElement).value).toBe('22,5')
    expect((wrapper.find('#energy-reserve').element as HTMLInputElement).value).toBe('15')
    expect(wrapper.find('[data-testid="handover-notice"]').text()).toContain('unreviewed')
  })

  it.each([
    ['another aircraft', (t: string) => t.replace('D-EBPN', 'D-OTHR'), 'D-OTHR'],
    ['another station layout', (t: string) => t.replace('Pilot & Passenger', 'Cargo'), 'stations'],
    ['a different station unit', (t: string) => t.replace('"unit": "kg"', '"unit": "lb"'), 'stations'],
    ['a nested approval field', (t: string) => t.replace('"method"', '"approval": true, "method"'), 'Nothing was imported'],
    ['an approval field', (t: string) => t.replace('"review"', '"approvedBy": "FI", "review"'), 'Nothing was imported'],
  ])('refuses a file for %s and leaves entries unchanged', async (_label, edit, expected) => {
    const { wrapper, profile } = mountWithAircraft()
    await wrapper.find('select#aircraft-select').setValue(profile.id)
    const mb = useMassBalanceStore()
    mb.stations[0]!.weight = 120
    await exportAcknowledged(wrapper, 'handover-export')
    mb.stations[0]!.weight = 60

    wrapper.findComponent(HandoverExchange).vm.$emit('import', edit(downloaded.text))
    await wrapper.vm.$nextTick()

    expect(mb.stations[0]!.weight).toBe(60)
    expect(wrapper.find('[data-testid="handover-notice"]').text()).toContain(expected)
  })

  describe.each([['flight-prep-export', 'JSON export'], ['handover-export', 'handover file']])('CRIT-UI-001 on %s', (testId) => {
    it.each(['fleet', 'appUpdate'] as const)('does not gate a verified export for an INFO notice from %s', async (module) => {
      const today = new Date().toISOString().slice(0, 10)
      const { wrapper, profile } = mountWithAircraft({ verification: { verifiedOn: today, verifiedBy: 'TS', pohRevision: 'Synthetic', sourceWeighingDate: '2025-01-01' } })
      await wrapper.find('select#aircraft-select').setValue(profile.id)
      const notices = useNotificationsStore()
      if (module === 'appUpdate') usePwaUpdateStore().onNeedsRefresh()
      else notices.replace('fleet', [{ id: 'INFO-AC-001:test', severity: 'INFO', message: 'skipped', persistent: false, dismissible: true }])
      expect(notices.byModule[module]).toHaveLength(1)
      await wrapper.find(`[data-testid="${testId}"]`).trigger('click')
      expect(wrapper.find('[data-testid="export-gate"]').exists()).toBe(false)
      expect(downloaded.text).not.toBe('')
    })

    it('exports a freshly verified profile without a warning', async () => {
      const today = new Date().toISOString().slice(0, 10)
      const { wrapper, profile } = mountWithAircraft({ verification: { verifiedOn: today, verifiedBy: 'TS', pohRevision: 'Synthetic', sourceWeighingDate: '2025-01-01' } })
      await wrapper.find('select#aircraft-select').setValue(profile.id)
      await wrapper.find(`[data-testid="${testId}"]`).trigger('click')
      expect(wrapper.find('[data-testid="export-gate"]').exists()).toBe(false)
      expect(downloaded.text).not.toBe('')
    })

    it('blocks an unverified profile until acknowledged, then saves', async () => {
      const { wrapper, profile } = mountWithAircraft()
      await wrapper.find('select#aircraft-select').setValue(profile.id)
      await wrapper.find(`[data-testid="${testId}"]`).trigger('click')
      const gate = wrapper.find('[data-testid="export-gate"]')
      expect(gate.text()).toContain('CRIT-UI-001')
      expect(gate.text()).toContain('aircraft.profile.status')
      expect(downloaded.text).toBe('')
      await gate.findAll('button')[0]!.trigger('click')
      expect(downloaded.text).not.toBe('')
      expect(wrapper.find('[data-testid="export-gate"]').exists()).toBe(false)
    })

    const today = new Date().toISOString().slice(0, 10)
    const verified = { verification: { verifiedOn: today, verifiedBy: 'TS', pohRevision: 'Synthetic', sourceWeighingDate: '2025-01-01' } }
    const electric = { ...verified, powertrain: 'electric' as const, batteryPack: { usableEnergyKwh: 30, reserveFloorKwh: 5 } }
    const type = (selector: string) => async (wrapper: Mounted) => { await wrapper.find(selector).setValue('1') }
    // An earlier preparation can still carry a per-flight obstacle; it is entered through the step, not an input.
    const legacyObstacle = (height: string, distance: string) => async (wrapper: Mounted) => {
      Object.assign(wrapper.findComponent(PerformanceStepPanel).props('step').obstacle, { height, distance })
      await wrapper.vm.$nextTick()
    }
    const pressureAltitude = (method: string, selector: string) => async (wrapper: Mounted) => {
      await wrapper.find(`input[name="pa-method"][value="${method}"]`).setValue(true)
      await wrapper.find(selector).setValue('1')
    }

    const variation = async (wrapper: Mounted) => {
      const runway = saveRunway()
      Object.assign(runway.draft, { heading: '180', headingReference: 'magnetic', variation: '1', variationDirection: 'E' })
      expect(runway.save()).toBe(true)
      await wrapper.vm.$nextTick()
      await wrapper.find('#weather-wind-reference').setValue('true')
    }

    const fuelPlan = (method: string, values: Record<string, string>) => async (wrapper: Mounted) => {
      await wrapper.find('#fe-method').setValue(method)
      for (const [selector, value] of Object.entries(values)) await wrapper.find(selector).setValue(value)
    }

    async function requestExport(overrides: Partial<AircraftProfile>, enter: (wrapper: Mounted) => unknown) {
      const { wrapper, profile } = mountWithAircraft(overrides)
      await wrapper.find('select#aircraft-select').setValue(profile.id)
      await enter(wrapper)
      await wrapper.find(`[data-testid="${testId}"]`).trigger('click')
      return wrapper.find('[data-testid="export-gate"]')
    }

    it.each([
      ['an unsaved runway entry', 'airport.runway', verified, () => { useManualRunwayStore().draft.tora = '800' }],
      ['a saved, unverified runway', 'airport.runway', verified, () => { saveRunway() }],
      ['a typed temperature', 'weather.inputs', verified, type('#performance-temperature')],
      ['retrieved, unconfirmed wind', 'weather.inputs', verified, () => { useWeatherInputsStore().copyRetrieved('wind', { wind: { direction: '240', speed: '12', unit: 'kt' } }, 'METAR TEST') }],
      ['an energy entry', 'energy.plan', electric, type('#energy-available')],
      ['a headwind correction', 'performance.corrections', verified, type('#performance-takeoff-headwind')],
      ['a slope correction', 'performance.corrections', verified, type('#performance-landing-slope')],
      ['a surface multiplier', 'performance.corrections', verified, type('#performance-takeoff-surface-factor')],
      ['a direct pressure altitude', 'performance.entries', verified, pressureAltitude('direct', '#pa-direct')],
      ['a typed field elevation', 'performance.entries', verified, pressureAltitude('qnh-elevation', '#pa-elevation')],
      ['an obstacle height', 'performance.entries', verified, legacyObstacle('1', '')],
      ['a wind-panel runway heading', 'performance.entries', verified, type('#wind-runway-heading')],
      ['a saved magnetic variation', 'airport.runway', verified, variation],
      ['a duration fuel plan', 'fuel.plan', verified, fuelPlan('duration', { '#fe-consumption': '1', '#fe-trip': '60', '#fe-reserve': '30' })],
      ['a direct trip fuel', 'fuel.plan', verified, fuelPlan('direct', { '#fe-direct-trip': '5' })],
    ])('blocks a verified profile with %s', async (_label, parameter, overrides, enter) => {
      const gate = await requestExport(overrides, enter)
      expect(gate.text()).toContain('CRIT-UI-001')
      expect(gate.findAll('li').map(li => li.text())).toEqual([parameter])
      expect(downloaded.text).toBe('')
      await gate.findAll('button')[0]!.trigger('click')
      expect(downloaded.text).not.toBe('')
    })

    it.each([
      ['a verified runway', () => { saveRunway().verifyCurrent() }],
      ['pilot-confirmed retrieved temperature', () => {
        const weather = useWeatherInputsStore()
        weather.copyRetrieved('temperature', { temperature: '12' }, 'METAR TEST')
        weather.verified.temperature = true
      }],
    ])('does not block %s', async (_label, enter) => {
      const gate = await requestExport(verified, enter)
      expect(gate.exists()).toBe(false)
      expect(downloaded.text).not.toBe('')
    })

    it('gates the runway declaration even when wind references match', async () => {
      const gate = await requestExport(verified, async wrapper => {
        await variation(wrapper)
        await wrapper.find('#weather-wind-reference').setValue('magnetic')
      })
      expect(gate.text()).toContain('airport.runway')
    })

    it('marks every typed Performance value inline on a verified profile', async () => {
      const { wrapper, profile } = mountWithAircraft(verified)
      await wrapper.find('select#aircraft-select').setValue(profile.id)
      useMassBalanceStore().updateStationWeight(0, 80)
      await variation(wrapper)
      await pressureAltitude('qnh-elevation', '#pa-elevation')(wrapper)
      await legacyObstacle('1', '1')(wrapper)
      for (const selector of ['#performance-takeoff-headwind', '#performance-landing-slope', '#performance-takeoff-surface-factor', '#wind-runway-heading']) await type(selector)(wrapper)
      const snapshot = assembleMbPrint(wrapper.findComponent(MbPrintPreview).props('source'), new Date())!
      const marked = snapshot.performance!.inputs.filter(row => row.value.endsWith('[UNVERIFIED]')).map(row => row.label)
      expect(marked).toEqual(['Field elevation', 'Takeoff headwind component', 'Takeoff pilot-entered surface multiplier', 'Landing runway slope', 'Unverified obstacle constraint'])
      expect(unverifiedGate(snapshot)!.items.map(item => item.label)).toEqual(expect.arrayContaining(['Wind panel runway heading']))
    })

    it('keeps imported loading gated across a reload until the pilot replaces it; typed loading is not gated', async () => {
      const first = mountWithAircraft(verified)
      await first.wrapper.find('select#aircraft-select').setValue(first.profile.id)
      useMassBalanceStore().updateStationWeight(0, 120)
      await first.wrapper.find(`[data-testid="${testId}"]`).trigger('click')
      expect(first.wrapper.find('[data-testid="export-gate"]').exists()).toBe(false)

      await first.wrapper.find('[data-testid="handover-export"]').trigger('click')
      first.wrapper.findComponent(HandoverExchange).vm.$emit('import', downloaded.text.replace('"weight": 120', '"weight": 95'))
      await first.wrapper.vm.$nextTick()
      const gated = async (wrapper: Mounted) => {
        downloaded.text = ''
        await wrapper.find(`[data-testid="${testId}"]`).trigger('click')
        const gate = wrapper.find('[data-testid="export-gate"]')
        expect(gate.findAll('li').map(li => li.text())).toEqual(['massBalance.loading'])
        expect(downloaded.text).toBe('')
        await gate.findAll('button')[1]!.trigger('click')
      }
      await gated(first.wrapper)

      // Reload: a fresh app restores the autosaved session from this device.
      useSessionPersistenceStore().saveSession()
      first.wrapper.unmount()
      setActivePinia(createPinia())
      const second = mountWithAircraft(verified)
      await flushPromises()
      expect(useMassBalanceStore().stations[0]!.weight).toBe(95)
      await gated(second.wrapper)
      expect(briefingGate(second.wrapper)!.parameters).toEqual(['massBalance.results', 'massBalance.loading'])

      useMassBalanceStore().updateStationWeight(0, 96)
      await second.wrapper.find(`[data-testid="${testId}"]`).trigger('click')
      expect(second.wrapper.find('[data-testid="export-gate"]').exists()).toBe(false)
      expect(downloaded.text).not.toBe('')
    })

    it.each([
      ['duration', { '#fe-consumption': '1', '#fe-trip': '60', '#fe-reserve': '30' }],
      ['direct', { '#fe-direct-trip': '5' }],
    ])('gates the Briefing Pack and marks the results for a %s fuel plan', async (method, values) => {
      const { wrapper, profile } = mountWithAircraft(verified)
      await wrapper.find('select#aircraft-select').setValue(profile.id)
      expect(briefingGate(wrapper)).toBeNull()
      await fuelPlan(method, values)(wrapper)
      const gate = briefingGate(wrapper)!
      expect(gate.parameters).toEqual(['fuel.plan'])
      expect(gate.items.filter(item => item.section === 'Pilot entries')).toHaveLength(Object.keys(values).length)
    })

    it('saves nothing when the warning is cancelled', async () => {
      const { wrapper, profile } = mountWithAircraft()
      await wrapper.find('select#aircraft-select').setValue(profile.id)
      await wrapper.find(`[data-testid="${testId}"]`).trigger('click')
      await wrapper.findAll('[data-testid="export-gate"] button')[1]!.trigger('click')
      expect(wrapper.find('[data-testid="export-gate"]').exists()).toBe(false)
      expect(downloaded.text).toBe('')
    })
  })
})
