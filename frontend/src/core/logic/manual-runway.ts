import { z } from 'zod'
import { ambiguousCommaMessage, parseDecimalNumber } from './decimal-text'
import { FT_TO_M } from './unit-conversion-constants'

/**
 * Pilot-declared runway inputs. Pure validation, normalization and storage-record
 * recovery; runway assessment and airport-data lookup are separate concerns.
 */

export const RUNWAY_LENGTH_UNITS = ['m', 'ft'] as const
export const FIELD_ELEVATION_UNITS = ['m', 'ft'] as const
export type RunwayLengthUnit = (typeof RUNWAY_LENGTH_UNITS)[number]
export type FieldElevationUnit = (typeof FIELD_ELEVATION_UNITS)[number]

export const SURFACE_TYPES = ['paved', 'unpaved', 'grass'] as const
export type SurfaceType = (typeof SURFACE_TYPES)[number]

/** Condition lists follow REQ-AP-004 (paved) and REQ-AP-008 (grass/unpaved). */
export const SURFACE_CONDITIONS = {
  paved: [
    { value: 'dry', label: 'Dry' },
    { value: 'wet', label: 'Wet' },
    { value: 'standing-water', label: 'Standing water' },
    { value: 'slush', label: 'Slush' },
    { value: 'snow', label: 'Snow' },
    { value: 'ice', label: 'Ice' },
  ],
  grass: [
    { value: 'dry-short-grass', label: 'Dry (short grass ≤3 cm)' },
    { value: 'long-grass', label: 'Long grass (>3–8 cm)' },
    { value: 'wet-grass', label: 'Wet' },
    { value: 'soft-ground', label: 'Soft ground' },
    { value: 'damaged-turf', label: 'Damaged turf' },
    { value: 'snow-ice', label: 'Snow / ice' },
  ],
  unpaved: [
    { value: 'wet-unpaved', label: 'Wet' },
    { value: 'dry-short-grass', label: 'Dry (short grass ≤3 cm)' },
    { value: 'long-grass', label: 'Long grass (>3–8 cm)' },
    { value: 'wet-soft-ground', label: 'Wet / soft ground' },
    { value: 'damaged-turf', label: 'Damaged turf' },
    { value: 'snow-ice', label: 'Snow / ice' },
  ],
} as const satisfies Record<SurfaceType, readonly { value: string; label: string }[]>
export type SurfaceCondition = (typeof SURFACE_CONDITIONS)[SurfaceType][number]['value']

/** Paved conditions (and grass snow) whose FSM 3/75 row (6a-6c) is defined only for a stated depth; the depth is never inferred. */
export const DEPTH_CONDITIONS = ['standing-water', 'slush', 'snow'] as const
/** Snow rows 6b/6c differ by snow type, which the pilot selects explicitly. */
export const SNOW_TYPES = [
  { value: 'normal-moist', label: 'Normal / moist' },
  { value: 'powder', label: 'Powder' },
] as const
export type SnowType = (typeof SNOW_TYPES)[number]['value']
export function isSnowCondition(type: string, condition: string): boolean {
  return (type === 'paved' && condition === 'snow') || (type === 'grass' && condition === 'snow-ice')
}
export const MAX_FSM_DEPTH_CM = 1
export function isDepthCondition(type: string, condition: string): boolean {
  return isSnowCondition(type, condition) || (type === 'paved' && (DEPTH_CONDITIONS as readonly string[]).includes(condition))
}

/** Grass condition whose FSM 3/75 row (5b) is defined only for damp ground, which the source separates from puddles by a thumb test. */
export const DAMP_GRASS_CONDITION = 'wet-grass'
export const DAMP_GRASS_THUMB_TEST = 'Bei Daumendruck auf nacktem Boden bleibt ein Feuchtigkeitfilm auf dem Finger zurück.'
export function isDampGrassCondition(type: string, condition: string): boolean {
  return type === 'grass' && condition === DAMP_GRASS_CONDITION
}

export const MAX_AERODROME_LENGTH = 40
export const ICAO_INDICATOR = /^[A-Z]{4}$/
/** Raw input check: exactly four ASCII letters, tested before any case mapping (Unicode toUpperCase turns "ßab" into "SSAB"). */
const ICAO_RAW_INPUT = /^[A-Za-z]{4}$/
/** Normalise typed text to an ICAO indicator, or null when it is not exactly four ASCII letters. Never derives a code via Unicode case mapping. */
export function normalizeIcaoInput(text: string): string | null {
  const raw = text.trim()
  return ICAO_RAW_INPUT.test(raw) ? raw.toUpperCase() : null
}
export const MAX_DESIGNATOR_LENGTH = 20
export const MAX_AIRPORT_NAME_LENGTH = 60
/** Upper bound for a declared slope; anything steeper is far outside a usable runway and is more likely a typo. */
export const MAX_DECLARED_SLOPE_PERCENT = 20
export const SLOPE_DIRECTIONS = ['up', 'down'] as const
/** The reference the pilot's runway heading is stated in; a missing choice means "not stated". */
export const HEADING_REFERENCES = ['true', 'magnetic'] as const
export type HeadingReference = (typeof HEADING_REFERENCES)[number]
export const VARIATION_DIRECTIONS = ['E', 'W'] as const
/** Variation beyond this is a typo, not a place on a usable runway. */
export const MAX_MAGNETIC_VARIATION_DEGREES = 90
export type SlopeDirection = (typeof SLOPE_DIRECTIONS)[number]

export const OBSTACLE_LENGTH_UNITS = ['ft', 'm'] as const
/** Height is stated either above the aerodrome elevation or above mean sea level; the pilot says which. */
export const OBSTACLE_HEIGHT_REFERENCES = ['aerodrome', 'amsl'] as const
export type ObstacleHeightReference = (typeof OBSTACLE_HEIGHT_REFERENCES)[number]
export const MAX_RUNWAY_OBSTACLES = 20
export const MAX_OBSTACLE_DESCRIPTION_LENGTH = 80
const OBSTACLE_ID = /^[A-Za-z0-9_-]{1,64}$/

