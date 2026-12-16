/** Synthetic profile; not operational data. */
export function validProfile(): Record<string, unknown> {
  return {
    id: '00000000-0000-4000-a000-000000000001',
    ownerId: 'user-123',
    registration: 'D-EBPF',
    manufacturer: 'Klemm',
    model: '107B',
    icaoTypeDesignator: 'K17B',
    sourceUnit: 'kg-m',
    referenceDatumDescription: 'Leading edge of the wing root',
    referenceDatumLocation: 'Station 0',
    shareCode: null,
    weighingReports: [
      { bem: 415.0, emptyCg: 0.782, weighingDate: '2025-01-15', validFrom: '2025-01-15' },
    ],
    loadPoints: [
      {
        name: 'Pilot',
        arm: 0.85,
        armLookup: [],
        operationalLimit: 110,
        defaultQuantity: 0,
        unit: 'kg',
        allowableCategories: null,
        fuelTank: null,
      },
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
  }
}

/** A valid flight plan payload (synthetic entries) for the plan endpoints. */
export function validPlanData(over: Record<string, unknown> = {}) {
  return {
    version: 1,
    aircraft: { registration: 'D-ESYN' },
    profileDigest: 'a'.repeat(64),
    massBalance: { activeCategory: 'Normal', stations: [{ name: 'Pilot', unit: 'kg', weight: 80, touched: true }] },
    entries: { fuel: { method: 'direct', directTripFuel: '20' }, performance: { temperature: '15' } },
    ...over,
  }
}
