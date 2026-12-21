import { parseDecimalText } from '@/core/logic/decimal-text'
import { LEGACY_PERFORMANCE_UNITS } from '@/core/adapters/performance-source-units'
import type { AircraftProfilePerformanceProfile } from '@/core/adapters/aircraft.schema'

export type PerformancePhase = AircraftProfilePerformanceProfile['flightPhase']
export type PerformanceUnits = NonNullable<AircraftProfilePerformanceProfile['sourceUnits']>

export const PERFORMANCE_PHASES: readonly { phase: PerformancePhase; short: string; label: string }[] = [
  { phase: 'TakeoffRoll', short: 'TOR', label: 'Takeoff ground roll (TOR)' },
  { phase: 'TakeoffDistance50ft', short: 'TOD', label: 'Takeoff distance over 50 ft (TOD)' },
  { phase: 'LandingRoll', short: 'LR', label: 'Landing ground roll (LR)' },
  { phase: 'LandingDistance50ft', short: 'LD', label: 'Landing distance over 50 ft (LD)' },
]

/**
 * Text-based entry state for one POH table. Cells stay strings so half-typed or pasted
 * values are never silently coerced; `cells[mass][altitude][temperature]` is the distance.
 */
export interface PerformanceGridDraft {
  units: PerformanceUnits
  sourceReference: string
  extrapolationProhibited: boolean
  masses: string[]
  altitudes: string[]
  temperatures: string[]
  cells: string[][][]
  /** Set by any pilot edit. An untouched table is saved exactly as stored. */
  dirty: boolean
  original?: AircraftProfilePerformanceProfile
}

export type PerformanceDrafts = Record<PerformancePhase, PerformanceGridDraft>

export function emptyGridDraft(): PerformanceGridDraft {
  return {
    units: { ...LEGACY_PERFORMANCE_UNITS },
    sourceReference: '',
    extrapolationProhibited: false,
    masses: [], altitudes: [], temperatures: [], cells: [],
    dirty: false,
  }
}

function sortedUnique(values: number[]): number[] {
  return [...new Set(values)].sort((a, b) => a - b)
}

export function gridDraftFromTable(table: AircraftProfilePerformanceProfile): PerformanceGridDraft {
  const masses = sortedUnique(table.dataPoints.map((p) => p.mass))
  const altitudes = sortedUnique(table.dataPoints.map((p) => p.pressureAltitude))
  const temperatures = sortedUnique(table.dataPoints.map((p) => p.temperature))
  const cells = masses.map(() => altitudes.map(() => temperatures.map(() => '')))
  for (const p of table.dataPoints) {
    cells[masses.indexOf(p.mass)]![altitudes.indexOf(p.pressureAltitude)]![temperatures.indexOf(p.temperature)] = String(p.distance)
  }
  return {
    units: { ...(table.sourceUnits ?? LEGACY_PERFORMANCE_UNITS) },
    sourceReference: table.sourceReference ?? '',
    extrapolationProhibited: table.extrapolation === 'prohibited',
    masses: masses.map(String), altitudes: altitudes.map(String), temperatures: temperatures.map(String),
    cells, dirty: false, original: table,
  }
}

export function draftsFromProfiles(tables: readonly AircraftProfilePerformanceProfile[] | undefined): PerformanceDrafts {
  const find = (phase: PerformancePhase) => tables?.find((t) => t.flightPhase === phase)
  const make = (phase: PerformancePhase) => { const t = find(phase); return t ? gridDraftFromTable(t) : emptyGridDraft() }
  return {
    TakeoffRoll: make('TakeoffRoll'), TakeoffDistance50ft: make('TakeoffDistance50ft'),
    LandingRoll: make('LandingRoll'), LandingDistance50ft: make('LandingDistance50ft'),
  }
}

export function isGridDraftEmpty(draft: PerformanceGridDraft): boolean {
  const blank = (s: string) => s.trim() === ''
  return draft.masses.every(blank) && draft.altitudes.every(blank) && draft.temperatures.every(blank)
    && draft.cells.every((m) => m.every((a) => a.every(blank)))
}

