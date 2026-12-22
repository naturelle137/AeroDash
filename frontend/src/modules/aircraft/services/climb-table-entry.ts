import { parseDecimalText } from '@/core/logic/decimal-text'
import {
  ClimbPerformanceSchema, ClimbSpeedSchema,
  type AircraftProfileClimbPerformance, type AircraftProfileClimbSpeed,
} from '@/core/adapters/aircraft.schema'
import {
  applyPastedGrid, emptyGridDraft, resizeGrid,
  type PerformanceGridDraft,
} from './performance-table-entry'

export type ClimbRateUnit = AircraftProfileClimbPerformance['sourceUnits']['rateOfClimb']
export type ClimbSpeedUnit = AircraftProfileClimbSpeed['unit']
export type ClimbSpeedBasis = AircraftProfileClimbSpeed['basis']

export const CLIMB_ACCEPTED_FORMS = 'Only a rate of climb at a stated climb speed is accepted; gradient tables and Vx/Vy pairs without a rate of climb cannot be entered.'

export interface ClimbSpeedDraft {
  value: string
  unit: ClimbSpeedUnit
  basis: ClimbSpeedBasis
  reference: string
}

/**
 * Entry state for the POH climb table. It reuses the distance grid draft: `cells[mass][altitude][temperature]`
 * holds the rate of climb. Without mass columns (`withMass` false) one hidden placeholder mass keeps
 * the grid helpers (paste, resize) valid; it is never stored.
 */
export interface ClimbDraft extends PerformanceGridDraft {
  withMass: boolean
  rateUnit: ClimbRateUnit
  speed: ClimbSpeedDraft
  /** Stored climb data as loaded; saved unchanged until the pilot edits it. */
  originalClimb?: AircraftProfileClimbPerformance
  originalSpeed?: AircraftProfileClimbSpeed
  speedDirty: boolean
}

const emptySpeed = (): ClimbSpeedDraft => ({ value: '', unit: 'kt', basis: 'IAS', reference: '' })

export function emptyClimbDraft(): ClimbDraft {
  return { ...emptyGridDraft(), masses: [''], cells: [[]], withMass: false, rateUnit: 'ft/min', speed: emptySpeed(), speedDirty: false }
}

const sortedUnique = (values: number[]) => [...new Set(values)].sort((a, b) => a - b)

export function climbDraftFromProfile(
  table: AircraftProfileClimbPerformance | undefined,
  speed: AircraftProfileClimbSpeed | undefined,
): ClimbDraft {
  const draft = emptyClimbDraft()
  if (speed) {
    draft.speed = { value: String(speed.value), unit: speed.unit, basis: speed.basis, reference: speed.reference }
    draft.originalSpeed = speed
  }
  if (!table) return draft
  const withMass = table.sourceUnits.mass !== undefined
  const masses = withMass ? sortedUnique(table.dataPoints.map((p) => p.mass!)) : [0]
  const altitudes = sortedUnique(table.dataPoints.map((p) => p.pressureAltitude))
  const temperatures = sortedUnique(table.dataPoints.map((p) => p.temperature))
  const cells = masses.map(() => altitudes.map(() => temperatures.map(() => '')))
  for (const p of table.dataPoints) {
    cells[masses.indexOf(p.mass ?? 0)]![altitudes.indexOf(p.pressureAltitude)]![temperatures.indexOf(p.temperature)] = String(p.rateOfClimb)
  }
  return {
    ...draft,
    units: { ...draft.units, mass: table.sourceUnits.mass ?? 'kg', pressureAltitude: table.sourceUnits.pressureAltitude, temperature: table.sourceUnits.temperature },
    rateUnit: table.sourceUnits.rateOfClimb,
    sourceReference: table.sourceReference,
    withMass,
    masses: withMass ? masses.map(String) : [''],
    altitudes: altitudes.map(String),
    temperatures: temperatures.map(String),
    cells,
    originalClimb: table,
  }
}

export function isClimbDraftEmpty(draft: ClimbDraft): boolean {
  const blank = (s: string) => s.trim() === ''
  return draft.altitudes.every(blank) && draft.temperatures.every(blank)
    && (draft.withMass ? draft.masses.every(blank) : true)
    && draft.cells.every((m) => m.every((a) => a.every(blank)))
}

export type ClimbTableEvaluation =
  | { status: 'empty' }
  | { status: 'invalid'; errors: string[] }
  | { status: 'ok'; table: AircraftProfileClimbPerformance; warnings: string[] }

export type ClimbSpeedEvaluation =
  | { status: 'empty' }
  | { status: 'invalid'; errors: string[] }
  | { status: 'ok'; speed: AircraftProfileClimbSpeed }

