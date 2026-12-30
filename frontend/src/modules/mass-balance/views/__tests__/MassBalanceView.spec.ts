import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import MassBalanceView from '../MassBalanceView.vue'
import { INFO_TERMS } from '@/shared/i18n/info-terms'
import MbPrintPreview from '@/modules/export/MbPrintPreview.vue'
import { OCCUPANT_PRESET_MASSES_KG, OCCUPANT_PRESET_MASSES_LB } from '@/modules/mass-balance/data/occupant-presets'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import { useNotificationsStore } from '@/stores/notifications.store'
import { useFleetStore } from '@/modules/aircraft/stores/fleet.store'
import { useFlightPlanStore } from '@/modules/flight-plan/stores/flight-plan.store'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import type {
  AircraftContext,
  MathCoreResult,
  Violation,
} from '@/modules/mass-balance/stores/mass-balance.types'
import type { AircraftProfile } from '@/core/adapters/aircraft.schema'

vi.mock('@/core/adapters/mass-balance.adapter', () => ({
  calculateMassBalance: vi.fn<(input: unknown) => MathCoreResult>(),
}))

// Mock fleet repository so mountView() doesn't touch IndexedDB.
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

import { calculateMassBalance } from '@/core/adapters/mass-balance.adapter'
import HandoverExchange from '@/modules/export/HandoverExchange.vue'

const mockedCalculate = vi.mocked(calculateMassBalance)

/** Build a fleet-store `AircraftProfile` that maps to the given `AircraftContext`. */
function toFleetProfile(ctx: AircraftContext): AircraftProfile {
  return {
    id: ctx.id,
    ownerId: 'test-owner',
    registration: ctx.registration,
    manufacturer: ctx.manufacturer,
    model: ctx.model,
    icaoTypeDesignator: 'ZZZZ',
    sourceUnit: ctx.sourceUnit,
    referenceDatumDescription: 'Test',
    referenceDatumLocation: 'Station 0',
    shareCode: null,
    status: ctx.status ?? 'verified',
    schemaVersion: 1,
    powertrain: ctx.powertrain ?? 'combustion',
    passengerProfiles: [],
    weighingReports: ctx.weighingReports.map((wr) => ({
      bem: wr.basicEmptyMass,
      emptyCg: wr.emptyCg,
      weighingDate: wr.weighingDate,
      validFrom: wr.validFrom,
    })),
    loadPoints: ctx.loadPoints as AircraftProfile['loadPoints'],
    certificationCategories: ctx.certificationCategories.map((cc) => ({
      category: cc.category,
      mtom: cc.maxTakeoffMass,
      maxZeroFuelMass: cc.maxZeroFuelMass,
      graphType: cc.graphType,
      envelope: cc.envelope,
    })),
  }
}

/** Seed the fleet store synchronously in the READY state (bypass IndexedDB). */
function seedFleet(profiles: AircraftProfile[]): void {
  const fleet = useFleetStore()
  fleet.profiles = profiles
  fleet.fleetLoadState = 'READY'
  fleet.fleetLoadError = null
}

/** Make a tiny router so `useRouter()` inside the view resolves without errors. */
function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { template: '<div />' } },
      { path: '/mass-balance', component: MassBalanceView },
      { path: '/fleet', name: 'fleet', component: { template: '<div />' } },
    ],
  })
}

function buildSuccessResult(overrides: Partial<MathCoreResult> = {}): MathCoreResult {
  return {
    success: true,
    violations: [],
    zeroFuelCenterOfGravityPoint: { arm: 1.9, mass: 500, moment: 950 },
    takeoffCenterOfGravityPoint: { arm: 1.91, mass: 530, moment: 1012.3 },
    landingCenterOfGravityPoint: { arm: 1.9, mass: 500, moment: 950 },
    migrationPath: [
      { arm: 1.91, mass: 530, moment: 1012.3, label: 'Takeoff' },
      { arm: 1.9, mass: 500, moment: 950, label: 'Landing' },
    ],
    ...overrides,
  }
}

function buildViolationResult(violations: Violation[]): MathCoreResult {
  return buildSuccessResult({ violations })
}

