import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach } from 'vitest'
import { useUnitPreferencesStore } from '@/modules/performance/stores/unit-preferences.store'
import WindLimitsSummary from '../WindLimitsSummary.vue'
import type { AircraftProfileWindLimit } from '@/core/adapters/aircraft.schema'

beforeEach(() => { setActivePinia(createPinia()); localStorage.clear() })

describe('WindLimitsSummary unit', () => {
  it('shows the stored unit and kt for legacy limits', () => {
    const w = mount(WindLimitsSummary, { props: { windLimits: [{ component: 'MaxCrosswind', value: 25, unit: 'km/h', classification: 'Limit' }, { component: 'MaxGust', value: 30, classification: 'Limit' }] } })
    expect(w.text()).toContain('25 km/h')
    expect(w.text()).toContain('30 kt')
  })
})

describe('WindLimitsSummary — empty', () => {
  it('shows the empty hint when windLimits is undefined', () => {
    const wrapper = mount(WindLimitsSummary, { props: {} })
    expect(wrapper.find('.wind-limits-summary__empty').exists()).toBe(true)
    expect(wrapper.find('.wind-limits-summary__list').exists()).toBe(false)
  })

  it('shows the empty hint when windLimits is an empty array', () => {
    const wrapper = mount(WindLimitsSummary, { props: { windLimits: [] } })
    const empty = wrapper.find('.wind-limits-summary__empty').text()
    expect(empty).toContain('No wind limits stored')
    expect(empty.split(/\s+/).length).toBeLessThanOrEqual(10)
  })

  it('always renders the manual-check note', () => {
    const wrapper = mount(WindLimitsSummary, { props: { windLimits: [] } })
    const note = wrapper.find('.wind-limits-summary__note').text()
    expect(note).toContain('by hand')
    expect(note).toContain('gusts not assessed')
    expect(note.split(/\s+/).length).toBeLessThanOrEqual(9)
  })
})

describe('WindLimitsSummary — populated', () => {
  const limits: AircraftProfileWindLimit[] = [
    { component: 'MaxGust', value: 35, classification: 'Limit' },
    { component: 'MaxCrosswind', value: 15, classification: 'Demonstrated' },
  ]

  it('renders one item per wind limit', () => {
    const wrapper = mount(WindLimitsSummary, { props: { windLimits: limits } })
    expect(wrapper.findAll('.wind-limits-summary__item')).toHaveLength(2)
  })

  it('orders crosswind ahead of gust regardless of input order', () => {
    const wrapper = mount(WindLimitsSummary, { props: { windLimits: limits } })
    const components = wrapper
      .findAll('.wind-limits-summary__component')
      .map((c) => c.text())
    expect(components[0]).toBe('Crosswind')
    expect(components[1]).toBe('Gust')
  })

  it('renders human labels for component, value and classification', () => {
    const wrapper = mount(WindLimitsSummary, {
      props: { windLimits: [{ component: 'MaxCrosswind', value: 15, classification: 'Demonstrated' }] },
    })
    expect(wrapper.find('.wind-limits-summary__component').text()).toBe('Crosswind')
    expect(wrapper.find('.wind-limits-summary__value').text()).toBe('15 kt')
    expect(wrapper.find('.wind-limits-summary__classification').text()).toContain('Demonstrated')
  })

  it('labels a hard limit distinctly and tags the row for colour-independent signalling', () => {
    const wrapper = mount(WindLimitsSummary, {
      props: { windLimits: [{ component: 'MaxCrosswind', value: 20, classification: 'Limit' }] },
    })
    expect(wrapper.find('.wind-limits-summary__classification').text()).toContain('Limit')
    expect(wrapper.find('.wind-limits-summary__item--limit').exists()).toBe(true)
  })
})

describe('WindLimitsSummary — preferred wind unit', () => {
  const limits: AircraftProfileWindLimit[] = [{ component: 'MaxCrosswind', value: 15, classification: 'Limit' }]
  it('shows only the stored kt value with the default preference', () => {
    const wrapper = mount(WindLimitsSummary, { props: { windLimits: limits } })
    expect(wrapper.find('.wind-limits-summary__value').text()).toBe('15 kt')
  })
  it.each([['km/h', '27.7'], ['mph', '17.2'], ['m/s', '7.7']] as const)('adds the value in %s rounded down, next to the stored kt', (unit, text) => {
    useUnitPreferencesStore().set('windSpeed', unit)
    const wrapper = mount(WindLimitsSummary, { props: { windLimits: limits } })
    expect(wrapper.find('.wind-limits-summary__value').text()).toBe(`15 kt (${text} ${unit})`)
    expect(limits[0]?.value).toBe(15)
  })
  it('converts a limit stored in another unit and omits the bracket when units match', () => {
    useUnitPreferencesStore().set('windSpeed', 'kt')
    const stored: AircraftProfileWindLimit[] = [{ component: 'MaxCrosswind', value: 25, unit: 'km/h', classification: 'Limit' }]
    expect(mount(WindLimitsSummary, { props: { windLimits: stored } }).find('.wind-limits-summary__value').text()).toBe('25 km/h (13.4 kt)')
    useUnitPreferencesStore().set('windSpeed', 'km/h')
    expect(mount(WindLimitsSummary, { props: { windLimits: stored } }).find('.wind-limits-summary__value').text()).toBe('25 km/h')
  })
})

describe('WindLimitsSummary — help', () => {
  afterEach(() => { vi.restoreAllMocks() })

  it.each([
    ['en-GB', 'Demonstrated and limit wind info', ['demonstrated', 'limit', 'manual comparison']],
    ['de-DE', 'Demonstrierter Wind und Windgrenze info', ['demonstrierter', 'Grenze', 'manuellen Vergleich']],
  ] as const)('explains demonstrated vs limit and manual comparison in %s', async (language, name, phrases) => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue(language)
    const wrapper = mount(WindLimitsSummary, { props: { windLimits: [] } })
    const button = wrapper.get('button')
    expect(button.attributes('aria-label')).toBe(name)
    await button.trigger('click')
    expect(button.attributes('aria-expanded')).toBe('true')
    const note = wrapper.get('[role=note]').text()
    for (const phrase of phrases) expect(note).toContain(phrase)
    expect(wrapper.get('h3').text()).not.toContain(phrases[2])
  })
})
