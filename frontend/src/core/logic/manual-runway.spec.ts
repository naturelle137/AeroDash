import { describe, expect, it } from 'vitest'
import {
  EMPTY_MANUAL_RUNWAY_DRAFT,
  MANUAL_RUNWAY_RECORD_VERSION,
  ManualRunwayRecordSchema,
  ManualRunwaySchema,
  createManualRunwayRecord,
  airacCycleStart,
  airacCyclesSinceSave,
  describeAiracAge,
  normalizeIcaoInput,
  runwayFreshness,
  runwayVerification,
  canVerifyRunway,
  verifyManualRunwayRecord,
  daysToDeclaredExpiry,
  daysToDeclaredEffect,
  draftFromManualRunway,
  formatNormalizedManualRunway,
  normalizeManualRunway,
  recoverManualRunwayRecord,
  sameManualRunway,
  SURFACE_CONDITIONS,
  validateManualRunway,
  type ManualRunway,
  type ManualRunwayDraft,
} from './manual-runway'
import { FT_TO_M } from './unit-conversion-constants'

// Synthetic runway; not a real aerodrome or published declaration.
const draft = (patch: Partial<ManualRunwayDraft> = {}): ManualRunwayDraft => ({
  icao: 'TEST', noIcao: false, airportName: '', designator: '09L', heading: '', headingReference: '', variation: '', variationDirection: '', tora: '1000', toraUnit: 'ft', lda: '600', ldaUnit: 'm', toda: '', todaUnit: '', asda: '', asdaUnit: '', slope: '', slopeDirection: '',
  fieldElevation: '-30.48', fieldElevationUnit: 'm', surfaceType: 'unpaved', surfaceCondition: 'long-grass', surfaceDepthCm: '', snowType: '', surfaceDampConfirmed: false, source: '', effectiveDate: '', expiryDate: '', obstacles: [], ...patch,
})
function valid(input: ManualRunwayDraft): ManualRunway {
  const result = validateManualRunway(input)
  if (result.status !== 'valid') throw new Error(JSON.stringify(result.errors))
  return result.runway
}

