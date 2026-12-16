import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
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
  return { wrapper: mount(OrgFleetList), store: useWorkspaceStore(), profile }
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

  it('does not claim read-only for a Fleet Admin, yet offers no edit control here', () => {
    const { wrapper } = mountFor('fleet_admin')
    const text = wrapper.get('[data-testid="org-access-indicator"]').text()
    expect(text).not.toContain('read-only')
    expect(text).toContain('Fleet Admin')
    expect(wrapper.get('[data-testid="org-edit"]').attributes('disabled')).toBeDefined()
  })

  it('lets a Member select an organization aircraft for M&B', async () => {
    const { wrapper, profile } = mountFor('member')
    await wrapper.get('button:not([disabled])').trigger('click')
    expect(useActiveAircraftStore().activeProfile?.id).toBe(profile.id)
  })
})