export interface ClimbEvaluation {
  table: ClimbTableEvaluation
  speed: ClimbSpeedEvaluation
  blocked: boolean
  climbPerformance: AircraftProfileClimbPerformance | undefined
  climbSpeed: AircraftProfileClimbSpeed | undefined
}

const MAX_LISTED = 12
const MAX_POINTS = 1000
const cap = (items: string[]) => items.length <= MAX_LISTED ? items : [...items.slice(0, MAX_LISTED), `…and ${items.length - MAX_LISTED} more.`]

function axis(values: string[], label: string, errors: string[]): number[] | null {
  const out: number[] = []
  values.forEach((raw, i) => {
    const parsed = parseDecimalText(raw, true)
    if (parsed.status !== 'ok') errors.push(raw.trim() === '' ? `${label} ${i + 1} is empty.` : `${label} "${raw.trim()}" is not a plain number (use a decimal point, no thousands separator).`)
    else out.push(parsed.value)
  })
  if (out.length !== values.length) return null
  if (new Set(out).size !== out.length) { errors.push(`${label} values must be distinct; remove the duplicate.`); return null }
  return out
}

function evaluateTable(draft: ClimbDraft): ClimbTableEvaluation {
  if (!draft.dirty && draft.originalClimb) return { status: 'ok', table: draft.originalClimb, warnings: [] }
  if (isClimbDraftEmpty(draft) && draft.sourceReference.trim() === '') return { status: 'empty' }
  const errors: string[] = []
  const masses = draft.withMass ? axis(draft.masses, 'Mass', errors) : [0]
  const altitudes = axis(draft.altitudes, 'Pressure altitude', errors)
  const temperatures = axis(draft.temperatures, 'Temperature', errors)
  if (draft.withMass && draft.masses.length === 0) errors.push('Add at least one mass or remove the mass columns.')
  if (draft.altitudes.length === 0) errors.push('Add at least one pressure altitude.')
  if (draft.temperatures.length === 0) errors.push('Add at least one temperature.')
  if (draft.withMass && masses?.some((m) => m <= 0)) errors.push('Mass values must be positive.')
  if (draft.sourceReference.trim() === '') errors.push('Enter the POH page or section the table was copied from.')
  if (draft.masses.length * draft.altitudes.length * draft.temperatures.length > MAX_POINTS) errors.push(`A table holds at most ${MAX_POINTS} points.`)
  if (!masses || !altitudes || !temperatures || errors.length) return { status: 'invalid', errors: cap(errors) }

  const u = draft.units
  const missing: string[] = []
  const bad: string[] = []
  const dataPoints: AircraftProfileClimbPerformance['dataPoints'] = []
  const where = (m: number, a: number, t: number) =>
    `${draft.withMass ? `mass ${m} ${u.mass}, ` : ''}pressure altitude ${a} ${u.pressureAltitude}, temperature ${t} ${u.temperature}`
  masses.forEach((mass, mi) => altitudes.forEach((alt, ai) => temperatures.forEach((temp, ti) => {
    const raw = draft.cells[mi]?.[ai]?.[ti] ?? ''
    if (raw.trim() === '') { missing.push(`Missing rate of climb at ${where(mass, alt, temp)}.`); return }
    const parsed = parseDecimalText(raw, true)
    if (parsed.status !== 'ok' || parsed.value <= 0 || parsed.value > 10_000) {
      bad.push(`Rate of climb "${raw.trim()}" at ${where(mass, alt, temp)} must be a plain number above zero and at most 10000.`)
      return
    }
    dataPoints.push({ pressureAltitude: alt, temperature: temp, rateOfClimb: parsed.value, ...(draft.withMass ? { mass } : {}) })
  })))
  if (missing.length || bad.length) return { status: 'invalid', errors: cap([...missing, ...bad]) }

  const table: AircraftProfileClimbPerformance = {
    sourceUnits: { ...(draft.withMass ? { mass: u.mass } : {}), pressureAltitude: u.pressureAltitude, temperature: u.temperature, rateOfClimb: draft.rateUnit },
    sourceReference: draft.sourceReference.trim().slice(0, 500),
    dataPoints,
  }
  const parsed = ClimbPerformanceSchema.safeParse(table)
  if (!parsed.success) return { status: 'invalid', errors: ['The table is not a regular grid of altitude, temperature and mass; fill every combination once.'] }
  return { status: 'ok', table: parsed.data, warnings: warnings(draft, masses, altitudes, temperatures) }
}

