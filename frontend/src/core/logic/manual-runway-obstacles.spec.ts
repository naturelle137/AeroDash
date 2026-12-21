import { describe, expect, it } from 'vitest'
import {
  createManualRunwayRecord, draftFromManualRunway, MANUAL_RUNWAY_RECORD_VERSION, recoverManualRunwayRecord, sameManualRunway,
  validateManualRunway, validateObstacleDrafts, type ManualRunway, type ObstacleDraft,
} from './manual-runway'
import { runwayObstacleGradient } from './obstacle-gradient'

// Synthetic runway and obstacles; not a real aerodrome or published declaration.
const row = (patch: Partial<ObstacleDraft> = {}): ObstacleDraft => ({
  id: 'o1', description: 'Tree line', height: '50', heightUnit: 'ft', heightReference: 'aerodrome', distance: '600', distanceUnit: 'm', source: 'AIP AD 2.10', ...patch,
})
const base: ManualRunway = {
  aerodrome: 'TEST', icao: 'TEST', designator: '09', tora: { value: 800, unit: 'm' }, lda: { value: 800, unit: 'm' },
  fieldElevation: { value: 100, unit: 'ft' }, surface: { type: 'paved', condition: 'dry' },
}
const withObstacles = (): ManualRunway => ({ ...base, obstacles: [
  { id: 'o1', description: 'Tree line', height: { value: 50, unit: 'ft', reference: 'aerodrome' }, distance: { value: 600, unit: 'm' }, source: 'AIP AD 2.10' },
  { id: 'o2', description: 'Mast', height: { value: 400, unit: 'ft', reference: 'amsl' }, distance: { value: 1200, unit: 'm' } },
] })

describe('runway obstacles', () => {
  it('validates complete rows and keeps the entered units', () => {
    const { obstacles, errors } = validateObstacleDrafts([row(), row({ id: 'o2', description: 'Mast', heightReference: 'amsl', source: '' })])
    expect(errors).toEqual({})
    expect(obstacles[0]).toEqual({ id: 'o1', description: 'Tree line', height: { value: 50, unit: 'ft', reference: 'aerodrome' }, distance: { value: 600, unit: 'm' }, source: 'AIP AD 2.10' })
    expect(obstacles[1]!.source).toBeUndefined()
  })

  it.each([
    ['blank description', { description: ' ' }, 'description'],
    ['blank height', { height: '' }, 'height'],
    ['non-numeric height', { height: 'abc' }, 'height'],
    ['non-finite height', { height: 'Infinity' }, 'height'],
    ['zero height', { height: '0' }, 'height'],
    ['negative distance', { distance: '-5' }, 'distance'],
    ['ambiguous comma', { distance: '1,000' }, 'distance'],
    ['missing height unit', { heightUnit: '' }, 'heightUnit'],
    ['missing reference', { heightReference: '' }, 'heightReference'],
    ['unknown distance unit', { distanceUnit: 'km' }, 'distanceUnit'],
  ])('rejects %s at the field', (_name, patch, field) => {
    const { errors, obstacles } = validateObstacleDrafts([row(patch)])
    expect(obstacles).toEqual([])
    expect(errors.o1).toHaveProperty(field)
  })

  it('does not save a runway while an obstacle row is invalid', () => {
    const draft = { ...draftFromManualRunway(base), obstacles: [row({ height: '' })] }
    const result = validateManualRunway(draft)
    expect(result.status).toBe('invalid')
    expect(result).toMatchObject({ obstacleErrors: { o1: { height: expect.any(String) } } })
  })

  it('round-trips obstacles through draft, schema and storage', () => {
    const runway = withObstacles()
    const draft = draftFromManualRunway(runway)
    const result = validateManualRunway(draft)
    expect(result.status).toBe('valid')
    if (result.status !== 'valid') return
    expect(sameManualRunway(result.runway, runway)).toBe(true)
    const recovered = recoverManualRunwayRecord(JSON.stringify(createManualRunwayRecord(runway, new Date('2026-01-01T00:00:00Z'))))
    expect(recovered).toMatchObject({ status: 'loaded', record: { schemaVersion: MANUAL_RUNWAY_RECORD_VERSION, runway: { obstacles: runway.obstacles } } })
  })

  it('omits obstacles when none are declared and treats a changed obstacle as a changed runway', () => {
    const result = validateManualRunway(draftFromManualRunway(base))
    expect(result.status === 'valid' && 'obstacles' in result.runway).toBe(false)
    expect(sameManualRunway(base, withObstacles())).toBe(false)
  })

  it('migrates a version-7 record without loss', () => {
    const record = { schemaVersion: 7, savedAt: '2026-01-01T00:00:00.000Z', runway: base }
    expect(recoverManualRunwayRecord(JSON.stringify(record))).toEqual({ status: 'loaded', record: { ...record, schemaVersion: MANUAL_RUNWAY_RECORD_VERSION } })
  })

  it('rejects stored obstacles that are not finite, positive or unique', () => {
    const at = (obstacles: unknown) => recoverManualRunwayRecord(JSON.stringify({ schemaVersion: MANUAL_RUNWAY_RECORD_VERSION, savedAt: '2026-01-01T00:00:00.000Z', runway: { ...base, obstacles } }))
    const good = withObstacles().obstacles!
    expect(at(good).status).toBe('loaded')
    expect(at([{ ...good[0], height: { value: -1, unit: 'ft', reference: 'amsl' } }]).status).toBe('corrupt')
    expect(at([{ ...good[0], distance: { value: null, unit: 'm' } }]).status).toBe('corrupt')
    expect(at([good[0], good[0]]).status).toBe('corrupt')
    expect(at([]).status).toBe('corrupt')
  })

  it('computes the gradient from the declared reference', () => {
    const [tree, mast] = withObstacles().obstacles!
    // 50 ft over 600 m
    expect(runwayObstacleGradient(tree!, base.fieldElevation)).toBeCloseTo(50 * 0.3048 / 600 * 100, 6)
    // 400 ft AMSL minus 100 ft elevation = 300 ft over 1200 m
    expect(runwayObstacleGradient(mast!, base.fieldElevation)).toBeCloseTo(300 * 0.3048 / 1200 * 100, 6)
    expect(runwayObstacleGradient(mast!, { value: 400, unit: 'ft' })).toBeNull()
    expect(runwayObstacleGradient(mast!, { value: 200, unit: 'm' })).toBeNull()
  })
})
