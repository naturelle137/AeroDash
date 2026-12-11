/**
 * LBA FSM 3/75 take-off estimate, used only when no aircraft manual supplies the corrections.
 * P1 Safety Core: pure TypeScript.
 *
 * The source states percentages for the whole distance to 15 m; AeroDash adapts them as follows, always
 * towards longer distances, and never claims the source validates this reading:
 * - Slope (+10 % per +1 % uphill) and the grass surcharges (dry short grass +20 %; long grass +20 % then +20 %;
 *   damaged turf +20 % then +10 %) are applied to the ground roll only, slope first, then the surface,
 *   as chained multipliers. The airborne part is unchanged.
 * - The source's dry-paved baseline is not credited: dry paved adds nothing, so a POH table already
 *   flown on grass is never reduced.
 * - Downhill slope and headwind are not credited. The source gives no take-off headwind credit and no
 *   slope range; a tailwind has no value in the source and cannot be estimated.
 * - Paved standing water and slush (row 6a, +30 %, ground roll only, chained after slope) apply only for an explicit
 *   depth above 0 and at most 1 cm; zero depth is not standing water, and a missing or deeper depth has no row.
 * - Grass Wet (5a then 5b, +20 % then +10 %) applies only after the pilot confirms damp grass without standing water.
 * - Paved snow needs an explicit snow type and depth: normal-moist up to 5 cm (row 6b, +50 %) or powder up to 8 cm
 *   (row 6c, +25 %), ground roll only, chained after slope. A missing type, zero or deeper depth has no row.
 * - Grass snow needs the same type and depth and compounds 5a (+20 %) before 6b or 6c; ice has no row.
 * - No 15 m to 50 ft conversion is made; wet paved, soft and ice have no unambiguous source row.
 *
 * @see docs/architecture/performance-correction-sources.md
 */

// FSM table values are source-tracked in docs/data_constants/registry.json.
export const FSM_SLOPE_PCT_PER_PCT = 10
/** Surcharges compound ("von Summe n"): grass C 5a is always applied, then 5e (long grass) or 5d (damaged turf). */
export const FSM_SURFACE_SURCHARGES_PCT = {
  'paved:dry': [],
  'unpaved:dry-short-grass': [20],
  'grass:dry-short-grass': [20],
  'unpaved:long-grass': [20, 20],
  'grass:long-grass': [20, 20],
  'unpaved:damaged-turf': [20, 10],
  'paved:standing-water': [30],
  'paved:slush': [30],
  'grass:wet-grass': [20, 10],
  'grass:damaged-turf': [20, 10],
} as const satisfies Record<string, readonly number[]>

/** Source row 6a covers standing water and slush "max 1 cm"; deeper or unstated depth has no row. */
export const FSM_DEPTH_SURFACES = ['paved:standing-water', 'paved:slush'] as const
export const FSM_MAX_DEPTH_CM = 1

/** Rows 6b and 6c: surcharge and maximum depth (cm) per pilot-selected snow type. */
export const FSM_SNOW_ROWS = {
  'normal-moist': { surchargePct: 50, maxDepthCm: 5 },
  powder: { surchargePct: 25, maxDepthCm: 8 },
} as const
/** Row 5b (damp grass) is defined for damp ground only; the pilot's thumb-test confirmation is required, never inferred. */
export const FSM_DAMP_SURFACES = ['grass:wet-grass'] as const

export type FsmTakeoffInput = {
  groundRoll: number
  distanceOver50ft: number
  /** `type:condition` of the declared runway surface, e.g. `unpaved:dry-short-grass`. */
  surface: string
  /** Pilot-entered depth in cm; required for `paved:standing-water` and `paved:slush`, never inferred. */
  depthCm?: number
  /** Pilot-selected snow type; required for `paved:snow` and `grass:snow-ice`, never inferred. */
  snowType?: 'normal-moist' | 'powder'
  /** Pilot confirmed damp grass without standing water; required for `grass:wet-grass`. */
  dampConfirmed?: boolean
  /** Positive headwind, negative tailwind, knots. */
  headwindKt: number
  /** Positive uphill, percent. */
  slopePercent: number
}

export type FsmNotCredited = 'headwind' | 'favourable-slope'

export type FsmTakeoffResult =
  | { status: 'estimated'; groundRoll: number; distanceOver50ft: number; notCredited: FsmNotCredited[] }
  | { status: 'unsupported'; reason: 'tailwind' | 'surface' | 'depth' | 'damp-confirmation' }

export function estimateFsmTakeoff(input: FsmTakeoffInput): FsmTakeoffResult {
  const { groundRoll, distanceOver50ft, headwindKt, slopePercent } = input
  for (const value of [groundRoll, distanceOver50ft, headwindKt, slopePercent]) {
    if (!Number.isFinite(value)) throw new RangeError('FSM estimate inputs must be finite numbers')
  }
  if (groundRoll < 0 || distanceOver50ft < groundRoll) throw new RangeError('Distances must satisfy 0 <= ground roll <= distance over 50 ft')
  if (headwindKt < 0) return { status: 'unsupported', reason: 'tailwind' }
  let surcharges = (FSM_SURFACE_SURCHARGES_PCT as Record<string, readonly number[] | undefined>)[input.surface]
  if (input.surface === 'paved:snow' || input.surface === 'grass:snow-ice') {
    const row = input.snowType === undefined ? undefined : FSM_SNOW_ROWS[input.snowType]
    if (row === undefined || !(Number.isFinite(input.depthCm) && input.depthCm! > 0 && input.depthCm! <= row.maxDepthCm)) {
      return { status: 'unsupported', reason: 'depth' }
    }
    surcharges = input.surface === 'grass:snow-ice' ? [...FSM_SURFACE_SURCHARGES_PCT['grass:dry-short-grass'], row.surchargePct] : [row.surchargePct]
  }
  if (surcharges === undefined) return { status: 'unsupported', reason: 'surface' }

  if ((FSM_DEPTH_SURFACES as readonly string[]).includes(input.surface)
    && !(Number.isFinite(input.depthCm) && input.depthCm! > 0 && input.depthCm! <= FSM_MAX_DEPTH_CM)) {
    return { status: 'unsupported', reason: 'depth' }
  }

  if ((FSM_DAMP_SURFACES as readonly string[]).includes(input.surface) && input.dampConfirmed !== true) {
    return { status: 'unsupported', reason: 'damp-confirmation' }
  }

  const notCredited: FsmNotCredited[] = []
  if (headwindKt > 0) notCredited.push('headwind')
  if (slopePercent < 0) notCredited.push('favourable-slope')
  const slopeFactor = 1 + (Math.max(slopePercent, 0) * FSM_SLOPE_PCT_PER_PCT) / 100
  const roll = surcharges.reduce((sum, pct) => sum * (1 + pct / 100), groundRoll * slopeFactor)
  return { status: 'estimated', groundRoll: roll, distanceOver50ft: roll + (distanceOver50ft - groundRoll), notCredited }
}