describe('validateManualRunway', () => {
  it('keeps distinct original TORA/LDA values and explicit units', () => {
    expect(valid(draft({ icao: '  test  ', designator: ' 09L ' }))).toEqual({
      aerodrome: 'TEST', icao: 'TEST', designator: '09L',
      tora: { value: 1000, unit: 'ft' }, lda: { value: 600, unit: 'm' },
      fieldElevation: { value: -30.48, unit: 'm' },
      surface: { type: 'unpaved', condition: 'long-grass' },
    })
  })

  it('reports every missing field of an empty form and never fills defaults', () => {
    const result = validateManualRunway({ ...EMPTY_MANUAL_RUNWAY_DRAFT })
    expect(result.status).toBe('invalid')
    if (result.status !== 'invalid') return
    expect(Object.keys(result.errors).sort()).toEqual([
      'designator', 'fieldElevation', 'fieldElevationUnit', 'icao', 'lda', 'ldaUnit',
      'surfaceCondition', 'surfaceType', 'tora', 'toraUnit',
    ])
  })

  it.each([
    ['tora', ''], ['tora', '   '], ['tora', '0'], ['tora', '-1'], ['tora', '-0'], ['tora', 'NaN'],
    ['tora', 'Infinity'], ['tora', '1e400'], ['tora', '0x10'], ['tora', '12 m'],
    ['lda', ''], ['lda', '0'], ['lda', '-600'], ['lda', 'abc'], ['lda', '-Infinity'],
  ] as const)('rejects %s = %j', (field, value) => {
    const result = validateManualRunway(draft({ [field]: value }))
    expect(result.status === 'invalid' && result.errors[field]).toBeTruthy()
  })

  it.each([
    ['toraUnit', ''], ['toraUnit', 'yd'], ['toraUnit', 'M'], ['ldaUnit', 'km'], ['ldaUnit', ''],
    ['fieldElevationUnit', ''], ['fieldElevationUnit', 'FL'],
  ] as const)('rejects unsupported unit %s = %j', (field, value) => {
    const result = validateManualRunway(draft({ [field]: value }))
    expect(result.status === 'invalid' && result.errors[field]).toBeTruthy()
  })

  it.each(['0', '-0', '-1378', '+12.5', '1.5e3'])('accepts finite field elevation %j, including zero and negative', (value) => {
    expect(valid(draft({ fieldElevation: value })).fieldElevation.value).toBe(Number(value))
  })

  it.each(['', 'NaN', 'Infinity', '1e999', 'ten'])('rejects nonfinite or empty field elevation %j', (value) => {
    const result = validateManualRunway(draft({ fieldElevation: value }))
    expect(result.status === 'invalid' && result.errors.fieldElevation).toBeTruthy()
  })

  it('requires an explicit surface type and a condition belonging to that type', () => {
    for (const patch of [
      { surfaceType: '', surfaceCondition: '' },
      { surfaceType: 'paved', surfaceCondition: '' },
      { surfaceType: 'paved', surfaceCondition: 'long-grass' },
      { surfaceType: 'unpaved', surfaceCondition: 'wet' },
      { surfaceType: 'water', surfaceCondition: 'wet' },
    ]) {
      const result = validateManualRunway(draft(patch))
      expect(result.status === 'invalid' && result.errors.surfaceCondition).toBeTruthy()
    }
    expect(valid(draft({ surfaceType: 'paved', surfaceCondition: 'standing-water' })).surface).toEqual({ type: 'paved', condition: 'standing-water' })
  })

  it('accepts exactly the six paved conditions and requires one', () => {
    const labels = ['Dry', 'Wet', 'Standing water', 'Slush', 'Snow', 'Ice']
    expect(SURFACE_CONDITIONS.paved.map((option) => option.label)).toEqual(labels)
    for (const option of SURFACE_CONDITIONS.paved) {
      expect(valid(draft({ surfaceType: 'paved', surfaceCondition: option.value })).surface.condition).toBe(option.value)
    }
    const missing = validateManualRunway(draft({ surfaceType: 'paved', surfaceCondition: '' }))
    expect(missing.status === 'invalid' && missing.errors.surfaceCondition).toBeTruthy()
  })

  it('requires a listed condition for grass and unpaved runways', () => {
    for (const type of ['grass', 'unpaved'] as const) {
      for (const option of SURFACE_CONDITIONS[type]) {
        expect(valid(draft({ surfaceType: type, surfaceCondition: option.value })).surface).toEqual({ type, condition: option.value })
      }
      const missing = validateManualRunway(draft({ surfaceType: type, surfaceCondition: '' }))
      expect(missing.status === 'invalid' && missing.errors.surfaceCondition).toBeTruthy()
    }
    expect(SURFACE_CONDITIONS.grass.map((option) => option.label)).toEqual([
      'Dry (short grass ≤3 cm)', 'Long grass (>3–8 cm)', 'Wet', 'Soft ground', 'Damaged turf', 'Snow / ice',
    ])
  })

  describe('explicit snow type and depth for grass snow / ice', () => {
    const grass = (patch: Partial<ManualRunwayDraft>) => draft({ surfaceType: 'grass', surfaceCondition: 'snow-ice', ...patch })
    it('stores both, restores them and still loads a record without them', () => {
      const runway = valid(grass({ snowType: 'powder', surfaceDepthCm: '7,5' }))
      expect(runway.surface).toEqual({ type: 'grass', condition: 'snow-ice', depthCm: 7.5, snowType: 'powder' })
      expect(ManualRunwaySchema.parse(JSON.parse(JSON.stringify(runway))).surface).toEqual(runway.surface)
      expect(draftFromManualRunway(runway)).toMatchObject({ snowType: 'powder', surfaceDepthCm: '7.5' })
      const bare = valid(grass({}))
      expect(ManualRunwaySchema.parse(bare).surface).toEqual({ type: 'grass', condition: 'snow-ice' })
      expect(draftFromManualRunway(bare)).toMatchObject({ snowType: '', surfaceDepthCm: '' })
      expect(sameManualRunway(runway, bare)).toBe(false)
    })
    it('rejects a zero depth and drops both for unpaved snow / ice', () => {
      const zero = validateManualRunway(grass({ surfaceDepthCm: '0' }))
      expect(zero.status === 'invalid' && zero.errors.surfaceDepthCm).toBeTruthy()
      expect(valid(grass({ surfaceType: 'unpaved', snowType: 'powder', surfaceDepthCm: '2' })).surface).toEqual({ type: 'unpaved', condition: 'snow-ice' })
      expect(ManualRunwaySchema.safeParse({ ...valid(grass({})), surface: { type: 'unpaved', condition: 'snow-ice', snowType: 'powder' } }).success).toBe(false)
    })
  })

  describe('explicit snow type and depth for paved snow', () => {
    const snow = (patch: Partial<ManualRunwayDraft>) => draft({ surfaceType: 'paved', surfaceCondition: 'snow', ...patch })
    it('stores the selected type and depth and round-trips them', () => {
      const runway = valid(snow({ snowType: 'powder', surfaceDepthCm: '8' }))
      expect(runway.surface).toEqual({ type: 'paved', condition: 'snow', depthCm: 8, snowType: 'powder' })
      expect(draftFromManualRunway(runway)).toMatchObject({ snowType: 'powder', surfaceDepthCm: '8' })
      expect(sameManualRunway(runway, valid(snow({ snowType: 'normal-moist', surfaceDepthCm: '8' })))).toBe(false)
    })
    it('never infers a type or depth when blank', () => {
      expect(valid(snow({})).surface).toEqual({ type: 'paved', condition: 'snow' })
    })
    it('rejects an unknown type and drops the type for other conditions', () => {
      const result = validateManualRunway(snow({ snowType: 'wet' }))
      expect(result.status === 'invalid' && result.errors.snowType).toBeTruthy()
      expect(valid(draft({ surfaceType: 'paved', surfaceCondition: 'slush', snowType: 'powder' })).surface).toEqual({ type: 'paved', condition: 'slush' })
      expect(ManualRunwaySchema.safeParse({ ...valid(snow({})), surface: { type: 'paved', condition: 'slush', snowType: 'powder' } }).success).toBe(false)
    })
  })

  describe('explicit depth for paved standing water and slush', () => {
    const wet = (patch: Partial<ManualRunwayDraft>) => draft({ surfaceType: 'paved', surfaceCondition: 'standing-water', ...patch })
    it.each([['0.5', 0.5], ['1', 1], ['3.2', 3.2], [' 1 ', 1]])('stores depth %s cm', (text, value) => {
      expect(valid(wet({ surfaceDepthCm: text })).surface.depthCm).toBe(value)
      expect(valid(wet({ surfaceCondition: 'slush', surfaceDepthCm: text })).surface.depthCm).toBe(value)
    })
    it('never infers a depth when blank', () => {
      expect(valid(wet({ surfaceDepthCm: ' ' })).surface).toEqual({ type: 'paved', condition: 'standing-water' })
    })
    it.each(['0', '-1', 'abc', '0x1', '1e999', 'NaN'])('rejects depth %j instead of guessing', (text) => {
      const result = validateManualRunway(wet({ surfaceDepthCm: text }))
      expect(result.status === 'invalid' && result.errors.surfaceDepthCm).toBeTruthy()
    })
    it('ignores and drops a depth for other conditions', () => {
      expect(valid(draft({ surfaceType: 'paved', surfaceCondition: 'wet', surfaceDepthCm: '1' })).surface).toEqual({ type: 'paved', condition: 'wet' })
      expect(valid(draft({ surfaceDepthCm: 'abc' })).surface.depthCm).toBeUndefined()
    })
    it('round-trips through the draft and keeps older records without depth valid', () => {
      const runway = valid(wet({ surfaceDepthCm: '0.8' }))
      expect(draftFromManualRunway(runway).surfaceDepthCm).toBe('0.8')
      expect(sameManualRunway(runway, valid(wet({ surfaceDepthCm: '0.9' })))).toBe(false)
      expect(ManualRunwaySchema.safeParse({ ...runway, surface: { type: 'paved', condition: 'wet', depthCm: 1 } }).success).toBe(false)
      expect(ManualRunwaySchema.safeParse({ ...runway, surface: { type: 'paved', condition: 'standing-water' } }).success).toBe(true)
    })
  })

  describe('explicit damp grass confirmation', () => {
    const damp = (patch: Partial<ManualRunwayDraft> = {}) => draft({ surfaceType: 'grass', surfaceCondition: 'wet-grass', ...patch })
    it('stores the confirmation only when ticked for grass Wet', () => {
      expect(valid(damp()).surface).toEqual({ type: 'grass', condition: 'wet-grass' })
      expect(valid(damp({ surfaceDampConfirmed: true })).surface).toEqual({ type: 'grass', condition: 'wet-grass', dampConfirmed: true })
      expect(valid(draft({ surfaceDampConfirmed: true })).surface.dampConfirmed).toBeUndefined()
      expect(valid(draft({ surfaceType: 'unpaved', surfaceCondition: 'wet-unpaved', surfaceDampConfirmed: true })).surface.dampConfirmed).toBeUndefined()
    })
    it('round-trips, differs from an unconfirmed runway and is rejected on other conditions', () => {
      const runway = valid(damp({ surfaceDampConfirmed: true }))
      expect(draftFromManualRunway(runway).surfaceDampConfirmed).toBe(true)
      expect(sameManualRunway(runway, valid(damp()))).toBe(false)
      expect(ManualRunwaySchema.safeParse({ ...runway, surface: { type: 'grass', condition: 'long-grass', dampConfirmed: true } }).success).toBe(false)
      expect(ManualRunwaySchema.safeParse({ ...runway, surface: { type: 'grass', condition: 'wet-grass', dampConfirmed: false } }).success).toBe(false)
    })
  })

  it('rejects overlong or control-character identities', () => {
    for (const patch of [{ noIcao: true, icao: '', airportName: 'x'.repeat(61) }, { designator: 'x'.repeat(21) }, { designator: '09\nL' }]) {
      expect(validateManualRunway(draft(patch)).status).toBe('invalid')
    }
  })
})

