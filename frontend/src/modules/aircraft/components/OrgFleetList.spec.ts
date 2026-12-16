import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { useWorkspaceStore, type WorkspaceRole } from '@/modules/sync/workspace.store'
import { syntheticProfile } from '@/modules/sync/workspace.fixtures'
import { useActiveAircraftStore } from '../stores/active-aircraft.store'
import OrgFleetList from './OrgFleetList.vue'

function mountFor(role: WorkspaceRole) {
  const profile = syntheticProfile('D-EAAA', '11111111-1111-4111-a111-111111111111')
  localStorage.setItem(
    'aerodash:orgFleet:v1',
    JSON.stringify({
      ws: { workspace: { id: 'ws', kind: 'organization', name: 'Syn Flying Club', role }, profiles: [profile], savedAt: '2026-01-01T00:00:00Z' },
    }),
  )
  localStorage.setItem('aerodash:activeWorkspace', 'ws')
  setActivePinia(createPinia())
  return { wrapper: mount(OrgFleetList, { global: { mocks: { $router: { push: vi.fn<() => void>() } } }, attachTo: document.body }), store: useWorkspaceStore(), profile }
}

beforeEach(() => localStorage.clear())

describe('OrgFleetList', () => {
  it('shows a Member the aircraft read-only with a visible access indicator', () => {
    const { wrapper } = mountFor('member')
    expect(wrapper.get('[data-testid="org-access-indicator"]').text()).toContain('read-only for you')
    expect(wrapper.text()).toContain('D-EAAA')
    for (const id of ['org-edit', 'org-delete']) {
      const btn = wrapper.get(`[data-testid="${id}"]`)
      expect(btn.attributes('disabled')).toBeDefined()
    }
    expect(wrapper.text()).toContain('Offline copy')
  })

  it('offers a Fleet Admin edit, delete and add controls and no read-only claim', () => {
    const { wrapper } = mountFor('fleet_admin')
    const text = wrapper.get('[data-testid="org-access-indicator"]').text()
    expect(text).not.toContain('read-only')
    expect(text).toContain('Fleet Admin')
    expect(wrapper.get('[data-testid="org-edit"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.get('[data-testid="org-delete"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.find('[data-testid="org-add"]').exists()).toBe(true)
  })

  it('shows a Member no add control', () => {
    const { wrapper } = mountFor('member')
    expect(wrapper.find('[data-testid="org-add"]').exists()).toBe(false)
  })

  it('deletes only after an explicit confirmation', async () => {
    const { wrapper, store, profile } = mountFor('fleet_admin')
    const del = vi.spyOn(store, 'deleteOrgAircraft').mockResolvedValue()
    await wrapper.get('[data-testid="org-delete"]').trigger('click')
    expect(del).not.toHaveBeenCalled()
    const dialog = document.body.querySelector('[role="dialog"]')!
    expect(dialog.textContent).toContain('D-EAAA')
    const buttons = [...dialog.querySelectorAll('button')]
    // Cancel path: the safe action is the default and deletes nothing.
    buttons.find((b) => b.textContent === 'Keep aircraft')!.click()
    await nextTick()
    expect(del).not.toHaveBeenCalled()
    await wrapper.get('[data-testid="org-delete"]').trigger('click')
    ;[...document.body.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent === 'Delete for everyone')!.dispatchEvent(new Event('click'))
    await vi.waitFor(() => expect(del).toHaveBeenCalledWith(profile.id))
    wrapper.unmount()
  })

  it('shows a visible error when the delete is refused', async () => {
    const { wrapper, store } = mountFor('fleet_admin')
    vi.spyOn(store, 'deleteOrgAircraft').mockRejectedValue(new Error('Flight plans still use this aircraft.'))
    await wrapper.get('[data-testid="org-delete"]').trigger('click')
    ;[...document.body.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent === 'Delete for everyone')!.dispatchEvent(new Event('click'))
    await vi.waitFor(() => expect(wrapper.get('[data-testid="org-delete-error"]').text()).toContain('Flight plans still use'))
    wrapper.unmount()
  })

  it('lets a Member select an organization aircraft for M&B', async () => {
    const { wrapper, profile } = mountFor('member')
    await wrapper.get('button:not([disabled])').trigger('click')
    expect(useActiveAircraftStore().activeProfile?.id).toBe(profile.id)
  })
})
