import { describe, it, expect } from 'vitest'
import { AircraftProfileSchema } from './aircraft.schema'

/**
 * Minimal valid profile fixture.
 * All tests mutate a deep clone of this to exercise a single validation path.
 */
function createValidProfile(): unknown {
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
      {
        bem: 415.0,
        emptyCg: 0.782,
        weighingDate: '2025-01-15',
        validFrom: '2025-01-15',
      },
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

// ─── Helper ──────────────────────────────────────────────────────────────────

function cloneWith(overrides: (profile: Record<string, unknown>) => void): unknown {
  const profile = createValidProfile() as Record<string, unknown>
  overrides(profile)
  return profile
}

// ─── Valid profiles ───────────────────────────────────────────────────────────

describe('AircraftProfileSchema — valid profiles', () => {
  it('accepts a fully-populated minimal valid profile', () => {
    const result = AircraftProfileSchema.safeParse(createValidProfile())
    expect(result.success).toBe(true)
  })

  it('accepts a profile with shareCode as a non-null string', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.shareCode = 'ABC-123'
      }),
    )
    expect(result.success).toBe(true)
  })

  it('accepts a profile with arm = 0 (zero is a valid scalar arm, not absent)', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        const lps = p.loadPoints as Record<string, unknown>[]
        lps[0]!.arm = 0
      }),
    )
    expect(result.success).toBe(true)
  })

  it('accepts a load point using an armLookup table instead of a scalar arm', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        const lps = p.loadPoints as Record<string, unknown>[]
        lps[0]!.arm = null
        lps[0]!.armLookup = [
          { massOrVolume: 0, moment: 0 },
          { massOrVolume: 50, moment: 45 },
        ]
      }),
    )
    expect(result.success).toBe(true)
  })

  it('accepts exactly 20 load points (upper boundary)', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.loadPoints = Array.from({ length: 20 }, (_, i) => ({
          name: `Station ${i}`,
          arm: 0.5 + i * 0.01,
          armLookup: [],
          operationalLimit: null,
          defaultQuantity: 0,
          unit: 'kg',
          allowableCategories: null,
          fuelTank: null,
        }))
      }),
    )
    expect(result.success).toBe(true)
  })

  it('accepts exactly 4 envelope points (lower boundary)', () => {
    const result = AircraftProfileSchema.safeParse(createValidProfile())
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.certificationCategories[0]!.envelope).toHaveLength(4)
  })

  it('accepts exactly 10 fuel tank load points (upper boundary)', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.loadPoints = Array.from({ length: 10 }, (_, i) => ({
          name: `Tank ${i}`,
          arm: 0.8 + i * 0.01,
          armLookup: [],
          operationalLimit: 100,
          defaultQuantity: 0,
          unit: 'L',
          allowableCategories: null,
          fuelTank: {
            unusableFuel: 1,
            permissibleFuelTypes: ['AvGas 100LL'],
            burnSequences: [{ sequenceName: 'Standard', ordinalPosition: i + 1 }],
          },
        }))
      }),
    )
    expect(result.success).toBe(true)
  })

  it('accepts multiple certification categories (Normal + Utility)', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        const cats = p.certificationCategories as unknown[]
        cats.push({
          category: 'Utility',
          mtom: 680,
          maxZeroFuelMass: null,
          graphType: 'arm',
          envelope: [
            { armOrMoment: 0.74, mass: 415 },
            { armOrMoment: 0.74, mass: 680 },
            { armOrMoment: 0.93, mass: 680 },
            { armOrMoment: 0.93, mass: 415 },
          ],
        })
      }),
    )
    expect(result.success).toBe(true)
  })

  it('accepts optional M4 placeholder field performanceProfiles when provided as array', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.performanceProfiles = [{ flightPhase: 'TakeoffRoll', dataPoints: [] }]
      }),
    )
    expect(result.success).toBe(true)
  })

  it('defaults status to draft when status is omitted', () => {
    const result = AircraftProfileSchema.safeParse(createValidProfile())
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.status).toBe('draft')
  })

  it('accepts status = verified and normalizes legacy Title Case', () => {
    const lower = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.status = 'verified'
      }),
    )
    expect(lower.success).toBe(true)
    if (!lower.success) return
    expect(lower.data.status).toBe('verified')

    const legacy = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.status = 'Verified'
      }),
    )
    expect(legacy.success).toBe(true)
    if (!legacy.success) return
    expect(legacy.data.status).toBe('verified')
  })

  it('normalizes legacy Title-Case status = Draft to canonical draft', () => {
    const legacyDraft = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.status = 'Draft'
      }),
    )
    expect(legacyDraft.success).toBe(true)
    if (!legacyDraft.success) return
    expect(legacyDraft.data.status).toBe('draft')
  })

  it('rejects an invalid status value', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.status = 'Pending'
      }),
    )
    expect(result.success).toBe(false)
  })

  it('defaults schemaVersion to 5 when omitted', () => {
    const result = AircraftProfileSchema.safeParse(createValidProfile())
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.schemaVersion).toBe(5)
  })

  it('keeps the maximum landing mass optional, accepts a positive value and rejects zero', () => {
    const withMlm = (value: unknown) => AircraftProfileSchema.safeParse(cloneWith((p) => { ((p.certificationCategories as Record<string, unknown>[])[0]!).maxLandingMass = value }))
    expect(AircraftProfileSchema.safeParse(createValidProfile()).success).toBe(true)
    const parsed = AircraftProfileSchema.safeParse(createValidProfile())
    expect(parsed.success && parsed.data.certificationCategories[0]!.maxLandingMass).toBeFalsy()
    expect(withMlm(600).success).toBe(true)
    expect(withMlm(null).success).toBe(true)
    expect(withMlm(0).success).toBe(false)
    expect(withMlm(-5).success).toBe(false)
  })

  it('rejects schemaVersion = 0 (must be positive integer)', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.schemaVersion = 0
      }),
    )
    expect(result.success).toBe(false)
  })

  it('defaults passengerProfiles to empty array when omitted', () => {
    const result = AircraftProfileSchema.safeParse(createValidProfile())
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.passengerProfiles).toEqual([])
  })

  it('accepts valid passengerProfiles array', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.passengerProfiles = [
          { name: 'Adult', standardWeight: 86, unit: 'kg' },
          { name: 'Child', standardWeight: 35, unit: 'kg' },
        ]
      }),
    )
    expect(result.success).toBe(true)
  })

  it('rejects a passengerProfile with standardWeight = 0', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.passengerProfiles = [{ name: 'Adult', standardWeight: 0, unit: 'kg' }]
      }),
    )
    expect(result.success).toBe(false)
  })

  it('rejects a passengerProfile with an invalid unit', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.passengerProfiles = [{ name: 'Adult', standardWeight: 86, unit: 'stone' }]
      }),
    )
    expect(result.success).toBe(false)
  })

  it('accepts valid costPerHour when provided', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.costPerHour = 120
      }),
    )
    expect(result.success).toBe(true)
  })

  it('accepts costPerHour = 0 (zero is valid, nonnegative)', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.costPerHour = 0
      }),
    )
    expect(result.success).toBe(true)
  })

  it('rejects a negative costPerHour', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.costPerHour = -10
      }),
    )
    expect(result.success).toBe(false)
  })

  it('accepts valid checklistScaffold when provided', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.checklistScaffold = [
          { title: 'Before Takeoff', items: ['Check fuel', 'Trim set'] },
          { title: 'Cruise', items: [] },
        ]
      }),
    )
    expect(result.success).toBe(true)
  })

  it('rejects a checklistScaffold item with an empty title', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.checklistScaffold = [{ title: '', items: [] }]
      }),
    )
    expect(result.success).toBe(false)
  })
})

