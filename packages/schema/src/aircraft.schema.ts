import { z } from 'zod'
import { CANONICAL_FUEL_TYPES } from './fuel-density'
import { isSupportedSourceUnit } from './unit-normalization'
import { OCCUPANCY_REQUIREMENTS, STATION_KINDS } from './aircraft-constants'

/**
 * Canonical Zod schemas for the AircraftProfile aggregate-root document.
 * P1 Safety Core — pure TypeScript, no framework dependencies.
 *
 * M2 (Basic M&B): All fields in this file except the M3/M4 placeholder
 * fields are strictly validated.
 *
 * M3 (Aircraft Fleet Management): Added status, schemaVersion,
 * passengerProfiles, costPerHour, and checklistScaffold fields.
 *
 * M4 (Performance): performanceProfiles fully typed with flight phase
 * enumeration and up to 1000 data points per profile (REQ-AD-008, REQ-AD-009).
 * fuelCostIncluded flag added alongside costPerHour (REQ-AD-006).
 *
 * @see docs/architecture/aircraft_data_model.md
 * @see docs/architecture/adr/003-aircraft-data-model.md
 * @see docs/architecture/adr/006-indexeddb-fleet-persistence.md
 */

// All numeric profile fields are `.finite()`: Zod's `z.number()` (incl.
// `.positive()`/`.nonnegative()`) accepts ±Infinity, which would propagate to
// the M&B math core as Infinity → CG = NaN with `success: true`. Profile
// documents are stored at rest in their SOURCE unit
// (REQ-AD-014: mass kg|lb, arm m|in|ft, moment kg·m|in-lb), so the bounds here
// are intentionally generous — wide enough for the largest supported unit
// (lb ≈ 2.2× kg, in ≈ 39× m) while still rejecting absurd magnitudes
// (1e30 / 1e308) that can only be tampering or corruption.
const MAX_MASS_SRC = 500_000 // 200 t in kg ≈ 440k lb → 500k covers both
const MAX_LEN_SRC = 5_000 // 100 m ≈ 3937 in ≈ 328 ft → 5000 covers all arm units
const MAX_MOMENT_SRC = 1_000_000_000 // generous: covers lb·in moment magnitudes
const MAX_ENERGY_KWH = 2_000 // largest credible GA battery pack
const MAX_VOLTAGE_V = 2_000

/** Finite number (rejects NaN and ±Infinity). */
const finiteNum = () => z.number().finite()
/** Finite mass (source unit), bounded but unsigned-constraint left to caller. */
const finiteMass = () => finiteNum().max(MAX_MASS_SRC)
/** Finite length/arm (source unit), may be negative (datum behind station). */
const finiteLen = () => finiteNum().min(-MAX_LEN_SRC).max(MAX_LEN_SRC)
/** Finite moment (source unit), may be negative. */
const finiteMoment = () => finiteNum().min(-MAX_MOMENT_SRC).max(MAX_MOMENT_SRC)

const ArmLookupEntrySchema = z.object({
  massOrVolume: finiteMass().nonnegative(),
  moment: finiteMoment(),
})

const BurnSequenceEntrySchema = z.object({
  sequenceName: z.string().min(1),
  ordinalPosition: z.number().int().positive(),
})

const FuelTankExtensionSchema = z.object({
  unusableFuel: finiteMass().nonnegative(),
  permissibleFuelTypes: z.array(z.enum(CANONICAL_FUEL_TYPES)).min(1),
  burnSequences: z.array(BurnSequenceEntrySchema),
})

