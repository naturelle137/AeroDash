import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { useUtcClock } from '../useUtcClock'

function mountClock() {
  let now!: ReturnType<typeof useUtcClock>
  const wrapper = mount(
    defineComponent({
      setup() {
        now = useUtcClock()
        return () => h('div')
      },
    }),
  )
  return { wrapper, now }
}

describe('useUtcClock', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-03-10T23:59:30Z'))
  })
  afterEach(() => vi.useRealTimers())

  it('advances to the next UTC day shortly after midnight', () => {
    const { now } = mountClock()
    expect(now.value.toISOString().slice(0, 10)).toBe('2026-03-10')
    vi.advanceTimersByTime(29_000)
    expect(now.value.toISOString().slice(0, 10)).toBe('2026-03-10')
    vi.advanceTimersByTime(2_000)
    expect(now.value.toISOString().slice(0, 10)).toBe('2026-03-11')
  })

  it('refreshes when the page becomes visible after sleep', () => {
    const { now } = mountClock()
    vi.setSystemTime(new Date('2026-03-14T08:00:00Z'))
    expect(now.value.toISOString().slice(0, 10)).toBe('2026-03-10')
    document.dispatchEvent(new Event('visibilitychange'))
    expect(now.value.toISOString().slice(0, 10)).toBe('2026-03-14')
  })

  it('stops timer and listener on unmount', () => {
    const remove = vi.spyOn(document, 'removeEventListener')
    const { wrapper, now } = mountClock()
    wrapper.unmount()
    expect(vi.getTimerCount()).toBe(0)
    expect(remove).toHaveBeenCalledWith('visibilitychange', expect.any(Function))
    const before = now.value
    vi.setSystemTime(new Date('2026-03-20T00:00:00Z'))
    document.dispatchEvent(new Event('visibilitychange'))
    expect(now.value).toBe(before)
  })
})