/** One obstacle row of the form; text only, so an empty field can never become zero. */
export type ObstacleDraft = {
  /** Stable row key; never shown. */
  id: string
  description: string
  height: string
  heightUnit: string
  heightReference: string
  /** Distance from the end of TODA (TORA when no TODA is declared) in the take-off direction. */
  distance: string
  distanceUnit: string
  source: string
}
export type ObstacleField = Exclude<keyof ObstacleDraft, 'id'>
export type ObstacleErrors = Record<string, Partial<Record<ObstacleField, string>>>

/** Raw form state: every field is text so an empty field can never become zero. */
export type ManualRunwayDraft = {
  /** ICAO location indicator, four letters A–Z; blank only while `noIcao` is chosen. */
  icao: string
  /** Pilot's explicit choice for a strip without an ICAO indicator; the airport name is then required. */
  noIcao: boolean
  /** Full airport name; blank means not declared and is only accepted with an ICAO indicator. */
  airportName: string
  designator: string
  /** Optional pilot-entered runway heading in degrees (1–360); never derived from the designator. */
  heading: string
  /** `true`, `magnetic` or blank (not stated). */
  headingReference: string
  /** Magnetic variation at the aerodrome in degrees; blank means not stated. */
  variation: string
  variationDirection: string
  tora: string
  toraUnit: string
  lda: string
  ldaUnit: string
  /** Optional; blank means no TODA is declared. */
  toda: string
  todaUnit: string
  /** Optional; blank means no ASDA is declared. Shown as declared, never compared. */
  asda: string
  asdaUnit: string
  /** Optional slope magnitude in percent in the direction of the designator; 0 declares a level runway, any other value needs an explicit direction. */
  slope: string
  slopeDirection: string
  fieldElevation: string
  fieldElevationUnit: string
  surfaceType: string
  surfaceCondition: string
  /** Depth in cm; only read for paved standing water, slush and snow and grass snow / ice. Blank means not entered. */
  surfaceDepthCm: string
  /** Only read for paved snow and grass snow / ice. Blank means not selected (on grass: ice or not stated). */
  snowType: string
  /** Pilot's explicit "damp grass, no standing water" confirmation; only read for grass Wet. */
  surfaceDampConfirmed: boolean
  source: string
  effectiveDate: string
  expiryDate: string
  /** Pilot-declared climb-out obstacles; each row is complete or the runway is not saved. */
  obstacles: ObstacleDraft[]
}
export type ManualRunwayField = keyof ManualRunwayDraft

export const EMPTY_MANUAL_RUNWAY_DRAFT: Readonly<ManualRunwayDraft> = Object.freeze({
  icao: '', noIcao: false, airportName: '', designator: '', heading: '', headingReference: '', variation: '', variationDirection: '', tora: '', toraUnit: '', lda: '', ldaUnit: '', toda: '', todaUnit: '', asda: '', asdaUnit: '', slope: '', slopeDirection: '',
  fieldElevation: '', fieldElevationUnit: '', surfaceType: '', surfaceCondition: '', surfaceDepthCm: '', snowType: '', surfaceDampConfirmed: false, source: '', effectiveDate: '', expiryDate: '', obstacles: Object.freeze([]) as unknown as ObstacleDraft[],
})

export function hasManualRunwayDraftContent(draft: ManualRunwayDraft): boolean {
  return draft.noIcao || draft.obstacles.length > 0 || (['icao', 'airportName', 'designator', 'heading', 'headingReference', 'variation', 'variationDirection', 'tora', 'lda', 'toda', 'asda', 'slope', 'slopeDirection', 'fieldElevation', 'surfaceType', 'surfaceCondition', 'surfaceDepthCm', 'snowType', 'source', 'effectiveDate', 'expiryDate'] as const).some((field) => draft[field].trim() !== '')
}

/** Control characters are never part of a runway or aerodrome identity. */
function hasControlCharacter(text: string): boolean {
  return [...text].some((char) => {
    const code = char.codePointAt(0)!
    return code < 0x20 || code === 0x7f
  })
}
function isIdentity(text: string, max: number): boolean {
  return text.length > 0 && text.length <= max && !hasControlCharacter(text)
}
const identity = (max: number) => z.string().refine((text) => text.trim() === text && isIdentity(text, max))
const positiveDistance = z.object({
  value: z.number().finite().positive(),
  unit: z.enum(RUNWAY_LENGTH_UNITS),
}).strict()

const date = z.iso.date()

const obstacleDistance = z.object({ value: z.number().finite().positive(), unit: z.enum(OBSTACLE_LENGTH_UNITS) }).strict()
export const RunwayObstacleSchema = z.object({
  id: z.string().regex(OBSTACLE_ID),
  description: identity(MAX_OBSTACLE_DESCRIPTION_LENGTH),
  height: obstacleDistance.extend({ reference: z.enum(OBSTACLE_HEIGHT_REFERENCES) }).strict(),
  distance: obstacleDistance,
  source: identity(200).optional(),
}).strict()
export type RunwayObstacle = {
  id: string
  description: string
  height: { value: number; unit: 'ft' | 'm'; reference: ObstacleHeightReference }
  distance: { value: number; unit: 'ft' | 'm' }
  source?: string
}

const runwayShape = z.object({
  aerodrome: identity(MAX_AERODROME_LENGTH),
  airportName: identity(MAX_AIRPORT_NAME_LENGTH).optional(),
  designator: identity(MAX_DESIGNATOR_LENGTH),
  heading: z.number().finite().min(1).max(360).optional(),
  headingReference: z.enum(HEADING_REFERENCES).optional(),
  magneticVariation: z.object({
    degrees: z.number().finite().min(0).max(MAX_MAGNETIC_VARIATION_DEGREES),
    direction: z.enum(VARIATION_DIRECTIONS),
  }).strict().optional(),
  tora: positiveDistance,
  lda: positiveDistance,
  toda: positiveDistance.optional(),
  asda: positiveDistance.optional(),
  slope: z.object({
    percent: z.number().finite().min(0).max(MAX_DECLARED_SLOPE_PERCENT),
    direction: z.enum(SLOPE_DIRECTIONS),
  }).strict().optional(),
  fieldElevation: z.object({
    value: z.number().finite(),
    unit: z.enum(FIELD_ELEVATION_UNITS),
  }).strict(),
  source: identity(200).optional(),
  effectiveDate: date.optional(),
  expiryDate: date.optional(),
  obstacles: z.array(RunwayObstacleSchema).min(1).max(MAX_RUNWAY_OBSTACLES).refine((list) => new Set(list.map((item) => item.id)).size === list.length, { message: 'Obstacle ids must be unique.' }).optional(),
  surface: z.object({
    type: z.enum(SURFACE_TYPES),
    condition: z.string(),
    depthCm: z.number().finite().positive().optional(),
    snowType: z.enum(['normal-moist', 'powder']).optional(),
    dampConfirmed: z.literal(true).optional(),
  }).strict().refine(
    (surface) => SURFACE_CONDITIONS[surface.type].some((option) => option.value === surface.condition),
    { message: 'Surface condition does not belong to the surface type.' },
  ).refine(
    (surface) => surface.depthCm === undefined || isDepthCondition(surface.type, surface.condition),
    { message: 'A depth belongs only to paved standing water, slush or snow, or to grass snow / ice.' },
  ).refine(
    (surface) => surface.snowType === undefined || isSnowCondition(surface.type, surface.condition),
    { message: 'A snow type belongs only to paved snow or grass snow / ice.' },
  ).refine(
    (surface) => surface.dampConfirmed === undefined || isDampGrassCondition(surface.type, surface.condition),
    { message: 'A damp-grass confirmation belongs only to grass Wet.' },
  ),
}).strict()

