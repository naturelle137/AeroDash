import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import FlightSection from './FlightSection.vue'
import { RECENT_AIRPORTS_KEY } from '@/modules/airport/services/recent-airports.repository'

const mountSection = () => mount(FlightSection, { global: { stubs: { ManualRunwayPanel: true } } })
const open = () => (mountSection().get('details.runway-fold').element as HTMLDetailsElement).open

describe('Manual runway fold in Flight', () => {
  beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })
  it('opens while no runway is saved so the first one can be entered', () => {
    expect(open()).toBe(true)
  })
  it('stays open so the storage warning is visible when the recent history is damaged', () => {
    localStorage.setItem(RECENT_AIRPORTS_KEY, '{broken')
    expect(open()).toBe(true)
  })
})
