import { describe, expect, it } from 'vitest'
import { syntheticFuelContext, stations } from './synthetic-fuel.fixture'
import { returnTankLoads } from './return-tank-loads'

// Synthetic fixture: one tank, 10 unusable, AvGas 100LL (0.72 kg/L).
function single(unit: 'L' | 'kg' | 'USG') {
  const aircraft = syntheticFuelContext()
  aircraft.loadPoints[0]!.unit = unit
  return { aircraft, category: aircraft.certificationCategories[0]!.category }
}
const load = (weight: number) => [{ ...stations[0]!, weight }]

describe('tank loads on arrival', () => {
  it('leaves unusable fuel plus the remaining usable fuel in the tank unit, rounded down', () => {
    const { aircraft, category } = single('L')
    // 80 L usable = 57.6 kg; 20 kg burned leaves 52.22… L.
    expect(returnTankLoads(aircraft, category, load(90), 20, '')).toEqual({ ok: true, loads: [{ index: 0, quantity: 62.2 }] })
  })

  it('keeps a mass tank in mass and an exact remainder exact', () => {
    const { aircraft, category } = single('kg')
    expect(returnTankLoads(aircraft, category, load(50), 15.5, '')).toEqual({ ok: true, loads: [{ index: 0, quantity: 34.5 }] })
  })

  it('never holds more usable fuel than the estimate', () => {
    for (const unit of ['L', 'USG'] as const) {
      const { aircraft, category } = single(unit)
      const result = returnTankLoads(aircraft, category, load(40), 7.3, '')
      const perUnit = unit === 'L' ? 0.72 : 0.72 * 3.785411784
      expect(result.ok && (result.loads[0]!.quantity - 10) * perUnit).toBeLessThanOrEqual(30 * perUnit - 7.3 + 1e-9)
    }
  })

  it('has no load for a trip above the usable fuel, a negative trip or an unusable tank', () => {
    const { aircraft, category } = single('kg')
    for (const trip of [40.1, -1, Number.NaN]) expect(returnTankLoads(aircraft, category, load(50), trip, '')).toEqual({ ok: false, reason: 'unavailable' })
    expect(returnTankLoads(aircraft, category, load(5), 1, '')).toEqual({ ok: false, reason: 'unavailable' })
    expect(returnTankLoads(null, category, load(50), 1, '')).toEqual({ ok: false, reason: 'unavailable' })
  })

  it('empties several tanks in the order of the named burn sequence', () => {
    const { aircraft, category } = single('kg')
    const first = aircraft.loadPoints[0]!
    first.fuelTank!.burnSequences = [{ sequenceName: 'Synthetic', ordinalPosition: 2 }]
    aircraft.loadPoints.push({ ...structuredClone(first), name: 'Second', fuelTank: { ...structuredClone(first.fuelTank!), burnSequences: [{ sequenceName: 'Synthetic', ordinalPosition: 1 }] } })
    const both = [...load(50), { ...stations[0]!, index: aircraft.loadPoints.length - 1, weight: 30 }]
    // 20 usable in the second tank burns first, the other 5 from the first.
    expect(returnTankLoads(aircraft, category, both, 25, 'Synthetic')).toEqual({ ok: true, loads: [{ index: aircraft.loadPoints.length - 1, quantity: 10 }, { index: 0, quantity: 45 }] })
    expect(returnTankLoads(aircraft, category, both, 25, '')).toEqual({ ok: false, reason: 'sequence' })
  })
})
