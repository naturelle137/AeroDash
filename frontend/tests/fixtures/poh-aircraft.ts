import { AircraftProfileSchema } from '../../src/core/adapters/aircraft.schema'

/** Fictional Test aircraft: synthetic wiring vectors, never operational POH data. */
export function testPohAircraft({ temperatures = [0, 20], altitudes = [0, 2000] } = {}) {
  return AircraftProfileSchema.parse({
    id: '00000000-0000-4000-a000-000000000428', ownerId: 'test-owner',
    registration: 'D-TEST', manufacturer: 'Test', model: 'Test POH wiring only',
    icaoTypeDesignator: 'TEST', sourceUnit: 'kg',
    referenceDatumDescription: 'Test datum', referenceDatumLocation: 'Test zero',
    shareCode: null, status: 'verified', schemaVersion: 1,
    weighingReports: [{ bem: 500, emptyCg: 1, weighingDate: '2026-01-01', validFrom: '2026-01-01' }],
    loadPoints: [],
    certificationCategories: [{ category: 'Normal', mtom: 1200, maxZeroFuelMass: null,
      graphType: 'arm', envelope: [
        { mass: 500, armOrMoment: 0.5 }, { mass: 1200, armOrMoment: 0.5 },
        { mass: 1200, armOrMoment: 1.5 }, { mass: 500, armOrMoment: 1.5 },
      ] }],
    performanceProfiles: ['TakeoffRoll', 'TakeoffDistance50ft', 'LandingRoll', 'LandingDistance50ft']
      .map((flightPhase, index) => ({ flightPhase, dataPoints: [800, 1000].flatMap((mass) =>
        altitudes.flatMap((pressureAltitude) => temperatures.map((temperature) => ({
          mass, pressureAltitude, temperature,
          distance: 100 + index * 100 + (mass - 800) + pressureAltitude / 100 + temperature,
        })))),
      })),
  })
}

/** Synthetic climb table and speed for wiring tests: rate of climb falls with altitude and temperature; never POH data. */
export const syntheticClimb = {
  climbPerformance: {
    sourceUnits: { pressureAltitude: 'ft', temperature: '°C', rateOfClimb: 'ft/min' },
    sourceReference: 'Synthetic climb table, wiring test only',
    dataPoints: [
      { pressureAltitude: 0, temperature: 0, rateOfClimb: 800 }, { pressureAltitude: 0, temperature: 20, rateOfClimb: 700 },
      { pressureAltitude: 2000, temperature: 0, rateOfClimb: 600 }, { pressureAltitude: 2000, temperature: 20, rateOfClimb: 500 },
    ],
  },
  climbSpeed: { value: 70, unit: 'kt', basis: 'IAS', reference: 'Synthetic climb speed, wiring test only' },
} as const
