import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import PerformanceStepPanel from '@/modules/performance/components/PerformanceStepPanel.vue'
import MassBalanceView from '../MassBalanceView.vue'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import { useWeatherInputsStore } from '@/modules/weather/stores/weather-inputs.store'
import { useFleetStore } from '@/modules/aircraft/stores/fleet.store'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import MbPrintPreview from '@/modules/export/MbPrintPreview.vue'
import NewPreparationAction from '@/shared/components/NewPreparationAction.vue'
import ConfirmDialog from '@/shared/components/ConfirmDialog.vue'
import UndoToast from '@/shared/components/UndoToast.vue'
import { useUnitPreferencesStore } from '@/modules/performance/stores/unit-preferences.store'
import type { MathCoreResult } from '@/modules/mass-balance/stores/mass-balance.types'
import type { AircraftProfile } from '@/core/adapters/aircraft.schema'

// ─── Mocks ──────────────────────────────────────────────────────────────────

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

/** Synthetic declaration; verifiable because it names a source. */
function saveRunway() {
  const runway = useManualRunwayStore()
  Object.assign(runway.draft, { icao: 'TEST', designator: '18', tora: '800', toraUnit: 'm', lda: '800', ldaUnit: 'm', fieldElevation: '0', fieldElevationUnit: 'm', surfaceType: 'paved', surfaceCondition: 'dry', source: 'Synthetic' })
  expect(runway.save()).toBe(true)
  return runway
}

type Mounted = ReturnType<typeof mountWithAircraft>['wrapper']
const action = (wrapper: Mounted) => wrapper.findComponent(NewPreparationAction)
const toast = (wrapper: Mounted) => action(wrapper).findComponent(UndoToast)

async function startNew(wrapper: Mounted): Promise<void> {
  await wrapper.find('[data-testid="new-preparation"]').trigger('click')
  action(wrapper).findComponent(ConfirmDialog).vm.$emit('confirm')
  await flushPromises()
}
async function undo(wrapper: Mounted): Promise<void> {
  toast(wrapper).vm.$emit('undo')
  await flushPromises()
}

const value = (wrapper: Mounted, selector: string) => (wrapper.find(selector).element as HTMLInputElement).value

/** Entries in every section, so a section that is not cleared or restored shows. */
async function fillPreparation(wrapper: Mounted): Promise<void> {
  const mb = useMassBalanceStore()
  mb.updateStationWeight(0, 80)
  const weather = useWeatherInputsStore()
  weather.copyRetrieved('wind', { wind: { direction: '180', speed: '10', unit: 'kt', gust: '15' } }, 'TAF TEST')
  weather.verified.windSpeed = true
  weather.temperature = '12'
  await wrapper.find('#performance-temperature').setValue('18')
  await wrapper.find('input[value="direct"]').setValue()
  await wrapper.find('#pa-direct').setValue('1500')
  await wrapper.find('#performance-takeoff-headwind').setValue('5')
  await wrapper.find('#performance-takeoff-surface-factor').setValue('1.2')
  await wrapper.find('#performance-landing-safety-factor').setValue('short-field')
  // Only an earlier preparation can carry a per-flight obstacle; it has no input any more.
  Object.assign(wrapper.findComponent(PerformanceStepPanel).props('step').obstacle, { height: '15', distance: '500' })
  await wrapper.vm.$nextTick()
  await wrapper.find('#wind-runway-heading').setValue('170')
  await wrapper.find('#wind-direction').setValue('200')
  await wrapper.find('#wind-speed').setValue('8')
  await wrapper.find('#wind-gust').setValue('12')
  await flushPromises()
}