// Battery pack description for battery-electric aircraft. A single pack per
// aircraft at v1 — multi-pack topologies (redundant strings, motor-glider
// hybrids) are deferred. Mass is a fixed contribution to BEM and does NOT
// change with state of charge (unlike fuel), which is why it lives here
// rather than as a load station quantity.
const BatteryPackSchema = z.object({
  /** Nameplate usable energy at 100% SoC, in kWh. */
  usableEnergyKwh: finiteNum().positive().max(MAX_ENERGY_KWH),
  /**
   * Reserve floor below which operation is prohibited by POH/AFM (kWh).
   * Must be < usableEnergyKwh so there is always a usable working band.
   */
  reserveFloorKwh: finiteNum().nonnegative().max(MAX_ENERGY_KWH),
  /** Optional nominal voltage (V) — used for future derating lookups. */
  nominalVoltage: finiteNum().positive().max(MAX_VOLTAGE_V).optional(),
  /**
   * Optional cell chemistry free-text label (e.g. "LiFePO4", "NMC").
   * Not enumerated — regulatory labelling is still evolving for aviation
   * batteries. Informational only at v1.
   */
  chemistry: z.string().min(1).optional(),
})

const LoadPointSchema = z.object({
  name: z.string().min(1),
  kind: z.enum(STATION_KINDS).optional(),
  occupancy: z.enum(OCCUPANCY_REQUIREMENTS).optional(),
  arm: finiteLen().nullable(),
  armLookup: z.array(ArmLookupEntrySchema).default([]),
  operationalLimit: finiteMass().nonnegative().nullable(),
  defaultQuantity: finiteMass().nonnegative(),
  unit: z.string(),
  allowableCategories: z.array(z.enum(['Normal', 'Utility', 'Aerobatic'])).nullable(),
  fuelTank: FuelTankExtensionSchema.nullable(),
})

const EnvelopePointSchema = z.object({
  // armOrMoment is an arm (length) in arm-graph mode or a moment in
  // moment-graph mode; the moment bound is the wider of the two.
  armOrMoment: finiteMoment(),
  mass: finiteMass().nonnegative(),
})

const CertificationCategorySchema = z.object({
  category: z.enum(['Normal', 'Utility', 'Aerobatic']),
  mtom: finiteMass().positive(),
  maxZeroFuelMass: finiteMass().positive().nullable(),
  // Absent or null = the profile states no landing limit; never defaulted.
  maxLandingMass: finiteMass().positive().nullable().optional(),
  // Absent or null = the loading before taxi is compared with MTOM; never defaulted.
  maxRampMass: finiteMass().positive().nullable().optional(),
  /** Where the pilot took the ramp mass from; required with it. */
  maxRampMassSource: z.string().max(200).optional(),
  graphType: z.enum(['arm', 'moment']),
  envelope: z.array(EnvelopePointSchema).min(4).max(20),
}).refine((c) => c.maxRampMass == null || !!c.maxRampMassSource?.trim(), { message: 'REQUIRED', path: ['maxRampMassSource'] })

const WeighingReportSchema = z.object({
  bem: finiteMass().positive(),
  emptyCg: finiteLen(),
  weighingDate: z.string().min(1),
  validFrom: z.string().min(1),
})

const WindLimitSchema = z.object({
  component: z.enum(['MaxCrosswind', 'MaxTailwind', 'MaxTotalWind', 'MaxGust']),
  value: finiteNum().nonnegative(),
  // Absent in profiles saved before the unit was stored; read as kt.
  unit: z.enum(['kt', 'km/h', 'mph', 'm/s']).optional(),
  classification: z.enum(['Demonstrated', 'Limit']),
})

const SurfaceConditionSchema = z.object({
  name: z.string().min(1),
  takeoffFactor: finiteNum().positive(),
  landingFactor: finiteNum().positive(),
})

/**
 * Runway conditions a POH surface correction may name. Mirrors the runway condition model
 * (`SURFACE_CONDITIONS` in core/logic/manual-runway.ts); a core spec keeps both lists identical.
 */
export const POH_SURFACE_CONDITIONS = [
  'dry', 'wet', 'standing-water', 'slush', 'snow', 'ice',
  'dry-short-grass', 'long-grass', 'wet-grass', 'soft-ground', 'damaged-turf', 'snow-ice',
  'wet-unpaved', 'wet-soft-ground',
] as const

