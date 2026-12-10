import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import FleetManagementView from '../FleetManagementView.vue'
import { fleetRepository } from '../../services/fleet.repository'
import { useNotificationsStore } from '@/stores/notifications.store'
import { useActiveAircraftStore } from '../../stores/active-aircraft.store'
import type { AircraftProfile } from '@/core/adapters/aircraft.schema'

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

describe('performance table help fold', () => {
  beforeEach(() => setActivePinia(createPinia()))

  const aircraft = (registration: string, tables: boolean) => ({
    id: registration, registration, performanceProfiles: tables ? [{}] : undefined,
  }) as unknown as AircraftProfile

  async function mountFleet(profiles: AircraftProfile[], selected?: AircraftProfile) {
    vi.spyOn(fleetRepository, 'findAllWithDiagnostics').mockResolvedValueOnce({ profiles, diagnostics: [] })
    if (selected) useActiveAircraftStore().setActiveProfile(selected)
    const wrapper = mount(FleetManagementView, { global: { stubs: ['FleetList', 'RouterLink'] } })
    await flushPromises()
    return wrapper.find('[aria-labelledby="performance-import-help"] details')
  }
  const withTables = aircraft('D-EAAA', true)
  const without = aircraft('D-EBBB', false)

  it.each([
    ['the only profile has no tables', [without], undefined, true],
    ['the only profile has tables', [withTables], undefined, false],
    ['the selected profile has no tables', [withTables, without], without, true],
    ['the selected profile has tables', [without, withTables], withTables, false],
    ['the selection predates a new profile id', [withTables, without], { ...without, id: 'old' }, true],
    ['several profiles have no selection', [withTables, without], undefined, false],
    ['the fleet is empty', [], undefined, false],
  ])('is open only when needed: %s', async (_case, profiles, selected, open) => {
    const fold = await mountFleet(profiles, selected)
    expect((fold.element as HTMLDetailsElement).open).toBe(open)
    expect(fold.find('summary').text()).toContain('add sourced performanceProfiles, import as Draft.')
  })
})
