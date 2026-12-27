import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import DataFileActions from './DataFileActions.vue'

vi.mock('@/stores/data-file', () => ({
  MAX_DATA_FILE_BYTES: 1000,
  parseDataFile: () => Promise.resolve({ omissions: ['Unreadable aircraft profile'] }),
  planRestore: () => Promise.resolve({ basis: '', writes: { local: {}, fleet: [] }, items: [
    { key: 'aircraft:1', kind: 'aircraft', name: 'D-TEST', state: 'conflict', loadsDropped: true },
    { key: 'flight:current', kind: 'flight', name: '', state: 'new', returnDropped: true },
  ] }),
}))

describe('restore preview', () => {
  it('names what the file leaves out and what the restore removes', async () => {
    setActivePinia(createPinia())
    const wrapper = mount(DataFileActions)
    const input = wrapper.find('input[type="file"]')
    Object.defineProperty(input.element, 'files', { value: [new File(['{}'], 'a.txt')], configurable: true })
    await input.trigger('change')
    await flushPromises()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="data-preview"]').exists()).toBe(true))
    expect(wrapper.find('[data-testid="data-left-out"]').text()).toContain('Unreadable aircraft profile')
    expect(wrapper.find('[data-testid="data-item-aircraft"]').text()).toContain('are removed')
    expect(wrapper.find('[data-testid="data-item-flight"]').text()).toContain('return flight does not fit')
    expect(wrapper.find('[data-testid="storage-status"]').exists()).toBe(false)
  })
})
