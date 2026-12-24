import { describe, expect, it } from 'vitest'
import { computePohDistances } from '@/core/logic/performance.poh-distance'
import { exportProfileToJson, importProfileFromJson } from '../services/profile.import'
import {
  applyPastedGrid, draftsFromProfiles, emptyGridDraft, evaluateDrafts, evaluateGridDraft, gridDraftFromTable,
  parsePastedGrid, resizeGrid, type PerformanceGridDraft,
} from '../services/performance-table-entry'

// Synthetic wiring values only; not POH data.
const PASTE = 'PA\\T\t0\t20\n0\t100\t120\n2000\t130\t150'

function filled(): PerformanceGridDraft {
  const base = resizeGrid(emptyGridDraft(), ['900'], [], [])
  const parsed = parsePastedGrid(PASTE)
  if (!parsed.ok) throw new Error(parsed.error.key)
  const applied = applyPastedGrid(base, 0, parsed)
  if (!applied.ok) throw new Error(applied.error.key)
  return applied.draft
}

describe('parsePastedGrid', () => {
  it('reads tab separated spreadsheet cells', () => {
    expect(parsePastedGrid(PASTE)).toEqual({ ok: true, temperatures: ['0', '20'], altitudes: ['0', '2000'], rows: [['100', '120'], ['130', '150']] })
  })
  it('reads CSV and semicolon with decimal comma and CRLF', () => {
    const csv = parsePastedGrid(',0,20\r\n0,100.5,120\r\n')
    expect(csv).toMatchObject({ ok: true, rows: [['100.5', '120']] })
    const semi = parsePastedGrid(';0;20\n0;100,5;120;\n')
    expect(semi).toMatchObject({ ok: true, rows: [['100,5', '120']] })
  })
  it('keeps short rows so the missing cell is named later', () => {
    expect(parsePastedGrid('x\t0\t20\n0\t100')).toMatchObject({ ok: true, rows: [['100', '']] })
  })
  it('rejects values beyond the header, text, thousands grouping and a bare header', () => {
    expect(parsePastedGrid('x\t0\n0\t1\t2')).toMatchObject({ ok: false })
    expect(parsePastedGrid('x\t0\n0\tabc')).toEqual({ ok: false, error: { key: 'svc.table.paste.notPlain', params: { value: 'abc', whatKey: 'tbl.axisName.distance' } } })
    expect(parsePastedGrid('x\t0\n0\t1,200')).toMatchObject({ ok: false })
    expect(parsePastedGrid('x\t0')).toMatchObject({ ok: false })
    expect(parsePastedGrid('x\t\t5\n0\t1\t2')).toMatchObject({ ok: false })
  })
})

