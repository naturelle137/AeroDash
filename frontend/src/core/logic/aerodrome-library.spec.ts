import { describe, expect, it } from 'vitest'
import { createManualRunwayRecord, type ManualRunway, type ManualRunwayRecord } from './manual-runway'
import {
  aerodromeRecords,
  applySharedChanges,
  groupRunwayRecords,
  oppositeDraft,
  reciprocalBearing,
  reciprocalDesignator,
  recoverAerodromes,
  removeDirection,
  saveDirection,
  serializeAerodromes,
} from './aerodrome-library'

const base: ManualRunway = {
  aerodrome: 'EDXX', icao: 'EDXX', airportName: 'Testfeld', designator: '07', heading: 70, headingReference: 'magnetic',
  magneticVariation: { degrees: 3, direction: 'E' }, tora: { value: 800, unit: 'm' }, lda: { value: 700, unit: 'm' },
  slope: { percent: 1, direction: 'up' }, fieldElevation: { value: 500, unit: 'ft' },
  surface: { type: 'paved', condition: 'dry' }, source: 'Synthetic chart', effectiveDate: '2026-01-01',
}
const record = (patch: Partial<ManualRunway> = {}, savedAt = '2026-02-01T10:00:00Z'): ManualRunwayRecord =>
  createManualRunwayRecord({ ...base, ...patch }, new Date(savedAt))
const flat = (records: ManualRunwayRecord[]) => JSON.stringify(records)

describe('reciprocal values', () => {
  it.each([['07', '25'], ['25', '07'], ['18', '36'], ['36', '18'], ['09L', '27R'], ['27R', '09L'], ['13C', '31C'], ['01', '19']])('%s is opposite %s', (from, to) => {
    expect(reciprocalDesignator(from)).toBe(to)
  })
  it.each(['', '00', '37', '7', 'N', '07X', 'Grass'])('has no reciprocal for "%s"', (designator) => {
    expect(reciprocalDesignator(designator)).toBeNull()
  })
  it.each([[70, 250], [250, 70], [180, 360], [360, 180], [1, 181], [72.3, 252.3]])('turns bearing %s into %s', (from, to) => {
    expect(reciprocalBearing(from)).toBe(to)
  })
})

describe('opposite draft', () => {
  it('pre-fills shared values and reciprocals and leaves the direction values empty', () => {
    const draft = oppositeDraft({ ...base, toda: { value: 850, unit: 'm' }, asda: { value: 820, unit: 'm' }, obstacles: [{ id: 'o1', description: 'Tree', height: { value: 30, unit: 'ft', reference: 'aerodrome' }, distance: { value: 100, unit: 'm' } }] })
    expect(draft).toMatchObject({ icao: 'EDXX', airportName: 'Testfeld', designator: '25', heading: '250', headingReference: 'magnetic', variation: '3', variationDirection: 'E', fieldElevation: '500', surfaceType: 'paved', surfaceCondition: 'dry', source: 'Synthetic chart', slope: '1' })
    expect(draft).toMatchObject({ tora: '', toda: '', asda: '', lda: '', slopeDirection: '', obstacles: [] })
  })
})

describe('migration of the flat runway list', () => {
  it('groups identical ICAO, elevation and variation and changes no value', () => {
    const records = [record(), record({ designator: '25', heading: 250, tora: { value: 750, unit: 'm' }, airportName: undefined, surface: { type: 'grass', condition: 'long-grass' } })]
    const [aerodrome, ...others] = recoverAerodromes(flat(records))!
    expect(others).toEqual([])
    expect(aerodrome!.shared).toEqual({ aerodrome: 'EDXX', icao: 'EDXX', fieldElevation: { value: 500, unit: 'ft' }, magneticVariation: { degrees: 3, direction: 'E' } })
    expect(aerodrome!.runways.map((direction) => direction.runway.designator)).toEqual(['07', '25'])
    expect(aerodromeRecords([aerodrome!])).toEqual(records)
  })

  it.each<[string, Partial<ManualRunway>]>([
    ['elevation', { fieldElevation: { value: 501, unit: 'ft' } }],
    ['elevation unit', { fieldElevation: { value: 500, unit: 'm' } }],
    ['variation', { magneticVariation: { degrees: 4, direction: 'E' } }],
    ['variation direction', { magneticVariation: { degrees: 3, direction: 'W' } }],
    ['missing variation', { magneticVariation: undefined }],
    ['ICAO', { aerodrome: 'EDXY', icao: 'EDXY' }],
  ])('keeps records with a different %s separate', (_name, patch) => {
    const records = [record(), record({ designator: '25', ...patch })]
    const aerodromes = recoverAerodromes(flat(records))!
    expect(aerodromes).toHaveLength(2)
    expect(aerodromeRecords(aerodromes)).toEqual(records)
  })

  it('never groups strips without an ICAO indicator by value', () => {
    const strip = { aerodrome: 'Wiese', icao: undefined, airportName: 'Wiese' }
    expect(recoverAerodromes(flat([record(strip), record({ ...strip, designator: '25' })]))).toHaveLength(2)
  })

  it('migrates older record versions', () => {
    const { icao: _icao, airportName: _name, ...legacy } = base
    const stored = [{ schemaVersion: 6, savedAt: '2026-01-01T00:00:00Z', runway: legacy }]
    expect(recoverAerodromes(JSON.stringify(stored))![0]!.shared.icao).toBe('EDXX')
  })

  it('round-trips the grouped format', () => {
    const aerodromes = recoverAerodromes(flat([record(), record({ designator: '25' })]))!
    expect(recoverAerodromes(serializeAerodromes(aerodromes))).toEqual(aerodromes)
  })

  it.each([
    'not json', '{}', '[null]',
    JSON.stringify({ version: 2, aerodromes: [] }),
    serializeAerodromes([{ shared: { aerodrome: 'EDXX' } as never, runways: [{ savedAt: '2026-01-01T00:00:00Z', runway: {} as never }] }]),
  ])('rejects damaged data: %s', (raw) => {
    expect(recoverAerodromes(raw)).toBeNull()
  })

  it('rejects a direction that overrides a shared value or repeats a designator', () => {
    const stored = JSON.parse(serializeAerodromes(groupRunwayRecords([record()]))) as { aerodromes: { runways: { runway: Record<string, unknown> }[] }[] }
    const override = structuredClone(stored)
    override.aerodromes[0]!.runways[0]!.runway.fieldElevation = { value: 9, unit: 'ft' }
    expect(recoverAerodromes(JSON.stringify(override))).toBeNull()
    const repeated = structuredClone(stored)
    repeated.aerodromes[0]!.runways.push(repeated.aerodromes[0]!.runways[0]!)
    expect(recoverAerodromes(JSON.stringify(repeated))).toBeNull()
  })
})