/**
 * One correction as the POH states it: `percent` of the distance per `perUnits` of the condition
 * (kt of wind, percent of slope, one step of surface), acting on the ground roll, the total
 * distance or all distances (ground roll and total). The reference (page or section) is mandatory. Forms outside this shape, such as
 * additive metres per knot, are not representable.
 */
const CorrectionRuleShape = {
  percent: finiteNum().min(-99).max(1000),
  perUnits: finiteNum().positive().max(1000),
  appliesTo: z.enum(['ground-roll', 'total', 'all']),
  reference: z.string().trim().min(1).max(200),
}
const CorrectionRuleSchema = z.strictObject(CorrectionRuleShape)
const HeadwindRuleSchema = z.strictObject({ ...CorrectionRuleShape, percent: CorrectionRuleShape.percent.max(0) })
const TailwindRuleSchema = z.strictObject({ ...CorrectionRuleShape, percent: CorrectionRuleShape.percent.min(0) })
const SurfaceCorrectionSchema = z.strictObject({
  condition: z.enum(POH_SURFACE_CONDITIONS),
  ...CorrectionRuleShape,
  // A surface step is one unit; the field stays for a uniform rule shape.
  perUnits: z.literal(1),
})

/** Only entered conditions exist: an absent key states nothing, never "no correction". */
const PhaseCorrectionsSchema = z.strictObject({
  headwind: HeadwindRuleSchema.optional(),
  tailwind: TailwindRuleSchema.optional(),
  surfaces: z.array(SurfaceCorrectionSchema).max(POH_SURFACE_CONDITIONS.length).optional(),
  uphill: CorrectionRuleSchema.optional(),
  downhill: CorrectionRuleSchema.optional(),
}).superRefine((data, ctx) => {
  const seen = new Set<string>()
  data.surfaces?.forEach((row, i) => {
    if (seen.has(row.condition)) ctx.addIssue({ code: 'custom', message: 'DUPLICATE_SURFACE_CONDITION', path: ['surfaces', i, 'condition'] })
    seen.add(row.condition)
  })
})

export const PerformanceCorrectionsSchema = z.strictObject({
  takeoff: PhaseCorrectionsSchema.optional(),
  landing: PhaseCorrectionsSchema.optional(),
})

const SafetyFactorsSchema = z.object({
  takeoff: finiteNum().positive(),
  landing: finiteNum().positive(),
})

/** The fuel entry units; a core spec keeps this list identical to the planner's. */
export const USUAL_FUEL_UNITS = ['kg', 'lb', 'L', 'USG'] as const

/** Where the pilot took a usual figure from; required with every figure. */
const usualSource = z.string().trim().min(1).max(200)
const usualAmount = finiteNum().nonnegative().max(MAX_MASS_SRC)

/**
 * The aircraft's usual fuel figures, entered once and used as the start of each new preparation.
 * An absent entry states nothing; no value is ever defaulted. Consumption is per hour.
 */
export const UsualFuelSchema = z.strictObject({
  method: z.strictObject({ value: z.enum(['duration', 'direct']), source: usualSource }).optional(),
  taxi: z.strictObject({ value: usualAmount, unit: z.enum(USUAL_FUEL_UNITS), source: usualSource }).optional(),
  consumption: z.strictObject({ value: usualAmount.positive(), unit: z.enum(USUAL_FUEL_UNITS), source: usualSource }).optional(),
  reserve: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('fuel'), value: usualAmount, unit: z.enum(USUAL_FUEL_UNITS), source: usualSource }),
    // Flight time in minutes at the planned consumption.
    z.strictObject({ kind: z.literal('time'), value: usualAmount, source: usualSource }),
  ]).optional(),
})

export const PassengerProfileSchema = z.object({
  name: z.string().min(1),
  standardWeight: finiteMass().positive(),
  unit: z.enum(['kg', 'lbs']),
})