/** Version-6 runway shape: the aerodrome was free text. Kept to migrate older records. */
export const LegacyAerodromeRunwaySchema = runwayShape

export const ManualRunwaySchema = runwayShape.extend({
  icao: z.string().regex(ICAO_INDICATOR).optional(),
  needsReview: z.literal(true).optional(),
  weatherStation: z.string().regex(ICAO_INDICATOR).optional(),
}).strict().refine(
  (runway) => runway.weatherStation === undefined || runway.weatherStation !== runway.icao,
  { message: 'The weather station is another one than the aerodrome.' },
).refine(
  (runway) => runway.icao !== undefined ? runway.aerodrome === runway.icao && !runway.needsReview : runway.needsReview === true || (runway.airportName !== undefined && runway.aerodrome === runway.airportName),
  { message: 'The aerodrome is the ICAO indicator, or the airport name when there is none.' },
)
export type ManualRunway = {
  /** Display and identity label: the ICAO indicator, else the airport name (else the unreviewed legacy text). */
  aerodrome: string
  /** Validated ICAO location indicator; the only key for automatic weather matching. */
  icao?: string
  /** A migrated record whose old aerodrome text could not be placed; the pilot must confirm the ICAO choice. */
  needsReview?: true
  airportName?: string
  /**
   * Station the pilot picked for an aerodrome without its own report, stored once per aerodrome.
   * Not part of the runway declaration: no form field, no verification, ignored by `sameManualRunway`.
   */
  weatherStation?: string
  designator: string
  /** Pilot-entered heading in degrees (1–360); absent when not entered. */
  heading?: number
  /** Reference of `heading`; absent means not stated and behaves as missing. */
  headingReference?: HeadingReference
  /** Pilot-declared magnetic variation of the aerodrome; absent means not stated. Unverified. */
  magneticVariation?: { degrees: number; direction: 'E' | 'W' }
  source?: string
  effectiveDate?: string
  expiryDate?: string
  /** Pilot-declared climb-out obstacles for the take-off direction; absent when none are declared. Unverified. */
  obstacles?: RunwayObstacle[]
  tora: { value: number; unit: RunwayLengthUnit }
  lda: { value: number; unit: RunwayLengthUnit }
  /** Declared take-off distance available (clearway included); absent when not declared. */
  toda?: { value: number; unit: RunwayLengthUnit }
  /** Declared accelerate-stop distance available; informational only, never used in a calculation. */
  asda?: { value: number; unit: RunwayLengthUnit }
  /** Declared slope magnitude and direction of the designated runway direction; 0 % is level and its direction is meaningless. Unverified. */
  slope?: { percent: number; direction: SlopeDirection }
  fieldElevation: { value: number; unit: FieldElevationUnit }
  /** `depthCm` is pilot-entered, only for the conditions of `isDepthCondition`, and always > 0. */
  surface: { type: SurfaceType; condition: SurfaceCondition; depthCm?: number; snowType?: SnowType; dampConfirmed?: true }
}

/** Fields introduced in record version 4; earlier versions load with them undeclared. */
const UNDECLARED_IN_V3 = { airportName: true, asda: true, slope: true } as const
const LEGACY_RUNWAY_RECORD_VERSION = 6 as const
export const RUNWAY_VERIFY_FIELDS = ['tora', 'lda', 'toda', 'asda', 'heading', 'slope', 'fieldElevation', 'surface'] as const
export type RunwayVerifyField = typeof RUNWAY_VERIFY_FIELDS[number]
export const MANUAL_RUNWAY_RECORD_VERSION = 9 as const
/** Version 7 had no obstacles and version 8 no weather station; the records are otherwise identical. */
const PREVIOUS_RUNWAY_RECORD_VERSION = 7 as const
const STATIONLESS_RUNWAY_RECORD_VERSION = 8 as const
const RecordV6Schema = z.object({
  schemaVersion: z.literal(LEGACY_RUNWAY_RECORD_VERSION),
  savedAt: z.iso.datetime(),
  runway: LegacyAerodromeRunwaySchema,
  verification: z.object({ verifiedAt: z.iso.datetime(), savedAt: z.iso.datetime() }).strict().optional(),
  verifiedFields: z.partialRecord(z.enum(RUNWAY_VERIFY_FIELDS), z.iso.datetime()).optional(),
  weatherSurface: z.union([
    z.object({ station: z.string().regex(/^[A-Z]{4}$/), time: z.iso.datetime(), source: z.literal('manual METAR').optional() }).strict(),
    z.object({ station: z.string().regex(/^[A-Z]{4}$/), time: z.iso.datetime(), source: z.literal('TAF'), validFrom: z.iso.datetime(), validTo: z.iso.datetime() }).strict(),
  ]).optional(),
}).strict()
export const ManualRunwayRecordSchema = RecordV6Schema.extend({ schemaVersion: z.literal(MANUAL_RUNWAY_RECORD_VERSION), runway: ManualRunwaySchema })
export type ManualRunwayRecord = {
  schemaVersion: typeof MANUAL_RUNWAY_RECORD_VERSION
  savedAt: string
  runway: ManualRunway
  /** Pilot confirmation against the entered source; valid only for the record whose `savedAt` it names. */
  verification?: { verifiedAt: string; savedAt: string }
  verifiedFields?: Partial<Record<RunwayVerifyField, string>>
  weatherSurface?: { station: string; time: string; source?: 'TAF' | 'manual METAR'; validFrom?: string; validTo?: string }
}

