import { describe, it, expect } from 'vitest'
import { computeMassBalanceCore } from './mass-balance.logic'
import type { MathCoreInput } from '../domain/mass-balance.math-types'

// Synthetic data only: no aircraft values.
const input: MathCoreInput = {
  basicEmptyMass: 400,
  emptyCenterOfGravity: 2,
  maxTakeoffMass: 900,
  maxZeroFuelMass: null,
  envelope: [
    { armOrMoment: 1, mass: 300 },
    { armOrMoment: 3, mass: 300 },
    { armOrMoment: 3, mass: 1000 },
    { armOrMoment: 1, mass: 1000 },
  ],
  graphType: 'arm',
  stations: [
    { index: 0, mass: 80, arm: 1.5, armLookup: [] },
    { index: 1, mass: 0, arm: 2.5, armLookup: [] },
    { index: 2, mass: 20, arm: 3, armLookup: [] },
  ],
  fuelStations: [
    {
      index: 3,
      mass: 50,
      arm: null,
      armLookup: [
        { massOrVolume: 0, moment: 0 },
        { massOrVolume: 10, moment: 22 },
        { massOrVolume: 100, moment: 240 },
      ],
      unusableFuel: 5,
      burnSequences: [],
    },
    { index: 4, mass: 0, arm: 2, armLookup: [], unusableFuel: 0, burnSequences: [] },
  ],
}

describe('loadStations', () => {
  it('lists loaded stations and tanks only, in input order', () => {
    const r = computeMassBalanceCore(input)
    expect(r.loadStations?.map((l) => [l.index, l.kind])).toEqual([
      [0, 'station'],
      [2, 'station'],
      [3, 'fuel'],
    ])
  })

  it('station moments plus empty moment equal the takeoff moment', () => {
    const r = computeMassBalanceCore(input)
    const sum = r.loadStations!.reduce((a, l) => a + l.moment, 400 * 2)
    expect(sum).toBeCloseTo(r.takeoffCenterOfGravityPoint.moment, 9)
    const mass = r.loadStations!.reduce((a, l) => a + l.mass, 400)
    expect(mass).toBeCloseTo(r.takeoffCenterOfGravityPoint.mass, 9)
  })

  it('reports usable fuel mass and effective arm for a lookup tank', () => {
    const fuel = computeMassBalanceCore(input).loadStations!.find((l) => l.kind === 'fuel')!
    expect(fuel.mass).toBeCloseTo(45, 9)
    expect(fuel.arm * fuel.mass).toBeCloseTo(fuel.moment, 9)
  })
})