// ─── Missing required root fields ────────────────────────────────────────────

describe('AircraftProfileSchema — missing required root fields', () => {
  const requiredRootFields = [
    'id',
    'registration',
    'manufacturer',
    'model',
    'icaoTypeDesignator',
    'sourceUnit',
    'referenceDatumDescription',
    'referenceDatumLocation',
    'weighingReports',
    'loadPoints',
    'certificationCategories',
  ] as const

  it.each(requiredRootFields)('rejects a profile when "%s" is missing', (field) => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        delete p[field]
      }),
    )
    expect(result.success).toBe(false)
  })

  it('rejects a profile when "id" is not a valid UUID', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.id = 'not-a-uuid'
      }),
    )
    expect(result.success).toBe(false)
  })

  it('rejects a profile when "weighingReports" is an empty array', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.weighingReports = []
      }),
    )
    expect(result.success).toBe(false)
  })

  it('rejects a profile when "certificationCategories" is an empty array', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.certificationCategories = []
      }),
    )
    expect(result.success).toBe(false)
  })
})

// ─── Load point violations ────────────────────────────────────────────────────

describe('AircraftProfileSchema — load point violations', () => {
  it('rejects a profile with more than 20 load points', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.loadPoints = Array.from({ length: 21 }, (_, i) => ({
          name: `Station ${i}`,
          arm: 0.5 + i * 0.01,
          armLookup: [],
          operationalLimit: null,
          defaultQuantity: 0,
          unit: 'kg',
          allowableCategories: null,
          fuelTank: null,
        }))
      }),
    )
    expect(result.success).toBe(false)
  })

  it('rejects a profile when a load point has both arm and a non-empty armLookup (XOR)', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        const lps = p.loadPoints as Record<string, unknown>[]
        lps[0]!.arm = 0.85
        lps[0]!.armLookup = [{ massOrVolume: 0, moment: 0 }]
      }),
    )
    expect(result.success).toBe(false)
    if (result.success) return
    const issue = result.error.issues.find(
      (i) => i.message === 'NOT_ALLOWED' && i.path[2] === 'arm',
    )
    expect(issue).toBeDefined()
  })

  it('rejects a profile when a load point has arm = null and empty armLookup (XOR)', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        const lps = p.loadPoints as Record<string, unknown>[]
        lps[0]!.arm = null
        lps[0]!.armLookup = []
      }),
    )
    expect(result.success).toBe(false)
    if (result.success) return
    const issue = result.error.issues.find(
      (i) => i.message === 'REQUIRED' && i.path[2] === 'arm',
    )
    expect(issue).toBeDefined()
  })

  it('rejects a profile with more than 10 fuel tanks', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.loadPoints = Array.from({ length: 11 }, (_, i) => ({
          name: `Tank ${i}`,
          arm: 0.8 + i * 0.01,
          armLookup: [],
          operationalLimit: 100,
          defaultQuantity: 0,
          unit: 'L',
          allowableCategories: null,
          fuelTank: {
            unusableFuel: 1,
            permissibleFuelTypes: ['AvGas 100LL'],
            burnSequences: [],
          },
        }))
      }),
    )
    expect(result.success).toBe(false)
    if (result.success) return
    const issue = result.error.issues.find((i) => i.message === 'TOO_MANY_FUEL_TANKS')
    expect(issue).toBeDefined()
  })

  it('rejects a load point with a missing required name field', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        const lps = p.loadPoints as Record<string, unknown>[]
        delete (lps[0] as Record<string, unknown>).name
      }),
    )
    expect(result.success).toBe(false)
  })

  it('rejects a load point with an invalid allowableCategories value', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        const lps = p.loadPoints as Record<string, unknown>[]
        lps[0]!.allowableCategories = ['InvalidCategory']
      }),
    )
    expect(result.success).toBe(false)
  })
})

// ─── Certification category / envelope violations ─────────────────────────────