describe('decimal comma entry', () => {
  it.each([
    ['tora', '914,4', 914.4], ['lda', '550,5', 550.5], ['toda', '1000,5', 1000.5], ['toda', '1000.5', 1000.5], ['tora', '1.200', 1.2],
  ] as const)('reads %s = %j as %d', (field, text, expected) => {
    const patch = { [field]: text, ...(field === 'toda' ? { todaUnit: 'm', toraUnit: 'm' } : {}) }
    expect(valid(draft(patch))[field]?.value).toBe(expected)
  })
  it('gives comma and point equal results for elevation, including negative', () => {
    for (const [comma, point] of [['-30,48', '-30.48'], ['1234,5', '1234.5'], ['0,5', '0.5'], ['+12,5', '+12.5']]) {
      expect(valid(draft({ fieldElevation: comma })).fieldElevation.value).toBe(valid(draft({ fieldElevation: point })).fieldElevation.value)
    }
  })
  it('gives comma and point equal results for surface depth and heading', () => {
    const paved = { surfaceType: 'paved', surfaceCondition: 'slush' }
    expect(valid(draft({ ...paved, surfaceDepthCm: '0,5' })).surface.depthCm).toBe(0.5)
    expect(valid(draft({ ...paved, surfaceDepthCm: '1,250' })).surface.depthCm).toBe(1.25)
    expect(valid(draft({ heading: '90,5' })).heading).toBe(90.5)
  })
  it.each([
    ['tora', '1,2,3'], ['tora', '1,2.3'], ['tora', '1.2,3'], ['tora', '1.2.3'], ['lda', '1,,2'], ['lda', ','],
    ['fieldElevation', '1,2,3'], ['fieldElevation', '-1.234,5'], ['surfaceDepthCm', '0,5,5'], ['surfaceDepthCm', '0,5.5'],
  ] as const)('rejects repeated or mixed separators in %s = %j', (field, value) => {
    const result = validateManualRunway(draft({ surfaceType: 'paved', surfaceCondition: 'slush', [field]: value }))
    expect(result.status).toBe('invalid')
  })
  it.each([['tora', '1,200'], ['lda', '1,200'], ['toda', '1,200'], ['fieldElevation', '1,200'], ['fieldElevation', '-1,200']] as const)(
    'rejects the ambiguous %s = %j naming both readings',
    (field, value) => {
      const result = validateManualRunway(draft({ toda: '5000', todaUnit: 'm', [field]: value }))
      expect(result.status).toBe('invalid')
      if (result.status !== 'invalid') return
      const message = result.errors[field]
      const sign = value.startsWith('-') ? '-' : ''
      expect(message).toContain(`${sign}1.200`)
      expect(message).toContain(`${sign}1200`)
    },
  )
})

describe('optional TODA', () => {
  const base = { ...EMPTY_MANUAL_RUNWAY_DRAFT, icao: 'EDXX', designator: '09', tora: '1000', toraUnit: 'm', lda: '900', ldaUnit: 'm',
    fieldElevation: '10', fieldElevationUnit: 'm', surfaceType: 'paved', surfaceCondition: 'dry' }
  it('is optional, stored with its unit and normalized', () => {
    expect(validateManualRunway({ ...base, todaUnit: 'ft' })).toMatchObject({ status: 'valid' })
    const result = validateManualRunway({ ...base, toda: '4000', todaUnit: 'ft' })
    if (result.status !== 'valid') throw new Error('expected valid')
    expect(result.runway.toda).toEqual({ value: 4000, unit: 'ft' })
    expect(normalizeManualRunway(result.runway)!.todaM).toBeCloseTo(1219.2)
  })
  it('rejects a TODA shorter than TORA, a missing unit and a non-positive value', () => {
    expect(validateManualRunway({ ...base, toda: '999', todaUnit: 'm' })).toMatchObject({ status: 'invalid', errors: { toda: 'TODA cannot be shorter than TORA.' } })
    expect(validateManualRunway({ ...base, toda: '1200', todaUnit: '' })).toMatchObject({ status: 'invalid', errors: { todaUnit: expect.any(String) } })
    expect(validateManualRunway({ ...base, toda: '0', todaUnit: 'm' })).toMatchObject({ status: 'invalid' })
  })
})