const ChecklistScaffoldItemSchema = z.object({
  title: z.string().min(1),
  items: z.array(z.string()),
})

export const PerformanceSourceUnitsSchema = z.strictObject({
  mass: z.enum(['kg', 'lb']),
  pressureAltitude: z.enum(['ft', 'm']),
  temperature: z.enum(['°C', '°F']),
  distance: z.enum(['m', 'ft']),
})

const PerformanceDataPointSchema = z.strictObject({
  distance: finiteNum().nonnegative(),
  mass: finiteMass().positive(),
  pressureAltitude: finiteNum(),
  temperature: finiteNum(),
})

export const PerformanceProfileSchema = z.strictObject({
  sourceUnits: PerformanceSourceUnitsSchema.optional(),
  sourceReference: z.string().min(1).max(500).optional(),
  extrapolation: z.enum(['prohibited']).optional(),
  flightPhase: z.enum([
    'TakeoffRoll',
    'TakeoffDistance50ft',
    'LandingRoll',
    'LandingDistance50ft',
  ]),
  dataPoints: z.array(PerformanceDataPointSchema).max(1000),
})

/**
 * The POH climb table: rate of climb by pressure altitude and temperature, optionally by mass. A
 * table either states a mass on every row or on none; a regular grid is checked where it is used.
 * Kept apart from the distance phases because its value is a rate, not a distance.
 */
export const CLIMB_RATE_UNITS = ['ft/min', 'm/s'] as const
export const ClimbPerformanceSchema = z.strictObject({
  sourceUnits: z.strictObject({
    mass: z.enum(['kg', 'lb']).optional(),
    pressureAltitude: z.enum(['ft', 'm']),
    temperature: z.enum(['°C', '°F']),
    rateOfClimb: z.enum(CLIMB_RATE_UNITS),
  }),
  /** Page or section of the manual the table was copied from. */
  sourceReference: z.string().trim().min(1).max(500),
  dataPoints: z.array(z.strictObject({
    rateOfClimb: finiteNum().positive().max(10_000),
    pressureAltitude: finiteNum(),
    temperature: finiteNum(),
    mass: finiteMass().positive().optional(),
  })).min(1).max(1000),
}).superRefine((data, ctx) => {
  const withMass = data.dataPoints.filter((p) => p.mass !== undefined).length
  if (withMass !== 0 && withMass !== data.dataPoints.length) ctx.addIssue({ code: 'custom', message: 'CLIMB_MASS_ON_SOME_ROWS', path: ['dataPoints'] })
  if ((withMass > 0) !== (data.sourceUnits.mass !== undefined)) ctx.addIssue({ code: 'custom', message: 'CLIMB_MASS_UNIT_MISMATCH', path: ['sourceUnits', 'mass'] })
  const axis = (pick: (p: (typeof data.dataPoints)[number]) => number | undefined) => new Set(data.dataPoints.map(pick)).size
  const cells = axis((p) => p.pressureAltitude) * axis((p) => p.temperature) * axis((p) => p.mass ?? 0)
  const distinct = new Set(data.dataPoints.map((p) => `${p.pressureAltitude}|${p.temperature}|${p.mass ?? 0}`)).size
  if (cells !== data.dataPoints.length || distinct !== data.dataPoints.length) ctx.addIssue({ code: 'custom', message: 'CLIMB_NOT_A_REGULAR_GRID', path: ['dataPoints'] })
})

/** The speed the POH climb table is flown at; indicated or calibrated, never true airspeed. */
export const ClimbSpeedSchema = z.strictObject({
  value: finiteNum().positive().max(1000),
  unit: z.enum(['kt', 'km/h', 'mph']),
  basis: z.enum(['IAS', 'CAS']),
  reference: z.string().trim().min(1).max(200),
})