describe('AircraftProfileSchema — certification category and envelope violations', () => {
  it('rejects a certification category with fewer than 4 envelope points', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        const cats = p.certificationCategories as Record<string, unknown>[]
        cats[0]!.envelope = [
          { armOrMoment: 0.72, mass: 415 },
          { armOrMoment: 0.72, mass: 750 },
          { armOrMoment: 0.95, mass: 750 },
        ]
      }),
    )
    expect(result.success).toBe(false)
  })

  it('rejects a certification category with more than 20 envelope points', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        const cats = p.certificationCategories as Record<string, unknown>[]
        cats[0]!.envelope = Array.from({ length: 21 }, (_, i) => ({
          armOrMoment: 0.7 + i * 0.01,
          mass: 415,
        }))
      }),
    )
    expect(result.success).toBe(false)
  })

  it('rejects a certification category with an invalid graphType enum', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        const cats = p.certificationCategories as Record<string, unknown>[]
        cats[0]!.graphType = 'degrees'
      }),
    )
    expect(result.success).toBe(false)
  })

  it('rejects a certification category with an invalid category enum', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        const cats = p.certificationCategories as Record<string, unknown>[]
        cats[0]!.category = 'Experimental'
      }),
    )
    expect(result.success).toBe(false)
  })

  it('rejects a certification category with a non-positive mtom', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        const cats = p.certificationCategories as Record<string, unknown>[]
        cats[0]!.mtom = -100
      }),
    )
    expect(result.success).toBe(false)
  })
})

// ─── WeighingReport violations ────────────────────────────────────────────────

describe('AircraftProfileSchema — weighing report violations', () => {
  it('rejects a weighing report with a non-positive bem', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        const reports = p.weighingReports as Record<string, unknown>[]
        reports[0]!.bem = 0
      }),
    )
    expect(result.success).toBe(false)
  })

  it('rejects a weighing report with a missing weighingDate', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        const reports = p.weighingReports as Record<string, unknown>[]
        delete (reports[0] as Record<string, unknown>).weighingDate
      }),
    )
    expect(result.success).toBe(false)
  })
})

// ─── Fuel tank extension violations ──────────────────────────────────────────

describe('AircraftProfileSchema — fuel tank extension violations', () => {
  it('rejects a fuel tank with an invalid permissible fuel type', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        const lps = p.loadPoints as Record<string, unknown>[]
        lps[0]!.arm = null
        lps[0]!.armLookup = [{ massOrVolume: 0, moment: 0 }]
        lps[0]!.fuelTank = {
          unusableFuel: 2,
          permissibleFuelTypes: ['Kerosene'],
          burnSequences: [],
        }
      }),
    )
    expect(result.success).toBe(false)
  })

  it('rejects a fuel tank with an empty permissibleFuelTypes array', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        const lps = p.loadPoints as Record<string, unknown>[]
        lps[0]!.arm = null
        lps[0]!.armLookup = [{ massOrVolume: 0, moment: 0 }]
        lps[0]!.fuelTank = {
          unusableFuel: 2,
          permissibleFuelTypes: [],
          burnSequences: [],
        }
      }),
    )
    expect(result.success).toBe(false)
  })

  it('rejects a fuel tank with a negative unusableFuel value', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        const lps = p.loadPoints as Record<string, unknown>[]
        lps[0]!.arm = null
        lps[0]!.armLookup = [{ massOrVolume: 0, moment: 0 }]
        lps[0]!.fuelTank = {
          unusableFuel: -1,
          permissibleFuelTypes: ['AvGas 100LL'],
          burnSequences: [],
        }
      }),
    )
    expect(result.success).toBe(false)
  })
})

// ─── Operating cost violations (REQ-AD-006) ─────────────────────────────────

describe('AircraftProfileSchema — operating cost (fuelCostIncluded)', () => {
  it('accepts fuelCostIncluded = true alongside costPerHour', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.costPerHour = 180
        p.fuelCostIncluded = true
      }),
    )
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.fuelCostIncluded).toBe(true)
  })

  it('accepts fuelCostIncluded = false alongside costPerHour', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.costPerHour = 180
        p.fuelCostIncluded = false
      }),
    )
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.fuelCostIncluded).toBe(false)
  })

  it('rejects a non-boolean fuelCostIncluded value', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.fuelCostIncluded = 'yes'
      }),
    )
    expect(result.success).toBe(false)
  })
})

// ─── Performance profile validation (REQ-AD-008, REQ-AD-009) ────────────────

describe('AircraftProfileSchema — performance profiles', () => {
  it('accepts a performance profile with a valid flight phase and empty data points', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.performanceProfiles = [{ flightPhase: 'TakeoffRoll', dataPoints: [] }]
      }),
    )
    expect(result.success).toBe(true)
  })

  it('accepts all four documented flight phases', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.performanceProfiles = [
          { flightPhase: 'TakeoffRoll', dataPoints: [] },
          { flightPhase: 'TakeoffDistance50ft', dataPoints: [] },
          { flightPhase: 'LandingRoll', dataPoints: [] },
          { flightPhase: 'LandingDistance50ft', dataPoints: [] },
        ]
      }),
    )
    expect(result.success).toBe(true)
  })

  it('rejects a performance profile with an invalid flight phase enum', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.performanceProfiles = [{ flightPhase: 'Climb', dataPoints: [] }]
      }),
    )
    expect(result.success).toBe(false)
  })

  it('accepts exactly 1000 performance data points (upper boundary)', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.performanceProfiles = [
          {
            flightPhase: 'TakeoffDistance50ft',
            dataPoints: Array.from({ length: 1000 }, (_, i) => ({
              distance: 100 + i,
              mass: 600,
              pressureAltitude: i,
              temperature: 15,
            })),
          },
        ]
      }),
    )
    expect(result.success).toBe(true)
  })

  it('rejects a performance profile with more than 1000 data points', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.performanceProfiles = [
          {
            flightPhase: 'TakeoffDistance50ft',
            dataPoints: Array.from({ length: 1001 }, (_, i) => ({
              distance: 100 + i,
              mass: 600,
              pressureAltitude: i,
              temperature: 15,
            })),
          },
        ]
      }),
    )
    expect(result.success).toBe(false)
  })

  it('rejects a performance data point missing the required mass field', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.performanceProfiles = [
          {
            flightPhase: 'LandingRoll',
            dataPoints: [{ distance: 200, pressureAltitude: 0, temperature: 15 }],
          },
        ]
      }),
    )
    expect(result.success).toBe(false)
  })

  it('rejects a performance data point with non-positive mass', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.performanceProfiles = [
          {
            flightPhase: 'LandingRoll',
            dataPoints: [{ distance: 200, mass: 0, pressureAltitude: 0, temperature: 15 }],
          },
        ]
      }),
    )
    expect(result.success).toBe(false)
  })

  it('rejects a performance data point with a negative distance', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.performanceProfiles = [
          {
            flightPhase: 'LandingDistance50ft',
            dataPoints: [{ distance: -1, mass: 600, pressureAltitude: 0, temperature: 15 }],
          },
        ]
      }),
    )
    expect(result.success).toBe(false)
  })
})