describe('MassBalanceView — new preparation', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
  })

  const loaded = () => mountLoaded()
  async function mountLoaded(overrides: Partial<AircraftProfile> = {}) {
    const mounted = mountWithAircraft(overrides)
    await mounted.wrapper.find('select#aircraft-select').setValue(mounted.profile.id)
    await flushPromises()
    return mounted
  }

  it('clears every section and the draft but keeps runway and unit preferences, and undo restores', async () => {
    const { wrapper } = await loaded()
    const runway = saveRunway()
    useUnitPreferencesStore().set('temperature', '°F')
    await fillPreparation(wrapper)
    const mb = useMassBalanceStore()
    const weather = useWeatherInputsStore()

    await startNew(wrapper)

    expect(mb.stations[0]!.weight).toBe(0)
    expect(weather.temperature).toBe('')
    expect(weather.wind.windSpeed).toBe('')
    expect(weather.sources).toEqual({})
    for (const selector of ['#performance-temperature', '#performance-takeoff-headwind', '#performance-takeoff-surface-factor', '#wind-runway-heading', '#wind-direction', '#wind-speed', '#wind-gust']) {
      expect(value(wrapper, selector)).toBe('')
    }
    expect(wrapper.find('[data-obstacle-legacy]').exists()).toBe(false)
    expect(wrapper.find('#pa-direct').exists()).toBe(false)
    expect(value(wrapper, '#performance-landing-safety-factor')).toBe('poh-afm')
    expect(runway.current?.record.runway.designator).toBe('18')
    expect(useUnitPreferencesStore().preferences.temperature).toBe('°F')
    expect(wrapper.text()).toContain('Temperature (°F)')
    window.dispatchEvent(new Event('pagehide'))
    expect(localStorage.getItem('aerodash:flightprep:draft')).toBeNull()

    await undo(wrapper)

    expect(mb.stations[0]!.weight).toBe(80)
    expect(weather.temperature).toBe('12')
    expect(weather.wind).toMatchObject({ windDirection: '180', windSpeed: '10', gustSpeed: '15' })
    expect(weather.sourceOf('wind')).toBe('TAF TEST')
    expect(weather.verified.windSpeed).toBe(true)
    expect(value(wrapper, '#performance-temperature')).toBe('18')
    expect(value(wrapper, '#pa-direct')).toBe('1500')
    expect(value(wrapper, '#performance-takeoff-headwind')).toBe('5')
    expect(value(wrapper, '#performance-takeoff-surface-factor')).toBe('1.2')
    expect(value(wrapper, '#performance-landing-safety-factor')).toBe('short-field')
    expect(wrapper.get('[data-obstacle-legacy]').text()).toContain('15 ft')
    expect(value(wrapper, '#wind-runway-heading')).toBe('170')
    expect([value(wrapper, '#wind-direction'), value(wrapper, '#wind-speed'), value(wrapper, '#wind-gust')]).toEqual(['200', '8', '12'])
  })

  it('clears fuel entries and restores them on undo', async () => {
    const { wrapper } = await mountLoaded({ loadPoints: [{ name: 'Tank', kind: 'fuel', arm: 1.9, armLookup: [], operationalLimit: 100, defaultQuantity: 50, unit: 'kg', allowableCategories: ['Normal'], fuelTank: { unusableFuel: 0, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] } }] })
    const method = '#fe-method'
    await wrapper.find(method).setValue('direct')
    const trip = '#fe-direct-trip'
    await wrapper.find(trip).setValue('7')

    await startNew(wrapper)
    expect(value(wrapper, method)).toBe('')

    await undo(wrapper)
    expect(value(wrapper, method)).toBe('direct')
    expect(value(wrapper, trip)).toBe('7')
  })

  it('changes nothing until confirmed', async () => {
    const { wrapper } = await loaded()
    useMassBalanceStore().updateStationWeight(0, 80)
    await wrapper.find('[data-testid="new-preparation"]').trigger('click')
    action(wrapper).findComponent(ConfirmDialog).vm.$emit('cancel')
    expect(useMassBalanceStore().stations[0]!.weight).toBe(80)
    expect(toast(wrapper).props('open')).toBe(false)
  })

  it('invalidates an open Briefing Pack', async () => {
    const { wrapper } = await loaded()
    const before = wrapper.findComponent(MbPrintPreview).vm
    await startNew(wrapper)
    expect(wrapper.findComponent(MbPrintPreview).vm).not.toBe(before)
  })

  it('is unavailable in demo mode and drops a pending undo', async () => {
    const { wrapper } = await loaded()
    await startNew(wrapper)
    useMassBalanceStore().enterDemo()
    await flushPromises()
    expect(wrapper.find('[data-testid="new-preparation"]').exists()).toBe(false)
    useMassBalanceStore().exitDemo()
    await flushPromises()
    expect(toast(wrapper).props('open')).toBe(false)
  })
})