/** Rate of climb should not rise with mass, pressure altitude or temperature; a rise only warns (POH rounding). */
function warnings(draft: ClimbDraft, masses: number[], altitudes: number[], temperatures: number[]): string[] {
  const rate = new Map<string, number>()
  masses.forEach((m, mi) => altitudes.forEach((a, ai) => temperatures.forEach((t, ti) =>
    rate.set(`${m}|${a}|${t}`, Number(draft.cells[mi]![ai]![ti]!.trim().replace(',', '.'))))))
  const sm = [...masses].sort((x, y) => x - y)
  const sa = [...altitudes].sort((x, y) => x - y)
  const st = [...temperatures].sort((x, y) => x - y)
  const u = draft.units
  const out: string[] = []
  const check = (name: string, unit: string, lo: number, hi: number, rLo: number, rHi: number, ctx: string) => {
    if (rHi > rLo) out.push(`Rate of climb rises from ${rLo} to ${rHi} ${draft.rateUnit} as ${name} rises from ${lo} to ${hi} ${unit} (${ctx}). Check against the POH.`)
  }
  const ctxMass = (m: number) => draft.withMass ? `mass ${m} ${u.mass}, ` : ''
  for (const m of sm) for (const a of sa) for (let i = 1; i < st.length; i++) {
    check('temperature', u.temperature, st[i - 1]!, st[i]!, rate.get(`${m}|${a}|${st[i - 1]}`)!, rate.get(`${m}|${a}|${st[i]}`)!, `${ctxMass(m)}pressure altitude ${a} ${u.pressureAltitude}`)
  }
  for (const m of sm) for (const t of st) for (let i = 1; i < sa.length; i++) {
    check('pressure altitude', u.pressureAltitude, sa[i - 1]!, sa[i]!, rate.get(`${m}|${sa[i - 1]}|${t}`)!, rate.get(`${m}|${sa[i]}|${t}`)!, `${ctxMass(m)}temperature ${t} ${u.temperature}`)
  }
  if (draft.withMass) {
    for (const a of sa) for (const t of st) for (let i = 1; i < sm.length; i++) {
      check('mass', u.mass, sm[i - 1]!, sm[i]!, rate.get(`${sm[i - 1]}|${a}|${t}`)!, rate.get(`${sm[i]}|${a}|${t}`)!, `pressure altitude ${a} ${u.pressureAltitude}, temperature ${t} ${u.temperature}`)
    }
  }
  return cap(out)
}

function evaluateSpeed(draft: ClimbDraft): ClimbSpeedEvaluation {
  if (!draft.speedDirty && draft.originalSpeed) return { status: 'ok', speed: draft.originalSpeed }
  const s = draft.speed
  if (s.value.trim() === '' && s.reference.trim() === '') return { status: 'empty' }
  const errors: string[] = []
  const parsed = parseDecimalText(s.value, true)
  if (parsed.status !== 'ok' || parsed.value <= 0 || parsed.value > 1000) errors.push('Climb speed must be a plain number above zero and at most 1000.')
  if (s.reference.trim() === '') errors.push('Enter the POH page or section the climb speed was copied from.')
  if (errors.length || parsed.status !== 'ok') return { status: 'invalid', errors }
  const result = ClimbSpeedSchema.safeParse({ value: parsed.value, unit: s.unit, basis: s.basis, reference: s.reference.trim().slice(0, 200) })
  return result.success ? { status: 'ok', speed: result.data } : { status: 'invalid', errors: ['The climb speed is not valid.'] }
}

export function evaluateClimbDraft(draft: ClimbDraft): ClimbEvaluation {
  const table = evaluateTable(draft)
  const speed = evaluateSpeed(draft)
  return {
    table, speed,
    blocked: table.status === 'invalid' || speed.status === 'invalid',
    climbPerformance: table.status === 'ok' ? table.table : undefined,
    climbSpeed: speed.status === 'ok' ? speed.speed : undefined,
  }
}

export const isClimbDirty = (draft: ClimbDraft) => draft.dirty || draft.speedDirty

export function applyClimbPaste(draft: ClimbDraft, massIndex: number, pasted: Parameters<typeof applyPastedGrid>[2]) {
  const applied = applyPastedGrid(draft, massIndex, pasted)
  return applied.ok ? { ok: true as const, draft: applied.draft as ClimbDraft } : applied
}

/** Switching mass columns on or off keeps altitude and temperature axes; rates are kept for the first mass only. */
export function setClimbWithMass(draft: ClimbDraft, withMass: boolean): ClimbDraft {
  if (withMass === draft.withMass) return draft
  return { ...resizeGrid(draft, [''], draft.altitudes, draft.temperatures), withMass } as ClimbDraft
}

export function resizeClimb(draft: ClimbDraft, masses: string[], altitudes: string[], temperatures: string[], map: Parameters<typeof resizeGrid>[4]): ClimbDraft {
  return resizeGrid(draft, masses, altitudes, temperatures, map) as ClimbDraft
}