// ─── Wind limit violations ────────────────────────────────────────────────────

describe('AircraftProfileSchema — wind limit violations', () => {
  it('rejects a wind limit with an invalid component enum', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.windLimits = [{ component: 'MaxHeadwind', value: 20, classification: 'Limit' }]
      }),
    )
    expect(result.success).toBe(false)
  })

  it('rejects a wind limit with an invalid classification enum', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.windLimits = [{ component: 'MaxCrosswind', value: 15, classification: 'Advisory' }]
      }),
    )
    expect(result.success).toBe(false)
  })
})

// ─── Powertrain discriminator + battery pack (REQ-AD-020, REQ-AD-021) ───────

describe('AircraftProfileSchema — powertrain discriminator', () => {
  it('defaults powertrain to "combustion" when the field is omitted (legacy records)', () => {
    const result = AircraftProfileSchema.safeParse(createValidProfile())
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.powertrain).toBe('combustion')
  })

  it('accepts an explicit combustion profile without a battery pack', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.powertrain = 'combustion'
      }),
    )
    expect(result.success).toBe(true)
  })

  it('rejects a combustion profile that also carries a battery pack', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.powertrain = 'combustion'
        p.batteryPack = { usableEnergyKwh: 24.8, reserveFloorKwh: 4.0 }
      }),
    )
    expect(result.success).toBe(false)
    if (result.success) return
    const issue = result.error.issues.find(
      (i) => i.message === 'BATTERY_PACK_NOT_ALLOWED_FOR_COMBUSTION',
    )
    expect(issue).toBeDefined()
  })

  it('accepts an electric profile with a valid battery pack', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.powertrain = 'electric'
        p.batteryPack = {
          usableEnergyKwh: 24.8,
          reserveFloorKwh: 4.0,
          nominalVoltage: 345,
          chemistry: 'LiFePO4',
        }
      }),
    )
    expect(result.success).toBe(true)
  })

  it('accepts an electric profile with only the required battery fields', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.powertrain = 'electric'
        p.batteryPack = { usableEnergyKwh: 24.8, reserveFloorKwh: 4.0 }
      }),
    )
    expect(result.success).toBe(true)
  })

  it('rejects an electric profile with no battery pack', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.powertrain = 'electric'
      }),
    )
    expect(result.success).toBe(false)
    if (result.success) return
    const issue = result.error.issues.find(
      (i) => i.message === 'BATTERY_PACK_REQUIRED_FOR_ELECTRIC',
    )
    expect(issue).toBeDefined()
  })

  it('rejects an electric profile where the reserve floor equals usable energy', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.powertrain = 'electric'
        p.batteryPack = { usableEnergyKwh: 24.8, reserveFloorKwh: 24.8 }
      }),
    )
    expect(result.success).toBe(false)
    if (result.success) return
    const issue = result.error.issues.find(
      (i) => i.message === 'RESERVE_EXCEEDS_USABLE_ENERGY',
    )
    expect(issue).toBeDefined()
  })

  it('rejects an electric profile where the reserve floor exceeds usable energy', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.powertrain = 'electric'
        p.batteryPack = { usableEnergyKwh: 24.8, reserveFloorKwh: 30.0 }
      }),
    )
    expect(result.success).toBe(false)
  })

  it('rejects a battery pack with non-positive usable energy', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.powertrain = 'electric'
        p.batteryPack = { usableEnergyKwh: 0, reserveFloorKwh: 0 }
      }),
    )
    expect(result.success).toBe(false)
  })

  it('rejects an electric profile that still carries a fuel tank load point', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.powertrain = 'electric'
        p.batteryPack = { usableEnergyKwh: 24.8, reserveFloorKwh: 4.0 }
        p.loadPoints = [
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
          {
            name: 'Main Fuel',
            arm: 1.1,
            armLookup: [],
            operationalLimit: 100,
            defaultQuantity: 0,
            unit: 'L',
            allowableCategories: null,
            fuelTank: {
              unusableFuel: 1,
              permissibleFuelTypes: ['AvGas 100LL'],
              burnSequences: [],
            },
          },
        ]
      }),
    )
    expect(result.success).toBe(false)
    if (result.success) return
    const issue = result.error.issues.find(
      (i) => i.message === 'ELECTRIC_AIRCRAFT_HAS_FUEL_TANK',
    )
    expect(issue).toBeDefined()
  })

  it('rejects an unknown powertrain value', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.powertrain = 'hybrid'
      }),
    )
    expect(result.success).toBe(false)
  })
})

// ─── Finite + numeric domain ranges ──────────────────────────────────────────

