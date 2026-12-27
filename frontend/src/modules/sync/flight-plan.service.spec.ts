import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { syntheticProfile } from './workspace.fixtures'
import { useAuthStore } from './auth.store'
import {
  buildPlanData,
  checkReopen,
  createPlan,
  deletePlan,
  FlightPlanError,
  listPlans,
  parsePlanData,
  profileDigest,
  updatePlan,
  type PlanContent,
} from './flight-plan.service'

const ID = '11111111-1111-4111-a111-111111111111'
const WS = '00000000-0000-4000-8000-0000000000a1'
const profile = () => syntheticProfile('D-ESYN', ID)

const content = (over: Partial<PlanContent['entries']> = {}): PlanContent => ({
  aircraft: { registration: 'D-ESYN' },
  massBalance: { activeCategory: 'Normal', stations: [{ name: 'Pilot', unit: 'kg', weight: 80, touched: true }] },
  entries: {
    fuel: { method: 'direct', sequence: '', directTripFuel: '20', consumption: '', trip: '', reserve: '5' },
    performance: {
      temperature: '15',
      pressureAltitude: { method: 'direct', direct: '1000', qnh: '', qnhUnit: 'hPa', elevation: '', elevationUnit: 'ft' },
      corrections: { takeoff: { headwind: '', slope: '' }, landing: { headwind: '', slope: '' } },
      safetyFactors: { takeoff: { preset: 'poh-afm', custom: '' }, landing: { preset: 'poh-afm', custom: '' } },
      obstacle: { height: '', heightUnit: 'ft', distance: '', distanceUnit: 'ft' },
    },
    ...over,
  },
})
const layout = (p = profile()) => ({ registration: 'D-ESYN', stations: [{ name: 'Pilot', unit: 'kg' }], categories: ['Normal'], profile: p })

function api(answer: { status: number; data: unknown } | Error) {
  const auth = useAuthStore()
  const call = vi.fn<typeof auth.apiCall>(async () => {
    if (answer instanceof Error) throw answer
    return answer
  })
  auth.apiCall = call
  return call
}

beforeEach(() => {
  setActivePinia(createPinia())
  vi.unstubAllGlobals()
})

describe('payload mapping and validation', () => {
  it('stores entries and weights only, with no result and no personal data', async () => {
    const data = await buildPlanData(content(), profile())
    expect(Object.keys(data).sort()).toEqual(['aircraft', 'entries', 'massBalance', 'profileDigest', 'version'])
    expect(JSON.stringify(data)).not.toMatch(/result|passenger|cost|acknowledg/i)
    expect(data.profileDigest).toMatch(/^[0-9a-f]{64}$/)
  })

  it('refuses entries outside the canonical input schema before anything is sent', async () => {
    const bad = content({ fuel: { ...content().entries.fuel, method: 'magic' as never } })
    await expect(buildPlanData(bad, profile())).rejects.toBeInstanceOf(FlightPlanError)
  })

  it.each([
    ['an unknown top-level field', (d: Record<string, unknown>) => ({ ...d, passengers: ['Jane'] })],
    ['a stored result', (d: Record<string, unknown>) => ({ ...d, result: { cg: 0.8 } })],
    ['an unknown entry group', (d: Record<string, unknown>) => ({ ...d, entries: { ...(d['entries'] as object), passengerNames: [] } })],
    ['another version', (d: Record<string, unknown>) => ({ ...d, version: 2 })],
    ['a malformed digest', (d: Record<string, unknown>) => ({ ...d, profileDigest: 'abc' })],
  ])('rejects %s on read', async (_label, mutate) => {
    const good = await buildPlanData(content(), profile())
    expect(parsePlanData(good).ok).toBe(true)
    expect(parsePlanData(mutate(good as unknown as Record<string, unknown>)).ok).toBe(false)
  })

  it('rejects a payload over the size bound', async () => {
    const good = await buildPlanData(content(), profile())
    const huge = { ...good, massBalance: { ...good.massBalance, activeCategory: 'x'.repeat(100) }, entries: { ...good.entries, fuel: { pad: 'x'.repeat(70_000) } } }
    expect(parsePlanData(huge).ok).toBe(false)
  })

  it('changes the digest when a calculation input of the aircraft changes, not for local bookkeeping', async () => {
    const base = await profileDigest(profile())
    expect(await profileDigest({ ...profile(), status: 'verified', ownerId: 'x' })).toBe(base)
    const changed = profile()
    changed.weighingReports = [{ ...changed.weighingReports[0]!, bem: 420 }]
    expect(await profileDigest(changed)).not.toBe(base)
  })
})

