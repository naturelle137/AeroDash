import type { AircraftContext } from '@/core/domain/aircraft.types'

// Synthetic software fixtures, not operational aircraft data. BEM 600 kg at 2.0 m; occupant at 2.1 m.
// fixed:  one tank at 3.0 m, 10 kg unusable.
// lookup: one tank, total moments (0 kg, 0), (50 kg, 100 kg·m), (100 kg, 250 kg·m), 10 kg unusable.
// pair:   two tanks at 1.0 m and 3.0 m, nothing unusable, sequence "Left then right".
export type TaxiCase = 'fixed' | 'lookup' | 'pair'

export const SEQUENCE = 'Left then right'

export function taxiProfile(kind: TaxiCase, limits: { mtom?: number; ramp?: number } = {}): AircraftContext {
  const tank = (name: string, arm: number | null, unusableFuel: number, position: number | null) => ({
    name, kind: 'fuel' as const, arm,
    armLookup: arm === null ? [{ massOrVolume: 0, moment: 0 }, { massOrVolume: 50, moment: 100 }, { massOrVolume: 100, moment: 250 }] : [],
    operationalLimit: 100, defaultQuantity: 0, unit: 'kg', allowableCategories: null,
    fuelTank: { unusableFuel, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: position === null ? [] : [{ sequenceName: SEQUENCE, ordinalPosition: position }] },
  })
  const mtom = limits.mtom ?? 1000
  return {
    id: `taxi-${kind}-${mtom}-${limits.ramp ?? 'none'}`,
    registration: 'D-ETAX',
    manufacturer: 'Synthetic',
    model: 'Taxi reference',
    sourceUnit: 'kg-m',
    status: 'verified',
    powertrain: 'combustion',
    weighingReports: [{ basicEmptyMass: 600, emptyCg: 2, weighingDate: '2025-01-01', validFrom: '2025-01-01' }],
    loadPoints: [
      { name: 'Pilot', kind: 'occupant', arm: 2.1, armLookup: [], operationalLimit: null, defaultQuantity: 0, unit: 'kg', allowableCategories: null, fuelTank: null },
      ...(kind === 'fixed' ? [tank('Tank', 3, 10, null)] : kind === 'lookup' ? [tank('Tank', null, 10, null)] : [tank('Left', 1, 0, 1), tank('Right', 3, 0, 2)]),
    ],
    certificationCategories: [{
      category: 'Normal', maxTakeoffMass: mtom, maxZeroFuelMass: null, ...(limits.ramp === undefined ? {} : { maxRampMass: limits.ramp }), graphType: 'arm',
      envelope: [{ mass: 500, armOrMoment: 1 }, { mass: mtom, armOrMoment: 1 }, { mass: mtom, armOrMoment: 3 }, { mass: 500, armOrMoment: 3 }],
    }],
  } as unknown as AircraftContext
}

/** Station entries in kg: 80 kg occupant; 100 kg in the single tank, 50 kg in each of the pair. */
export const taxiLoads = (kind: TaxiCase): readonly number[] => (kind === 'pair' ? [80, 50, 50] : [80, 100])