describe('AircraftProfileSchema — finite + numeric range guards', () => {
  it('rejects Infinity for bem (Zod number() would otherwise accept it)', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        const reports = p.weighingReports as Record<string, unknown>[]
        reports[0]!.bem = Infinity
      }),
    )
    expect(result.success).toBe(false)
  })

  it('rejects -Infinity for a load point arm', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        const lps = p.loadPoints as Record<string, unknown>[]
        lps[0]!.arm = -Infinity
      }),
    )
    expect(result.success).toBe(false)
  })

  it('rejects NaN for mtom', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        const cats = p.certificationCategories as Record<string, unknown>[]
        cats[0]!.mtom = NaN
      }),
    )
    expect(result.success).toBe(false)
  })

  it('rejects an absurd mtom magnitude (1e308) as out of physical range', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        const cats = p.certificationCategories as Record<string, unknown>[]
        cats[0]!.mtom = 1e308
      }),
    )
    expect(result.success).toBe(false)
  })

  it('rejects an absurd bem magnitude (1e30)', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        const reports = p.weighingReports as Record<string, unknown>[]
        reports[0]!.bem = 1e30
      }),
    )
    expect(result.success).toBe(false)
  })

  it('rejects Infinity for batteryPack.usableEnergyKwh', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.powertrain = 'electric'
        p.batteryPack = { usableEnergyKwh: Infinity, reserveFloorKwh: 4 }
        // electric forbids fuel tanks; the minimal fixture has none.
      }),
    )
    expect(result.success).toBe(false)
  })

  it('still accepts a near-edge finite mtom (199_999 kg) just under the ceiling', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        const cats = p.certificationCategories as Record<string, unknown>[]
        cats[0]!.mtom = 199_999
        // keep envelope mass below mtom so no cross-field surprise; not enforced
        // here but realistic.
      }),
    )
    expect(result.success).toBe(true)
  })
})

// ─── Verification provenance (REQ-AC-007) ──────────────────────────────────────

describe('AircraftProfileSchema — verification provenance', () => {
  const validVerification = {
    verifiedOn: '2026-01-10',
    verifiedBy: 'JS',
    pohRevision: 'Rev 7',
    sourceWeighingDate: '2025-01-15',
  }

  it('accepts a Verified profile carrying a full verification block', () => {
    const parsed = AircraftProfileSchema.parse(
      cloneWith((p) => {
        p.status = 'verified'
        p.verification = { ...validVerification }
      }),
    )
    expect(parsed.verification?.pohRevision).toBe('Rev 7')
    expect(parsed.verification?.sourceWeighingDate).toBe('2025-01-15')
  })

  it('leaves verification undefined when omitted (optional for legacy records)', () => {
    const parsed = AircraftProfileSchema.parse(createValidProfile())
    expect(parsed.verification).toBeUndefined()
  })

  it('rejects a verifiedOn that is not a YYYY-MM-DD calendar date', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        p.verification = { ...validVerification, verifiedOn: '10/01/2026' }
      }),
    )
    expect(result.success).toBe(false)
  })

  it('rejects a verifiedOn that is well-formed but an impossible calendar date', () => {
    for (const bad of ['2026-13-45', '2026-02-30', '2026-00-10', '2026-01-32']) {
      const result = AircraftProfileSchema.safeParse(
        cloneWith((p) => {
          p.verification = { ...validVerification, verifiedOn: bad }
        }),
      )
      expect(result.success, `expected ${bad} to be rejected`).toBe(false)
    }
  })

  it('rejects empty verifiedBy / pohRevision and over-long values', () => {
    expect(
      AircraftProfileSchema.safeParse(
        cloneWith((p) => {
          p.verification = { ...validVerification, verifiedBy: '' }
        }),
      ).success,
    ).toBe(false)
    expect(
      AircraftProfileSchema.safeParse(
        cloneWith((p) => {
          p.verification = { ...validVerification, pohRevision: 'x'.repeat(41) }
        }),
      ).success,
    ).toBe(false)
  })
})

describe('AircraftProfileSchema — station kind', () => {
  it('accepts a legacy load point without kind', () => {
    expect(AircraftProfileSchema.safeParse(createValidProfile()).success).toBe(true)
  })

  it('accepts occupant and baggage kinds on non-fuel stations and keeps them', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        const lps = p.loadPoints as Record<string, unknown>[]
        lps[0]!.kind = 'occupant'
        lps.push({ ...lps[0]!, name: 'Baggage', kind: 'baggage' })
      }),
    )
    expect(result.success).toBe(true)
    expect(result.data?.loadPoints.map((lp) => lp.kind)).toEqual(['occupant', 'baggage'])
  })

  it('rejects kind fuel on a station without a fuel tank', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        ;(p.loadPoints as Record<string, unknown>[])[0]!.kind = 'fuel'
      }),
    )
    expect(result.success).toBe(false)
    expect(result.error?.issues.some((i) => i.message === 'STATION_KIND_MISMATCH')).toBe(true)
  })

  it('rejects a non-fuel kind on a station with a fuel tank', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        const lp = (p.loadPoints as Record<string, unknown>[])[0]!
        lp.kind = 'baggage'
        lp.fuelTank = { unusableFuel: 0, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] }
      }),
    )
    expect(result.success).toBe(false)
    expect(result.error?.issues.some((i) => i.message === 'STATION_KIND_MISMATCH')).toBe(true)
  })

  it('rejects an unknown kind', () => {
    const result = AircraftProfileSchema.safeParse(
      cloneWith((p) => {
        ;(p.loadPoints as Record<string, unknown>[])[0]!.kind = 'cargo'
      }),
    )
    expect(result.success).toBe(false)
  })
})

describe('configured occupancy', () => {
  it.each(['required', 'optional'])('preserves %s occupancy without a schema migration', (occupancy) => {
    const input = cloneWith((p) => { (p.loadPoints as Record<string, unknown>[])[0]!.occupancy = occupancy })
    const parsed = AircraftProfileSchema.parse(input)
    expect(parsed.loadPoints[0]!.occupancy).toBe(occupancy)
  })
  it('accepts omitted legacy occupancy', () => {
    expect(AircraftProfileSchema.parse(createValidProfile()).loadPoints[0]!.occupancy).toBeUndefined()
  })
  it.each(['', 'sometimes', null, false])('rejects invalid occupancy %s', (occupancy) => {
    const input = cloneWith((p) => { (p.loadPoints as Record<string, unknown>[])[0]!.occupancy = occupancy })
    expect(AircraftProfileSchema.safeParse(input).success).toBe(false)
  })
  it.each([-1, NaN, Infinity, '', undefined])('rejects invalid configured quantity %s on an optional seat', (value) => {
    const input = cloneWith((p) => { Object.assign((p.loadPoints as Record<string, unknown>[])[0]!, { occupancy: 'optional', defaultQuantity: value }) })
    expect(AircraftProfileSchema.safeParse(input).success).toBe(false)
  })
})