export type GridEvaluation =
  | { status: 'empty' }
  | { status: 'invalid'; errors: string[] }
  | { status: 'ok'; table: AircraftProfilePerformanceProfile; warnings: string[] }

const MAX_LISTED = 12
const MAX_POINTS = 1000

function listCapped(items: string[]): string[] {
  return items.length <= MAX_LISTED ? items : [...items.slice(0, MAX_LISTED), `…and ${items.length - MAX_LISTED} more.`]
}

function parseAxis(values: string[], label: string, errors: string[]): number[] | null {
  const out: number[] = []
  values.forEach((raw, i) => {
    const parsed = parseDecimalText(raw, true)
    if (parsed.status !== 'ok') {
      errors.push(raw.trim() === '' ? `${label} ${i + 1} is empty.` : `${label} "${raw.trim()}" is not a plain number (use a decimal point, no thousands separator).`)
    } else out.push(parsed.value)
  })
  if (out.length !== values.length) return null
  if (new Set(out).size !== out.length) {
    errors.push(`${label} values must be distinct; remove the duplicate.`)
    return null
  }
  return out
}

/**
 * Validates an entry grid. Missing, malformed or duplicate entries block (named); a distance
 * that does not rise with mass, pressure altitude or temperature only warns, because POH
 * tables can legitimately contain rounding artefacts.
 */
export function evaluateGridDraft(phase: PerformancePhase, draft: PerformanceGridDraft): GridEvaluation {
  if (!draft.dirty && draft.original) return { status: 'ok', table: draft.original, warnings: [] }
  if (isGridDraftEmpty(draft)) return { status: 'empty' }
  const errors: string[] = []
  const masses = parseAxis(draft.masses, 'Mass', errors)
  const altitudes = parseAxis(draft.altitudes, 'Pressure altitude', errors)
  const temperatures = parseAxis(draft.temperatures, 'Temperature', errors)
  if (draft.masses.length === 0) errors.push('Add at least one mass.')
  if (draft.altitudes.length === 0) errors.push('Add at least one pressure altitude.')
  if (draft.temperatures.length === 0) errors.push('Add at least one temperature.')
  if (masses?.some((m) => m <= 0)) errors.push('Mass values must be positive.')
  if (draft.masses.length * draft.altitudes.length * draft.temperatures.length > MAX_POINTS) {
    errors.push(`A table holds at most ${MAX_POINTS} points.`)
  }
  if (!masses || !altitudes || !temperatures || errors.length) return { status: 'invalid', errors: listCapped(errors) }

  const u = draft.units
  const missing: string[] = []
  const bad: string[] = []
  const dataPoints: AircraftProfilePerformanceProfile['dataPoints'] = []
  const where = (m: number, a: number, t: number) =>
    `mass ${m} ${u.mass}, pressure altitude ${a} ${u.pressureAltitude}, temperature ${t} ${u.temperature}`
  masses.forEach((mass, mi) => altitudes.forEach((alt, ai) => temperatures.forEach((temp, ti) => {
    const raw = draft.cells[mi]?.[ai]?.[ti] ?? ''
    if (raw.trim() === '') { missing.push(`Missing distance at ${where(mass, alt, temp)}.`); return }
    const parsed = parseDecimalText(raw, true)
    if (parsed.status !== 'ok' || parsed.value <= 0) {
      bad.push(`Distance "${raw.trim()}" at ${where(mass, alt, temp)} must be a plain number above zero.`)
      return
    }
    dataPoints.push({ mass, pressureAltitude: alt, temperature: temp, distance: parsed.value })
  })))
  if (missing.length || bad.length) return { status: 'invalid', errors: listCapped([...missing, ...bad]) }

  const table: AircraftProfilePerformanceProfile = {
    flightPhase: phase,
    sourceUnits: { ...u },
    ...(draft.sourceReference.trim() ? { sourceReference: draft.sourceReference.trim().slice(0, 500) } : {}),
    ...(draft.extrapolationProhibited ? { extrapolation: 'prohibited' as const } : {}),
    dataPoints,
  }
  return { status: 'ok', table, warnings: monotonicityWarnings(draft, masses, altitudes, temperatures) }
}

