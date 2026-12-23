import { createPinia, setActivePinia } from 'pinia'
import { effectScope } from 'vue'
import { beforeEach, expect, it } from 'vitest'
import { testPohAircraft } from '../../../../tests/fixtures/poh-aircraft'
import { useAlternateWeatherStore, useWeatherInputsStore } from '@/modules/weather/stores/weather-inputs.store'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import { useFlightPlanStore } from '@/modules/flight-plan/stores/flight-plan.store'
import type { MassSource } from '../services/poh-inspection'
import { usePerformanceStep } from './performance-step'

beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })

// Synthetic aerodromes; not published declarations.
function saveRunway(icao: string, designator: string, heading: string, lda: string, elevation: string, slope = '0.5', slopeDirection = 'up'): void {
  const runway = useManualRunwayStore()
  runway.load()
  Object.assign(runway.draft, { icao, designator, heading, tora: lda, toraUnit: 'm', lda, ldaUnit: 'm', fieldElevationUnit: 'ft', fieldElevation: elevation, surfaceType: 'paved', surfaceCondition: 'dry', slope, slopeDirection, headingReference: 'true' })
  expect(runway.save(new Date('2026-11-12T08:00:00.000Z'))).toBe(true)
}

function s9Profile() {
  const profile = testPohAircraft()
  return { ...profile, registration: 'D-EBPN', icaoTypeDesignator: 'P208', certificationCategories: [{ ...profile.certificationCategories[0]!, mtom: 650 }] }
}

function setup(alternateLanding: MassSource | undefined = { status: 'ready', massKg: 850, origin: 'alternate' }, alternateLda = '3000') {
  saveRunway('LONG', '27', '270', '3000', '100')
  saveRunway('ALTN', '09', '90', alternateLda, '1500')
  const plan = useFlightPlanStore()
  const record = (aerodrome: string) => plan.library.find(item => item.runway.aerodrome === aerodrome)!
  plan.selectDeparture(record('LONG'))
  plan.selectAlternate(record('ALTN'))
  const alternate = useAlternateWeatherStore()
  Object.assign(alternate.qnh, { qnh: '1003', qnhUnit: 'hPa' })
  alternate.temperature = '18'
  Object.assign(alternate.wind, { windDirection: '90', windSpeed: '10' })
  alternate.windReference = 'true'
  Object.assign(useWeatherInputsStore().qnh, { qnh: '1013', qnhUnit: 'hPa' })
  const step = usePerformanceStep(() => ({
    ready: true, notReadyReason: '', profile: s9Profile(), category: 'Normal', revision: '',
    takeoff: { status: 'ready', massKg: 900, origin: 'M&B' }, landing: { status: 'ready', massKg: 880, origin: 'arrival' },
    ...(alternateLanding ? { alternateLanding } : {}),
  }), undefined, undefined, { destinationLeg: true })
  step.manualConfiguration.value = 's9'
  return { plan, step, alternate }
}

it('lands at the alternate with its own conditions, slope and arrival mass', () => {
  const scope = effectScope()
  scope.run(() => {
    const { step } = setup()
    const landing = step.alternateLanding.value!
    expect(landing).toMatchObject({ place: 'ALTN 09', missing: null, ldaM: 3000 })
    expect(landing.corrected).toMatchObject({ status: 'applied', title: 'Landing ALTN 09', comparison: { status: 'sufficient', availableLabel: 'LDA' } })
    const inputs = step.presentation.value.inputs
    expect(inputs.find(row => row.label === 'Alternate pressure altitude')!.value).toContain('derived from ALTN 09 QNH 1003 hPa and elevation 1500 ft')
    expect(inputs.find(row => row.label === 'Alternate runway slope')!.value).toBe('0.5 % up')
    expect(inputs.find(row => row.label === 'Alternate landing mass')!.value).toContain('850')
    // The destination landing group is not touched by the alternate.
    expect(step.presentation.value.groups.map(group => group.title)).toEqual(['Takeoff', 'Landing'])
  })
  scope.stop()
})

it('shows a short alternate LDA as insufficient', () => {
  const scope = effectScope()
  scope.run(() => {
    const { step } = setup(undefined, '150')
    expect(step.alternateLanding.value!.corrected).toMatchObject({ status: 'applied', comparison: { status: 'insufficient' } })
  })
  scope.stop()
})

it('names the alternate input that is missing and never borrows the departure conditions', () => {
  const scope = effectScope()
  scope.run(() => {
    const { step, alternate } = setup()
    alternate.qnh.qnh = ''
    expect(step.alternateLanding.value!.missing).toEqual({ label: 'alternate QNH', anchor: 'weather-alternate-qnh' })
    alternate.qnh.qnh = '1003'
    alternate.temperature = ''
    expect(step.alternateLanding.value!.missing).toEqual({ label: 'alternate temperature', anchor: 'weather-alternate-temperature' })
    alternate.temperature = '18'
    alternate.wind.windSpeed = ''
    expect(step.alternateLanding.value!.missing?.anchor).toBe('weather-alternate-wind-direction')
  })
  scope.stop()
})

it('reports a missing slope declaration at the alternate selection', () => {
  const scope = effectScope()
  scope.run(() => {
    const runway = useManualRunwayStore()
    runway.load()
    saveRunway('LONG', '27', '270', '3000', '100')
    saveRunway('ALTN', '09', '90', '3000', '1500', '', '')
    const plan = useFlightPlanStore()
    plan.selectDeparture(plan.library.find(item => item.runway.aerodrome === 'LONG')!)
    plan.selectAlternate(plan.library.find(item => item.runway.aerodrome === 'ALTN')!)
    Object.assign(useAlternateWeatherStore().qnh, { qnh: '1003', qnhUnit: 'hPa' })
    useAlternateWeatherStore().temperature = '18'
    Object.assign(useAlternateWeatherStore().wind, { windDirection: '90', windSpeed: '10' })
    useAlternateWeatherStore().windReference = 'true'
    const step = usePerformanceStep(() => ({
      ready: true, notReadyReason: '', profile: s9Profile(), category: 'Normal', revision: '',
      takeoff: { status: 'ready', massKg: 900, origin: 'M&B' }, landing: { status: 'ready', massKg: 880, origin: 'arrival' },
      alternateLanding: { status: 'ready', massKg: 850, origin: 'alternate' },
    }), undefined, undefined, { destinationLeg: true })
    expect(step.alternateLanding.value!.missing).toEqual({ label: 'declared slope of the alternate runway', anchor: 'flight-alternate' })
  })
  scope.stop()
})

it('has no alternate landing without a planned alternate', () => {
  const scope = effectScope()
  scope.run(() => {
    const { step, plan } = setup()
    plan.selectAlternate(null)
    expect(step.alternateLanding.value).toBeNull()
    expect(step.presentation.value.inputs.some(row => row.label.startsWith('Alternate'))).toBe(false)
  })
  scope.stop()
})

it('waits for the arrival mass', () => {
  const scope = effectScope()
  scope.run(() => {
    const { step } = setup({ status: 'unavailable', reason: 'no fuel' })
    expect(step.alternateLanding.value).toMatchObject({ massMissing: true, missing: null, corrected: null })
  })
  scope.stop()
})
