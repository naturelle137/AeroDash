import { createPinia, setActivePinia } from 'pinia'
import { effectScope } from 'vue'
import { beforeEach, expect, it } from 'vitest'
import { testPohAircraft } from '../../../../tests/fixtures/poh-aircraft'
import { useDestinationWeatherStore, useWeatherInputsStore } from '@/modules/weather/stores/weather-inputs.store'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import { useFlightPlanStore } from '@/modules/flight-plan/stores/flight-plan.store'
import { usePerformanceStep } from './performance-step'

beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })

// Synthetic aerodromes; not published declarations.
function saveRunway(icao: string, designator: string, heading: string, lda: string, elevation: string, extra: Record<string, string> = { headingReference: 'true' }): void {
  const runway = useManualRunwayStore()
  runway.load()
  Object.assign(runway.draft, { icao, designator, heading, tora: lda, toraUnit: 'm', lda, ldaUnit: 'm', fieldElevationUnit: 'ft', fieldElevation: elevation, surfaceType: 'paved', surfaceCondition: 'dry', ...extra })
  expect(runway.save(new Date('2026-11-12T08:00:00.000Z'))).toBe(true)
}

// The accepted manual excerpt (type P208, 650 kg) makes the correction rules reachable; the table values are synthetic.
function s9Profile() {
  const profile = testPohAircraft()
  return { ...profile, registration: 'D-EBPN', icaoTypeDesignator: 'P208', certificationCategories: [{ ...profile.certificationCategories[0]!, mtom: 650 }] }
}

function setup(landingMassKg = 900) {
  saveRunway('LONG', '27', '270', '3000', '100')
  saveRunway('SHRT', '09', '90', '150', '1500')
  const plan = useFlightPlanStore()
  const record = (aerodrome: string) => plan.library.find(item => item.runway.aerodrome === aerodrome)!
  plan.selectDeparture(record('LONG'))
  Object.assign(useWeatherInputsStore().qnh, { qnh: '1013', qnhUnit: 'hPa' })
  useWeatherInputsStore().temperature = '15'
  Object.assign(useWeatherInputsStore().wind, { windDirection: '270', windSpeed: '5' })
  const destination = useDestinationWeatherStore()
  Object.assign(destination.qnh, { qnh: '1003', qnhUnit: 'hPa' })
  destination.temperature = '18'
  Object.assign(destination.wind, { windDirection: '90', windSpeed: '10' })
  destination.windReference = 'true'
  const step = usePerformanceStep(() => ({
    ready: true, notReadyReason: '', profile: s9Profile(), category: 'Normal', revision: '',
    takeoff: { status: 'ready', massKg: 900, origin: 'M&B' }, landing: { status: 'ready', massKg: landingMassKg, origin: 'arrival' },
  }), undefined, undefined, { destinationLeg: true })
  step.manualConfiguration.value = 's9'
  for (const operation of ['takeoff', 'landing'] as const) Object.assign(step.corrections[operation], { headwind: '0', slope: '0' })
  return { plan, step, record, destination }
}

it('keeps a local flight on the departure and names no aerodrome in the titles', () => {
  const scope = effectScope()
  scope.run(() => {
    const { step, plan } = setup()
    plan.local = true
    expect(plan.destination?.runway.aerodrome).toBe('LONG')
    expect(step.destinationLeg.value).toBeNull()
    expect(step.presentation.value.groups.map(group => group.title)).toEqual(['Takeoff', 'Landing'])
    expect(step.presentation.value.conditions?.landing).toBeUndefined()
  })
  scope.stop()
})