describe('normalizeManualRunway', () => {
  // NIST SP 811 Appendix B.9: 1 ft = 0.3048 m exactly. Independent arithmetic vectors only.
  it.each([
    [{ tora: '1000', toraUnit: 'ft', lda: '1000', ldaUnit: 'm', fieldElevation: '1000', fieldElevationUnit: 'ft' }, 304.8, 1000, 304.8, 1000],
    [{ tora: '304.8', toraUnit: 'm', lda: '3280', ldaUnit: 'ft', fieldElevation: '-30.48', fieldElevationUnit: 'm' }, 304.8, 999.744, -30.48, -100],
    [{ tora: '1', toraUnit: 'ft', lda: '1', ldaUnit: 'ft', fieldElevation: '0', fieldElevationUnit: 'm' }, 0.3048, 0.3048, 0, 0],
  ] as const)('converts each value independently %#', (patch, toraM, ldaM, elevationM, elevationFt) => {
    const normalized = normalizeManualRunway(valid(draft(patch)))!
    expect(normalized.toraM).toBeCloseTo(toraM, 9)
    expect(normalized.ldaM).toBeCloseTo(ldaM, 9)
    expect(normalized.fieldElevationM).toBeCloseTo(elevationM, 9)
    expect(normalized.fieldElevationFt).toBeCloseTo(elevationFt, 9)
  })

  it('rejects conversions overflowing to nonfinite values', () => {
    expect(normalizeManualRunway(valid(draft({ tora: '1.7e308', toraUnit: 'ft' })))).not.toBeNull()
    const huge = valid(draft({ fieldElevation: '1.7976931348623157e308', fieldElevationUnit: 'm' }))
    expect(huge.fieldElevation.value / FT_TO_M).toBe(Infinity)
    expect(normalizeManualRunway(huge)).toBeNull()
  })

  it('formats available distances down and elevation to nearest without negative zero', () => {
    const display = formatNormalizedManualRunway({ toraM: 1000 * FT_TO_M, ldaM: 999.99, fieldElevationM: -0.04, fieldElevationFt: -100.05 })
    expect(display).toEqual({ toraM: '304.8', ldaM: '999.9', fieldElevationM: '0.0', fieldElevationFt: '-100.0' })
    expect(formatNormalizedManualRunway({ toraM: 3280 * FT_TO_M, ldaM: 0.3048, fieldElevationM: 1, fieldElevationFt: 1 }).toraM).toBe('999.7')
  })
})

/** Earlier versions stored the aerodrome as one free-text field. */
const asLegacy = <T extends { runway: Record<string, unknown> }>(value: T, schemaVersion: number) => {
  const { icao: _icao, needsReview: _needsReview, ...runway } = value.runway
  return { ...value, schemaVersion, runway }
}

describe('storage record recovery', () => {
  const runway = valid(draft())
  const record = createManualRunwayRecord(runway, new Date('2026-11-12T10:00:00.000Z'))

  it('round-trips original values, units and version', () => {
    expect(record.schemaVersion).toBe(MANUAL_RUNWAY_RECORD_VERSION)
    const recovered = recoverManualRunwayRecord(JSON.stringify(record))
    expect(recovered).toEqual({ status: 'loaded', record })
    expect(draftFromManualRunway(runway)).toEqual(draft())
    expect(sameManualRunway(valid(draftFromManualRunway(runway)), runway)).toBe(true)
  })

  it('distinguishes empty, corrupt and future records', () => {
    expect(recoverManualRunwayRecord(JSON.stringify(asLegacy(record, 1)))).toEqual({ status: 'loaded', record })
    expect(recoverManualRunwayRecord(JSON.stringify(asLegacy(record, 2)))).toEqual({ status: 'loaded', record })
    expect(recoverManualRunwayRecord(null)).toEqual({ status: 'empty' })
    expect(recoverManualRunwayRecord('{not json')).toEqual({ status: 'corrupt' })
    expect(recoverManualRunwayRecord('null')).toEqual({ status: 'corrupt' })
    expect(recoverManualRunwayRecord(JSON.stringify({ ...record, schemaVersion: 10 }))).toEqual({ status: 'unsupported-version', schemaVersion: 10 })
    expect(recoverManualRunwayRecord(JSON.stringify({ ...record, schemaVersion: 0 }))).toEqual({ status: 'corrupt' })
  })

  it('recovers a version 2 declaration with its source and dates intact', () => {
    const sourced = { ...record, runway: { ...runway, source: 'AIP TEST', effectiveDate: '2026-11-01', expiryDate: '2026-12-01' } }
    expect(recoverManualRunwayRecord(JSON.stringify(asLegacy(sourced, 2)))).toEqual({ status: 'loaded', record: sourced })
    expect(recoverManualRunwayRecord(JSON.stringify({ ...asLegacy(sourced, 2), runway: { ...asLegacy(sourced, 2).runway, source: 'bad\nsource' } }))).toEqual({ status: 'corrupt' })
  })

  it.each([
    ['zero TORA', { tora: { value: 0, unit: 'm' } }],
    ['negative LDA', { lda: { value: -1, unit: 'm' } }],
    ['unsupported unit', { lda: { value: 600, unit: 'yd' } }],
    ['missing surface', { surface: undefined }],
    ['mismatched condition', { surface: { type: 'paved', condition: 'long-grass' } }],
    ['string elevation', { fieldElevation: { value: '12', unit: 'm' } }],
    ['extra field', { slope: 1 }],
    ['untrimmed identity', { designator: ' 09L' }],
  ])('rejects stored %s', (_name, patch) => {
    const tampered = { ...record, runway: { ...record.runway, ...patch } }
    expect(recoverManualRunwayRecord(JSON.stringify(tampered))).toEqual({ status: 'corrupt' })
  })

  it('rejects invalid timestamps', () => {
    expect(recoverManualRunwayRecord(JSON.stringify({ ...record, savedAt: 'yesterday' }))).toEqual({ status: 'corrupt' })
  })
})

