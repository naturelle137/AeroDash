import { createPinia, setActivePinia } from 'pinia'
import { effectScope } from 'vue'
import { beforeEach, expect, it } from 'vitest'
import { testPohAircraft } from '../../../../tests/fixtures/poh-aircraft'
import { useWeatherInputsStore } from '@/modules/weather/stores/weather-inputs.store'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import { useFlightPlanStore } from '@/modules/flight-plan/stores/flight-plan.store'
import { usePerformanceStep } from './performance-step'

beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })

// Synthetic aerodrome and table values; not published declarations.
function saveRunway(designator: string, heading: string, tora: string, extra: Record<string, string> = { slope: '0' }): void {
  const runway = useManualRunwayStore()
  runway.load()
  Object.assign(runway.draft, { icao: 'TWOW', designator, heading, headingReference: 'true', tora, toraUnit: 'm', lda: tora, ldaUnit: 'm', fieldElevationUnit: 'ft', fieldElevation: '100', surfaceType: 'paved', surfaceCondition: 'dry', slope: '', slopeDirection: '', ...extra })
  expect(runway.save(new Date('2026-11-12T08:00:00.000Z'))).toBe(true)
}

// The accepted manual excerpt (type P208, 650 kg) makes the correction rules reachable.
function s9Profile() {
  const profile = testPohAircraft()
  return { ...profile, registration: 'D-EBPN', icaoTypeDesignator: 'P208', certificationCategories: [{ ...profile.certificationCategories[0]!, mtom: 650 }] }
}

function setup(others: () => void) {
  others()
  saveRunway('27', '270', '3000')
  const weather = useWeatherInputsStore()
  Object.assign(weather.qnh, { qnh: '1013', qnhUnit: 'hPa' })
  weather.temperature = '15'
  Object.assign(weather.wind, { windDirection: '270', windSpeed: '8' })
  weather.windReference = 'true'
  const step = usePerformanceStep(() => ({
    ready: true, notReadyReason: '', profile: s9Profile(), category: 'Normal', revision: '',
    takeoff: { status: 'ready', massKg: 640, origin: 'M&B' }, landing: { status: 'ready', massKg: 600, origin: 'arrival' },
  }), undefined, undefined, { destinationLeg: true })
  step.manualConfiguration.value = 's9'
  return { step, plan: useFlightPlanStore() }
}

const run = (body: () => void) => { const scope = effectScope(); scope.run(body); scope.stop() }
const finalRoll = (item: ReturnType<typeof usePerformanceStep>['presentation']['value']['corrected'][number] | null) => item?.status === 'applied' ? item.finalM : null

it('answers the other direction with its own wind component and slope and leaves the planned one unchanged (REQ-PF-111)', () => {
  let alone: ReturnType<typeof finalRoll> = null
  run(() => { alone = finalRoll(setup(() => {}).step.presentation.value.corrected[0]!) })
  localStorage.clear(); setActivePinia(createPinia())
  run(() => {
    const { step } = setup(() => saveRunway('09', '90', '900', { slope: '2', slopeDirection: 'down' }))
    expect(alone).not.toBeNull()
    expect(finalRoll(step.presentation.value.corrected[0]!)).toEqual(alone)
    const [other] = step.otherDepartureTakeoffs.value
    expect(other).toMatchObject({ place: 'TWOW 09', headwindKt: -8, missing: null, available: { tora: 900 } })
    expect(other!.corrected).toMatchObject({ status: 'applied' })
    expect(other!.conditions).toContain('8 kt')
    expect(other!.climbConditions).toMatchObject({ massKg: 640, headwindKt: -8 })
  })
})

it('gives a direction with the same runway values as the planned one the same distances', () => {
  run(() => {
    const { step } = setup(() => saveRunway('28', '270', '3000'))
    expect(finalRoll(step.otherDepartureTakeoffs.value[0]!.corrected)).toEqual(finalRoll(step.presentation.value.corrected[0]!))
  })
})

it('names a missing input for its direction only', () => {
  run(() => {
    const { step } = setup(() => { saveRunway('09', '90', '900'); saveRunway('18', '180', '900', {}) })
    const [east, south] = step.otherDepartureTakeoffs.value
    expect(east!.missing).toBeNull()
    expect(south!.missing).toMatchObject({ label: 'runway slope', anchor: 'manual-runway-slope', runway: { runway: { designator: '18' } } })
    expect(south!.corrected).toBeNull()
    expect(step.presentation.value.corrected[0]).toMatchObject({ status: 'applied' })
  })
})

it('keeps typed entries with the planned direction and drops them when another is planned', () => {
  run(() => {
    const { step } = setup(() => saveRunway('09', '90', '900'))
    const before = step.otherDepartureTakeoffs.value[0]!.corrected
    expect(step.takeoffTyped.value).toBe(false)
    Object.assign(step.corrections.takeoff, { headwind: '0', slope: '1' })
    expect(step.takeoffTyped.value).toBe(true)
    expect(step.otherDepartureTakeoffs.value[0]!.corrected).toEqual(before)
    step.clearDirectionEntries()
    expect(step.corrections.takeoff).toMatchObject({ headwind: '', slope: '' })
    expect(step.takeoffTyped.value).toBe(false)
  })
})

it('has no other direction while only one is saved', () => {
  run(() => { expect(setup(() => {}).step.otherDepartureTakeoffs.value).toEqual([]) })
})
