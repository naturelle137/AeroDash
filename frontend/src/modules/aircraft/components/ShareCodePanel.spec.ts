import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/modules/sync/auth.store'
import { syntheticProfile } from '@/modules/sync/workspace.fixtures'
import { useFleetStore } from '../stores/fleet.store'
import ShareCodePanel from './ShareCodePanel.vue'

vi.mock('../services/fleet.repository', () => ({
  fleetRepository: { create: vi.fn<() => Promise<void>>().mockResolvedValue(undefined) },
}))

const ID = '11111111-1111-4111-a111-111111111111'
const CODE = 'ABCDE-FGHJK-MNPQR-STVWX-YZ012-3'
const RouterLink = { props: ['to'], template: '<a :href="to"><slot /></a>' }

type Answer = { status: number; data: unknown }
function setup(handler: (method: string, path: string, body?: unknown) => Answer, signedIn = true) {
  setActivePinia(createPinia())
  const auth = useAuthStore()
  auth.status = signedIn ? 'signed-in' : 'signed-out'
  const calls: Array<[string, string, unknown]> = []
  auth.apiCall = (async (method: string, path: string, body?: unknown) => {
    calls.push([method, path, body])
    return handler(method, path, body)
  }) as typeof auth.apiCall
  const fleet = useFleetStore()
  fleet.profiles.push({
    ...syntheticProfile('D-EAAA', ID),
    passengerProfiles: [{ name: 'Jane Passenger', standardWeight: 80, unit: 'kg' }],
    costPerHour: 99,
  })
  const wrapper = mount(ShareCodePanel, { global: { stubs: { RouterLink } } })
  return { wrapper, calls, fleet }
}

const t = (id: string) => `[data-testid="${id}"]`
const list = { status: 200, data: [] as unknown[] }

beforeEach(() => localStorage.clear())

describe('ShareCodePanel', () => {
  it('offers sign-in instead of controls while signed out', () => {
    const { wrapper, calls } = setup(() => list, false)
    expect(wrapper.get(t('share-signed-out')).text()).toContain('need a sign-in')
    expect(wrapper.find(t('share-aircraft')).exists()).toBe(false)
    expect(calls).toEqual([])
  })

  it('previews the exact minimised payload before anything is uploaded, then shows the code once', async () => {
    const { wrapper, calls } = setup((method, path) =>
      method === 'POST' && path === '/share-codes'
        ? { status: 201, data: { id: 's1', code: CODE, expiresAt: '2026-03-08T10:30:00Z' } }
        : list,
    )
    await flushPromises()
    expect(wrapper.find(t('share-publish')).exists()).toBe(false)
    expect(wrapper.get(t('share-preview-btn')).attributes('disabled')).toBeDefined()

    await wrapper.get(t('share-aircraft')).setValue(ID)
    await wrapper.get(t('share-preview-btn')).trigger('click')
    const shown = wrapper.get(t('share-preview')).text()
    expect(shown).toContain('D-EAAA')
    expect(shown).not.toMatch(/Jane Passenger|costPerHour/)
    expect(wrapper.get(t('share-preview-block')).text()).toContain('cannot be recalled')
    expect(calls.some(([m, p]) => m === 'POST' && p === '/share-codes')).toBe(false)

    await wrapper.get(t('share-publish')).trigger('click')
    await flushPromises()
    const post = calls.find(([m, p]) => m === 'POST' && p === '/share-codes')!
    expect(post[2]).toEqual({ profile: JSON.parse(shown), ttlDays: 7 })
    expect(wrapper.get(t('share-code')).text()).toBe(CODE)
    expect(wrapper.get(t('share-code-block')).text()).toContain('2026-03-08 10:30 UTC')
  })

  it('discards the preview when the aircraft or lifetime changes', async () => {
    const { wrapper } = setup(() => list)
    await wrapper.get(t('share-aircraft')).setValue(ID)
    await wrapper.get(t('share-preview-btn')).trigger('click')
    await wrapper.get(t('share-ttl')).setValue('30')
    expect(wrapper.find(t('share-preview')).exists()).toBe(false)
  })

  it('imports a valid code as an unverified draft in the local fleet', async () => {
    const shared = { ...syntheticProfile('D-ESHR', ID), status: 'draft', passengerProfiles: [] }
    const { wrapper, calls, fleet } = setup((method, path) =>
      path === '/share-codes/redeem' ? { status: 200, data: { profile: shared } } : list,
    )
    await wrapper.get(t('share-code-input')).setValue(CODE)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(calls.find(([, p]) => p === '/share-codes/redeem')![2]).toEqual({ code: CODE })
    const added = fleet.profiles.find((p) => p.registration === 'D-ESHR')!
    expect(added).toMatchObject({ status: 'draft', passengerProfiles: [] })
    expect(added.id).not.toBe(ID)
    expect(wrapper.get(t('share-import-result')).text()).toContain('unverified draft')
  })

  it.each([
    [404, { error: 'unknown_code' }, /No share code matches/],
    [410, { error: 'expired' }, /expired/],
    [410, { error: 'revoked' }, /revoked/],
    [422, { error: 'invalid_payload' }, /failed validation/],
  ])('rejects answer %i without touching the fleet', async (status, data, text) => {
    const { wrapper, fleet } = setup((_m, path) => (path === '/share-codes/redeem' ? { status, data } : list))
    const before = fleet.profiles.length
    await wrapper.get(t('share-code-input')).setValue(CODE)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.get(t('share-import-result')).text()).toMatch(text)
    expect(wrapper.get(t('share-import-result')).attributes('role')).toBe('alert')
    expect(fleet.profiles).toHaveLength(before)
  })

  it('rejects an imported registration that is not valid, leaving the fleet unchanged', async () => {
    const shared = { ...syntheticProfile('NOT VALID!', ID), passengerProfiles: [] }
    const { wrapper, fleet } = setup((_m, path) => (path === '/share-codes/redeem' ? { status: 200, data: { profile: shared } } : list))
    await wrapper.get(t('share-code-input')).setValue(CODE)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.get(t('share-import-result')).attributes('role')).toBe('alert')
    expect(fleet.profiles).toHaveLength(1)
  })

  it('lists codes with their state and revokes an active one', async () => {
    let revoked = false
    const row = () => ({ id: 's1', label: 'D-EAAA — Klemm 107B', createdAt: '2026-03-01T00:00:00Z', expiresAt: '2026-03-08T10:30:00Z', status: revoked ? 'revoked' : 'active' })
    const { wrapper, calls } = setup((method, path) => {
      if (method === 'DELETE') {
        revoked = true
        return { status: 204, data: null }
      }
      return path === '/share-codes' ? { status: 200, data: [row()] } : list
    })
    await flushPromises()
    expect(wrapper.get(t('share-list')).text()).toContain('Active until 2026-03-08 10:30 UTC')
    await wrapper.get('button[aria-label^="Revoke"]').trigger('click')
    await flushPromises()
    expect(calls).toContainEqual(['DELETE', '/share-codes/s1', undefined])
    expect(wrapper.get(t('share-list')).text()).toContain('Revoked')
    expect(wrapper.find('button[aria-label^="Revoke"]').exists()).toBe(false)
  })
})