describe('declared dates', () => {
  it('counts date-only days to the declared expiry without assuming currency', () => {
    const runway = valid(draft({ expiryDate: '2028-03-01' }))
    expect(daysToDeclaredExpiry(runway, '2028-02-28')).toBe(2)
    expect(daysToDeclaredExpiry(runway, '2028-03-01')).toBe(0)
    expect(daysToDeclaredExpiry(runway, '2028-03-02')).toBe(-1)
    expect(daysToDeclaredExpiry(runway, 'invalid')).toBeNull()
    expect(daysToDeclaredExpiry(valid(draft()), '2028-03-01')).toBeNull()
    expect(daysToDeclaredExpiry({ expiryDate: 'invalid' }, '2028-03-01')).toBeNull()
  })
  it('counts calendar days to declared effect without assuming currency', () => {
    const runway = valid({ ...draft(), effectiveDate: '2028-03-01' })
    expect(daysToDeclaredEffect(runway, '2028-02-28')).toBe(2)
    expect(daysToDeclaredEffect(runway, '2028-03-01')).toBe(0)
    expect(daysToDeclaredEffect(runway, '2028-03-02')).toBe(-1)
    expect(daysToDeclaredEffect(runway, 'invalid')).toBeNull()
    expect(daysToDeclaredEffect(valid(draft()), '2028-03-01')).toBeNull()
    expect(daysToDeclaredEffect({ effectiveDate: 'invalid' }, '2028-03-01')).toBeNull()
  })
  it('checks inclusive boundaries without inferring expiry from AIRAC', () => {
    const runway = valid(draft({ effectiveDate: '2026-10-29', expiryDate: '2026-12-24' }))
    expect(runwayFreshness(runway, '2026-10-28')).toBe('not-yet-effective')
    expect(runwayFreshness(runway, '2026-11-26')).toBe('within-declared-dates')
    expect(runwayFreshness(runway, '2026-12-24')).toBe('within-declared-dates')
    expect(runwayFreshness(runway, '2026-12-25')).toBe('expired')
    expect(runwayFreshness(valid(draft()), '2026-11-26')).toBe('unknown')
    expect(runwayFreshness({ expiryDate: '2026-10-29' }, '2026-11-26')).toBe('expired')
    expect(runwayFreshness({ effectiveDate: '2026-12-24' }, '2026-11-26')).toBe('not-yet-effective')
    expect(runwayFreshness(runway, '')).toBe('unknown')
    expect(runwayFreshness({ effectiveDate: 'invalid', expiryDate: '2026-12-24' }, '2026-11-26')).toBe('unknown')
    expect(runwayFreshness({ effectiveDate: '2026-10-29', expiryDate: '2026-02-30' }, '2026-11-26')).toBe('unknown')
    expect(runwayFreshness({ effectiveDate: '2026-12-24', expiryDate: '2026-10-29' }, '2026-11-26')).toBe('unknown')
    expect(airacCycleStart('2026-11-25')).toBe('2026-10-29')
    expect(airacCycleStart('2026-11-26')).toBe('2026-11-26')
    expect(airacCycleStart('2020-01-02')).toBe('2020-01-02')
    expect(airacCycleStart('2028-12-21')).toBe('2028-12-21')
    expect(airacCycleStart('2020-01-01')).toBeNull()
    expect(airacCycleStart('2028-12-22')).toBeNull()
    expect(airacCycleStart('invalid')).toBeNull()
    expect(validateManualRunway(draft({ effectiveDate: '2026-12-25', expiryDate: '2026-12-24' })).status).toBe('invalid')
    expect(draftFromManualRunway(runway).expiryDate).toBe('2026-12-24')
  })
})

it('preserves an unverified source reference and invalidates edits', () => {
  const runway = valid(draft({ source: '  AIP TEST  ' }))
  const record = createManualRunwayRecord(runway, new Date('2026-11-21T00:00:00Z'))
  expect(recoverManualRunwayRecord(JSON.stringify(record))).toEqual({ status: 'loaded', record })
  expect(draftFromManualRunway(runway).source).toBe('AIP TEST')
  expect(sameManualRunway(runway, valid(draft({ source: 'Other' })))).toBe(false)
  expect(validateManualRunway(draft({ source: 'bad\nsource' })).status).toBe('invalid')
})

it('validates TAF provenance while retaining legacy METAR records', () => {
  const record = createManualRunwayRecord(valid(draft()), new Date('2026-11-21T12:00:00Z'))
  const legacy = { station: 'EDDF', time: '2026-11-21T11:00:00.000Z' }
  const taf = { ...legacy, source: 'TAF', validFrom: '2026-11-21T12:00:00.000Z', validTo: '2026-11-22T18:00:00.000Z' }
  for (const source of [legacy, taf]) {
    for (const station of ['xEDDF', 'EDDFx', 'EDDDD', 'EDD', '1234']) {
      expect(ManualRunwayRecordSchema.safeParse({ ...record, weatherSurface: { ...source, station } }).success).toBe(false)
    }
  }
  for (const weatherSurface of [legacy, taf]) {
    expect(ManualRunwayRecordSchema.parse({ ...record, weatherSurface }).weatherSurface).toEqual(weatherSurface)
  }
  for (const weatherSurface of [{ ...taf, source: 'unknown' }, { ...taf, station: 'bad' }, { ...taf, time: 'bad' }, { ...taf, validFrom: undefined }, { ...taf, validTo: 'bad' }, { ...taf, extra: true }]) {
    expect(ManualRunwayRecordSchema.safeParse({ ...record, weatherSurface }).success).toBe(false)
  }
})

describe('AIRAC age of a stored declaration', () => {
  it('counts cycles from the save date without inventing values', () => {
    expect(airacCyclesSinceSave('2026-11-26T10:00:00.000Z', '2026-12-23')).toBe(0)
    expect(airacCyclesSinceSave('2026-11-26T10:00:00.000Z', '2026-12-24')).toBe(1)
    expect(airacCyclesSinceSave('2026-10-29T00:00:00.000Z', '2027-01-21')).toBe(3)
    expect(airacCyclesSinceSave('2026-11-26T10:00:00.000Z', '2026-11-01')).toBeNull()
    expect(airacCyclesSinceSave('2026-12-10T10:00:00.000Z', '2026-12-09')).toBeNull()
    expect(airacCyclesSinceSave('2026-12-10T10:00:00.000Z', '2026-12-10')).toBe(0)
    expect(airacCyclesSinceSave('2019-12-01T00:00:00.000Z', '2026-11-26')).toBeNull()
    expect(airacCyclesSinceSave('2026-11-26T10:00:00.000Z', 'invalid')).toBeNull()
    expect(describeAiracAge(null)).toContain('no staleness verdict')
    expect(describeAiracAge(0)).toContain('current AIRAC cycle')
    expect(describeAiracAge(1)).toContain('1 AIRAC cycle since saved')
    expect(describeAiracAge(2)).toContain('2 AIRAC cycles since saved')
  })
})