export type ManualRunwayValidation =
  | { status: 'valid'; runway: ManualRunway }
  | { status: 'invalid'; errors: Partial<Record<ManualRunwayField, string>>; obstacleErrors: ObstacleErrors }

const parseDecimal = parseDecimalNumber

function isUnit<T extends string>(units: readonly T[], value: string): value is T {
  return (units as readonly string[]).includes(value)
}

function isSurfaceType(value: string): value is SurfaceType {
  return isUnit(SURFACE_TYPES, value)
}

/** Validate every obstacle row; a blank or invalid field rejects the row, never becomes a default. */
export function validateObstacleDrafts(rows: readonly ObstacleDraft[]): { obstacles: RunwayObstacle[]; errors: ObstacleErrors } {
  const errors: ObstacleErrors = {}
  const obstacles: RunwayObstacle[] = []
  for (const row of rows) {
    const rowErrors: Partial<Record<ObstacleField, string>> = {}
    const description = row.description.trim()
    if (!isIdentity(description, MAX_OBSTACLE_DESCRIPTION_LENGTH)) rowErrors.description = `Describe the obstacle (1–${MAX_OBSTACLE_DESCRIPTION_LENGTH} characters).`
    const measure = (field: 'height' | 'distance', unitField: 'heightUnit' | 'distanceUnit', label: string) => {
      const value = parseDecimal(row[field], true)
      if (value === null) rowErrors[field] = ambiguousCommaMessage(row[field], label.toLowerCase()) ?? `Enter the ${label.toLowerCase()} as a decimal number.`
      else if (value <= 0) rowErrors[field] = `${label} must be greater than zero.`
      if (!isUnit(OBSTACLE_LENGTH_UNITS, row[unitField])) rowErrors[unitField] = `Select the ${label.toLowerCase()} unit (ft or m).`
      return value
    }
    const height = measure('height', 'heightUnit', 'Obstacle height')
    if (!isUnit(OBSTACLE_HEIGHT_REFERENCES, row.heightReference)) rowErrors.heightReference = 'Select what the height is measured from: aerodrome elevation or mean sea level.'
    const distance = measure('distance', 'distanceUnit', 'Obstacle distance')
    const source = row.source.trim()
    if (source && !isIdentity(source, 200)) rowErrors.source = 'Enter a source reference of at most 200 characters without control characters.'
    if (Object.keys(rowErrors).length) { errors[row.id] = rowErrors; continue }
    obstacles.push({
      id: row.id,
      description,
      height: { value: height!, unit: row.heightUnit as 'ft' | 'm', reference: row.heightReference as ObstacleHeightReference },
      distance: { value: distance!, unit: row.distanceUnit as 'ft' | 'm' },
      ...(source ? { source } : {}),
    })
  }
  return { obstacles, errors }
}