const mockProfile: AircraftContext = {
  id: 'tecnam-p2008',
  registration: 'D-ELUX',
  manufacturer: 'Tecnam',
  model: 'P2008 JC',
  sourceUnit: 'kg',
  weighingReports: [
    {
      basicEmptyMass: 433,
      emptyCg: 1.877,
      weighingDate: '2025-01-01',
      validFrom: '2025-01-01',
    },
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
    {
      name: 'Fuel',
      arm: 2.209,
      armLookup: [],
      operationalLimit: 75,
      defaultQuantity: 3,
      unit: 'kg',
      allowableCategories: ['Normal'],
      fuelTank: {
        unusableFuel: 3,
        permissibleFuelTypes: ['MOGAS', 'AVGAS'],
        burnSequences: [],
      },
    },
  ],
  certificationCategories: [
    {
      category: 'Normal',
      maxTakeoffMass: 630,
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
}

const multiCategoryProfile: AircraftContext = {
  ...mockProfile,
  certificationCategories: [
    ...mockProfile.certificationCategories,
    {
      category: 'Utility',
      maxTakeoffMass: 580,
      maxZeroFuelMass: null,
      graphType: 'arm',
      envelope: [
        { armOrMoment: 1.85, mass: 433 },
        { armOrMoment: 1.85, mass: 580 },
        { armOrMoment: 1.95, mass: 580 },
        { armOrMoment: 1.95, mass: 433 },
      ],
    },
  ],
}

function mountView() {
  return mount(MassBalanceView, { global: { plugins: [makeRouter()] } })
}

describe('MassBalanceView integration', () => {
  beforeEach(() => {
    // A session saved by an earlier test would restore asynchronously over this test's selection.
    localStorage.clear()
    sessionStorage.clear()
    setActivePinia(createPinia())
    vi.clearAllMocks()
    mockedCalculate.mockReturnValue(buildSuccessResult())
    // Default: seed the fleet so the aircraft <select> renders. Individual
    // tests that need empty/loading/error states override this.
    // Only seed mockProfile (multiCategoryProfile shares the same id).
    seedFleet([toFleetProfile(mockProfile)])
  })

  it('binds unit-aware presets only to resolved occupant stations', async () => {
    const seat = mockProfile.loadPoints[0]!
    const tank = mockProfile.loadPoints[1]!
    const profile: AircraftContext = {
      ...mockProfile,
      loadPoints: [
        { ...seat, name: 'Required', kind: 'occupant', occupancy: 'required' },
        { ...seat, name: 'Optional', kind: 'occupant', occupancy: 'optional', unit: 'LB' },
        { ...seat, name: 'Legacy' },
        { ...seat, name: 'Baggage', kind: 'baggage' },
        { ...tank, name: 'Fuel override', kind: 'baggage' },
      ],
    }
    const store = useMassBalanceStore()
    store.loadProfile(profile)
    const wrapper = mountView()
    const chips = (name: string) => wrapper.findAll(`[aria-label="${name} quick presets"] button`)
    expect(chips('Required').map((chip) => chip.text())).toEqual(OCCUPANT_PRESET_MASSES_KG.map((n) => `${n} kg`))
    expect(chips('Legacy').map((chip) => chip.text())).toEqual(OCCUPANT_PRESET_MASSES_KG.map((n) => `${n} kg`))
    expect(chips('Optional').map((chip) => chip.text())).toEqual(OCCUPANT_PRESET_MASSES_LB.map((n) => `${n} LB`))
    expect(wrapper.find('[aria-label="Baggage quick presets"]').exists()).toBe(false)
    expect(wrapper.find('[aria-label="Fuel override quick presets"]').exists()).toBe(false)
    await chips('Required')[1]!.trigger('click')
    expect(store.stations[0]!.weight).toBe(OCCUPANT_PRESET_MASSES_KG[1])
  })

  it('shows manual electric planning without combustion inputs', async () => {
    const store = useMassBalanceStore()
    store.loadProfile({ ...mockProfile, id: 'synthetic-electric', powertrain: 'electric', loadPoints: [] })
    const wrapper = mountView()
    await wrapper.vm.$nextTick()
    const card = wrapper.get('#prep-card-fuel')
    expect(card.text()).toContain('Energy & Endurance')
    expect(card.text()).toContain('Energy budget unavailable')
    expect(card.findAll('input')).toHaveLength(6)
    expect(card.find('[aria-label="Fuel planning results"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('renders INITIAL state with disabled controls and no chart/results', () => {
    const wrapper = mountView()

    expect(wrapper.text()).toContain('Select aircraft')
    expect(wrapper.find('svg.cg-chart').exists()).toBe(false)
    expect(wrapper.find('[aria-label="Calculation results"]').exists()).toBe(false)
    expect(wrapper.find('input[type="number"]').exists()).toBe(false)
  })

  it('replaces the notification summary with the decision view and shows no overall status', async () => {
    const store = useMassBalanceStore()
    store.loadProfile(mockProfile)
    const wrapper = mountView()
    await wrapper.vm.$nextTick()
    const view = wrapper.get('[data-testid="decision-view"]')
    expect(view.findAll('[data-testid^="decision-block-"]').filter((el) => /^decision-block-(load|fuel|runway)$/.test(el.attributes('data-testid')!)).map((el) => el.attributes('data-testid'))).toEqual(['decision-block-load', 'decision-block-fuel', 'decision-block-runway'])
    expect(wrapper.text()).not.toContain('Overall status')
    expect(wrapper.text()).not.toContain('Active preparation notifications')
    expect(wrapper.find('[data-testid="overall-status"]').exists()).toBe(false)
    expect(view.text()).not.toMatch(/\bGo\b|No-Go|Caution/)
    expect(view.text()).toContain('Unverified data')
    wrapper.unmount()
  })

  it('ends the main flow with the Summary section holding the decision view, above More tools', async () => {
    const store = useMassBalanceStore()
    store.loadProfile(mockProfile)
    const wrapper = mountView()
    await wrapper.vm.$nextTick()
    const html = wrapper.html()
    expect(html.indexOf('data-testid="decision-view"')).toBeGreaterThan(html.indexOf('id="prep-card-performance"'))
    expect(wrapper.get('#prep-card-summary').find('[data-testid="decision-view"]').exists()).toBe(true)
    expect(html.indexOf('data-testid="decision-view"')).toBeLessThan(html.indexOf('More tools'))
    wrapper.unmount()
  })

  it('ends Load, Fuel and Takeoff & landing with the Summary blocks, value for value', async () => {
    mockedCalculate.mockReturnValue(buildSuccessResult({ takeoffCenterOfGravityPoint: { arm: 1.91, mass: 700, moment: 1337 } }))
    const store = useMassBalanceStore()
    store.loadProfile(mockProfile)
    const wrapper = mountView()
    await wrapper.vm.$nextTick()

    const block = (prefix: 'answer' | 'decision', id: string) => {
      const root = prefix === 'answer' ? wrapper.get(`[data-testid="answer-${id}"]`) : wrapper.get(`[data-testid="decision-view"] [data-testid="decision-block-${id}"]`)
      return {
        // Takeoff & landing leaves the lines that restate its inputs to the Briefing appendix: the runway answer is compared by its rows.
        texts: root.findAll(id === 'runway' ? 'h3, li[data-state]' : 'h3, p, li').map((el) => el.text()),
        states: root.findAll('li[data-state]').map((el) => el.attributes('data-state')),
      }
    }
    const expectEqual = () => {
      for (const id of ['load', 'fuel', 'runway']) expect(block('answer', id)).toEqual(block('decision', id))
    }
    const card = (anchor: string, id: string) => wrapper.get(anchor).find(`[data-testid="answer-${id}"]`).exists()
    // An untouched step would only list what is missing.
    expect(card('#prep-card-fuel', 'fuel')).toBe(false)
    expect(card('#prep-card-performance', 'runway')).toBe(false)

    store.updateStationWeight(0, 90)
    const runway = useManualRunwayStore()
    Object.assign(runway.draft, { icao: 'TEST', designator: '27', heading: '270', headingReference: 'true', variation: '0', variationDirection: 'E', tora: '1000', lda: '900', fieldElevation: '0', surfaceType: 'paved', surfaceCondition: 'dry' })
    expect(runway.save()).toBe(true)
    await wrapper.get('#fe-method').setValue('duration')
    await wrapper.get('#fe-consumption').setValue('30')
    await flushPromises()
    // Entered but not yet computable: the line names the next input.
    expect(card('#prep-card-fuel', 'fuel')).toBe(true)
    expect(block('answer', 'fuel').states).toEqual(['missing'])
    expect(card('#prep-card-mb', 'load')).toBe(true)
    expect(card('#prep-card-performance', 'runway')).toBe(true)
    expectEqual()

    await wrapper.get('#fe-trip').setValue('60')
    await wrapper.get('#fe-reserve').setValue('45')
    await flushPromises()
    expect(block('answer', 'fuel').states).not.toContain('missing')
    expect(block('answer', 'load').states).toContain('failing')
    expectEqual()
    wrapper.unmount()
  })

  it('shows no answer line without an aircraft', () => {
    const wrapper = mountView()
    expect(wrapper.find('[data-testid^="answer-"]').exists()).toBe(false)
  })

  it('keeps trainer and rare tools in one closed More tools area after the main sections', async () => {
    const store = useMassBalanceStore()
    store.loadProfile(mockProfile)
    const wrapper = mountView()
    await wrapper.vm.$nextTick()
    const area = wrapper.get('[data-testid="more-tools"]')
    expect((area.element as HTMLDetailsElement).open).toBe(false)
    expect(area.find('[data-testid="flight-prep-export"]').exists()).toBe(true)
    expect(area.find('[data-testid="handover-exchange"]').exists()).toBe(true)
    expect(area.find('section[aria-label="Time-specific forecast"]').exists()).toBe(true)
    for (const id of ['prep-card-weather', 'prep-card-performance']) expect(wrapper.get(`#${id}`).find('section[aria-label="Time-specific forecast"]').exists()).toBe(false)
    const html = wrapper.html()
    expect(html.indexOf('id="prep-card-performance"')).toBeLessThan(html.indexOf('data-testid="more-tools"'))
    wrapper.unmount()
  })

  it('shows no overall status when notifications are active and gives the pack no status', async () => {
    const wrapper = mountView()
    const shared = useNotificationsStore()
    const note = (id: string, severity: 'WARNING' | 'CRITICAL') => ({ id, severity, message: 'Synthetic', persistent: false, dismissible: true })
    shared.replace('performance', [note('WARN-PF-002', 'WARNING')])
    shared.replace('wind', [note('CRIT-WX-001', 'CRITICAL')])
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).not.toContain('Overall status')
    expect(wrapper.findComponent(MbPrintPreview).props('source')).not.toHaveProperty('advisory')
    wrapper.unmount()
  })

  describe('wind limit availability', () => {
    const hardLimit = { component: 'MaxTotalWind' as const, value: 15, classification: 'Limit' as const }
    const summaryOf = (w: ReturnType<typeof mountView>) => w.get('#prep-card-performance')
    const unavailable = /Unavailable assessments: [^.]*Wind limits/
    function limitedView() {
      seedFleet([
        { ...toFleetProfile(mockProfile), windLimits: [hardLimit] },
        { ...toFleetProfile(mockProfile), id: 'synthetic-second', registration: 'D-ETWO', windLimits: [hardLimit] },
      ])
      return mountView()
    }
    async function select(w: ReturnType<typeof mountView>, id: string) {
      // The fleet loads asynchronously; choose the option only once it exists and wait until it is applied.
      await vi.waitFor(() => expect(w.find(`select#aircraft-select option[value="${id}"]`).exists()).toBe(true))
      await w.get('select#aircraft-select').setValue(id)
      const confirm = w.findAll('button').find(b => b.text() === 'Switch aircraft')
      if (confirm) await confirm.trigger('click')
      await flushPromises()
      await vi.waitFor(() => expect(useMassBalanceStore().aircraft?.id).toBe(id))
      await w.vm.$nextTick()
    }
    async function enter(w: ReturnType<typeof mountView>, values: Record<string, string>) {
      for (const [id, value] of Object.entries(values)) await w.get(`#wind-${id}`).setValue(value)
      await flushPromises()
      await w.vm.$nextTick()
    }

    it('lists wind limits without any wind entry, also after an aircraft change', async () => {
      const wrapper = limitedView()
      for (const id of [mockProfile.id, 'synthetic-second']) {
        await select(wrapper, id)
        expect(useMassBalanceStore().aircraft?.id).toBe(id)
        expect(summaryOf(wrapper).text()).toMatch(unavailable)
        expect(summaryOf(wrapper).text()).not.toContain('CRIT-WX-001')
      }
      wrapper.unmount()
    })

    it('keeps wind limits listed when wind without runway heading precedes aircraft selection and change', async () => {
      const wrapper = limitedView()
      await select(wrapper, mockProfile.id)
      await enter(wrapper, { direction: '270', speed: '40' })
      for (const id of [mockProfile.id, 'synthetic-second']) {
        await select(wrapper, id)
        expect(useMassBalanceStore().aircraft?.id).toBe(id)
        expect(summaryOf(wrapper).text()).toMatch(unavailable)
        expect(summaryOf(wrapper).text()).not.toContain('CRIT-WX-001')
      }
      wrapper.unmount()
    })

    it('drops the listing for a complete wind, lists CRIT-WX-001 on exceedance and a rejected gust', async () => {
      const wrapper = limitedView()
      await select(wrapper, mockProfile.id)
      const runway = useManualRunwayStore()
      Object.assign(runway.draft, { icao: 'TEST', designator: '27', heading: '270', headingReference: 'true', variation: '0', variationDirection: 'E', tora: '1000', lda: '900', fieldElevation: '0', surfaceType: 'paved', surfaceCondition: 'dry' })
      expect(runway.save()).toBe(true)
      await enter(wrapper, { 'runway-heading': '270', direction: '270', speed: '10' })
      // A flight to another aerodrome stays listed while that wind is not compared.
      expect(summaryOf(wrapper).text()).toMatch(unavailable)
      expect(summaryOf(wrapper).text()).toContain('Wind limits not checked: runway not selected.')
      useFlightPlanStore().local = true
      await nextTick()
      expect(summaryOf(wrapper).text()).not.toMatch(unavailable)
      await enter(wrapper, { speed: '40' })
      // The assessment settles asynchronously; wait for the observable state instead of one tick (flaky under CI load).
      await vi.waitFor(() => expect(summaryOf(wrapper).text()).toContain('CRIT-WX-001'))
      expect(summaryOf(wrapper).text()).not.toMatch(unavailable)
      expect(wrapper.text()).not.toContain('Overall status')
      expect(summaryOf(wrapper).text()).toContain('CRIT-WX-001')
      await enter(wrapper, { gust: 'x' })
      await vi.waitFor(() => expect(summaryOf(wrapper).text()).toMatch(unavailable))
      wrapper.unmount()
    })

    it('does not list wind limits for an aircraft without stored limits', async () => {
      const wrapper = mountView()
      await select(wrapper, mockProfile.id)
      expect(summaryOf(wrapper).text()).not.toMatch(unavailable)
      wrapper.unmount()
    })
  })

  it('renders LOADING state with busy indicator and no inputs', () => {
    const store = useMassBalanceStore()
    store.uiState = 'LOADING'

    const wrapper = mountView()
    const loading = wrapper.find('.loading[aria-busy="true"]')

    expect(loading.exists()).toBe(true)
    expect(wrapper.text()).toContain('Loading aircraft profile')
    expect(wrapper.find('input[type="number"]').exists()).toBe(false)
  })

  it('renders UNCONFIGURED guidance that focuses the first incomplete input', async () => {
    const store = useMassBalanceStore()
    store.loadProfile(mockProfile)
    store.stations[0]!.touched = false
    store.evaluateState()
    const wrapper = mount(MassBalanceView, { global: { plugins: [makeRouter()] }, attachTo: document.body })

    expect(store.uiState).toBe('UNCONFIGURED')
    expect(wrapper.text()).toContain('Complete required fields')
    expect(wrapper.find('input#station-0').attributes('disabled')).toBeUndefined()
    const review = wrapper.get('button[aria-controls="station-0"]')
    await review.trigger('click')
    expect(document.activeElement).toBe(wrapper.get('#station-0').element)
    wrapper.unmount()
  })

  it('handles user weight input, calls updateStationWeight, and transitions to VERIFIED_SAFE', async () => {
    const store = useMassBalanceStore()
    store.loadProfile(mockProfile)
    const updateSpy = vi.spyOn(store, 'updateStationWeight')
    const wrapper = mountView()

    const pilotInput = wrapper.find('input#station-0')
    await pilotInput.setValue('80')

    expect(updateSpy).toHaveBeenCalledWith(0, 80)
    expect(store.uiState).toBe('VERIFIED_SAFE')
    expect(wrapper.find('.state-banner.banner--success').exists()).toBe(true)
  })

  it('renders WARNING state with alert banner', async () => {
    mockedCalculate.mockReturnValue(
      buildViolationResult([{ type: 'STATION_LIMIT_EXCEEDED', stationIndex: 0 }]),
    )
    const store = useMassBalanceStore()
    store.loadProfile(mockProfile)
    const wrapper = mountView()

    await wrapper.find('input#station-0').setValue('80')

    expect(store.uiState).toBe('WARNING')
    expect(wrapper.find('.state-banner.banner--warning[role="alert"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Station 0 limit exceeded')
  })

  describe('severity rendering', () => {
    const banner = (w: ReturnType<typeof mountView>) => w.find('[data-testid="state-banner"]')
    async function warningView() {
      mockedCalculate.mockReturnValue(
        buildViolationResult([{ type: 'STATION_LIMIT_EXCEEDED', stationIndex: 0 }]),
      )
      const store = useMassBalanceStore()
      store.loadProfile(mockProfile)
      const wrapper = mountView()
      await wrapper.find('input#station-0').setValue('80')
      return { store, wrapper }
    }

    it('dismisses only the WARNING banner, keeping state and stored notifications', async () => {
      const { store, wrapper } = await warningView()
      const before = store.notifications.map(n => `${n.id}${n.message}`)
      expect(banner(wrapper).text()).toContain('WARNING')
      await wrapper.find('.state-banner__dismiss').trigger('click')
      expect(banner(wrapper).exists()).toBe(false)
      expect(store.uiState).toBe('WARNING')
      expect(store.notifications.map(n => `${n.id}${n.message}`)).toEqual(before)
    })

    it('shows a changed WARNING again', async () => {
      const { store, wrapper } = await warningView()
      await wrapper.find('.state-banner__dismiss').trigger('click')
      // A notification without a catalogue key renders its own text.
      const { messageKey: _key, params: _params, ...source } = store.notifications[0]!
      store.notifications = [{ ...source, message: 'Different warning text' }]
      await wrapper.vm.$nextTick()
      expect(banner(wrapper).exists()).toBe(true)
      expect(banner(wrapper).text()).toContain('Different warning text')
    })

    it('shows a resolved and recurring WARNING again', async () => {
      const { wrapper } = await warningView()
      await wrapper.find('.state-banner__dismiss').trigger('click')
      mockedCalculate.mockReturnValue(buildSuccessResult())
      await wrapper.find('input#station-0').setValue('50')
      expect(banner(wrapper).classes()).toContain('banner--success')
      mockedCalculate.mockReturnValue(
        buildViolationResult([{ type: 'STATION_LIMIT_EXCEEDED', stationIndex: 0 }]),
      )
      await wrapper.find('input#station-0').setValue('80')
      expect(banner(wrapper).classes()).toContain('banner--warning')
    })

    it('does not persist a WARNING dismissal across mounts', async () => {
      const { wrapper } = await warningView()
      await wrapper.find('.state-banner__dismiss').trigger('click')
      wrapper.unmount()
      const remounted = mountView()
      await remounted.vm.$nextTick()
      expect(banner(remounted).exists()).toBe(true)
    })

    it('renders CRITICAL flashing with a text label and no dismiss control', async () => {
      mockedCalculate.mockReturnValue(buildViolationResult([{ type: 'MTOM_EXCEEDED' }]))
      const store = useMassBalanceStore()
      store.loadProfile(mockProfile)
      const wrapper = mountView()
      await wrapper.find('input#station-0').setValue('250')
      expect(store.hasCriticalNotification || store.hasErrorNotification).toBe(true)
      expect(banner(wrapper).text()).toContain('CRITICAL')
      expect(wrapper.find('.state-banner__dismiss').exists()).toBe(false)
    })

    it('renders and dismisses the INFO session-restore banner', async () => {
      localStorage.setItem('aerodash:session:payload', '{not json')
      const wrapper = mountView()
      await vi.waitFor(() => expect(wrapper.find('.session-drop-banner[data-reason="corrupt"]').exists()).toBe(true))
      expect(wrapper.find('.session-drop-banner').text()).toContain('INFO-SYS-001')
      await wrapper.find('.session-drop-banner__dismiss').trigger('click')
      expect(wrapper.find('.session-drop-banner[data-reason="corrupt"]').exists()).toBe(false)
    })
  })

  it('renders ERROR_CRITICAL state with critical visuals', async () => {
    mockedCalculate.mockReturnValue(buildViolationResult([{ type: 'MTOM_EXCEEDED' }]))
    const store = useMassBalanceStore()
    store.loadProfile(mockProfile)
    const wrapper = mountView()

    await wrapper.find('input#station-0').setValue('250')

    expect(store.uiState).toBe('ERROR_CRITICAL')
    expect(wrapper.find('.state-banner.banner--critical[role="alert"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('MTOM Exceeded')
  })

  it('recovers from ERROR_CRITICAL to VERIFIED_SAFE and removes critical visuals', async () => {
    mockedCalculate
      .mockReturnValueOnce(buildSuccessResult())
      .mockReturnValueOnce(buildViolationResult([{ type: 'MTOM_EXCEEDED' }]))
      .mockReturnValue(buildSuccessResult())

    const store = useMassBalanceStore()
    store.loadProfile(mockProfile)
    const wrapper = mountView()

    await wrapper.find('input#station-0').setValue('250')
    expect(store.uiState).toBe('ERROR_CRITICAL')

    await wrapper.find('input#station-0').setValue('80')
    expect(store.uiState).toBe('VERIFIED_SAFE')
    expect(wrapper.find('.banner--critical').exists()).toBe(false)
    expect(wrapper.find('svg[aria-label*="CRITICAL"]').exists()).toBe(false)
  })

  it('renders VERIFIED_SAFE success UI', async () => {
    const store = useMassBalanceStore()
    store.loadProfile(mockProfile)
    const wrapper = mountView()

    await wrapper.find('input#station-0').setValue('80')

    expect(store.uiState).toBe('VERIFIED_SAFE')
    expect(wrapper.find('.state-banner.banner--success').exists()).toBe(true)
    expect(wrapper.text()).toContain('WITHIN LIMITS')
    expect(wrapper.text()).toContain('Mass & Balance within entered limits — verify against POH/AFM')
    expect(wrapper.text()).not.toContain('VERIFIED SAFE')
  })

  it('calls resetPayload after confirming the Reset Payload action and keeps results visible', async () => {
    const store = useMassBalanceStore()
    store.loadProfile(mockProfile)
    const resetSpy = vi.spyOn(store, 'resetPayload')
    const wrapper = mountView()

    await wrapper.find('input#station-0').setValue('80')
    expect(store.uiState).toBe('VERIFIED_SAFE')

    // the tap now opens a confirm dialog; reset only fires on confirm.
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Reset Payload')!
      .trigger('click')
    expect(resetSpy).not.toHaveBeenCalled()
    ;(document.querySelector('.confirm-dialog__btn--danger') as HTMLButtonElement).click()
    await wrapper.vm.$nextTick()

    expect(resetSpy).toHaveBeenCalledTimes(1)
    // REQ-UQ-006: the post-reset pilot mass is 0 kg, so the plausibility advisory
    // re-fires and the state machine resolves to WARNING (not VERIFIED_SAFE).
    expect(store.uiState).toBe('WARNING')
    expect(store.notifications.some((n) => n.id === 'WARN-UQ-001')).toBe(true)
    expect(store.lastResult).not.toBeNull()

    document.body.innerHTML = ''
  })

  it('does not render a Verify All button (verification not applicable to M&B inputs)', () => {
    const store = useMassBalanceStore()
    store.loadProfile(mockProfile)
    const wrapper = mountView()

    const verifyAllBtn = wrapper.findAll('button').find((b) => b.text() === 'Verify All')
    expect(verifyAllBtn).toBeUndefined()
  })

  it('ignores empty and unknown aircraft selection values in INITIAL state', async () => {
    const store = useMassBalanceStore()
    const loadSpy = vi.spyOn(store, 'loadProfile')
    const wrapper = mountView()
    const selector = wrapper.find('select#aircraft-select')

    await selector.setValue('')
    await selector.setValue('does-not-exist')

    expect(loadSpy).not.toHaveBeenCalled()
    expect(store.uiState).toBe('INITIAL')
  })

  it('loads aircraft when a valid aircraft id is selected from INITIAL state', async () => {
    const store = useMassBalanceStore()
    const loadSpy = vi.spyOn(store, 'loadProfile')
    const wrapper = mountView()
    const selector = wrapper.find('select#aircraft-select')

    await selector.setValue('tecnam-p2008')

    expect(loadSpy).toHaveBeenCalledTimes(1)
    expect(store.aircraft?.id).toBe('tecnam-p2008')
    expect(store.uiState).not.toBe('INITIAL')
    expect(wrapper.text()).not.toContain('Select aircraft')
  })

  it('shows category selector for multi-category aircraft and delegates category changes', async () => {
    const store = useMassBalanceStore()
    store.loadProfile(multiCategoryProfile)
    const categorySpy = vi.spyOn(store, 'changeCertificationCategory')
    const wrapper = mountView()

    const categorySelect = wrapper.find('select[aria-label="Certification category"]')
    expect(categorySelect.exists()).toBe(true)

    await categorySelect.setValue('Utility')

    expect(categorySpy).toHaveBeenCalledWith('Utility')
    expect(store.activeCategory).toBe('Utility')
  })

  // REQ-UI-012
  it('offers help for the aircraft and certification category selects without changing their names', async () => {
    const store = useMassBalanceStore()
    store.loadProfile(multiCategoryProfile)
    const wrapper = mountView()

    const names = wrapper.findAll('.aircraft-selector-row .info-popover__button').map(b => b.attributes('aria-label'))
    expect(names).toEqual(['Aircraft info', 'Certification category info'])
    expect(wrapper.find('select#aircraft-select').attributes('aria-label')).toBe('Select aircraft')
    expect(wrapper.find('select#category-select').attributes('aria-label')).toBe('Certification category')
    expect(wrapper.find('label[for="aircraft-select"]').text()).toBe('Aircraft')
    expect(wrapper.find('label[for="category-select"]').text()).toBe('Category')

    await wrapper.findAll('.aircraft-selector-row .info-popover__button')[1]!.trigger('click')
    expect(wrapper.findAll('.aircraft-selector-row [role="note"]')[1]!.isVisible()).toBe(true)
    expect(wrapper.findAll('.aircraft-selector-row [role="note"]')[1]!.text()).toContain('according to the POH')
  })

  it.each(['massBalanceAircraft', 'massBalanceCategory'] as const)('%s has distinct English and German text without numbers', (id) => {
    expect(INFO_TERMS[id].de.explanation).not.toBe(INFO_TERMS[id].en.explanation)
    expect(INFO_TERMS[id].en.explanation).not.toMatch(/\d/)
    expect(INFO_TERMS[id].de.explanation).not.toMatch(/\d/)
  })
})

// ─── confirm-then-undo Reset Payload ──────────────────────────────────────

describe('MassBalanceView — demo isolation', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    mockedCalculate.mockReturnValue(buildSuccessResult())
    seedFleet([toFleetProfile(mockProfile)])
    // The preview teleports to <body>, where earlier mounts leave theirs.
    document.body.innerHTML = ''
  })

  // The loaded plan is autosaved; later tests must not restore it.
  afterEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  it('withholds the Briefing Pack and export during a demo and restores them on discard (REQ-UI-049)', async () => {
    useMassBalanceStore().loadProfile(mockProfile)
    const wrapper = mountView()
    const offered = () => ({
      briefingPack: wrapper.findAll('button').some((b) => b.text() === 'Briefing Pack'),
      preview: document.querySelector('.mb-print-root') !== null,
      exportSection: wrapper.findComponent(HandoverExchange).exists(),
      jsonExport: wrapper.find('[data-testid="flight-prep-export"]').exists(),
    })
    const all = (value: boolean) => ({ briefingPack: value, preview: value, exportSection: value, jsonExport: value })
    expect(offered()).toEqual(all(true))

    await wrapper.get('[data-testid="demo-start"]').trigger('click')
    expect(offered()).toEqual(all(false))

    await wrapper.get('[data-testid="demo-discard"]').trigger('click')
    expect(offered()).toEqual(all(true))
    wrapper.unmount()
  })
})

describe('MassBalanceView — Reset Payload confirm + undo', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    mockedCalculate.mockReturnValue(buildSuccessResult())
    seedFleet([toFleetProfile(mockProfile)])
  })

  afterEach(() => {
    // ConfirmDialog + UndoToast teleport to <body>.
    document.body.innerHTML = ''
  })

  function findResetButton(wrapper: ReturnType<typeof mountView>) {
    return wrapper.findAll('button').find((b) => b.text() === 'Reset Payload')!
  }

  it('keeps the reset caption referenced by the button but screen-reader-only', () => {
    const store = useMassBalanceStore()
    store.loadProfile(mockProfile)
    const wrapper = mountView()
    expect(findResetButton(wrapper).attributes('aria-describedby')).toBe('reset-payload-hint')
    expect(wrapper.find('#reset-payload-hint').classes()).toContain('sr-only')
  })

  it('does not reset on tap — opens an in-app confirmation with a discard count', async () => {
    const store = useMassBalanceStore()
    store.loadProfile(mockProfile)
    const resetSpy = vi.spyOn(store, 'resetPayload')
    const wrapper = mountView()

    await wrapper.find('input#station-0').setValue('80')
    await findResetButton(wrapper).trigger('click')

    expect(resetSpy).not.toHaveBeenCalled()
    const dialog = document.querySelector('.confirm-dialog')
    expect(dialog).not.toBeNull()
    // The pilot input and nonzero fuel default are both counted.
    expect(dialog?.textContent).toContain('Discard 2')
  })

  it('cancelling the confirmation leaves weights untouched', async () => {
    const store = useMassBalanceStore()
    store.loadProfile(mockProfile)
    const resetSpy = vi.spyOn(store, 'resetPayload')
    const wrapper = mountView()

    await wrapper.find('input#station-0').setValue('80')
    await findResetButton(wrapper).trigger('click')
    ;(document.querySelector('.confirm-dialog__btn--cancel') as HTMLButtonElement).click()
    await wrapper.vm.$nextTick()

    expect(resetSpy).not.toHaveBeenCalled()
    expect(store.stations[0]!.weight).toBe(80)
    expect(document.querySelector('.confirm-dialog')).toBeNull()
  })

  it('confirming resets the payload and surfaces an undo toast', async () => {
    const store = useMassBalanceStore()
    store.loadProfile(mockProfile)
    const wrapper = mountView()

    await wrapper.find('input#station-0').setValue('80')
    await findResetButton(wrapper).trigger('click')
    ;(document.querySelector('.confirm-dialog__btn--danger') as HTMLButtonElement).click()
    await wrapper.vm.$nextTick()

    expect(store.stations[0]!.weight).toBe(0)
    expect(document.querySelector('.undo-toast')).not.toBeNull()
  })

  it('undo restores the imported marker of a received weight', async () => {
    const store = useMassBalanceStore()
    store.loadProfile(mockProfile)
    const wrapper = mountView()
    await wrapper.find('input#station-0').setValue('80')
    store.stations[0]!.imported = true

    await findResetButton(wrapper).trigger('click')
    ;(document.querySelector('.confirm-dialog__btn--danger') as HTMLButtonElement).click()
    await wrapper.vm.$nextTick()
    expect(store.stations[0]!.imported).toBeUndefined()
    ;(document.querySelector('.undo-toast button') as HTMLButtonElement).click()
    await wrapper.vm.$nextTick()

    expect(store.stations[0]).toMatchObject({ weight: 80, imported: true })
  })

  it('undo restores the pre-reset station weights', async () => {
    const store = useMassBalanceStore()
    store.loadProfile(mockProfile)
    const wrapper = mountView()

    await wrapper.find('input#station-0').setValue('80')
    await findResetButton(wrapper).trigger('click')
    ;(document.querySelector('.confirm-dialog__btn--danger') as HTMLButtonElement).click()
    await wrapper.vm.$nextTick()
    expect(store.stations[0]!.weight).toBe(0)
    ;(document.querySelector('.undo-toast__action') as HTMLButtonElement).click()
    await wrapper.vm.$nextTick()

    expect(store.stations[0]!.weight).toBe(80)
  })
})