describe('evaluateGridDraft', () => {
  it('builds a schema table with declared units from a complete grid', () => {
    const r = evaluateGridDraft('TakeoffRoll', { ...filled(), units: { mass: 'lb', pressureAltitude: 'ft', temperature: '°F', distance: 'ft' }, sourceReference: ' Rev 3 p.5 ' })
    expect(r.status).toBe('ok')
    if (r.status !== 'ok') return
    expect(r.table.sourceUnits).toEqual({ mass: 'lb', pressureAltitude: 'ft', temperature: '°F', distance: 'ft' })
    expect(r.table.sourceReference).toBe('Rev 3 p.5')
    expect(r.table.dataPoints).toHaveLength(4)
    expect(r.table.dataPoints).toContainEqual({ mass: 900, pressureAltitude: 2000, temperature: 20, distance: 150 })
  })
  it('names every missing cell and blocks', () => {
    const d = filled()
    d.cells[0]![1]![0] = ''
    const r = evaluateGridDraft('LandingRoll', d)
    expect(r).toEqual({ status: 'invalid', errors: ['Missing distance at mass 900 kg, pressure altitude 2000 ft, temperature 0 °C.'] })
  })
  it('blocks malformed, negative and duplicate entries', () => {
    const d = filled()
    d.cells[0]![0]![0] = 'x'
    d.cells[0]![0]![1] = '-5'
    d.temperatures = ['0', '0']
    const r = evaluateGridDraft('LandingRoll', d)
    expect(r.status).toBe('invalid')
    d.temperatures = ['0', '20']
    const r2 = evaluateGridDraft('LandingRoll', d)
    expect(r2.status === 'invalid' && r2.errors.join(' ')).toContain('"x"')
    expect(r2.status === 'invalid' && r2.errors.join(' ')).toContain('"-5"')
  })
  it('warns but does not block when distance falls with temperature, altitude or mass', () => {
    const d = resizeGrid(filled(), ['900', '1000'], ['0', '2000'], ['0', '20'])
    d.cells = [[['100', '90'], ['80', '150']], [['50', '120'], ['130', '150']]]
    const r = evaluateGridDraft('TakeoffRoll', d)
    expect(r.status).toBe('ok')
    const text = r.status === 'ok' ? r.warnings.join('\n') : ''
    expect(text).toContain('as temperature rises')
    expect(text).toContain('as pressure altitude rises')
    expect(text).toContain('as mass rises')
  })
  it('treats an untouched stored table as is and an empty entry as not supplied', () => {
    expect(evaluateGridDraft('TakeoffRoll', emptyGridDraft())).toEqual({ status: 'empty' })
    const table = { flightPhase: 'TakeoffRoll' as const, dataPoints: [{ mass: 900, pressureAltitude: 0, temperature: 0, distance: 1 }, { mass: 900, pressureAltitude: 0, temperature: 10, distance: 2 }, { mass: 800, pressureAltitude: 0, temperature: 0, distance: 1 }] }
    const draft = gridDraftFromTable(table)
    expect(evaluateGridDraft('TakeoffRoll', draft)).toMatchObject({ status: 'ok', table })
    expect(evaluateGridDraft('TakeoffRoll', { ...draft, dirty: true }).status).toBe('invalid')
  })
  it('refuses a second mass pasted with different axes', () => {
    const two = resizeGrid(filled(), ['900', '1000'], ['0', '2000'], ['0', '20'], { m: [0, null] })
    const other = parsePastedGrid('x\t5\t20\n0\t1\t2\n2000\t3\t4')
    expect(other.ok && applyPastedGrid(two, 1, other)).toMatchObject({ ok: false })
  })
})

describe('entered tables drive the lookup and exchange files', () => {
  it('round-trips through export/import and feeds computePohDistances', () => {
    const entered = filled()
    const drafts = draftsFromProfiles(undefined)
    const tables = (['TakeoffRoll', 'TakeoffDistance50ft', 'LandingRoll', 'LandingDistance50ft'] as const)
    for (const t of tables) drafts[t] = entered
    const evaluation = evaluateDrafts(drafts)
    expect(evaluation.blocked).toBe(false)
    const profiles = tables.map((t) => { const r = evaluateGridDraft(t, entered); if (r.status !== 'ok') throw new Error('x'); return r.table })
    expect(evaluation.profiles).toHaveLength(4)
    const base = {
      id: '00000000-0000-4000-a000-000000000099', ownerId: 'u', registration: 'D-EBPN', manufacturer: 'X', model: 'Y', icaoTypeDesignator: 'P208',
      sourceUnit: 'kg', referenceDatumDescription: 'd', referenceDatumLocation: 's', shareCode: null, status: 'draft', schemaVersion: 1, passengerProfiles: [],
      weighingReports: [{ bem: 432, emptyCg: 1.8, weighingDate: '2025-01-01', validFrom: '2025-01-01' }],
      loadPoints: [{ name: 'Pilot', arm: 1.8, armLookup: [], operationalLimit: 110, defaultQuantity: 0, unit: 'kg', allowableCategories: null, fuelTank: null }],
      certificationCategories: [{ category: 'Normal', mtom: 1000, maxZeroFuelMass: null, graphType: 'arm', envelope: [{ armOrMoment: 1.8, mass: 400 }, { armOrMoment: 1.8, mass: 1000 }, { armOrMoment: 2, mass: 1000 }, { armOrMoment: 2, mass: 400 }] }],
      performanceProfiles: profiles,
    }
    const reimported = importProfileFromJson(exportProfileToJson(importProfileFromJson(JSON.stringify(base))))
    expect(reimported.performanceProfiles).toEqual(profiles)
    const result = computePohDistances({ ...reimported, status: 'verified' }, { mass: 900, pressureAltitude: 1000, temperature: 10 })
    expect(result).toMatchObject({ status: 'success', distances: { takeoffRoll: expect.closeTo(125, 5) } })
  })
})