function monotonicityWarnings(draft: PerformanceGridDraft, masses: number[], altitudes: number[], temperatures: number[]): string[] {
  const dist = new Map<string, number>()
  masses.forEach((m, mi) => altitudes.forEach((a, ai) => temperatures.forEach((t, ti) =>
    dist.set(`${m}|${a}|${t}`, Number(draft.cells[mi]![ai]![ti]!.trim().replace(',', '.'))))))
  const sm = [...masses].sort((x, y) => x - y)
  const sa = [...altitudes].sort((x, y) => x - y)
  const st = [...temperatures].sort((x, y) => x - y)
  const u = draft.units
  const out: string[] = []
  const check = (axis: string, unit: string, lo: number, hi: number, dLo: number, dHi: number, ctx: string) => {
    if (dHi < dLo) out.push(`Distance falls from ${dLo} to ${dHi} ${u.distance} as ${axis} rises from ${lo} to ${hi} ${unit} (${ctx}). Check against the POH.`)
  }
  for (const m of sm) for (const a of sa) for (let i = 1; i < st.length; i++) {
    check('temperature', u.temperature, st[i - 1]!, st[i]!, dist.get(`${m}|${a}|${st[i - 1]}`)!, dist.get(`${m}|${a}|${st[i]}`)!, `mass ${m} ${u.mass}, pressure altitude ${a} ${u.pressureAltitude}`)
  }
  for (const m of sm) for (const t of st) for (let i = 1; i < sa.length; i++) {
    check('pressure altitude', u.pressureAltitude, sa[i - 1]!, sa[i]!, dist.get(`${m}|${sa[i - 1]}|${t}`)!, dist.get(`${m}|${sa[i]}|${t}`)!, `mass ${m} ${u.mass}, temperature ${t} ${u.temperature}`)
  }
  for (const a of sa) for (const t of st) for (let i = 1; i < sm.length; i++) {
    check('mass', u.mass, sm[i - 1]!, sm[i]!, dist.get(`${sm[i - 1]}|${a}|${t}`)!, dist.get(`${sm[i]}|${a}|${t}`)!, `pressure altitude ${a} ${u.pressureAltitude}, temperature ${t} ${u.temperature}`)
  }
  return listCapped(out)
}

export interface DraftsEvaluation {
  /** Tables to store; undefined when no table was entered. */
  profiles: AircraftProfilePerformanceProfile[] | undefined
  blocked: boolean
  byPhase: Record<PerformancePhase, GridEvaluation>
}

export function evaluateDrafts(drafts: PerformanceDrafts): DraftsEvaluation {
  const byPhase = {} as Record<PerformancePhase, GridEvaluation>
  const profiles: AircraftProfilePerformanceProfile[] = []
  let blocked = false
  for (const { phase } of PERFORMANCE_PHASES) {
    const result = evaluateGridDraft(phase, drafts[phase])
    byPhase[phase] = result
    if (result.status === 'invalid') blocked = true
    if (result.status === 'ok') profiles.push(result.table)
  }
  return { profiles: profiles.length ? profiles : undefined, blocked, byPhase }
}

export type PasteResult =
  | { ok: true; temperatures: string[]; altitudes: string[]; rows: string[][] }
  | { ok: false; error: string }

/**
 * Parses a spreadsheet block for one mass: the first row holds the temperatures (first cell
 * may be blank or a label), each further row starts with a pressure altitude followed by distances.
 * Tab wins over semicolon over comma, so a decimal comma survives tab/semicolon exports.
 */