// Verification provenance — the human sign-off recorded when a Draft profile is
// promoted to Verified (REQ-AC-007, H-011). It binds the "Verified" status to
// *who* attested the data, *which POH revision* they checked it against, and
// *which weighing report* was the source of truth at sign-off. `sourceWeighingDate`
// is the `validFrom` of the active (latest) weighing report at verification time;
// if the profile's active weighing report later no longer matches it, the
// verification is stale (the source was edited) — see
// `core/logic/profile-verification.ts`. Dates are calendar dates ('YYYY-MM-DD'),
// not timestamps: provenance is a human attestation, not a machine event.
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/
/**
 * True only for a real calendar date. The regex above admits structurally-valid
 * but impossible dates (e.g. `2026-13-45`, `2026-02-30`); round-tripping the
 * components through `Date.UTC` and comparing back rejects those at parse so a
 * sign-off cannot persist a nonsensical date. Pure: no `Date.now()`.
 */
function isRealCalendarDate(iso: string): boolean {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(Date.UTC(y!, m! - 1, d!))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m! - 1 && dt.getUTCDate() === d
}
const VerificationProvenanceSchema = z.object({
  /** Calendar date the pilot signed off the verification ('YYYY-MM-DD'). */
  verifiedOn: z
    .string()
    .regex(ISO_DATE_RE)
    .refine(isRealCalendarDate, { message: 'IMPOSSIBLE_CALENDAR_DATE' }),
  /** Verifier initials / short identifier (free text, e.g. "JS"). */
  verifiedBy: z.string().min(1).max(10),
  /** POH/AFM revision label the data was checked against (e.g. "Rev 7"). */
  pohRevision: z.string().min(1).max(40),
  /** `validFrom` of the weighing report that was the source of truth at sign-off. */
  sourceWeighingDate: z.string().min(1),
})

/**
 * Shape of a stored profile. Accepts any non-empty `sourceUnit` so a legacy record with an
 * unsupported unit still loads (flagged unusable) instead of being dropped. All new writes
 * and imports use {@link AircraftProfileSchema}.
 */