it('lands with the destination runway, conditions and arrival mass while takeoff stays on the departure', () => {
  const scope = effectScope()
  scope.run(() => {
    const { step, plan, record } = setup(900)
    plan.local = false
    plan.selectDestination(record('SHRT'))
    const presentation = step.presentation.value
    expect(presentation.groups.map(group => group.title)).toEqual(['Takeoff LONG 27', 'Landing SHRT 09'])
    expect(presentation.corrected.map(item => item.title)).toEqual(['Takeoff LONG 27', 'Landing SHRT 09'])
    // Destination pressure altitude: QNH 1003 at 1500 ft; departure: QNH 1013 at 100 ft.
    const landing = presentation.conditions!.landing!
    expect(landing.place).toBe('SHRT 09')
    expect(landing.pressureAltitude).toContain('derived from SHRT 09 QNH 1003 hPa and elevation 1500 ft')
    expect(landing.temperature).toContain('18')
    expect(presentation.groups[1]!.mass).toContain('900')
    expect(presentation.groups[0]!.mass).toContain('900')
    // The destination wind (090, 10 kt, true like the runway bearing) is used as entered, never the departure wind.
    step.corrections.landing.headwind = ''
    expect(step.windDescription('landing')).toMatch(/^headwind 10 kt; crosswind 0 kt .*\(destination SHRT 09\)$/)
    expect(step.windDescription('takeoff')).toContain('0 kt (pilot-entered override)')
    expect(step.windDescription('takeoff')).not.toContain('destination')
    step.corrections.landing.headwind = '0'
    // 150 m LDA at 1500 ft elevation: the landing does not fit; the long departure runway still takes the takeoff.
    expect(presentation.corrected.find(item => item.operation === 'landing')).toMatchObject({ status: 'applied', comparison: { status: 'insufficient', availableLabel: 'LDA', available: '150.0 m' } })
    expect(presentation.corrected.find(item => item.operation === 'takeoff')).toMatchObject({ status: 'applied', comparison: { status: 'sufficient', availableLabel: 'TORA' } })
  })
  scope.stop()
})

it('fits the same landing on the long runway and never falls back to the departure for missing destination conditions', () => {
  const scope = effectScope()
  scope.run(() => {
    const { step, plan, record, destination } = setup(900)
    plan.local = false
    plan.selectDestination(record('LONG'))
    const fits = step.presentation.value.corrected.find(item => item.operation === 'landing')!
    expect(fits.status === 'applied' && fits.comparison.status).toBe('sufficient')

    destination.qnh.qnh = ''
    const blocked = step.presentation.value.groups.find(group => group.id === 'landing')!
    expect(blocked.status).toBe('blocked')
    expect(blocked.reason).toContain('LONG 27: enter QNH for the destination')
    // Takeoff keeps its departure result.
    expect(step.presentation.value.groups.find(group => group.id === 'takeoff')!.status).toBe('success')
  })
  scope.stop()
})

it('does not land on the departure runway while the flight has no destination', () => {
  const scope = effectScope()
  scope.run(() => {
    const { step, plan } = setup()
    plan.local = false
    const landing = step.presentation.value.groups.find(group => group.id === 'landing')!
    expect(landing.status).toBe('blocked')
    expect(landing.reason).toContain('choose the destination aerodrome')
    expect(step.presentation.value.groups.find(group => group.id === 'takeoff')!.status).toBe('success')
  })
  scope.stop()
})

it('counts a tailwind at the destination as a tailwind and names a missing variation instead of a worst case', () => {
  const scope = effectScope()
  scope.run(() => {
    const { plan, step, record, destination } = setup()
    plan.local = false
    plan.selectDestination(record('SHRT'))
    step.corrections.landing.headwind = ''
    destination.wind.windDirection = '270'
    expect(step.windDescription('landing')).toMatch(/^tailwind 10 kt; crosswind 0 kt .*\(destination SHRT 09\)$/)
    destination.windReference = 'not-stated'
    expect(step.windDescription('landing')).toBe('missing: magnetic variation of SHRT (destination SHRT 09)')
    expect(step.missingVariationOf('landing')).toBe('SHRT')
    expect(step.windDescription('landing')).not.toContain('180')
  })
  scope.stop()
})