/** Validate every field and report all failures; never fill a missing value. */
export function validateManualRunway(draft: ManualRunwayDraft): ManualRunwayValidation {
  const errors: Partial<Record<ManualRunwayField, string>> = {}
  const designator = draft.designator.trim()
  const typedIcao = draft.icao.trim()
  const icao = normalizeIcaoInput(typedIcao)
  if (draft.noIcao) {
    if (typedIcao) errors.icao = 'Clear the ICAO indicator or remove the "No ICAO indicator" choice.'
  } else if (icao === null) {
    errors.icao = 'Enter the four-letter ICAO location indicator (A–Z), or choose "No ICAO indicator".'
  }
  if (!isIdentity(designator, MAX_DESIGNATOR_LENGTH)) {
    errors.designator = `Enter a runway designator (1–${MAX_DESIGNATOR_LENGTH} characters).`
  }
  const airportName = draft.airportName.trim()
  if (airportName && !isIdentity(airportName, MAX_AIRPORT_NAME_LENGTH)) {
    errors.airportName = `Enter an airport name of at most ${MAX_AIRPORT_NAME_LENGTH} characters without control characters${draft.noIcao ? '' : ', or leave it blank'}.`
  } else if (draft.noIcao && !airportName) {
    errors.airportName = 'Enter the airport name; it identifies a strip without an ICAO indicator.'
  }
  const heading = draft.heading.trim() === '' ? null : parseDecimal(draft.heading)
  if (draft.heading.trim() !== '' && (heading === null || heading < 1 || heading > 360)) errors.heading = 'Enter the runway heading as a number from 1 to 360 degrees, or leave it blank.'
  const distance = (field: 'tora' | 'lda' | 'toda' | 'asda', unitField: 'toraUnit' | 'ldaUnit' | 'todaUnit' | 'asdaUnit', label: string) => {
    const value = parseDecimal(draft[field], true)
    if (value === null) errors[field] = ambiguousCommaMessage(draft[field], label) ?? `Enter ${label} as a decimal number.`
    else if (value <= 0) errors[field] = `${label} must be greater than zero.`
    if (!isUnit(RUNWAY_LENGTH_UNITS, draft[unitField])) errors[unitField] = `Select the ${label} unit (m or ft).`
    return value
  }
  const tora = distance('tora', 'toraUnit', 'TORA')
  const lda = distance('lda', 'ldaUnit', 'LDA')
  let toda: number | null = null
  if (draft.toda.trim() !== '') {
    toda = distance('toda', 'todaUnit', 'TODA')
  }
  let asda: number | null = null
  if (draft.asda.trim() !== '') {
    asda = distance('asda', 'asdaUnit', 'ASDA')
  } else if (draft.asdaUnit !== '' && !isUnit(RUNWAY_LENGTH_UNITS, draft.asdaUnit)) {
    errors.asdaUnit = 'Select the ASDA unit (m or ft), or leave it blank.'
  }
  let slopePercent: number | null = null
  const slopeText = draft.slope.trim()
  if (slopeText !== '') {
    slopePercent = parseDecimal(slopeText, true)
    if (slopePercent === null) errors.slope = ambiguousCommaMessage(slopeText, 'slope') ?? 'Enter the slope as a decimal number in percent.'
    else if (slopePercent < 0 || slopePercent > MAX_DECLARED_SLOPE_PERCENT) {
      slopePercent = null
      errors.slope = `Enter the slope as a percentage from 0 (level) to ${MAX_DECLARED_SLOPE_PERCENT}; choose the direction separately, or leave it blank.`
    }
    if (slopePercent !== 0 && !isUnit(SLOPE_DIRECTIONS, draft.slopeDirection)) errors.slopeDirection = 'Select whether the runway slopes up or down in the direction of the designator.'
  } else if (draft.slopeDirection !== '') {
    errors.slope = 'Enter the slope percentage for the selected direction, or clear the direction.'
  }
  const level = slopePercent === 0
  const headingReference = draft.headingReference.trim()
  if (headingReference !== '' && !isUnit(HEADING_REFERENCES, headingReference)) errors.headingReference = 'Select true or magnetic, or leave the reference not stated.'
  else if (headingReference !== '' && heading === null) errors.headingReference = 'Enter the runway heading this reference belongs to, or clear the reference.'
  let variation: { degrees: number; direction: 'E' | 'W' } | null = null
  const variationText = draft.variation.trim()
  if (variationText !== '') {
    const degrees = parseDecimal(variationText, true)
    if (degrees === null || degrees < 0 || degrees > MAX_MAGNETIC_VARIATION_DEGREES) errors.variation = ambiguousCommaMessage(variationText, 'magnetic variation') ?? `Enter the magnetic variation as degrees from 0 to ${MAX_MAGNETIC_VARIATION_DEGREES}.`
    else if (degrees !== 0 && !isUnit(VARIATION_DIRECTIONS, draft.variationDirection)) errors.variationDirection = 'Select east (E) or west (W) variation.'
    else if (degrees === 0 || isUnit(VARIATION_DIRECTIONS, draft.variationDirection)) variation = { degrees, direction: isUnit(VARIATION_DIRECTIONS, draft.variationDirection) ? draft.variationDirection : 'E' }
  } else if (draft.variationDirection !== '') {
    errors.variation = 'Enter the variation in degrees for the selected direction, or clear the direction.'
  }
  const elevation = parseDecimal(draft.fieldElevation, true)
  if (elevation === null) errors.fieldElevation = ambiguousCommaMessage(draft.fieldElevation, 'field elevation') ?? 'Enter field elevation as a decimal number (zero and negative values are allowed).'
  if (!isUnit(FIELD_ELEVATION_UNITS, draft.fieldElevationUnit)) errors.fieldElevationUnit = 'Select the field elevation unit (m or ft).'
  const surfaceType = draft.surfaceType
  if (!isSurfaceType(surfaceType)) {
    errors.surfaceType = 'Select the runway surface type.'
    errors.surfaceCondition = 'Select the surface condition.'
  } else if (!SURFACE_CONDITIONS[surfaceType].some((option) => option.value === draft.surfaceCondition)) {
    errors.surfaceCondition = 'Select the surface condition.'
  }
  let depthCm: number | null = null
  if (isDepthCondition(draft.surfaceType, draft.surfaceCondition) && draft.surfaceDepthCm.trim() !== '') {
    depthCm = parseDecimal(draft.surfaceDepthCm)
    if (depthCm === null || depthCm <= 0) {
      depthCm = null
      errors.surfaceDepthCm = 'Enter the depth in cm as a number greater than 0 (use Wet for a damp surface), or leave it blank.'
    }
  }
  let snowType: SnowType | null = null
  if (isSnowCondition(draft.surfaceType, draft.surfaceCondition) && draft.snowType !== '') {
    const match = SNOW_TYPES.find((option) => option.value === draft.snowType)
    if (match) snowType = match.value
    else errors.snowType = 'Select normal / moist or powder snow, or leave it unselected.'
  }
  if (toda !== null && tora !== null && !errors.toda && !errors.todaUnit && !errors.toraUnit) {
    const metres = (value: number, unit: string) => unit === 'ft' ? value * FT_TO_M : value
    if (metres(toda, draft.todaUnit) < metres(tora, draft.toraUnit) - 1e-9) errors.toda = 'TODA cannot be shorter than TORA.'
  }
  const source = draft.source.trim()
  if (source && !isIdentity(source, 200)) errors.source = 'Enter a source reference of at most 200 characters without control characters.'
  for (const field of ['effectiveDate', 'expiryDate'] as const) {
    if (draft[field] && !date.safeParse(draft[field]).success) errors[field] = 'Enter a valid date.'
  }
  if (draft.effectiveDate && draft.expiryDate && draft.effectiveDate > draft.expiryDate) errors.expiryDate = 'Expiry must not precede the effective date.'
  const obstacleResult = validateObstacleDrafts(draft.obstacles)
  if (draft.obstacles.length > MAX_RUNWAY_OBSTACLES) errors.obstacles = `Save at most ${MAX_RUNWAY_OBSTACLES} obstacles per runway.`
  else if (new Set(draft.obstacles.map((row) => row.id)).size !== draft.obstacles.length) errors.obstacles = 'Obstacle rows must be distinct.'
  if (Object.keys(errors).length || Object.keys(obstacleResult.errors).length) return { status: 'invalid', errors, obstacleErrors: obstacleResult.errors }
  const runway = {
    aerodrome: draft.noIcao ? airportName : icao,
    ...(draft.noIcao ? {} : { icao }),
    ...(airportName ? { airportName } : {}),
    designator,
    ...(heading !== null && !errors.heading ? { heading } : {}),
    ...(headingReference !== '' && !errors.headingReference ? { headingReference } : {}),
    ...(variation !== null ? { magneticVariation: variation } : {}),
    ...(source ? { source } : {}),
    ...(draft.effectiveDate ? { effectiveDate: draft.effectiveDate } : {}),
    ...(draft.expiryDate ? { expiryDate: draft.expiryDate } : {}),
    ...(obstacleResult.obstacles.length ? { obstacles: obstacleResult.obstacles } : {}),
    tora: { value: tora!, unit: draft.toraUnit },
    lda: { value: lda!, unit: draft.ldaUnit },
    ...(toda !== null ? { toda: { value: toda, unit: draft.todaUnit } } : {}),
    ...(asda !== null ? { asda: { value: asda, unit: draft.asdaUnit } } : {}),
    ...(slopePercent !== null ? { slope: { percent: slopePercent, direction: level && !isUnit(SLOPE_DIRECTIONS, draft.slopeDirection) ? 'up' : draft.slopeDirection } } : {}),
    fieldElevation: { value: elevation!, unit: draft.fieldElevationUnit },
    surface: { type: surfaceType, condition: draft.surfaceCondition, ...(depthCm !== null ? { depthCm } : {}), ...(snowType !== null ? { snowType } : {}), ...(draft.surfaceDampConfirmed && isDampGrassCondition(draft.surfaceType, draft.surfaceCondition) ? { dampConfirmed: true as const } : {}) },
  }
  // The schema is the single persisted contract; validating here keeps both paths identical.
  const parsed = ManualRunwaySchema.safeParse(runway)
  if (!parsed.success) return { status: 'invalid', errors: { icao: 'Runway inputs could not be validated.' }, obstacleErrors: {} }
  return { status: 'valid', runway: parsed.data as ManualRunway }
}