export const StoredAircraftProfileSchema = z
  .object({
    id: z.string().uuid(),
    ownerId: z.string().nullable().default(null),
    registration: z.string().min(1),
    manufacturer: z.string().min(1),
    model: z.string().min(1),
    icaoTypeDesignator: z.string().min(1),
    sourceUnit: z.string().min(1),
    referenceDatumDescription: z.string().min(1),
    referenceDatumLocation: z.string().min(1),
    shareCode: z.string().nullable(),
    // M3: Profile status for draft/verified FSM (REQ-AC-005, H-011). Lowercase is canonical;
    // legacy Title-Case values from IndexedDB / exchange files normalize on parse.
    status: z
      .union([
        z.literal('draft'),
        z.literal('verified'),
        z.literal('Draft').transform((): 'draft' => 'draft'),
        z.literal('Verified').transform((): 'verified' => 'verified'),
      ])
      .default('draft'),
    // M3: Schema version for structured migration safety
    schemaVersion: z.number().int().positive().finite().default(6),
    // v0.4: Verification provenance (REQ-AC-007, H-011). Present only on a
    // Verified snapshot recorded via the sign-off flow; legacy/imported Verified
    // profiles and all Drafts omit it. Optional so pre-provenance Verified
    // records remain valid at rest (treated as "verified, provenance unknown" by
    // the freshness evaluator). The store strips it on any Verified → Draft
    // transition so a Draft never carries a stale sign-off.
    verification: VerificationProvenanceSchema.optional(),
    // M3: Passenger profiles with standard weights (REQ-AC-006)
    passengerProfiles: z.array(PassengerProfileSchema).default([]),
    weighingReports: z.array(WeighingReportSchema).min(1),
    loadPoints: z.array(LoadPointSchema).max(20),
    certificationCategories: z.array(CertificationCategorySchema).min(1),
    windLimits: z.array(WindLimitSchema).optional(),
    surfaceConditions: z.array(SurfaceConditionSchema).optional(),
    safetyFactors: SafetyFactorsSchema.optional(),
    // The aircraft manual's own wind, surface and slope corrections, entered once per aircraft.
    performanceCorrections: PerformanceCorrectionsSchema.optional(),
    // M3: Supplementary fields (REQ-AD-006, REQ-AD-007)
    costPerHour: finiteNum().nonnegative().optional(),
    fuelCostIncluded: z.boolean().optional(),
    checklistScaffold: z.array(ChecklistScaffoldItemSchema).optional(),
    // M4: Performance profiles fully typed (REQ-AD-008, REQ-AD-009)
    performanceProfiles: z.array(PerformanceProfileSchema).optional(),
    // The POH climb table and the speed it is flown at; both are needed for an obstacle height estimate.
    climbPerformance: ClimbPerformanceSchema.optional(),
    climbSpeed: ClimbSpeedSchema.optional(),
    // Usual fuel figures of this aircraft; they only prefill the pilot's entries.
    usualFuel: UsualFuelSchema.optional(),
    // M3.5: Powertrain discriminator (REQ-AD-020). Legacy combustion-only
    // profiles omit this field and default to 'combustion' on parse, so
    // IndexedDB records persisted before electric support remain valid
    // without any explicit migration write.
    powertrain: z.enum(['combustion', 'electric']).default('combustion'),
    // M3.5: Battery pack is required when powertrain === 'electric' and
    // forbidden otherwise. The presence / absence constraint is enforced in
    // the superRefine below so the Zod error surface is one level up from
    // a field-level "missing" message.
    batteryPack: BatteryPackSchema.optional(),
  })
  .superRefine((data, ctx) => {
    const fuelTankCount = data.loadPoints.filter((lp) => lp.fuelTank !== null).length
    if (fuelTankCount > 10) {
      ctx.addIssue({
        code: 'custom',
        message: 'TOO_MANY_FUEL_TANKS',
        path: ['loadPoints'],
      })
    }

    data.loadPoints.forEach((lp, i) => {
      const hasArm = lp.arm !== null
      const hasLookup = lp.armLookup.length > 0

      // Retain an explicit missing lookup-fuel unit for source-based correction.
      // Calculation validation still requires a supported unit before using this tank.
      if (lp.unit === '' && !(lp.fuelTank !== null && !hasArm && hasLookup)) {
        ctx.addIssue({
          code: 'custom',
          message: 'REQUIRED',
          path: ['loadPoints', i, 'unit'],
        })
      }

      if (!hasArm && !hasLookup) {
        ctx.addIssue({
          code: 'custom',
          message: 'REQUIRED',
          path: ['loadPoints', i, 'arm'],
        })
      } else if (hasArm && hasLookup) {
        ctx.addIssue({
          code: 'custom',
          message: 'NOT_ALLOWED',
          path: ['loadPoints', i, 'arm'],
        })
      }

      if (lp.kind !== undefined && (lp.kind === 'fuel') !== (lp.fuelTank !== null)) {
        ctx.addIssue({
          code: 'custom',
          message: 'STATION_KIND_MISMATCH',
          path: ['loadPoints', i, 'kind'],
        })
      }
    })

    // Powertrain / BatteryPack consistency. Deliberately modelled via
    // superRefine rather than a Zod discriminated union so the rest of
    // AircraftProfile's sprawling optional surface (performanceProfiles,
    // windLimits, …) doesn't have to be duplicated across both branches.
    if (data.powertrain === 'electric') {
      if (!data.batteryPack) {
        ctx.addIssue({
          code: 'custom',
          message: 'BATTERY_PACK_REQUIRED_FOR_ELECTRIC',
          path: ['batteryPack'],
        })
      } else if (data.batteryPack.reserveFloorKwh >= data.batteryPack.usableEnergyKwh) {
        // Reserve must leave a usable working band. Reserve equal to the
        // full pack means the aircraft is always below the operational
        // floor — a configuration error, not a runtime state.
        ctx.addIssue({
          code: 'custom',
          message: 'RESERVE_EXCEEDS_USABLE_ENERGY',
          path: ['batteryPack', 'reserveFloorKwh'],
        })
      }
      // Electric aircraft must not carry fuel tanks — "do
      // not try to fit an electric plane in the classical fuel schema".
      // We surface this as a hard validation so import/export files with
      // mismatched topologies cannot be persisted in a broken state.
      if (fuelTankCount > 0) {
        ctx.addIssue({
          code: 'custom',
          message: 'ELECTRIC_AIRCRAFT_HAS_FUEL_TANK',
          path: ['loadPoints'],
        })
      }
    } else {
      // powertrain === 'combustion': no batteryPack allowed.
      if (data.batteryPack !== undefined) {
        ctx.addIssue({
          code: 'custom',
          message: 'BATTERY_PACK_NOT_ALLOWED_FOR_COMBUSTION',
          path: ['batteryPack'],
        })
      }
    }
  })

