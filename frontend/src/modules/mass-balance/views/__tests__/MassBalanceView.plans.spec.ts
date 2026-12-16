import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import MassBalanceView from '../MassBalanceView.vue'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import { useFleetStore } from '@/modules/aircraft/stores/fleet.store'
import { useAuthStore } from '@/modules/sync/auth.store'
import { useWorkspaceStore } from '@/modules/sync/workspace.store'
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


const ORG = { id: '00000000-0000-4000-8000-0000000000a1', kind: 'organization' as const, name: 'Syn Flying Club', role: 'member' as const }

const mounted: { unmount: () => void }[] = []
afterEach(() => { mounted.splice(0).forEach((w) => w.unmount()); localStorage.clear() })

/** An organization with one synthetic aircraft, a signed-in session and an in-memory plan API. */
function mountOrganization(profile: AircraftProfile, existing: Record<string, unknown>[] = []) {
  localStorage.setItem('aerodash:activeWorkspace', ORG.id)
  localStorage.setItem('aerodash:orgFleet:v1', JSON.stringify({ [ORG.id]: { workspace: ORG, profiles: [profile], savedAt: '2026-01-01T00:00:00.000Z' } }))
  const auth = useAuthStore()
  const stored: Record<string, unknown>[] = [...existing]
  auth.apiGet = (() => Promise.reject(new Error('offline'))) as typeof auth.apiGet
  auth.apiCall = vi.fn<typeof auth.apiCall>(async (method, path, body) => {
    if (method === 'GET') return { status: 200, data: stored }
    if (method === 'POST') {
      const created = { id: 'p1', createdAt: '2026-03-01T10:00:00.000Z', updatedAt: '2026-03-01T10:00:00.000Z', ...(body as object) }
      stored.push(created)
      return { status: 201, data: created }
    }
    if (method === 'PUT') {
      Object.assign(stored[0]!, body)
      return { status: 200, data: stored[0] }
    }
    return { status: 404, data: { error: 'not_found', path } }
  })
  auth.status = 'signed-in'
  useWorkspaceStore()
  const wrapper = mount(MassBalanceView, { global: { plugins: [createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<div />' } }] })] } })
  mounted.push(wrapper)
  return { wrapper, auth, stored }
}

async function acknowledgeIfAsked(wrapper: ReturnType<typeof mountOrganization>['wrapper']): Promise<void> {
  await flushPromises()
  const ack = wrapper.findAll('[data-testid="export-gate"] button').find((b) => b.text().startsWith('Acknowledge'))
  if (ack) await ack.trigger('click')
  await flushPromises()
}

describe('MassBalanceView — own flight plans in an organization workspace', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    vi.unstubAllEnvs()
  })

  it('shows nothing and calls nothing when sync is not built in', async () => {
    const profile = buildFleetProfile()
    const { wrapper, auth } = mountOrganization(profile)
    await flushPromises()
    expect(wrapper.find('[data-testid="flight-plans"]').exists()).toBe(false)
    expect(auth.apiCall).not.toHaveBeenCalled()
  })

  it('is hidden without an organization selected', async () => {
    vi.stubEnv('VITE_SYNC_API_URL', 'http://localhost:3000')
    setActivePinia(createPinia())
    const fleet = useFleetStore()
    fleet.profiles = [buildFleetProfile()]
    fleet.fleetLoadState = 'READY'
    useAuthStore().status = 'signed-in'
    const wrapper = mount(MassBalanceView, { global: { plugins: [createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<div />' } }] })] } })
    await flushPromises()
    expect(wrapper.find('[data-testid="flight-plans"]').exists()).toBe(false)
  })

  it('saves the entries without any result, reopens them and calculates again with the current aircraft data', async () => {
    vi.stubEnv('VITE_SYNC_API_URL', 'http://localhost:3000')
    const profile = buildFleetProfile()
    const fleet = useFleetStore()
    fleet.fleetLoadState = 'READY'
    const { wrapper, stored } = mountOrganization(profile)
    await flushPromises()
    await wrapper.find('select#aircraft-select').setValue(profile.id)
    const mb = useMassBalanceStore()
    mb.stations[0]!.weight = 120
    mb.stations[0]!.touched = true
    await wrapper.find('#energy-available').exists()

    await wrapper.get('[data-testid="plan-name"]').setValue('Synthetic trip')
    await wrapper.get('[data-testid="plan-save-new"]').trigger('click')
    await acknowledgeIfAsked(wrapper)
    await vi.waitFor(() => expect(stored).toHaveLength(1))
    const payload = JSON.stringify(stored[0])
    expect(payload).toContain('"weight":120')
    expect(payload).not.toMatch(/lastResult|takeoffCenterOfGravityPoint|violations|"verified"|passengerProfiles|passengerNames/i)

    mb.stations[0]!.weight = 60
    await wrapper.get('[data-testid="plan-open"]').trigger('click')
    await vi.waitFor(() => expect(wrapper.find('[data-testid="plan-notice"]').exists()).toBe(true))
    expect(mb.stations[0]!.weight).toBe(120)
    expect(mb.stations[0]!.verified).toBe(false)
    expect(wrapper.get('[data-testid="plan-notice"]').text()).toContain('calculated again')
  })

  it('warns when the aircraft data changed since saving and still uses the current data', async () => {
    vi.stubEnv('VITE_SYNC_API_URL', 'http://localhost:3000')
    const profile = buildFleetProfile()
    const fleet = useFleetStore()
    fleet.fleetLoadState = 'READY'
    const { wrapper, stored } = mountOrganization(profile)
    await flushPromises()
    await wrapper.find('select#aircraft-select').setValue(profile.id)
    useMassBalanceStore().stations[0]!.weight = 100
    await wrapper.get('[data-testid="plan-name"]').setValue('Before change')
    await wrapper.get('[data-testid="plan-save-new"]').trigger('click')
    await acknowledgeIfAsked(wrapper)
    await vi.waitFor(() => expect(stored).toHaveLength(1))

    mounted.splice(0).forEach((w) => w.unmount())
    localStorage.clear()
    setActivePinia(createPinia())
    const changed = buildFleetProfile({ weighingReports: [{ bem: 440, emptyCg: 1.877, weighingDate: '2025-01-01', validFrom: '2025-01-01' }] })
    const second = mountOrganization(changed, [stored[0]!])
    await flushPromises()
    await second.wrapper.get('[data-testid="plan-open"]').trigger('click')
    await vi.waitFor(() => expect(second.wrapper.find('[data-testid="plan-notice"]').exists()).toBe(true))
    expect(second.wrapper.get('[data-testid="plan-notice"]').text()).toContain('changed since this plan was saved')
    expect(useMassBalanceStore().aircraft?.id).toBe(changed.id)
    expect(useMassBalanceStore().stations[0]!.weight).toBe(100)
  })

  it('does not open a plan whose aircraft is not in the fleet and substitutes nothing', async () => {
    vi.stubEnv('VITE_SYNC_API_URL', 'http://localhost:3000')
    const other = buildFleetProfile({ id: 'bbbbbbbb-0000-4000-a000-000000000002', registration: 'D-EOTH' })
    const fleet = useFleetStore()
    fleet.fleetLoadState = 'READY'
    const { wrapper } = mountOrganization(other, [{ id: 'p9', aircraftId: 'dddddddd-0000-4000-a000-000000000003', name: 'Orphan', createdAt: '2026-03-01T10:00:00.000Z', updatedAt: '2026-03-01T10:00:00.000Z', data: {} }])
    await flushPromises()
    await wrapper.get('[data-testid="plan-open"]').trigger('click')
    await vi.waitFor(() => expect(wrapper.find('[data-testid="plan-notice"]').exists()).toBe(true))
    expect(wrapper.get('[data-testid="plan-notice"]').text()).toContain('was not opened')
    expect(useMassBalanceStore().aircraft?.id).not.toBe('dddddddd-0000-4000-a000-000000000003')
  })
})