/** Render the stored original values back into editable text without unit conversion. */
export function draftFromManualRunway(runway: ManualRunway): ManualRunwayDraft {
  return {
    // A record awaiting review starts with neither choice made, so it is not current until resolved.
    icao: runway.icao ?? '',
    noIcao: runway.icao === undefined && !runway.needsReview,
    airportName: runway.airportName ?? '',
    designator: runway.designator,
    heading: runway.heading === undefined ? '' : String(runway.heading),
    headingReference: runway.headingReference ?? '',
    variation: runway.magneticVariation ? String(runway.magneticVariation.degrees) : '',
    variationDirection: runway.magneticVariation?.direction ?? '',
    source: runway.source ?? '',
    effectiveDate: runway.effectiveDate ?? '',
    expiryDate: runway.expiryDate ?? '',
    obstacles: (runway.obstacles ?? []).map((item) => ({
      id: item.id, description: item.description, height: String(item.height.value), heightUnit: item.height.unit, heightReference: item.height.reference,
      distance: String(item.distance.value), distanceUnit: item.distance.unit, source: item.source ?? '',
    })),
    tora: String(runway.tora.value),
    toraUnit: runway.tora.unit,
    lda: String(runway.lda.value),
    ldaUnit: runway.lda.unit,
    toda: runway.toda ? String(runway.toda.value) : '',
    todaUnit: runway.toda?.unit ?? '',
    asda: runway.asda ? String(runway.asda.value) : '',
    asdaUnit: runway.asda?.unit ?? '',
    slope: runway.slope ? String(runway.slope.percent) : '',
    slopeDirection: runway.slope?.direction ?? '',
    fieldElevation: String(runway.fieldElevation.value),
    fieldElevationUnit: runway.fieldElevation.unit,
    surfaceType: runway.surface.type,
    surfaceCondition: runway.surface.condition,
    surfaceDepthCm: runway.surface.depthCm === undefined ? '' : String(runway.surface.depthCm),
    snowType: runway.surface.snowType ?? '',
    surfaceDampConfirmed: runway.surface.dampConfirmed === true,
  }
}

function sameObstacles(a: readonly RunwayObstacle[] = [], b: readonly RunwayObstacle[] = []): boolean {
  return a.length === b.length && a.every((item, index) => {
    const other = b[index]!
    return item.id === other.id && item.description === other.description && item.source === other.source
      && item.height.value === other.height.value && item.height.unit === other.height.unit && item.height.reference === other.height.reference
      && item.distance.value === other.distance.value && item.distance.unit === other.distance.unit
  })
}

export function sameManualRunway(a: ManualRunway, b: ManualRunway): boolean {
  return a.aerodrome === b.aerodrome && a.icao === b.icao && a.needsReview === b.needsReview && a.designator === b.designator && a.heading === b.heading && a.headingReference === b.headingReference && a.magneticVariation?.degrees === b.magneticVariation?.degrees && a.magneticVariation?.direction === b.magneticVariation?.direction && a.airportName === b.airportName
    && a.source === b.source && a.effectiveDate === b.effectiveDate && a.expiryDate === b.expiryDate && sameObstacles(a.obstacles, b.obstacles)
    && a.tora.value === b.tora.value && a.tora.unit === b.tora.unit
    && a.lda.value === b.lda.value && a.lda.unit === b.lda.unit
    && a.toda?.value === b.toda?.value && a.toda?.unit === b.toda?.unit
    && a.asda?.value === b.asda?.value && a.asda?.unit === b.asda?.unit
    && a.slope?.percent === b.slope?.percent && (a.slope?.percent === 0 || a.slope?.direction === b.slope?.direction)
    && a.fieldElevation.value === b.fieldElevation.value && a.fieldElevation.unit === b.fieldElevation.unit
    && a.surface.type === b.surface.type && a.surface.condition === b.surface.condition
    && a.surface.depthCm === b.surface.depthCm && a.surface.snowType === b.surface.snowType && a.surface.dampConfirmed === b.surface.dampConfirmed
}

export type NormalizedManualRunway = {
  toraM: number
  ldaM: number
  /** Present only when a TODA was declared. */
  todaM?: number
  fieldElevationM: number
  fieldElevationFt: number
}

/**
 * Normalized copies for display and future comparison; the original values stay authoritative.
 * International foot, NIST SP 811 Appendix B.9: 1 ft = 0.3048 m exactly.
 * Field elevation is geometric; it is never a pressure altitude.
 */
export function normalizeManualRunway(runway: ManualRunway): NormalizedManualRunway | null {
  const metres = (value: number, unit: 'm' | 'ft') => unit === 'ft' ? value * FT_TO_M : value
  const elevationM = metres(runway.fieldElevation.value, runway.fieldElevation.unit)
  const normalized = {
    toraM: metres(runway.tora.value, runway.tora.unit),
    ldaM: metres(runway.lda.value, runway.lda.unit),
    ...(runway.toda ? { todaM: metres(runway.toda.value, runway.toda.unit) } : {}),
    fieldElevationM: elevationM,
    fieldElevationFt: runway.fieldElevation.unit === 'ft' ? runway.fieldElevation.value : elevationM / FT_TO_M,
  }
  if (Object.values(normalized).some((value) => !Number.isFinite(value))) return null
  if (normalized.toraM <= 0 || normalized.ldaM <= 0) return null
  return normalized
}