describe('AircraftProfileSchema — incomplete lookup fuel unit', () => {
  function legacyTank() {
    return {
      ...AircraftProfileSchema.parse(createValidProfile()).loadPoints[0]!,
      kind: 'fuel' as const,
      arm: null,
      armLookup: [{ massOrVolume: 0, moment: 0 }, { massOrVolume: 50, moment: 150 }],
      unit: '',
      fuelTank: { unusableFuel: 10, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] },
    }
  }
  function parseTank(changes: Record<string, unknown> = {}) {
    return AircraftProfileSchema.safeParse({
      ...AircraftProfileSchema.parse(createValidProfile()),
      loadPoints: [{ ...legacyTank(), ...changes }],
    })
  }

  it('retains an explicit blank without changing lookup quantities or moments', () => {
    const tank = legacyTank()
    const parsed = parseTank()
    expect(parsed.success).toBe(true)
    if (!parsed.success) return
    expect(parsed.data.loadPoints).toEqual([tank])
    // Historical tanks need not have an explicit kind discriminator.
    expect(parseTank({ kind: undefined }).success).toBe(true)
  })

  it.each([undefined, null, 42, false])('rejects missing/null/nonstring unit %s', (unit) => {
    expect(parseTank({ unit }).success).toBe(false)
  })

  it.each([
    { arm: 1, armLookup: [] },
    { arm: null, armLookup: [], fuelTank: null, kind: 'baggage' },
    { arm: null, fuelTank: null, kind: 'occupant' },
    { arm: 1 },
    { armLookup: [] },
    { kind: 'occupant' },
    { armLookup: [{ massOrVolume: -1, moment: 0 }] },
    { armLookup: [{ massOrVolume: 0, moment: Infinity }] },
    { fuelTank: { unusableFuel: 0, permissibleFuelTypes: ['unknown'], burnSequences: [] } },
  ])('does not relax geometry, station or fuel validation: %j', (changes) => {
    expect(parseTank(changes).success).toBe(false)
  })

  it.each(['kg', 'lb', 'L', 'USG', 'IMPgal'])('retains the existing declared unit %s', (unit) => {
    const parsed = parseTank({ unit })
    expect(parsed.success).toBe(true)
    if (!parsed.success) return
    expect(parsed.data.loadPoints[0]!.unit).toBe(unit)
  })
})

// ─── Aircraft data storage (REQ-AD-004, 013, 015, 016, 017, 018) ─────────────
// Synthetic values only; they exercise storage and validation, not any POH data.

describe('AircraftProfileSchema — stored aircraft data', () => {
  const parse = (mutate: (p: Record<string, unknown>) => void) =>
    AircraftProfileSchema.safeParse(cloneWith(mutate))

  it('keeps BEM, empty CG and weighing date of a weighing report (REQ-AD-004)', () => {
    const result = parse(() => {})
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.weighingReports[0]).toMatchObject({
      bem: 415.0,
      emptyCg: 0.782,
      weighingDate: '2025-01-15',
    })
  })

  it('keeps a validFrom date per weighing report version (REQ-AD-013)', () => {
    const result = parse((p) => {
      p.weighingReports = [
        { bem: 415, emptyCg: 0.782, weighingDate: '2024-03-01', validFrom: '2024-03-01' },
        { bem: 418, emptyCg: 0.79, weighingDate: '2025-01-15', validFrom: '2025-02-01' },
      ]
    })
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.weighingReports.map((r) => r.validFrom)).toEqual(['2024-03-01', '2025-02-01'])
  })

  it('rejects a weighing report without validFrom (REQ-AD-013)', () => {
    const result = parse((p) => {
      delete (p.weighingReports as Record<string, unknown>[])[0]!.validFrom
    })
    expect(result.success).toBe(false)
  })

  it('keeps distinct takeoff and landing surface factors (REQ-AD-015)', () => {
    const result = parse((p) => {
      p.surfaceConditions = [{ name: 'Synthetic Grass', takeoffFactor: 1.2, landingFactor: 1.3 }]
    })
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.surfaceConditions).toEqual([
      { name: 'Synthetic Grass', takeoffFactor: 1.2, landingFactor: 1.3 },
    ])
  })

  it.each(['takeoffFactor', 'landingFactor'])('rejects a non-positive surface %s (REQ-AD-015)', (key) => {
    const result = parse((p) => {
      p.surfaceConditions = [{ name: 'Synthetic', takeoffFactor: 1.1, landingFactor: 1.1, [key]: 0 }]
    })
    expect(result.success).toBe(false)
  })

  it('keeps takeoff and landing operational safety factors (REQ-AD-016)', () => {
    const result = parse((p) => {
      p.safetyFactors = { takeoff: 1.25, landing: 1.43 }
    })
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.safetyFactors).toEqual({ takeoff: 1.25, landing: 1.43 })
  })

  it.each(['takeoff', 'landing'])('rejects a non-positive %s safety factor (REQ-AD-016)', (key) => {
    const result = parse((p) => {
      p.safetyFactors = { takeoff: 1.2, landing: 1.2, [key]: 0 }
    })
    expect(result.success).toBe(false)
  })

  it('keeps all four wind components with their classification (REQ-AD-017)', () => {
    const limits = [
      { component: 'MaxCrosswind', value: 15, classification: 'Demonstrated' },
      { component: 'MaxTailwind', value: 8, classification: 'Limit' },
      { component: 'MaxTotalWind', value: 30, classification: 'Limit' },
      { component: 'MaxGust', value: 10, classification: 'Demonstrated' },
    ]
    const result = parse((p) => {
      p.windLimits = limits
    })
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.windLimits).toEqual(limits)
  })

  it('loads a legacy wind limit without unit unchanged and keeps a stored unit through an export/import round trip', () => {
    const legacy = { component: 'MaxCrosswind', value: 15, classification: 'Demonstrated' }
    const stored = { component: 'MaxCrosswind', value: 24, unit: 'km/h', classification: 'Limit' }
    const result = parse((p) => {
      p.windLimits = [legacy, stored]
    })
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.windLimits).toEqual([legacy, stored])
    expect(result.data.windLimits![0]).not.toHaveProperty('unit')
    const again = parse((p) => {
      p.windLimits = JSON.parse(JSON.stringify(result.data.windLimits))
    })
    expect(again.success && again.data.windLimits).toEqual([legacy, stored])
  })

  it('rejects an unknown wind limit unit', () => {
    const result = parse((p) => {
      p.windLimits = [{ component: 'MaxCrosswind', value: 15, unit: 'knots', classification: 'Limit' }]
    })
    expect(result.success).toBe(false)
  })

  it('rejects a negative wind limit value (REQ-AD-017)', () => {
    const result = parse((p) => {
      p.windLimits = [{ component: 'MaxCrosswind', value: -1, classification: 'Limit' }]
    })
    expect(result.success).toBe(false)
  })

  it('keeps a stored share code and defaults an omitted owner to null (REQ-AD-018, REQ-AD-019)', () => {
    const result = parse((p) => {
      p.shareCode = 'SYN-0001'
      delete p.ownerId
    })
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.shareCode).toBe('SYN-0001')
    expect(result.data.ownerId).toBeNull()
  })
})

