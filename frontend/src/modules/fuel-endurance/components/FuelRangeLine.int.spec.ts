import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import { useLocale } from '@/shared/i18n/locale'
import { SEQUENCE, taxiLoads, taxiProfile, type TaxiCase } from '../services/taxi-reference.fixture'
import { useFuelPlanning } from '../services/use-fuel-planning'
import FuelEnduranceCard from './FuelEnduranceCard.vue'

beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); useLocale().setLocale('en') })

// Synthetic arithmetic, not aircraft data: 680 kg without fuel, 10 kg unusable in the single tank.
async function setup(kind: TaxiCase, limits: { mtom?: number; ramp?: number } = {}, runwayFails = false) {
  const store = useMassBalanceStore()
  store.loadProfile(taxiProfile(kind, limits))
  taxiLoads(kind).forEach((weight, index) => store.updateStationWeight(index, weight))
  const planning = useFuelPlanning()
  const wrapper = mount(FuelEnduranceCard, { props: { planning, runwayFails } })
  const set = async (id: string, text: string) => { await wrapper.get(id).setValue(text); await nextTick() }
  await set('#fe-method', 'direct')
  const line = () => wrapper.find('[data-testid="fuel-range"]')
  const plan = async () => { await set('#fe-direct-trip', '30.2'); await set('#fe-reserve', '15') }
  return { store, planning, wrapper, set, line, plan }
}

describe('possible fuel in the fuel step (REQ-FE-068 to REQ-FE-071)', () => {
  it('appears with the need, and the shown maximum is within every limit while one step more is not', async () => {
    const { store, line, plan } = await setup('fixed', { mtom: 750.5 })
    expect(line().exists()).toBe(false)
    await plan()
    // Need 45.2 kg usable + 10 kg unusable rounds up; 70.5 kg headroom + 10 kg rounds down.
    expect(line().text()).toContain('Fuel for this load: needed 56 kg · possible up to 80 kg (MTOM)')
    expect(line().text()).toContain('Tank loads, including 10 kg unusable fuel.')
    store.updateStationWeight(1, 80)
    await nextTick()
    expect(store.lastResult!.violations).toEqual([])
    store.updateStationWeight(1, 81)
    await nextTick()
    expect(store.lastResult!.violations.map((v) => v.type)).toContain('MTOM_EXCEEDED')
  })

  it('names the ramp mass with taxi fuel', async () => {
    const { store, set, line, plan } = await setup('fixed', { mtom: 750, ramp: 752 })
    await plan()
    await set('#fe-taxi', '5')
    expect(line().text()).toContain('possible up to 82 kg (ramp mass)')
    store.updateStationWeight(1, 82)
    await nextTick()
    expect(store.lastResult!.violations).toEqual([])
    store.updateStationWeight(1, 83)
    await nextTick()
    expect(store.lastResult!.violations.map((v) => v.type)).toEqual(['RAMP_MASS_EXCEEDED'])
  })

  it('states that nothing fits, with the limit', async () => {
    const { line, plan } = await setup('fixed', { mtom: 675 })
    await plan()
    expect(line().text()).toContain('needed 56 kg · no fuel amount fits (MTOM)')
  })

  it('splits several tanks and names a missing burn sequence', async () => {
    const { set, line, plan } = await setup('pair', { mtom: 750 })
    await plan()
    expect(line().text()).toContain('the possible amount needs a burn sequence covering every tank.')
    await set('#fe-sequence', SEQUENCE)
    expect(line().text()).toContain('possible up to 70 kg (MTOM)')
    expect(line().text()).toContain('Split like the entered fuel: Left 35 kg + Right 35 kg.')
  })

  it('waits for a complete loading', async () => {
    const { store, line, plan } = await setup('fixed', { mtom: 750 })
    await plan()
    store.updateStationWeight(0, 0)
    await nextTick()
    expect(line().text()).toContain('needs a complete, valid loading')
  })

  it('mentions runways only when a runway pair fails, and speaks German', async () => {
    const quiet = await setup('fixed', { mtom: 750 })
    await quiet.plan()
    expect(quiet.line().text()).not.toContain('Runway')
    setActivePinia(createPinia())
    const failing = await setup('fixed', { mtom: 750 }, true)
    await failing.plan()
    expect(failing.line().text()).toContain('Runway length is not part of the maximum.')
    useLocale().setLocale('de')
    await nextTick()
    expect(failing.line().text()).toContain('Kraftstoff für diese Beladung: benötigt 56 kg · möglich bis 80 kg (MTOM)')
  })
})