export function createManualRunwayRecord(runway: ManualRunway, savedAt: Date): ManualRunwayRecord {
  return { schemaVersion: MANUAL_RUNWAY_RECORD_VERSION, savedAt: savedAt.toISOString(), runway }
}

export type RunwayVerification = { state: 'unverified' } | { state: 'verified'; verifiedAt: string } | { state: 'expired'; verifiedAt: string }

export function runwayFieldVerified(record: ManualRunwayRecord, field: RunwayVerifyField, today: string): boolean {
  return runwayFreshness(record.runway, today) !== 'expired' && !!record.verifiedFields?.[field]
}

export function runwayVerification(record: ManualRunwayRecord, today: string): RunwayVerification {
  const fields = RUNWAY_VERIFY_FIELDS.filter(field => record.runway[field] !== undefined)
  const times = fields.map(field => record.verifiedFields?.[field])
  if (times.some(time => !time)) return { state: 'unverified' }
  const verifiedAt = (times as string[]).reduce((latest, time) => time > latest ? time : latest)
  return runwayFreshness(record.runway, today) === 'expired' ? { state: 'expired', verifiedAt } : { state: 'verified', verifiedAt }
}

export function canVerifyRunway(record: ManualRunwayRecord, today: string): boolean {
  return !!record.runway.source?.trim() && runwayFreshness(record.runway, today) !== 'expired' && runwayVerification(record, today).state === 'unverified'
}

export function verifyManualRunwayRecord(record: ManualRunwayRecord, verifiedAt: Date, field?: RunwayVerifyField): ManualRunwayRecord {
  const fields = field ? [field] : RUNWAY_VERIFY_FIELDS.filter(key => record.runway[key] !== undefined)
  const verifiedFields = { ...record.verifiedFields }
  for (const key of fields) verifiedFields[key] = verifiedAt.toISOString()
  return { ...record, verifiedFields }
}

export type ManualRunwayRecovery =
  | { status: 'empty' }
  | { status: 'loaded'; record: ManualRunwayRecord }
  | { status: 'corrupt' }
  | { status: 'unsupported-version'; schemaVersion: number }

/**
 * Version 6 stored one free-text aerodrome. A four-letter alphabetic value becomes the ICAO
 * indicator; other text moves to the airport name when that is empty. When both exist the
 * old text stays as the label and the record is flagged, so nothing is lost or guessed.
 * Distances, surface and verification are untouched.
 */
function migrateAerodrome(runway: z.infer<typeof LegacyAerodromeRunwaySchema>) {
  const icao = normalizeIcaoInput(runway.aerodrome)
  if (icao !== null) return { ...runway, aerodrome: icao, icao }
  if (runway.airportName === undefined) return { ...runway, airportName: runway.aerodrome }
  return { ...runway, needsReview: true as const }
}

/** Recover a stored record; anything not exactly matching the versioned contract is not used. */
export function recoverManualRunwayRecord(raw: string | null): ManualRunwayRecovery {
  if (raw === null) return { status: 'empty' }
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return { status: 'corrupt' }
  }
  if (typeof value === 'object' && value !== null && 'schemaVersion' in value) {
    const version = (value as { schemaVersion: unknown }).schemaVersion
    if (typeof version === 'number' && Number.isInteger(version) && version > MANUAL_RUNWAY_RECORD_VERSION) {
      return { status: 'unsupported-version', schemaVersion: version }
    }
  }
  if (typeof value === 'object' && value !== null && 'schemaVersion' in value && value.schemaVersion === 1) {
    const legacy = z.object({ schemaVersion: z.literal(1), savedAt: z.iso.datetime(), runway: LegacyAerodromeRunwaySchema.omit({ effectiveDate: true, expiryDate: true, source: true, ...UNDECLARED_IN_V3 }) }).strict().safeParse(value)
    if (!legacy.success) return { status: 'corrupt' }
    value = { ...legacy.data, schemaVersion: LEGACY_RUNWAY_RECORD_VERSION }
  }
  if (typeof value === 'object' && value !== null && 'schemaVersion' in value && value.schemaVersion === 2) {
    const legacy = z.object({ schemaVersion: z.literal(2), savedAt: z.iso.datetime(), runway: LegacyAerodromeRunwaySchema.omit(UNDECLARED_IN_V3) }).strict().safeParse(value)
    if (!legacy.success) return { status: 'corrupt' }
    value = { ...legacy.data, schemaVersion: LEGACY_RUNWAY_RECORD_VERSION }
  }
  if (typeof value === 'object' && value !== null && 'schemaVersion' in value && value.schemaVersion === 3) {
    const legacy = z.object({ schemaVersion: z.literal(3), savedAt: z.iso.datetime(), runway: LegacyAerodromeRunwaySchema.omit(UNDECLARED_IN_V3), weatherSurface: ManualRunwayRecordSchema.shape.weatherSurface }).strict().safeParse(value)
    if (!legacy.success) return { status: 'corrupt' }
    value = { ...legacy.data, schemaVersion: LEGACY_RUNWAY_RECORD_VERSION }
  }
  if (typeof value === 'object' && value !== null && 'schemaVersion' in value && value.schemaVersion === 4) {
    const legacy = z.object({ schemaVersion: z.literal(4), savedAt: z.iso.datetime(), runway: LegacyAerodromeRunwaySchema, weatherSurface: ManualRunwayRecordSchema.shape.weatherSurface }).strict().safeParse(value)
    if (!legacy.success) return { status: 'corrupt' }
    value = { ...legacy.data, schemaVersion: LEGACY_RUNWAY_RECORD_VERSION }
  }
  if (typeof value === 'object' && value !== null && 'schemaVersion' in value && value.schemaVersion === 5) {
    const legacy = RecordV6Schema.omit({ verifiedFields: true }).extend({ schemaVersion: z.literal(5) }).safeParse(value)
    if (!legacy.success) return { status: 'corrupt' }
    const { verification, ...rest } = legacy.data
    const verifiedFields = verification?.savedAt === rest.savedAt
      ? Object.fromEntries(RUNWAY_VERIFY_FIELDS.filter(field => rest.runway[field] !== undefined).map(field => [field, verification.verifiedAt])) : {}
    value = { ...rest, schemaVersion: LEGACY_RUNWAY_RECORD_VERSION, verifiedFields }
  }
  if (typeof value === 'object' && value !== null && 'schemaVersion' in value && value.schemaVersion === LEGACY_RUNWAY_RECORD_VERSION) {
    const legacy = RecordV6Schema.safeParse(value)
    if (!legacy.success) return { status: 'corrupt' }
    value = { ...legacy.data, schemaVersion: PREVIOUS_RUNWAY_RECORD_VERSION, runway: migrateAerodrome(legacy.data.runway) }
  }
  if (typeof value === 'object' && value !== null && 'schemaVersion' in value && (value.schemaVersion === PREVIOUS_RUNWAY_RECORD_VERSION || value.schemaVersion === STATIONLESS_RUNWAY_RECORD_VERSION)) {
    const legacy = RecordV6Schema.extend({ schemaVersion: z.union([z.literal(PREVIOUS_RUNWAY_RECORD_VERSION), z.literal(STATIONLESS_RUNWAY_RECORD_VERSION)]), runway: ManualRunwaySchema }).safeParse(value)
    if (!legacy.success || legacy.data.runway.weatherStation !== undefined) return { status: 'corrupt' }
    value = { ...legacy.data, schemaVersion: MANUAL_RUNWAY_RECORD_VERSION }
  }
  const parsed = ManualRunwayRecordSchema.safeParse(value)
  if (parsed.success && parsed.data.verification && parsed.data.verification.savedAt !== parsed.data.savedAt) delete parsed.data.verification
  if (!parsed.success || (parsed.data.runway.effectiveDate && parsed.data.runway.expiryDate && parsed.data.runway.effectiveDate > parsed.data.runway.expiryDate)) return { status: 'corrupt' }
  return { status: 'loaded', record: parsed.data as ManualRunwayRecord }
}