describe('reopening recomputes from the current aircraft data', () => {
  it('opens with the stored entries when the aircraft is unchanged', async () => {
    const data = await buildPlanData(content(), profile())
    const out = await checkReopen({ data }, layout())
    expect(out.kind).toBe('ok')
  })

  it('reports a changed profile instead of hiding it', async () => {
    const data = await buildPlanData(content(), profile())
    const changed = profile()
    changed.weighingReports = [{ ...changed.weighingReports[0]!, bem: 420 }]
    expect((await checkReopen({ data }, layout(changed))).kind).toBe('changed')
  })

  it('does not open and does not substitute when the aircraft is missing', async () => {
    const data = await buildPlanData(content(), profile())
    const out = await checkReopen({ data }, null)
    expect(out).toMatchObject({ kind: 'blocked', reason: 'aircraft-missing' })
    expect((out as { message: () => string }).message()).toContain('D-ESYN')
  })

  it.each([
    ['another registration', { registration: 'D-EXXX' }],
    ['other stations', { stations: [{ name: 'Pilot', unit: 'lb' }] }],
    ['a missing category', { categories: ['Utility'] }],
  ])('does not open on %s', async (_l, over) => {
    const data = await buildPlanData(content(), profile())
    expect(await checkReopen({ data }, { ...layout(), ...over })).toMatchObject({ kind: 'blocked', reason: 'layout' })
  })

  it('does not open a stored payload that fails validation', async () => {
    expect(await checkReopen({ data: { legs: [] } }, layout())).toMatchObject({ kind: 'blocked', reason: 'invalid' })
  })
})

describe('requests', () => {
  it('lists, creates, updates and deletes inside the workspace path', async () => {
    const data = await buildPlanData(content(), profile())
    const call = api({ status: 200, data: [] })
    await listPlans(WS)
    expect(call).toHaveBeenLastCalledWith('GET', `/workspaces/${WS}/flight-plans`, undefined)
    call.mockResolvedValueOnce({ status: 201, data: { id: 'p1' } })
    await createPlan(WS, ID, ' My plan ', data)
    expect(call).toHaveBeenLastCalledWith('POST', `/workspaces/${WS}/flight-plans`, { aircraftId: ID, name: 'My plan', data })
    call.mockResolvedValueOnce({ status: 200, data: { id: 'p1' } })
    await updatePlan(WS, 'p1', ID, 'v2', data)
    expect(call).toHaveBeenLastCalledWith('PUT', `/workspaces/${WS}/flight-plans/p1`, { aircraftId: ID, name: 'v2', data })
    call.mockResolvedValueOnce({ status: 204, data: null })
    await deletePlan(WS, 'p1')
    expect(call).toHaveBeenLastCalledWith('DELETE', `/workspaces/${WS}/flight-plans/p1`, undefined)
  })

  it('refuses an empty name without a request', async () => {
    const data = await buildPlanData(content(), profile())
    const call = api({ status: 201, data: {} })
    await expect(createPlan(WS, ID, '   ', data)).rejects.toMatchObject({ code: 'invalid_name' })
    expect(call).not.toHaveBeenCalled()
  })

  it('refuses to save while offline, with a clear message and no request', async () => {
    const data = await buildPlanData(content(), profile())
    const call = api({ status: 201, data: {} })
    vi.stubGlobal('navigator', { onLine: false })
    await expect(createPlan(WS, ID, 'Plan', data)).rejects.toMatchObject({ code: 'offline', message: expect.stringContaining('offline') })
    expect(call).not.toHaveBeenCalled()
  })

  it('maps an unreachable server and a server refusal to typed messages', async () => {
    const data = await buildPlanData(content(), profile())
    api(new Error('network'))
    await expect(createPlan(WS, ID, 'Plan', data)).rejects.toMatchObject({ code: 'unavailable' })
    api({ status: 422, data: { error: 'unknown_aircraft' } })
    await expect(createPlan(WS, ID, 'Plan', data)).rejects.toMatchObject({ code: 'unknown_aircraft' })
    api({ status: 404, data: { error: 'not_found' } })
    await expect(deletePlan(WS, 'x')).rejects.toMatchObject({ code: 'not_found' })
  })
})
