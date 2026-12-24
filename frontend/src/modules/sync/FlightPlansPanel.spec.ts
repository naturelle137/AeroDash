import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuthStore } from './auth.store'
import FlightPlansPanel from './FlightPlansPanel.vue'

const WS = '00000000-0000-4000-8000-0000000000a1'
const rec = (id: string, name: string, updatedAt = '2026-03-01T10:00:00.000Z') => ({ id, aircraftId: 'a1', name, createdAt: updatedAt, updatedAt, data: {} })

function setup(initial = [rec('p1', 'Alpha')]) {
  setActivePinia(createPinia())
  const auth = useAuthStore()
  let plans = [...initial]
  const call = vi.fn<typeof auth.apiCall>(async (method, _path, body) => {
    if (method === 'GET') return { status: 200, data: plans }
    if (method === 'POST') {
      const created = rec('p2', (body as { name: string }).name, '2026-03-02T10:00:00.000Z')
      plans = [...plans, created]
      return { status: 201, data: created }
    }
    if (method === 'PUT') return { status: 200, data: rec('p1', (body as { name: string }).name) }
    plans = plans.filter((p) => !_path.endsWith(p.id))
    return { status: 204, data: null }
  })
  auth.apiCall = call
  const open = vi.fn<(record: unknown) => Promise<{ kind: 'opened' | 'changed' | 'blocked'; message: () => string }>>(async () => ({ kind: 'opened', message: () => 'Opened.' }))
  const wrapper = mount(FlightPlansPanel, {
    props: {
      workspaceId: WS,
      workspaceName: 'Syn Flying Club',
      aircraftLabel: (id: string) => (id === 'a1' ? 'D-ESYN' : null),
      gate: (run: () => void) => run(),
      build: async () => ({ aircraftId: 'a1', data: { version: 1 } as never }),
      open,
    },
  })
  return { wrapper, call, open }
}

beforeEach(() => vi.unstubAllGlobals())

describe('FlightPlansPanel', () => {
  it('lists the plans with the aircraft and a UTC save time', async () => {
    const { wrapper } = setup()
    await flushPromises()
    const item = wrapper.get('[data-testid="plan-item"]')
    expect(item.text()).toContain('Alpha')
    expect(item.text()).toContain('D-ESYN')
    expect(item.text()).toContain('2026-03-01 10:00 UTC')
  })

  it('saves a named plan and then offers to update it', async () => {
    const { wrapper, call } = setup()
    await flushPromises()
    await wrapper.get('[data-testid="plan-save-new"]').trigger('click')
    expect(wrapper.get('[data-testid="plan-notice"]').text()).toContain('name')
    await wrapper.get('[data-testid="plan-name"]').setValue('Bravo')
    await wrapper.get('[data-testid="plan-save-new"]').trigger('click')
    await flushPromises()
    expect(call).toHaveBeenCalledWith('POST', `/workspaces/${WS}/flight-plans`, expect.objectContaining({ name: 'Bravo' }))
    expect(wrapper.get('[data-testid="plan-notice"]').text()).toContain('Saved “Bravo”')
    expect(wrapper.findAll('[data-testid="plan-item"]')).toHaveLength(2)
    expect(wrapper.find('[data-testid="plan-update"]').exists()).toBe(true)
  })

  it('opens a plan and shows a warning when the aircraft data changed', async () => {
    const { wrapper, open } = setup()
    open.mockResolvedValueOnce({ kind: 'changed', message: () => 'The aircraft data changed.' })
    await flushPromises()
    await wrapper.get('[data-testid="plan-open"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="plan-notice"]').text()).toContain('changed')
    expect(wrapper.get('[data-testid="plan-update"]').text()).toContain('Alpha')
  })

  it('does not mark a blocked plan as the open one', async () => {
    const { wrapper, open } = setup()
    open.mockResolvedValueOnce({ kind: 'blocked', message: () => 'Aircraft missing.' })
    await flushPromises()
    await wrapper.get('[data-testid="plan-open"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Aircraft missing.')
    expect(wrapper.find('[data-testid="plan-update"]').exists()).toBe(false)
  })

  it('asks before deleting', async () => {
    const { wrapper, call } = setup()
    await flushPromises()
    await wrapper.get('[data-testid="plan-delete"]').trigger('click')
    expect(call).not.toHaveBeenCalledWith('DELETE', expect.anything(), undefined)
    await wrapper.get('[data-testid="plan-delete-confirm"]').trigger('click')
    await flushPromises()
    expect(call).toHaveBeenCalledWith('DELETE', `/workspaces/${WS}/flight-plans/p1`, undefined)
    expect(wrapper.find('[data-testid="plan-empty"]').exists()).toBe(true)
  })

  it('refuses to save offline and keeps the list usable', async () => {
    const { wrapper, call } = setup()
    await flushPromises()
    vi.stubGlobal('navigator', { onLine: false })
    await wrapper.get('[data-testid="plan-name"]').setValue('Offline plan')
    await wrapper.get('[data-testid="plan-save-new"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('offline')
    expect(call).not.toHaveBeenCalledWith('POST', expect.anything(), expect.anything())
  })
})
