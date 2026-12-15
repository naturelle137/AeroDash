import { AircraftProfileSchema } from '@/core/adapters/aircraft.schema'

/** Synthetic profile; not operational data. */
export function syntheticProfile(registration: string, id: string) {
  return AircraftProfileSchema.parse({
    id,
    ownerId: 'ws-org',
    registration,
    manufacturer: 'Klemm',
    model: '107B',
    icaoTypeDesignator: 'K17B',
    sourceUnit: 'kg-m',
    referenceDatumDescription: 'Leading edge of the wing root',
    referenceDatumLocation: 'Station 0',
    shareCode: null,
    weighingReports: [{ bem: 415, emptyCg: 0.782, weighingDate: '2025-01-15', validFrom: '2025-01-15' }],
    loadPoints: [
      { name: 'Pilot', arm: 0.85, armLookup: [], operationalLimit: 110, defaultQuantity: 0, unit: 'kg', allowableCategories: null, fuelTank: null },
    ],
    certificationCategories: [
      {
        category: 'Normal',
        mtom: 750,
        maxZeroFuelMass: null,
        graphType: 'arm',
        envelope: [
          { armOrMoment: 0.72, mass: 415 },
          { armOrMoment: 0.72, mass: 750 },
          { armOrMoment: 0.95, mass: 750 },
          { armOrMoment: 0.95, mass: 415 },
        ],
      },
    ],
  })
}