describe('saving a direction', () => {
  const opposite = (patch: Partial<ManualRunway> = {}) => record({ designator: '25', heading: 250, slope: { percent: 1, direction: 'down' }, ...patch })
  const directions = (aerodromes: ReturnType<typeof saveDirection>) => Object.fromEntries(aerodromeRecords(aerodromes).map((item) => [item.runway.designator, item.runway]))

  it('adds the opposite direction to the aerodrome of its origin', () => {
    const library = saveDirection(saveDirection([], record()), opposite(), base)
    expect(library).toHaveLength(1)
    expect(Object.keys(directions(library)).sort()).toEqual(['07', '25'])
  })

  it('keeps a strip without ICAO together when entered as opposite direction', () => {
    const strip = { aerodrome: 'Wiese', icao: undefined, airportName: 'Wiese' }
    expect(saveDirection(saveDirection([], record(strip)), opposite(strip), record(strip).runway)).toHaveLength(1)
  })

  it.each<[string, Partial<ManualRunway>, Partial<ManualRunway>]>([
    ['ICAO indicator', {}, { aerodrome: 'EDXY', icao: 'EDXY' }],
    ['airport name without ICAO', { aerodrome: 'Wiese', icao: undefined, airportName: 'Wiese' }, { aerodrome: 'Weide', icao: undefined, airportName: 'Weide' }],
  ])('never renames the origin through an opposite direction with another %s', (_name, own, other) => {
    const origin = record(own)
    const library = saveDirection(saveDirection(saveDirection([], origin), record(other)), opposite(other), origin.runway)
    expect(aerodromeRecords(library)).toContainEqual(origin)
    expect(recoverAerodromes(serializeAerodromes(library))).not.toBeNull()
  })

  it('carries changed aerodrome values to all directions and strip values to the opposite one', () => {
    const grass = record({ designator: '12', heading: 120, surface: { type: 'grass', condition: 'long-grass' }, source: 'Grass sheet' })
    let library = saveDirection(saveDirection(saveDirection([], record()), opposite(), base), grass)
    library = saveDirection(library, record({ fieldElevation: { value: 520, unit: 'ft' }, surface: { type: 'paved', condition: 'wet' } }))
    expect(library).toHaveLength(1)
    const saved = directions(library)
    expect([saved['25']!.fieldElevation.value, saved['12']!.fieldElevation.value]).toEqual([520, 520])
    expect(saved['25']!.surface).toEqual({ type: 'paved', condition: 'wet' })
    expect(saved['12']!.surface).toEqual({ type: 'grass', condition: 'long-grass' })
    expect(saved['25']!.tora).toEqual(base.tora)
    expect(saved['25']!.slope).toEqual({ percent: 1, direction: 'down' })
  })

  it('carries a correction of a pre-filled value back to the origin', () => {
    const library = saveDirection(saveDirection([], record()), opposite({ fieldElevation: { value: 510, unit: 'ft' }, source: 'New sheet' }), base)
    expect(library).toHaveLength(1)
    expect(directions(library)['07']).toMatchObject({ fieldElevation: { value: 510 }, source: 'New sheet', effectiveDate: '2026-01-01' })
  })

  it('keeps stored values that the save did not change', () => {
    const migrated = groupRunwayRecords([record(), opposite({ surface: { type: 'grass', condition: 'long-grass' } })])
    const library = saveDirection(migrated, record({ tora: { value: 790, unit: 'm' } }))
    expect(directions(library)['25']!.surface).toEqual({ type: 'grass', condition: 'long-grass' })
  })

  it('does not merge a newly typed direction with a different elevation', () => {
    expect(saveDirection(saveDirection([], record()), opposite({ fieldElevation: { value: 1, unit: 'ft' } }))).toHaveLength(2)
  })

  it('removes a direction and then the empty aerodrome', () => {
    const library = saveDirection(saveDirection([], record()), opposite(), base)
    const left = removeDirection(library, record().runway)
    expect(aerodromeRecords(left).map((item) => item.runway.designator)).toEqual(['25'])
    expect(removeDirection(left, opposite().runway)).toEqual([])
  })

  it('removes a cleared shared value from the siblings', () => {
    const next = applySharedChanges(base, base, { ...base, magneticVariation: undefined }, false)
    expect('magneticVariation' in next).toBe(false)
  })
})
