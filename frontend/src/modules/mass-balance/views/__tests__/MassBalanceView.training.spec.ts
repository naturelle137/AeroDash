import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import MassBalanceView from '../MassBalanceView.vue'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import { useWeatherInputsStore } from '@/modules/weather/stores/weather-inputs.store'
import { useFleetStore } from '@/modules/aircraft/stores/fleet.store'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import TrainingReview from '@/modules/training/TrainingReview.vue'
import { useTrainingStore } from '@/modules/training/training.store'
import type { TrainingPlan } from '@/core/domain/training-review.schema'
import type { MathCoreResult } from '@/modules/mass-balance/stores/mass-balance.types'
import type { AircraftProfile } from '@/core/adapters/aircraft.schema'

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

/** Synthetic declaration at the aerodrome the retrieved METAR names. */
function saveRunway() {
  const runway = useManualRunwayStore()
  Object.assign(runway.draft, { icao: 'TEST', designator: '18', tora: '800', toraUnit: 'm', lda: '800', ldaUnit: 'm', fieldElevation: '0', fieldElevationUnit: 'm', surfaceType: 'paved', surfaceCondition: 'dry', source: 'Synthetic' })
  expect(runway.save()).toBe(true)
}

async function submitted(enter: (wrapper: Mounted) => unknown = () => {}) {
  const { wrapper, profile } = mountWithAircraft()
  await wrapper.find('select#aircraft-select').setValue(profile.id)
  useMassBalanceStore().stations[0]!.weight = 80
  saveRunway()
  await enter(wrapper)
  await flushPromises()
  const training = useTrainingStore()
  training.setProfile('student', 'Sam')
  await flushPromises()
  const panel = wrapper.findComponent(TrainingReview)
  const plan = panel.props('plan') as TrainingPlan
  expect(panel.props('blocker')).toBeNull()
  await training.submit(plan)
  await flushPromises()
  const status = () => panel.props('review').status.value
  expect(status()).toBe('submitted')
  return { wrapper, panel, plan, status }
}

const type = (selector: string, value: string) => async (wrapper: Mounted) => {
  await wrapper.find(selector).setValue(value)
  await flushPromises()
}

const METAR_TIME = '2026-01-01T12:00:00.000Z'

describe('MassBalanceView — instructor counter-sign covers every calculation input', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    vi.stubGlobal('__APP_VERSION__', '0.0.0-test')
  })

  const inputs = (['takeoff', 'landing'] as const).flatMap((operation) => [
    ...(['wind', 'surface', 'slope'] as const).flatMap((kind) => [
      [`${operation} ${kind} multiplier`, `#performance-${operation}-${kind}-factor`, '1.2'],
      [`${operation} ${kind} additive`, `#performance-${operation}-${kind}-addend`, '25'],
      [`${operation} ${kind} source`, `#performance-${operation}-${kind}-source`, 'Synthetic section 5'],
    ]),
    [`${operation} headwind`, `#performance-${operation}-headwind`, '5'],
    [`${operation} slope`, `#performance-${operation}-slope`, '1'],
  ])

  it.each(inputs)('withdraws the submission when the %s changes', async (_name, selector, value) => {
    const { wrapper, status } = await submitted()
    await type(selector!, value!)(wrapper)
    expect(status()).toBe('changed')
  })

  it.each(['groundOrder', 'windOrder'] as const)('covers the %s of the pilot-entered corrections', async (field) => {
    const { wrapper, status } = await submitted()
    const step = wrapper.findComponent({ name: 'FlightPrepPerformance' }).props('step')
    step.corrections.takeoff[field] = field === 'groundOrder' ? 'slope-first' : 'before-ground'
    await flushPromises()
    expect(status()).toBe('changed')
  })

  it('covers the manual correction-source configuration', async () => {
    const { wrapper, status } = await submitted()
    wrapper.findComponent({ name: 'FlightPrepPerformance' }).props('step').manualConfiguration.value = 's4'
    await flushPromises()
    expect(status()).toBe('changed')
  })

  it('puts the factors of a received plan on screen, so it equals the submitted one', async () => {
    const { wrapper, panel, plan, status } = await submitted(async (w) => {
      await type('#performance-takeoff-surface-factor', '1.3')(w)
      await type('#performance-takeoff-surface-source', 'Synthetic 5.1')(w)
      await type('#performance-landing-wind-addend', '25')(w)
    })
    expect(plan.manual.corrections.takeoff).toMatchObject({ surfaceFactor: '1.3', surfaceSource: 'Synthetic 5.1' })
    await type('#performance-takeoff-surface-factor', '')(wrapper)
    await type('#performance-landing-wind-addend', '')(wrapper)
    expect(status()).toBe('changed')
    expect(await panel.props('applyPlan')(plan)).toBeNull()
    await flushPromises()
    expect(status()).toBe('submitted')
  })

  it.each([
    ['temperature', async () => { useWeatherInputsStore().currentMetar = { station: 'TEST', time: METAR_TIME, values: { temperature: '21' } } }],
    ['QNH', async (wrapper: Mounted) => {
      await wrapper.find('input[name="pa-method"][value="qnh-elevation"]').setValue(true)
      useWeatherInputsStore().currentMetar = { station: 'TEST', time: METAR_TIME, values: { qnh: '1002' } }
    }],
    ['wind', async () => { useWeatherInputsStore().currentMetarWind = { station: 'TEST', time: METAR_TIME, wind: { direction: '180', speed: '9', unit: 'kt' } } }],
  ] as const)('withdraws and refuses while the %s comes straight from a METAR', async (name, retrieve) => {
    // The QNH method is chosen before submitting, so only the retrieval changes.
    const { wrapper, panel, status } = await submitted(name === 'QNH' ? (w) => w.find('input[name="pa-method"][value="qnh-elevation"]').setValue(true) : undefined)
    await retrieve(wrapper)
    await flushPromises()
    expect(status()).toBe('changed')
    expect(panel.props('plan')).toBeNull()
    expect(panel.props('blocker')).toContain(`Enter ${name} in Weather first`)
    expect(wrapper.find('[data-testid="training-submit"]').attributes('disabled')).toBeDefined()
  })
})