describe('pilot-entered runway heading', () => {
  it('is optional, kept as entered and never derived from the designator', () => {
    expect(valid(draft()).heading).toBeUndefined()
    expect(valid(draft({ heading: ' 92,5 ' })).heading).toBe(92.5)
    expect(draftFromManualRunway(valid(draft({ heading: '360' }))).heading).toBe('360')
  })
  it.each(['0', '361', 'abc', 'NaN', '-5'])('rejects %s', (heading) => {
    const result = validateManualRunway(draft({ heading }))
    expect(result.status === 'invalid' && result.errors.heading).toBeTruthy()
  })
  it('makes a changed heading a different declaration', () => {
    expect(sameManualRunway(valid(draft({ heading: '90' })), valid(draft({ heading: '91' })))).toBe(false)
  })
})

describe('optional airport name, ASDA and slope', () => {
  const base = draft({ tora: '1000', toraUnit: 'm' })
  it('leaves blank fields undeclared, never zero', () => {
    const runway = valid(base)
    expect(runway).not.toHaveProperty('airportName')
    expect(runway).not.toHaveProperty('asda')
    expect(runway).not.toHaveProperty('slope')
  })
  it('keeps the declared values with their original units and direction', () => {
    const runway = valid({ ...base, airportName: ' Testfield ', asda: '3000', asdaUnit: 'ft', slope: '1,5', slopeDirection: 'down' })
    expect(runway.airportName).toBe('Testfield')
    expect(runway.asda).toEqual({ value: 3000, unit: 'ft' })
    expect(runway.slope).toEqual({ percent: 1.5, direction: 'down' })
    expect(draftFromManualRunway(runway)).toMatchObject({ airportName: 'Testfield', asda: '3000', asdaUnit: 'ft', slope: '1.5', slopeDirection: 'down' })
  })
  it.each([['-1'], ['20.01'], ['abc'], ['Infinity'], ['1,000.5']])('rejects slope %s', (slope) => {
    expect(validateManualRunway({ ...base, slope, slopeDirection: 'up' })).toMatchObject({ status: 'invalid', errors: { slope: expect.any(String) } })
  })
  it('stores a level runway as 0 % without a direction and keeps it through the draft', () => {
    const runway = valid({ ...base, slope: '0' })
    expect(runway.slope).toMatchObject({ percent: 0 })
    expect(draftFromManualRunway(runway)).toMatchObject({ slope: '0' })
    expect(sameManualRunway(runway, valid({ ...base, slope: '0', slopeDirection: 'down' }))).toBe(true)
    expect(valid({ ...base, slope: '0', slopeDirection: 'up' }).slope).toEqual({ percent: 0, direction: 'up' })
  })
  it('stores bearing reference and magnetic variation with the runway and round-trips them', () => {
    const runway = valid({ ...base, heading: '257', headingReference: 'magnetic', variation: '3,5', variationDirection: 'E' })
    expect(runway).toMatchObject({ heading: 257, headingReference: 'magnetic', magneticVariation: { degrees: 3.5, direction: 'E' } })
    expect(draftFromManualRunway(runway)).toMatchObject({ headingReference: 'magnetic', variation: '3.5', variationDirection: 'E' })
    expect(sameManualRunway(runway, valid({ ...base, heading: '257', headingReference: 'true', variation: '3,5', variationDirection: 'E' }))).toBe(false)
    expect(sameManualRunway(runway, valid({ ...base, heading: '257', headingReference: 'magnetic', variation: '3,5', variationDirection: 'W' }))).toBe(false)
  })
  it('keeps an unstated reference and variation absent so they behave as missing', () => {
    const runway = valid({ ...base, heading: '257' })
    expect(runway).not.toHaveProperty('headingReference')
    expect(runway).not.toHaveProperty('magneticVariation')
  })
  it('accepts a zero variation without a direction and rejects unusable ones', () => {
    expect(valid({ ...base, variation: '0' }).magneticVariation).toEqual({ degrees: 0, direction: 'E' })
    expect(validateManualRunway({ ...base, variation: '3' })).toMatchObject({ status: 'invalid', errors: { variationDirection: expect.any(String) } })
    expect(validateManualRunway({ ...base, variation: '91', variationDirection: 'E' })).toMatchObject({ status: 'invalid', errors: { variation: expect.any(String) } })
    expect(validateManualRunway({ ...base, variation: '-2', variationDirection: 'E' })).toMatchObject({ status: 'invalid', errors: { variation: expect.any(String) } })
    expect(validateManualRunway({ ...base, variationDirection: 'W' })).toMatchObject({ status: 'invalid', errors: { variation: expect.any(String) } })
    expect(validateManualRunway({ ...base, headingReference: 'magnetic' })).toMatchObject({ status: 'invalid', errors: { headingReference: expect.any(String) } })
    expect(validateManualRunway({ ...base, heading: '90', headingReference: 'grid' })).toMatchObject({ status: 'invalid', errors: { headingReference: expect.any(String) } })
  })
  it('accepts the slope bounds 20 and a small positive value', () => {
    expect(validateManualRunway({ ...base, slope: '20', slopeDirection: 'up' })).toMatchObject({ status: 'valid' })
    expect(validateManualRunway({ ...base, slope: '0.01', slopeDirection: 'down' })).toMatchObject({ status: 'valid' })
  })
  it('requires an explicit direction with a slope and a slope with a direction', () => {
    expect(validateManualRunway({ ...base, slope: '1' })).toMatchObject({ status: 'invalid', errors: { slopeDirection: expect.any(String) } })
    expect(validateManualRunway({ ...base, slopeDirection: 'up' })).toMatchObject({ status: 'invalid', errors: { slope: expect.any(String) } })
    expect(validateManualRunway({ ...base, slope: '1', slopeDirection: 'sideways' })).toMatchObject({ status: 'invalid' })
  })
  it.each([['0'], ['-5'], ['1,200'], ['NaN']])('rejects ASDA %s', (asda) => {
    expect(validateManualRunway({ ...base, asda, asdaUnit: 'm' })).toMatchObject({ status: 'invalid', errors: { asda: expect.any(String) } })
  })
  it('requires an ASDA unit and does not compare ASDA with any other distance', () => {
    expect(validateManualRunway({ ...base, asda: '900' })).toMatchObject({ status: 'invalid', errors: { asdaUnit: expect.any(String) } })
    expect(validateManualRunway({ ...base, asda: '1', asdaUnit: 'm' })).toMatchObject({ status: 'valid' })
  })
  it('rejects control characters and over-long airport names', () => {
    expect(validateManualRunway({ ...base, airportName: 'a\nb' })).toMatchObject({ status: 'invalid', errors: { airportName: expect.any(String) } })
    expect(validateManualRunway({ ...base, airportName: 'x'.repeat(61) })).toMatchObject({ status: 'invalid' })
    expect(validateManualRunway({ ...base, airportName: 'x'.repeat(60) })).toMatchObject({ status: 'valid' })
  })
  it('migrates stored records of every earlier version with the fields undeclared', () => {
    const record = createManualRunwayRecord(valid(base), new Date('2026-01-01T00:00:00Z'))
    for (const schemaVersion of [1, 2, 3, 4]) {
      const recovered = recoverManualRunwayRecord(JSON.stringify(asLegacy(record, schemaVersion)))
      expect(recovered).toMatchObject({ status: 'loaded', record: { schemaVersion: 9 } })
      expect(JSON.stringify(recovered)).not.toMatch(/slope|asda|airportName/)
    }
  })
  it('does not accept the new fields in an earlier-version record and keeps them in the current one', () => {
    const declared = createManualRunwayRecord(valid({ ...base, airportName: 'T', asda: '900', asdaUnit: 'm', slope: '1', slopeDirection: 'up' }), new Date('2026-01-01T00:00:00Z'))
    expect(recoverManualRunwayRecord(JSON.stringify(declared))).toEqual({ status: 'loaded', record: declared })
    for (const schemaVersion of [1, 2, 3]) expect(recoverManualRunwayRecord(JSON.stringify(asLegacy(declared, schemaVersion)))).toEqual({ status: 'corrupt' })
  })
  it('treats a changed field as a different declaration', () => {
    const a = valid({ ...base, slope: '1', slopeDirection: 'up' })
    expect(sameManualRunway(a, valid({ ...base, slope: '1', slopeDirection: 'down' }))).toBe(false)
    expect(sameManualRunway(a, valid({ ...base, slope: '1', slopeDirection: 'up' }))).toBe(true)
    expect(sameManualRunway(valid(base), valid({ ...base, airportName: 'X' }))).toBe(false)
  })
})