export const AircraftProfileSchema = StoredAircraftProfileSchema.superRefine((data, ctx) => {
  if (!isSupportedSourceUnit(data.sourceUnit)) {
    ctx.addIssue({ code: 'custom', message: 'UNSUPPORTED_SOURCE_UNIT: use kg or lb, optionally with -m, -in or -ft', path: ['sourceUnit'] })
  }
})

export type AircraftProfile = z.infer<typeof AircraftProfileSchema>
export type AircraftProfileLoadPoint = z.infer<typeof LoadPointSchema>
export type AircraftProfileFuelTankExtension = z.infer<typeof FuelTankExtensionSchema>
export type AircraftProfileCertificationCategory = z.infer<typeof CertificationCategorySchema>
export type AircraftProfileWeighingReport = z.infer<typeof WeighingReportSchema>
export type AircraftProfileWindLimit = z.infer<typeof WindLimitSchema>
export type AircraftProfileSurfaceCondition = z.infer<typeof SurfaceConditionSchema>
export type AircraftProfileSafetyFactors = z.infer<typeof SafetyFactorsSchema>
// M3 types
export type AircraftProfileStatus = z.infer<typeof AircraftProfileSchema>['status']
export type AircraftProfileUsualFuel = z.infer<typeof UsualFuelSchema>
export type AircraftProfilePassengerProfile = z.infer<typeof PassengerProfileSchema>
export type AircraftProfileChecklistScaffoldItem = z.infer<typeof ChecklistScaffoldItemSchema>
// M4 types
export type AircraftProfilePerformanceProfile = z.infer<typeof PerformanceProfileSchema>
export type AircraftProfileClimbPerformance = z.infer<typeof ClimbPerformanceSchema>
export type AircraftProfileClimbSpeed = z.infer<typeof ClimbSpeedSchema>
export type AircraftProfilePerformanceDataPoint = z.infer<typeof PerformanceDataPointSchema>
// M3.5 types — powertrain discriminator + battery pack
export type AircraftProfilePowertrain = z.infer<typeof AircraftProfileSchema>['powertrain']
export type AircraftProfileBatteryPack = z.infer<typeof BatteryPackSchema>
// v0.4 type — verification provenance (REQ-AC-007)
export type AircraftProfileVerification = z.infer<typeof VerificationProvenanceSchema>
export type AircraftProfilePerformanceCorrections = z.infer<typeof PerformanceCorrectionsSchema>
export type AircraftProfilePhaseCorrections = z.infer<typeof PhaseCorrectionsSchema>
export type AircraftProfileCorrectionRule = z.infer<typeof CorrectionRuleSchema>
export type AircraftProfileSurfaceCorrection = z.infer<typeof SurfaceCorrectionSchema>