describe('AircraftProfileSchema — remaining stored aircraft data', () => {
  const parse = (mutate: (p: Record<string, unknown>) => void) =>
    AircraftProfileSchema.safeParse(cloneWith(mutate))

  it('keeps every load point attribute, including a certification-category restriction (REQ-AD-002)', () => {
    const result = parse((p) => {
      p.loadPoints = [
        {
          name: 'Rear seat', arm: 1.2, armLookup: [], operationalLimit: 90, defaultQuantity: 75,
          unit: 'kg', allowableCategories: ['Normal'], fuelTank: null,
        },
      ]
    })
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.loadPoints[0]).toMatchObject({
      name: 'Rear seat', arm: 1.2, operationalLimit: 90, defaultQuantity: 75, unit: 'kg', allowableCategories: ['Normal'],
    })
  })

  it('keeps unusable fuel, all five fuel types and several named burn sequences per tank (REQ-AD-003)', () => {
    const types = ['MoGas', 'AvGas 100LL', 'Jet A-1', 'AvGas UL91', 'Diesel']
    const burnSequences = [
      { sequenceName: 'Standard', ordinalPosition: 1 },
      { sequenceName: 'Alternative', ordinalPosition: 2 },
    ]
    const result = parse((p) => {
      p.loadPoints = [
        {
          name: 'Main tank', arm: 1, armLookup: [], operationalLimit: 100, defaultQuantity: 0, unit: 'L',
          allowableCategories: null, fuelTank: { unusableFuel: 2.5, permissibleFuelTypes: types, burnSequences },
        },
      ]
    })
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.loadPoints[0]!.fuelTank).toEqual({ unusableFuel: 2.5, permissibleFuelTypes: types, burnSequences })
  })

  it('rejects a burn sequence without a name or a positive whole ordinal (REQ-AD-003)', () => {
    const tank = (burnSequence: unknown) =>
      parse((p) => {
        p.loadPoints = [
          {
            name: 'Tank', arm: 1, armLookup: [], operationalLimit: 100, defaultQuantity: 0, unit: 'L',
            allowableCategories: null,
            fuelTank: { unusableFuel: 1, permissibleFuelTypes: ['MoGas'], burnSequences: [burnSequence] },
          },
        ]
      })
    expect(tank({ sequenceName: '', ordinalPosition: 1 }).success).toBe(false)
    expect(tank({ sequenceName: 'Standard', ordinalPosition: 0 }).success).toBe(false)
    expect(tank({ sequenceName: 'Standard', ordinalPosition: 1.5 }).success).toBe(false)
  })

  it('accepts a moment graph and exactly 20 envelope points (REQ-AD-005)', () => {
    const result = parse((p) => {
      const category = (p.certificationCategories as Record<string, unknown>[])[0]!
      category.graphType = 'moment'
      category.envelope = Array.from({ length: 20 }, (_, i) => ({ armOrMoment: 300 + i, mass: 400 + i }))
    })
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.certificationCategories[0]).toMatchObject({ graphType: 'moment' })
    expect(result.data.certificationCategories[0]!.envelope).toHaveLength(20)
  })

  it('keeps the original source unit of aircraft values without conversion (REQ-AD-014)', () => {
    const result = parse((p) => {
      p.sourceUnit = 'lb-in'
      const report = (p.weighingReports as Record<string, unknown>[])[0]!
      report.bem = 915.5
      report.emptyCg = 31.2
      ;(p.loadPoints as Record<string, unknown>[])[0]!.unit = 'lb'
    })
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.sourceUnit).toBe('lb-in')
    expect(result.data.weighingReports[0]).toMatchObject({ bem: 915.5, emptyCg: 31.2 })
    expect(result.data.loadPoints[0]!.unit).toBe('lb')
  })

  it.each(['  padded-owner  ', 'user-123'])('preserves the string owner %j exactly (REQ-AD-027)', (owner) => {
    const result = parse((p) => { p.ownerId = owner })
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.ownerId).toBe(owner)
  })

  it.each([42, true, {}, []])('rejects the non-string owner %j (REQ-AD-028)', (owner) => {
    expect(parse((p) => { p.ownerId = owner }).success).toBe(false)
  })

  it('accepts a null owner (REQ-AD-028)', () => {
    expect(parse((p) => { p.ownerId = null }).success).toBe(true)
  })
})