describe('pilot verification of a saved runway declaration', () => {
  const runway = valid({ ...EMPTY_MANUAL_RUNWAY_DRAFT, icao: 'EDXX', designator: '09', tora: '900', toraUnit: 'm', lda: '800', ldaUnit: 'm', fieldElevation: '100', fieldElevationUnit: 'm', surfaceType: 'paved', surfaceCondition: 'dry', source: 'AIP EDXX AD 2.12', effectiveDate: '2026-01-01', expiryDate: '2026-12-31' })
  const record = createManualRunwayRecord(runway, new Date('2026-03-01T10:00:00Z'))
  it('is unverified until the pilot confirms and is stored with UTC time bound to the record', () => {
    expect(runwayVerification(record, '2026-06-01')).toEqual({ state: 'unverified' })
    const verified = verifyManualRunwayRecord(record, new Date('2026-06-01T08:30:00Z'))
    expect(runwayVerification(verified, '2026-06-01')).toEqual({ state: 'verified', verifiedAt: '2026-06-01T08:30:00.000Z' })
    expect(recoverManualRunwayRecord(JSON.stringify(verified))).toMatchObject({ status: 'loaded', record: { verifiedFields: { tora: '2026-06-01T08:30:00.000Z', lda: '2026-06-01T08:30:00.000Z' } } })
  })
  it('migrates only a valid legacy whole-record confirmation', () => {
    const legacy = { ...asLegacy(record, 5), verification: { verifiedAt: '2026-06-01T08:30:00.000Z', savedAt: record.savedAt } }
    const loaded = recoverManualRunwayRecord(JSON.stringify(legacy))
    expect(loaded.status === 'loaded' && runwayVerification(loaded.record, '2026-06-01').state).toBe('verified')
    const invalid = recoverManualRunwayRecord(JSON.stringify({ ...legacy, verification: { ...legacy.verification, savedAt: '2026-04-01T00:00:00.000Z' } }))
    expect(invalid.status === 'loaded' && runwayVerification(invalid.record, '2026-06-01').state).toBe('unverified')
  })
  it('expires with the inclusive declared expiry date', () => {
    const verified = verifyManualRunwayRecord(record, new Date('2026-06-01T08:30:00Z'))
    expect(runwayVerification(verified, '2026-12-31').state).toBe('verified')
    expect(runwayVerification(verified, '2027-01-01').state).toBe('expired')
    expect(canVerifyRunway(record, '2027-01-01')).toBe(false)
  })
  it('needs an entered source and drops a verification that names another record', () => {
    const noSource = createManualRunwayRecord({ ...runway, source: undefined }, new Date('2026-03-01T10:00:00Z'))
    expect(canVerifyRunway(noSource, '2026-06-01')).toBe(false)
    expect(canVerifyRunway(record, '2026-06-01')).toBe(true)
    expect(canVerifyRunway(verifyManualRunwayRecord(record, new Date()), '2026-06-01')).toBe(false)
    const foreign = { ...verifyManualRunwayRecord(record, new Date('2026-06-01T08:30:00Z')), savedAt: '2026-04-01T10:00:00.000Z' }
    const recovered = recoverManualRunwayRecord(JSON.stringify(foreign))
    expect(recovered.status === 'loaded' && recovered.record.verification).toBeUndefined()
  })
})

