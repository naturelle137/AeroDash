import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import { useFlightPlanStore } from '@/modules/flight-plan/stores/flight-plan.store'
import { loadReturnSlot, RETURN_SLOT_KEY } from '@/modules/flight-plan/services/return-slot.repository'
import { syntheticFuelContext } from '@/modules/fuel-endurance/services/synthetic-fuel.fixture'
import type { FuelPlanning } from '@/modules/fuel-endurance/services/use-fuel-planning'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import { emptyCorrectionInputs, defaultSafetyFactors } from '@/modules/performance/services/corrected-distances'
import { emptyObstacleInput } from '@/modules/performance/services/obstacle-constraint'
import type { WindComponentInput } from '@/core/logic/wind-components'
import { useReturnFlight, type ReturnFlightDeps } from './use-return-flight'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})
afterEach(() => vi.restoreAllMocks())

const wind = (): WindComponentInput => ({ runwayHeading: '', windDirection: '', windSpeed: '', unit: 'kt', gustSpeed: '' })
const entries = () => ({
  fuel: { method: 'direct' as const, sequence: '', directTripFuel: '10', consumption: '', trip: '', reserve: '' },
  performance: {
    temperature: '30',
    pressureAltitude: { method: 'direct' as const, direct: '500', qnh: '', qnhUnit: 'hPa' as const, elevation: '', elevationUnit: 'ft' as const },
    corrections: { ...emptyCorrectionInputs(), takeoff: { ...emptyCorrectionInputs().takeoff, headwind: '7' } },
    safetyFactors: defaultSafetyFactors(),
    obstacle: emptyObstacleInput(),
  },
})

// Synthetic runways and aircraft; wiring only.
function setup() {
  const runways = useManualRunwayStore()
  runways.load()
  for (const icao of ['DEST', 'TEST']) {
    Object.assign(runways.draft, { icao, designator: '27', tora: '800', toraUnit: 'm', lda: '700', ldaUnit: 'm', fieldElevationUnit: 'ft', fieldElevation: '100', surfaceType: 'paved', surfaceCondition: 'dry' })
    expect(runways.save()).toBe(true)
  }
  const plan = useFlightPlanStore()
  plan.local = false
  plan.selectDestination(plan.library.find((record) => record.runway.aerodrome === 'DEST')!)
  const mb = useMassBalanceStore()
  mb.loadProfile(syntheticFuelContext())
  mb.updateStationWeight(0, 50)
  const applied = vi.fn<ReturnFlightDeps['applyEntries']>()
  const flight = useReturnFlight({
    fuelPlanning: { arrival: ref({ ok: true, tripFuelKg: 10 }), sequence: ref('') } as unknown as FuelPlanning,
    collectEntries: entries,
    applyEntries: applied,
    windInput: ref(wind()),
    emptyWind: wind,
    resetTransient: () => {},
  })
  return { plan, mb, flight, applied }
}

describe('return flight', () => {
  it('stores the outbound, drops the entries of the aerodrome left behind and estimates the tank', async () => {
    const { plan, mb, flight, applied } = setup()
    await flight.planReturn()
    expect(plan.departure?.runway.aerodrome).toBe('DEST')
    expect(mb.stations[0]).toMatchObject({ weight: 40, estimated: true })
    expect(applied.mock.calls[0]![0].performance).toMatchObject({ temperature: '', pressureAltitude: { method: '', direct: '' }, corrections: emptyCorrectionInputs() })
    expect(applied.mock.calls[0]![0].fuel.directTripFuel).toBe('10')
    expect(loadReturnSlot()).toMatchObject({ holds: 'outbound', departure: { aerodrome: 'TEST' }, session: { stations: [{ weight: 50 }] } })
    expect(flight.offered.value).toBe(false)
  })

  it('changes nothing when the outbound cannot be stored', async () => {
    const { plan, mb, flight } = setup()
    const write = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (key === RETURN_SLOT_KEY) throw new Error('quota')
      write.call(this, key, value)
    })
    await flight.planReturn()
    expect(plan.departure?.runway.aerodrome).toBe('TEST')
    expect(mb.stations[0]).toMatchObject({ weight: 50 })
    expect(flight.status.value).toBe('mbp.return.failed')
  })

  it('switches between the directions and discards the stored one with an undo', async () => {
    const { plan, mb, flight } = setup()
    await flight.planReturn()
    await flight.switchDirection()
    expect(plan.departure?.runway.aerodrome).toBe('TEST')
    expect(mb.stations[0]!.weight).toBe(50)
    expect(loadReturnSlot()?.holds).toBe('return')
    const restore = flight.discard()
    expect(loadReturnSlot()).toBeNull()
    expect(flight.other.value).toBeNull()
    restore()
    expect(loadReturnSlot()?.holds).toBe('return')
  })

  it('ignores an unreadable stored direction', () => {
    localStorage.setItem(RETURN_SLOT_KEY, '{"version":1}')
    expect(setup().flight.other.value).toBeNull()
  })
})