describe('AircraftProfileSchema — POH climb table and climb speed (REQ-PF-104)', () => {
  // Synthetic values, not aircraft data.
  const table = () => ({
    sourceUnits: { pressureAltitude: 'ft', temperature: '°C', rateOfClimb: 'ft/min' },
    sourceReference: 'synthetic section 5',
    dataPoints: [{ pressureAltitude: 0, temperature: 15, rateOfClimb: 700 }, { pressureAltitude: 4000, temperature: 15, rateOfClimb: 500 }],
  })
  const speed = () => ({ value: 70, unit: 'kt', basis: 'IAS', reference: 'synthetic section 5' })
  const parse = (over: (p: Record<string, unknown>) => void) => AircraftProfileSchema.safeParse(cloneWith(over))
  const issues = (r: ReturnType<typeof parse>) => (r.success ? [] : r.error.issues.map((i) => i.message))

  it('stays valid without a climb table or speed and keeps both when given', () => {
    expect(AircraftProfileSchema.safeParse(createValidProfile()).success).toBe(true)
    const result = parse((p) => { p.climbPerformance = table(); p.climbSpeed = speed() })
    expect(result.success).toBe(true)
    expect(result.success && result.data).toMatchObject({ climbPerformance: table(), climbSpeed: speed() })
  })

  it('requires the source reference, the rate units and at least one row', () => {
    expect(parse((p) => { p.climbPerformance = { ...table(), sourceReference: '  ' } }).success).toBe(false)
    expect(parse((p) => { const t = table() as Record<string, unknown>; delete t.sourceReference; p.climbPerformance = t }).success).toBe(false)
    expect(parse((p) => { p.climbPerformance = { ...table(), sourceUnits: { pressureAltitude: 'ft', temperature: '°C' } } }).success).toBe(false)
    expect(parse((p) => { p.climbPerformance = { ...table(), sourceUnits: { pressureAltitude: 'ft', temperature: '°C', rateOfClimb: 'm/h' } } }).success).toBe(false)
    expect(parse((p) => { p.climbPerformance = { ...table(), dataPoints: [] } }).success).toBe(false)
  })

  it('rejects non-positive or non-finite rates and unknown keys', () => {
    for (const rateOfClimb of [0, -100, Number.NaN, Number.POSITIVE_INFINITY, 10_001]) {
      expect(parse((p) => { p.climbPerformance = { ...table(), dataPoints: [{ pressureAltitude: 0, temperature: 15, rateOfClimb }] } }).success).toBe(false)
    }
    expect(parse((p) => { p.climbPerformance = { ...table(), extra: 1 } }).success).toBe(false)
  })

  it('states a mass on every row with a mass unit, or on none', () => {
    const withMass = (units: object, rows: object[]) => parse((p) => { p.climbPerformance = { ...table(), sourceUnits: { ...table().sourceUnits, ...units }, dataPoints: rows } })
    expect(withMass({ mass: 'kg' }, [{ pressureAltitude: 0, temperature: 15, rateOfClimb: 700, mass: 800 }, { pressureAltitude: 0, temperature: 15, rateOfClimb: 600, mass: 1000 }]).success).toBe(true)
    expect(issues(withMass({ mass: 'kg' }, [{ pressureAltitude: 0, temperature: 15, rateOfClimb: 700, mass: 800 }, { pressureAltitude: 4000, temperature: 15, rateOfClimb: 600 }]))).toContain('CLIMB_MASS_ON_SOME_ROWS')
    expect(issues(withMass({ mass: 'kg' }, [{ pressureAltitude: 0, temperature: 15, rateOfClimb: 700 }]))).toContain('CLIMB_MASS_UNIT_MISMATCH')
    expect(issues(withMass({}, [{ pressureAltitude: 0, temperature: 15, rateOfClimb: 700, mass: 800 }]))).toContain('CLIMB_MASS_UNIT_MISMATCH')
  })

  it('requires every pressure altitude, temperature and mass combination exactly once', () => {
    const rows = (list: object[]) => parse((p) => { p.climbPerformance = { ...table(), dataPoints: list } })
    expect(rows([{ pressureAltitude: 0, temperature: 15, rateOfClimb: 700 }, { pressureAltitude: 0, temperature: 15, rateOfClimb: 600 }]).success).toBe(false)
    expect(issues(rows([{ pressureAltitude: 0, temperature: 15, rateOfClimb: 700 }, { pressureAltitude: 0, temperature: 30, rateOfClimb: 650 }, { pressureAltitude: 4000, temperature: 15, rateOfClimb: 500 }]))).toContain('CLIMB_NOT_A_REGULAR_GRID')
    expect(rows([
      { pressureAltitude: 0, temperature: 15, rateOfClimb: 700 }, { pressureAltitude: 0, temperature: 30, rateOfClimb: 650 },
      { pressureAltitude: 4000, temperature: 15, rateOfClimb: 500 }, { pressureAltitude: 4000, temperature: 30, rateOfClimb: 450 },
    ]).success).toBe(true)
  })

  it('accepts IAS or CAS in kt, km/h or mph and nothing else', () => {
    for (const unit of ['kt', 'km/h', 'mph']) for (const basis of ['IAS', 'CAS']) expect(parse((p) => { p.climbSpeed = { ...speed(), unit, basis } }).success).toBe(true)
    expect(parse((p) => { p.climbSpeed = { ...speed(), basis: 'TAS' } }).success).toBe(false)
    expect(parse((p) => { p.climbSpeed = { ...speed(), unit: 'm/s' } }).success).toBe(false)
    expect(parse((p) => { p.climbSpeed = { ...speed(), value: 0 } }).success).toBe(false)
    expect(parse((p) => { p.climbSpeed = { ...speed(), reference: '' } }).success).toBe(false)
  })
})