export function parsePastedGrid(text: string): PasteResult {
  const lines = text.replace(/\r\n?/g, '\n').split('\n').filter((l) => l.trim() !== '')
  if (lines.length < 2) return { ok: false, error: 'Paste a header row of temperatures and at least one row of pressure altitude and distances.' }
  const delimiter = text.includes('\t') ? '\t' : text.includes(';') ? ';' : ','
  const grid = lines.map((line) => {
    const cells = line.split(delimiter).map((c) => c.trim().replace(/^"(.*)"$/, '$1').trim())
    while (cells.length > 1 && cells[cells.length - 1] === '') cells.pop()
    return cells
  })
  const header = grid[0]!.slice(1)
  if (header.length === 0 || header.some((c) => c === '')) return { ok: false, error: 'The header row needs a temperature in every column after the first.' }
  const rows = grid.slice(1)
  for (const [i, row] of rows.entries()) {
    if (row.length > header.length + 1) return { ok: false, error: `Row ${i + 2} has more values than the ${header.length} temperature columns.` }
    if (row[0] === '') return { ok: false, error: `Row ${i + 2} has no pressure altitude.` }
  }
  const checks: [string, string][] = [
    ...header.map((c): [string, string] => [c, 'temperature']),
    ...rows.map((r): [string, string] => [r[0]!, 'pressure altitude']),
    ...rows.flatMap((r) => r.slice(1).filter((c) => c !== '').map((c): [string, string] => [c, 'distance'])),
  ]
  for (const [cell, what] of checks) {
    if (parseDecimalText(cell, true).status !== 'ok') return { ok: false, error: `"${cell}" is not a plain number (${what}). Use a decimal point and no thousands separator.` }
  }
  return {
    ok: true,
    temperatures: header,
    altitudes: rows.map((r) => r[0]!),
    rows: rows.map((r) => header.map((_, i) => r[i + 1] ?? '')),
  }
}

export type ApplyResult = { ok: true; draft: PerformanceGridDraft } | { ok: false; error: string }

const sameNumbers = (a: string[], b: string[]) =>
  a.length === b.length && a.every((v, i) => parseDecimalText(v).status === 'ok' && parseDecimalText(b[i]!).status === 'ok'
    && (parseDecimalText(v) as { value: number }).value === (parseDecimalText(b[i]!) as { value: number }).value)

/**
 * Writes a pasted block into the mass at `massIndex`. All masses share one altitude and
 * temperature axis (the lookup needs a full grid), so a block with other axes is refused.
 */
export function applyPastedGrid(draft: PerformanceGridDraft, massIndex: number, pasted: Extract<PasteResult, { ok: true }>): ApplyResult {
  if (massIndex < 0 || massIndex >= draft.masses.length) return { ok: false, error: 'Add a mass before pasting a grid.' }
  const hasAxes = draft.altitudes.length > 0 || draft.temperatures.length > 0
  const otherFilled = draft.cells.some((m, i) => i !== massIndex && m.some((a) => a.some((c) => c.trim() !== '')))
  if (hasAxes && otherFilled && !(sameNumbers(draft.altitudes, pasted.altitudes) && sameNumbers(draft.temperatures, pasted.temperatures))) {
    return { ok: false, error: 'The pasted pressure altitudes and temperatures differ from the axes of the masses already entered. Every mass uses the same axes.' }
  }
  const cells = draft.masses.map((_, mi) => {
    if (mi === massIndex) return pasted.rows.map((r) => [...r])
    return pasted.altitudes.map((_a, ai) => pasted.temperatures.map((_t, ti) => (otherFilled ? draft.cells[mi]?.[ai]?.[ti] : '') ?? ''))
  })
  return { ok: true, draft: { ...draft, altitudes: [...pasted.altitudes], temperatures: [...pasted.temperatures], cells, dirty: true } }
}

/** Axis edits keep the 3-D cell array in step with the axes. */
export function resizeGrid(draft: PerformanceGridDraft, masses: string[], altitudes: string[], temperatures: string[], map: { m?: (number | null)[]; a?: (number | null)[]; t?: (number | null)[] } = {}): PerformanceGridDraft {
  const idx = (len: number, m?: (number | null)[]) => Array.from({ length: len }, (_, i) => (m ? m[i] ?? null : i))
  const mi = idx(masses.length, map.m)
  const ai = idx(altitudes.length, map.a)
  const ti = idx(temperatures.length, map.t)
  const cells = mi.map((m) => ai.map((a) => ti.map((t) => (m === null || a === null || t === null ? '' : draft.cells[m]?.[a]?.[t] ?? ''))))
  return { ...draft, masses, altitudes, temperatures, cells, dirty: true }
}
