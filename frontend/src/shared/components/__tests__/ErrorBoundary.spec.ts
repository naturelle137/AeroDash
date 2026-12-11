import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, onMounted, ref, watch } from 'vue'

import ErrorBoundary from '../ErrorBoundary.vue'

const input = ref(1)

// The child appears after mounting: errors thrown during mount() itself are rethrown by test-utils.
async function mountChild(setup: () => () => unknown) {
  const errorHandler = vi.fn<() => void>()
  const Child = defineComponent({ setup })
  const shown = ref(false)
  const wrapper = mount(ErrorBoundary, {
    slots: { default: () => (shown.value ? h(Child) : null) },
    global: { config: { errorHandler, warnHandler: () => {} } },
  })
  shown.value = true
  await flushPromises()
  return { wrapper, errorHandler }
}

describe('ErrorBoundary', () => {
  it('removes the old result when a later render throws, and still reports the error', async () => {
    input.value = 1
    const { wrapper, errorHandler } = await mountChild(() => () => {
      if (input.value > 1) throw new TypeError('synthetic')
      return h('output', 'old result')
    })
    expect(wrapper.text()).toContain('old result')

    input.value = 2
    await flushPromises()

    expect(wrapper.text()).not.toContain('old result')
    expect(wrapper.get('[role="alert"]').text()).toContain('Application Error')
    expect(wrapper.get('button').text()).toBe('Restart Application')
    expect(errorHandler).toHaveBeenCalledOnce()
  })

  it.each([
    ['setup', () => { throw new Error('synthetic') }],
    ['watcher', () => {
      watch(input, () => { throw new Error('synthetic') }, { immediate: true })
      return () => h('output', 'old result')
    }],
    ['mounted hook', () => {
      onMounted(async () => { throw new Error('synthetic') })
      return () => h('output', 'old result')
    }],
  ])('shows the error screen for a failing %s', async (_name, setup) => {
    const { wrapper } = await mountChild(setup)

    expect(wrapper.find('[data-testid="app-error"]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('old result')
  })

  it('keeps the view when only an event handler throws', async () => {
    const { wrapper, errorHandler } = await mountChild(
      () => () => h('button', { onClick: () => { throw new Error('synthetic') } }, 'act'),
    )

    await wrapper.get('button').trigger('click')
    await flushPromises()

    expect(errorHandler).toHaveBeenCalledOnce()
    expect(wrapper.text()).toBe('act')
  })

  it('reloads the application on restart', async () => {
    const reload = vi.fn<() => void>()
    vi.stubGlobal('location', { reload })
    const { wrapper } = await mountChild(() => { throw new Error('synthetic') })

    await wrapper.get('button').trigger('click')

    expect(reload).toHaveBeenCalledOnce()
    vi.unstubAllGlobals()
  })
})
