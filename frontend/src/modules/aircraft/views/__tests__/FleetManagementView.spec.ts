import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import FleetManagementView from '../FleetManagementView.vue'
import { fleetRepository } from '../../services/fleet.repository'
import { useNotificationsStore } from '@/stores/notifications.store'

vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn<() => void>() }) }))

describe('skipped aircraft notification', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('renders and dismisses the INFO banner after a skipped profile', async () => {
    vi.spyOn(fleetRepository, 'findAllWithDiagnostics').mockResolvedValueOnce({
      profiles: [],
      diagnostics: [{ id: 'synthetic', reason: 'unsupported-future-version', storedVersion: 999, detail: 'Profile skipped' }],
    })
    const wrapper = mount(FleetManagementView, { global: { stubs: ['FleetList', 'RouterLink'] } })
    await flushPromises()
    const banner = wrapper.find('.notifications-banner')
    expect(banner.find('.notification--info').text()).toContain('INFO-AC-001')
    expect(banner.text()).toContain('Profile skipped')
    expect(useNotificationsStore().byModule.fleet[0]?.dismissible).toBe(true)
    await banner.find('button').trigger('click')
    expect(wrapper.find('.notifications-banner').exists()).toBe(false)
    expect(useNotificationsStore().byModule.fleet).toEqual([])
  })
})