describe('ICAO location indicator', () => {
  const base = draft({ icao: 'EDXX' })
  it.each([['edxx', 'EDXX'], ['  edxx  ', 'EDXX']])('uppercases and trims %j', (input, expected) => {
    expect(valid(draft({ icao: input })).icao).toBe(expected)
  })
  it.each(['', 'EDX', 'EDXXX', 'ED1X', 'ED X', 'ÄDXX', 'ED\nX', 'ED-X', 'ED\u0000X', 'ßab', 'ﬁab', 'ıdxx', 'İdxx', '\u0000EDXX', 'EDXX\u0007', '\tEDXX\u0000', 'ＥＤＸＸ'])('rejects %j without an explicit No ICAO choice', (icao) => {
    expect(validateManualRunway(draft({ icao }))).toMatchObject({ status: 'invalid', errors: { icao: expect.any(String) } })
  })
  it('never derives a code from Unicode case mapping', () => {
    for (const text of ['ßab', 'ﬁab', 'ıdxx', 'İdxx']) expect(normalizeIcaoInput(text)).toBeNull()
    expect(normalizeIcaoInput('eddf')).toBe('EDDF')
    expect(valid(draft({ icao: 'eddf' })).icao).toBe('EDDF')
  })
  it('records the ICAO indicator as the aerodrome label and leaves the name optional', () => {
    expect(valid(base)).toMatchObject({ aerodrome: 'EDXX', icao: 'EDXX' })
    expect(valid(draft({ icao: 'EDXX', airportName: 'Testfield' }))).toMatchObject({ aerodrome: 'EDXX', icao: 'EDXX', airportName: 'Testfield' })
  })
  it('accepts a strip without an indicator only with an airport name and no ICAO text', () => {
    const none = { icao: '', noIcao: true, airportName: 'Grass Strip' }
    const runway = valid(draft(none))
    expect(runway).toMatchObject({ aerodrome: 'Grass Strip', airportName: 'Grass Strip' })
    expect(runway.icao).toBeUndefined()
    expect(validateManualRunway(draft({ ...none, airportName: '' }))).toMatchObject({ status: 'invalid', errors: { airportName: expect.any(String) } })
    expect(validateManualRunway(draft({ ...none, airportName: '  ' }))).toMatchObject({ status: 'invalid', errors: { airportName: expect.any(String) } })
    expect(validateManualRunway(draft({ ...none, icao: 'EDXX' }))).toMatchObject({ status: 'invalid', errors: { icao: expect.any(String) } })
  })
  it('round-trips through the draft in both modes', () => {
    for (const patch of [{ icao: 'EDXX' }, { icao: '', noIcao: true, airportName: 'Grass Strip' }]) {
      const runway = valid(draft(patch))
      expect(draftFromManualRunway(runway)).toMatchObject(patch)
      expect(sameManualRunway(valid(draftFromManualRunway(runway)), runway)).toBe(true)
    }
  })
  it('does not mix a runway with and without an indicator', () => {
    expect(sameManualRunway(valid(base), valid(draft({ icao: '', noIcao: true, airportName: 'EDXX' })))).toBe(false)
  })
})

describe('migration of the free-text aerodrome (record version 6)', () => {
  const stored = (runwayPatch: Record<string, unknown>) => {
    const { icao: _icao, ...runway } = valid(draft({ icao: 'EDXX' }))
    return JSON.stringify({ ...createManualRunwayRecord(runway as ManualRunway, new Date('2026-11-12T10:00:00.000Z')), schemaVersion: 6, runway: { ...runway, ...runwayPatch } })
  }
  const migrated = (runwayPatch: Record<string, unknown>) => {
    const result = recoverManualRunwayRecord(stored(runwayPatch))
    if (result.status !== 'loaded') throw new Error(result.status)
    return result.record
  }
  it('turns a four-letter alphabetic aerodrome into the ICAO indicator and keeps the name', () => {
    expect(migrated({ aerodrome: 'EDXX' }).runway).toMatchObject({ aerodrome: 'EDXX', icao: 'EDXX' })
    expect(migrated({ aerodrome: 'edxx' }).runway).toMatchObject({ aerodrome: 'EDXX', icao: 'EDXX' })
    expect(migrated({ aerodrome: 'EDXX', airportName: 'Testfield' }).runway).toMatchObject({ icao: 'EDXX', airportName: 'Testfield' })
  })
  it.each(['EDX', 'EDXXX', 'ED1X', 'Testfield', 'ÄDXX', 'ßab', 'ﬁab', 'ıdxx', 'İdxx'])('moves %j to the airport name without an indicator', (aerodrome) => {
    const { runway } = migrated({ aerodrome })
    expect(runway).toMatchObject({ aerodrome, airportName: aerodrome })
    expect(runway.icao).toBeUndefined()
    expect(runway.needsReview).toBeUndefined()
    expect(draftFromManualRunway(runway)).toMatchObject({ icao: '', noIcao: true, airportName: aerodrome })
  })
  it('does not use a stored aerodrome with control characters', () => {
    expect(recoverManualRunwayRecord(stored({ aerodrome: '\u0000EDXX' }))).toEqual({ status: 'corrupt' })
  })
  it('flags a record whose old text and name both exist and keeps both', () => {
    const { runway } = migrated({ aerodrome: 'Old field', airportName: 'Testfield' })
    expect(runway).toMatchObject({ aerodrome: 'Old field', airportName: 'Testfield', needsReview: true })
    expect(runway.icao).toBeUndefined()
    // Neither choice is preselected, so the record is not a valid current declaration until reviewed.
    expect(validateManualRunway(draftFromManualRunway(runway)).status).toBe('invalid')
  })
  it('never changes distances, surface or verification', () => {
    const before = JSON.parse(stored({ aerodrome: 'Testfield' }))
    const record = migrated({ aerodrome: 'Testfield' })
    for (const key of ['tora', 'lda', 'toda', 'asda', 'slope', 'fieldElevation', 'surface', 'designator', 'heading'] as const) expect(record.runway[key]).toEqual(before.runway[key])
    expect(record.savedAt).toBe(before.savedAt)
  })
  it('rejects a current record whose label contradicts the indicator', () => {
    const record = JSON.parse(JSON.stringify(createManualRunwayRecord(valid(base0()), new Date('2026-11-12T10:00:00.000Z'))))
    record.runway.aerodrome = 'OTHR'
    expect(recoverManualRunwayRecord(JSON.stringify(record))).toEqual({ status: 'corrupt' })
    record.runway.aerodrome = 'EDXX'
    record.runway.icao = 'edxx'
    expect(recoverManualRunwayRecord(JSON.stringify(record))).toEqual({ status: 'corrupt' })
  })
})
function base0() { return draft({ icao: 'EDXX' }) }
