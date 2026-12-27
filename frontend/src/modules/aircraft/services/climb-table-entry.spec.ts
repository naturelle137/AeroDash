import { describe, expect, it } from 'vitest'
import { ClimbPerformanceSchema } from '@/core/adapters/aircraft.schema'
import { applyClimbPaste, climbDraftFromProfile, emptyClimbDraft, evaluateClimbDraft, setClimbWithMass } from './climb-table-entry'
import { parsePastedGrid } from './performance-table-entry'

// Synthetic wiring values only; not POH data.
const table = {
  sourceUnits: { mass: 'kg', pressureAltitude: 'ft', temperature: '°C', rateOfClimb: 'ft/min' },
  sourceReference: 'synthetic 5-9',
  dataPoints: [
    { mass: 800, pressureAltitude: 0, temperature: 15, rateOfClimb: 700 },
    { mass: 800, pressureAltitude: 4000, temperature: 15, rateOfClimb: 500 },
    { mass: 1000, pressureAltitude: 0, temperature: 15, rateOfClimb: 600 },
    { mass: 1000, pressureAltitude: 4000, temperature: 15, rateOfClimb: 400 },
  ],
} as const
const speed = { value: 70, unit: 'kt', basis: 'IAS', reference: 'synthetic 5-9' } as const

function filled() {
  const pasted = parsePastedGrid('x\t0\t20\n0\t700\t650\n4000\t500\t450')
  if (!pasted.ok) throw new Error('paste')
  const draft = { ...emptyClimbDraft(), sourceReference: 'synthetic 5-9' }
  const applied = applyClimbPaste(draft, 0, pasted)
  if (!applied.ok) throw new Error(applied.error.key)
  return applied.draft
}

describe('climb table entry', () => {
  it('is empty and valid without data', () => {
    const r = evaluateClimbDraft(emptyClimbDraft())
    expect(r).toMatchObject({ blocked: false, climbPerformance: undefined, climbSpeed: undefined })
  })

  it('saves a table without mass columns exactly as entered', () => {
    const r = evaluateClimbDraft(filled())
    expect(r.blocked).toBe(false)
    expect(r.climbPerformance).toEqual({
      sourceUnits: { pressureAltitude: 'ft', temperature: '°C', rateOfClimb: 'ft/min' },
      sourceReference: 'synthetic 5-9',
      dataPoints: [
        { pressureAltitude: 0, temperature: 0, rateOfClimb: 700 }, { pressureAltitude: 0, temperature: 20, rateOfClimb: 650 },
        { pressureAltitude: 4000, temperature: 0, rateOfClimb: 500 }, { pressureAltitude: 4000, temperature: 20, rateOfClimb: 450 },
      ],
    })
    expect(ClimbPerformanceSchema.safeParse(r.climbPerformance).success).toBe(true)
  })

  it('round-trips a stored table with masses and a speed unchanged', () => {
    const draft = climbDraftFromProfile(table as never, speed as never)
    expect(draft.withMass).toBe(true)
    expect(draft.masses).toEqual(['800', '1000'])
    const r = evaluateClimbDraft(draft)
    expect(r.climbPerformance).toBe(table)
    expect(r.climbSpeed).toBe(speed)
    // A touched table is rebuilt from the cells and still equals the stored one.
    const touched = evaluateClimbDraft({ ...draft, dirty: true, speedDirty: true })
    expect(touched.climbPerformance).toEqual(table)
    expect(touched.climbSpeed).toEqual(speed)
  })

  it('blocks a missing cell, a missing source reference and a bad speed, naming each', () => {
    const d = filled()
    const missing = evaluateClimbDraft({ ...d, cells: [[['700', ''], ['500', '450']]] })
    expect(missing.table).toMatchObject({ status: 'invalid' })
    expect(JSON.stringify(missing.table)).toContain('Missing rate of climb at pressure altitude 0 ft, temperature 20 °C.')
    expect(JSON.stringify(evaluateClimbDraft({ ...d, sourceReference: ' ' }).table)).toContain('POH page or section')
    const bad = evaluateClimbDraft({ ...d, speed: { value: '0', unit: 'kt', basis: 'IAS', reference: '' }, speedDirty: true })
    expect(bad.blocked).toBe(true)
    expect(bad.speed).toMatchObject({ status: 'invalid' })
    expect(evaluateClimbDraft({ ...d, cells: [[['700', '650'], ['500', '20000']]] }).blocked).toBe(true)
  })

  it('warns, without blocking, when the rate of climb rises with altitude', () => {
    const d = filled()
    const r = evaluateClimbDraft({ ...d, cells: [[['500', '450'], ['700', '650']]] })
    expect(r.blocked).toBe(false)
    expect(r.table).toMatchObject({ status: 'ok' })
    expect(r.table.status === 'ok' && r.table.warnings.join(' ')).toContain('Rate of climb rises from 500 to 700 ft/min as pressure altitude rises')
  })

  it('switching mass columns on needs a mass before it saves', () => {
    const d = setClimbWithMass(filled(), true)
    expect(evaluateClimbDraft(d).table).toMatchObject({ status: 'invalid' })
    expect(evaluateClimbDraft({ ...d, masses: ['900'] }).climbPerformance?.sourceUnits.mass).toBe('kg')
  })

  it('stores a speed without a table', () => {
    const r = evaluateClimbDraft({ ...emptyClimbDraft(), speed: { value: '110', unit: 'km/h', basis: 'CAS', reference: 'p. 5' }, speedDirty: true })
    expect(r.climbSpeed).toEqual({ value: 110, unit: 'km/h', basis: 'CAS', reference: 'p. 5' })
    expect(r.climbPerformance).toBeUndefined()
  })
})