export type ManualRunwayDisplay = { toraM: string; ldaM: string; todaM?: string; fieldElevationM: string; fieldElevationFt: string }

/**
 * Available distances round down to 0.1 m so display never overstates them; a tiny
 * tolerance absorbs IEEE-754 artefacts such as 1000 ft × 0.3048 = 304.79999….
 * Elevation is informational and rounds to the nearest 0.1.
 */
export function formatNormalizedManualRunway(normalized: NormalizedManualRunway): ManualRunwayDisplay {
  const down = (value: number) => (Math.floor(value * 10 + 1e-6) / 10).toFixed(1)
  const nearest = (value: number) => {
    const rounded = (Math.round(value * 10) / 10).toFixed(1)
    return rounded === '-0.0' ? '0.0' : rounded
  }
  return {
    toraM: down(normalized.toraM),
    ldaM: down(normalized.ldaM),
    ...(normalized.todaM !== undefined ? { todaM: down(normalized.todaM) } : {}),
    fieldElevationM: nearest(normalized.fieldElevationM),
    fieldElevationFt: nearest(normalized.fieldElevationFt),
  }
}

/** Date-only assessment; an AIRAC boundary does not expire a record. */
export function runwayFreshness(runway: Pick<ManualRunway, 'effectiveDate' | 'expiryDate'>, today: string): 'unknown' | 'not-yet-effective' | 'expired' | 'within-declared-dates' {
  if (!date.safeParse(today).success ||
      (runway.effectiveDate && !date.safeParse(runway.effectiveDate).success) ||
      (runway.expiryDate && !date.safeParse(runway.expiryDate).success) ||
      (runway.effectiveDate && runway.expiryDate && runway.effectiveDate > runway.expiryDate)) return 'unknown'
  if (runway.effectiveDate && today < runway.effectiveDate) return 'not-yet-effective'
  if (runway.expiryDate && today > runway.expiryDate) return 'expired'
  if (runway.effectiveDate && runway.expiryDate) return 'within-declared-dates'
  return 'unknown'
}

/** Days to the pilot-declared effective date, not a source-currency verdict. */
export function daysToDeclaredEffect(runway: Pick<ManualRunway, 'effectiveDate'>, checkDate: string): number | null {
  if (!runway.effectiveDate || !date.safeParse(runway.effectiveDate).success || !date.safeParse(checkDate).success) return null
  return (Date.parse(`${runway.effectiveDate}T00:00:00Z`) - Date.parse(`${checkDate}T00:00:00Z`)) / 86400000
}

/** Days to the pilot-declared inclusive expiry, not a source-currency verdict. */
export function daysToDeclaredExpiry(runway: Pick<ManualRunway, 'expiryDate'>, checkDate: string): number | null {
  if (!runway.expiryDate || !date.safeParse(runway.expiryDate).success || !date.safeParse(checkDate).success) return null
  return (Date.parse(`${runway.expiryDate}T00:00:00Z`) - Date.parse(`${checkDate}T00:00:00Z`)) / 86400000
}

/** Calendar dates within EUROCONTROL's published 2020–2028 schedule. */
export function airacCycleStart(today: string): string | null {
  if (!date.safeParse(today).success || today < '2020-01-02' || today > '2028-12-21') return null
  const anchor = Date.UTC(2026, 9, 29)
  const day = Date.parse(`${today}T00:00:00Z`)
  return new Date(anchor + Math.floor((day - anchor) / (28 * 86400000)) * 28 * 86400000).toISOString().slice(0, 10)
}

/**
 * AIRAC cycles between the cycle containing the record's save date (UTC) and the check
 * date. Calendar arithmetic only: it says how old the stored declaration is, not whether
 * it is superseded. Null when either date lies outside the published schedule or the
 * record was saved after the check date.
 */
export function airacCyclesSinceSave(savedAt: string, checkDate: string): number | null {
  const saved = airacCycleStart(savedAt.slice(0, 10))
  const check = airacCycleStart(checkDate)
  if (!saved || !check || checkDate < savedAt.slice(0, 10)) return null
  return (Date.parse(`${check}T00:00:00Z`) - Date.parse(`${saved}T00:00:00Z`)) / (28 * 86400000)
}

/** Pilot-facing wording; 0 and unknown are kept distinct and neither verifies the record. */
export function describeAiracAge(cycles: number | null): string {
  if (cycles === null) return 'Unknown (date outside the published AIRAC schedule or before the save date); no staleness verdict'
  if (cycles === 0) return 'Saved in the current AIRAC cycle; source currency remains unverified'
  return `${cycles} AIRAC cycle${cycles === 1 ? '' : 's'} since saved; the declaration may be superseded, re-verify against the current AIP`
}
