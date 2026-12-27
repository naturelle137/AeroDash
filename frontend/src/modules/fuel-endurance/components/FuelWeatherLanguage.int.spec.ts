import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { effectScope } from 'vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import { useLocale } from '@/shared/i18n/locale'
import { notificationText } from '@/shared/i18n/notification-text'
import WeatherPanel from '@/modules/weather/WeatherPanel.vue'
import { entryCheckText } from '@/modules/weather/weather-text'
import { fuelText, localNumbers } from '../services/fuel-text'
import { planningValidationNotifications } from '../services/planning-validation'
import { useElectricPlanning } from '../services/use-electric-planning'
import ElectricEnergyCard from './ElectricEnergyCard.vue'

beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); useLocale().setLocale('en') })
afterEach(() => useLocale().setLocale('en'))

function electric() {
  const store = useMassBalanceStore()
  store.aircraft = { id: 'one', powertrain: 'electric', batteryPack: { usableEnergyKwh: 30, reserveFloorKwh: 5 } } as typeof store.aircraft
  return effectScope().run(() => useElectricPlanning())!
}

describe('fuel, weather language', () => {
  it('renders the energy card in German with decimal commas and follows a language switch', async () => {
    const planning = electric()
    const wrapper = mount(ElectricEnergyCard, { props: { planning } })
    await wrapper.get('#energy-available').setValue('20')
    await wrapper.get('#energy-power').setValue('16')
    await wrapper.get('#energy-trip').setValue('45')
    expect(wrapper.text()).toContain('Estimated time to depletion75 min')
    useLocale().setLocale('de')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('Geschätzte Zeit bis zur Entladung75 min')
    expect(wrapper.text()).toContain('Geschätzte Flugenergie12 kWh')
    expect(wrapper.text()).toContain('Manuelle Energiebilanz')
    await wrapper.get('#energy-available').setValue('7.5')
    expect(wrapper.text()).toContain('7,5 kWh')
    expect(wrapper.text()).not.toContain('Current available energy')
  })

  it('keeps English source text for notifications and renders them in German by key', () => {
    const [note] = planningValidationNotifications([{ path: 'electricEnergy.power', raw: 'x', isValid: () => true }])
    expect(note!.message).toBe('Invalid input: electricEnergy.power (NOT_A_NUMBER)')
    expect(notificationText(note!)).toBe(note!.message)
    useLocale().setLocale('de')
    expect(notificationText(note!)).toBe('Ungültige Eingabe: electricEnergy.power (NOT_A_NUMBER)')
  })

  it('maps known planning reasons and numbers, leaving unknown text alone', () => {
    useLocale().setLocale('de')
    expect(fuelText('Combustion aircraft required.')).toBe('Ein Flugzeug mit Verbrennungsmotor ist erforderlich.')
    expect(fuelText('Unavailable: Inside envelope')).toBe('Nicht verfügbar: Innerhalb des Bereichs')
    expect(fuelText('Unknown thing')).toBe('Unknown thing')
    expect(localNumbers('0.72 kg/L (55.5 L)')).toBe('0,72 kg/L (55,5 L)')
    useLocale().setLocale('en')
    expect(fuelText('Combustion aircraft required.')).toBe('Combustion aircraft required.')
    expect(localNumbers('0.72 kg/L')).toBe('0.72 kg/L')
  })

  it('translates core weather entry checks by sentence', () => {
    useLocale().setLocale('de')
    expect(entryCheckText('Wind direction must be from 1 to 360 degrees.')).toBe('Windrichtung muss zwischen 1 und 360 Grad liegen.')
    expect(entryCheckText('WARNING WARN-UI-001: Temperature 55 °C is outside the standard -60–50 °C range. Check the value.')).toContain('Temperatur 55 °C')
    useLocale().setLocale('en')
    expect(entryCheckText('Wind direction must be from 1 to 360 degrees.')).toBe('Wind direction must be from 1 to 360 degrees.')
  })

  it('renders the weather panel in German', async () => {
    useLocale().setLocale('de')
    const view = mount(WeatherPanel)
    expect(view.text()).toContain('Wettereingaben für die Flugvorbereitung')
    expect(view.text()).toContain('METAR abrufen')
    expect(view.text()).not.toContain('Check METAR')
    await view.get('#weather-wind-direction').setValue('400')
    expect(view.text()).toContain('Windrichtung muss zwischen 1 und 360 Grad liegen.')
    view.unmount()
  })
})
