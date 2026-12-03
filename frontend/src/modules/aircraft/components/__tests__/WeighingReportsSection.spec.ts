import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import WeighingReportsSection from '../WeighingReportsSection.vue'

const report = { bem: 600, emptyCg: 1, weighingDate: '2026-03-01', validFrom: '2026-03-11' }
const mountIt = () => mount(WeighingReportsSection, { props: { modelValue: [report], sectionId: 'wr' } })

describe('WeighingReportsSection — validity across UTC midnight', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-03-10T23:59:30Z'))
  })
  afterEach(() => vi.useRealTimers())

  it('flags a future report and clears the flag when the valid-from day starts', async () => {
    const wrapper = mountIt()
    expect(wrapper.find('#wr-future-0').exists()).toBe(true)
    await vi.advanceTimersByTimeAsync(31_000)
    expect(wrapper.find('#wr-future-0').exists()).toBe(false)
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })

  it('re-evaluates on return from sleep', async () => {
    const wrapper = mountIt()
    vi.setSystemTime(new Date('2026-03-15T08:00:00Z'))
    document.dispatchEvent(new Event('visibilitychange'))
    await wrapper.vm.$nextTick()
    expect(wrapper.find('#wr-future-0').exists()).toBe(false)
  })
})

describe('WeighingReportsSection — unit labels', () => {
  const labels = (sourceUnit?: string) => {
    const w = mount(WeighingReportsSection, { props: { modelValue: [report], sectionId: 'wr', sourceUnit } })
    return [w.find('label[for="wr-bem-0"]').text(), w.find('label[for="wr-cg-0"]').text()]
  }
  it('shows kg and m', () => expect(labels('kg-m')).toEqual(['BEM (kg)', 'Empty CG (m)']))
  it('shows lb and in', () => expect(labels('lb-in')).toEqual(['BEM (lb)', 'Empty CG (in)']))
  it('states a missing unit', () =>
    expect(labels('')).toEqual(['BEM (unit missing)', 'Empty CG (unit missing)']))
})
