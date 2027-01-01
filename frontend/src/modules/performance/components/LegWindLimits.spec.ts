import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import LegWindLimits from './LegWindLimits.vue'
import type { LegWind } from '@/core/logic/wind-limits'
import { useLocale } from '@/shared/i18n/locale'
import { useNotificationsStore } from '@/stores/notifications.store'

const windLimits = [{ component: 'MaxCrosswind' as const, value: 5, classification: 'Demonstrated' as const }]
const leg = (speed: string): LegWind => ({ role: 'destination', place: 'EDXB 09', gustSource: 'pilot',
  input: { runwayHeading: '90', windDirection: '360', windSpeed: speed, unit: 'kt', runwayReference: 'true', windReference: 'true' } })

beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })
afterEach(() => { useLocale().setLocale('en') })

describe('LegWindLimits', () => {
  it('shows and publishes a destination exceedance, and returns a dismissed one when the wind changes', async () => {
    const view = mount(LegWindLimits, { props: { legs: [leg('7')], windLimits } })
    const shared = useNotificationsStore()
    expect(view.text()).toContain('WARN-WX-001: Crosswind exceeds Demonstrated 5 kt (manual wind) at destination EDXB 09.')
    expect(shared.byModule.windLegs).toMatchObject([{ id: 'WARN-WX-001', messageKey: 'perf.core.windLimitDestination' }])
    await view.get('button.dismissible-warning__dismiss').trigger('click')
    expect(view.find('[data-warning]').exists()).toBe(false)
    await view.setProps({ legs: [leg('8')] })
    expect(view.find('[data-warning]').exists()).toBe(true)
    await view.setProps({ legs: [leg('4')] })
    expect(view.find('section').exists()).toBe(false)
    expect(shared.byModule.windLegs).toEqual([])
    await view.setProps({ legs: [leg('7')] })
    view.unmount()
    expect(shared.byModule.windLegs).toEqual([])
  })

  it('words the warning and the missing inputs in German', () => {
    useLocale().setLocale('de')
    const view = mount(LegWindLimits, { props: { windLimits, legs: [leg('7'), { role: 'alternate', place: 'EDXC 18', gustSource: 'pilot', input: null }] } })
    expect(view.text()).toContain('Seitenwind überschreitet')
    expect(view.text()).toContain('am Ziel EDXB 09.')
    expect(view.text()).toContain('Ausweichflugplatz EDXC 18')
    expect(view.text()).toContain('Piste nicht gewählt')
    expect(view.text()).not.toMatch(/exceeds|Alternate|not selected|Dismiss/)
  })
})
