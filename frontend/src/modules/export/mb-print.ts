import { keyed } from '@/shared/i18n/notification-text'
import { translate } from '@/shared/i18n/translate'
import { compareWindLimits, windLimitsNotChecked } from '@/core/logic/wind-limits'
import { windComponentsInUnit, type WindComponentInput, type WindComponentResult, type WindSpeedUnit } from '@/core/logic/wind-components'
import { SHOWN_WITH_VALUE_IDS, type PerformancePresentation } from '@/modules/performance/services/performance-presentation'
import type { ElectricPresentation } from '@/modules/fuel-endurance/services/use-electric-planning'
import type { FuelPresentation } from '@/modules/fuel-endurance/services/use-fuel-planning'
import type { AircraftProfile } from '@/core/adapters/aircraft.schema'
import { WIND_HEADING_ENTRY, type UnverifiedEntry } from './export-gate'
import { normalizeMassToKg, normalizeArmToM, normalizeMomentToSI, parseSourceUnit } from '@/core/logic/unit-normalization'
import { requiresOccupancy } from '@/core/logic/station-kind'
import type { RetrievedMetar, RetrievedTaf } from '@/modules/weather/stores/weather-inputs.store'
import { evaluateVerificationFreshness } from '@/core/logic/profile-verification'
import { massToDisplay, armToDisplay, momentToDisplay, momentUnitLabel, ARM_DISPLAY_DECIMALS } from '@/core/logic/mb-display-units'
import type { ArmUnit, MassUnit } from '@/core/domain/units'
import { formatArm, formatFuelConservativeNonZero, formatMassConservative, formatMassLimitConservative, getDecimalPrecision } from '@/core/logic/display-rounding'
import type { BriefingAppendix } from './briefing-appendix'
import type { DisplayBlock } from '@/modules/mass-balance/services/decision-view-format'
import type { AircraftContext, CategoryDefinition, EnvelopePoint, MathCoreResult, MassBalanceState, Notification, StationInput } from '@/modules/mass-balance/stores/mass-balance.types'

export interface MbPrintSource {
  /** The Flight Prep decision view; page one of the pack. The pack states no overall flight status. */
  appendix?: BriefingAppendix
  decision?: readonly DisplayBlock[]
  performance?: PerformancePresentation
  weather?: { label: string; value: string; source: string }[]
  reports?: { metar: RetrievedMetar | null; taf: RetrievedTaf | null }
  wind?: { input: WindComponentInput; result: WindComponentResult; gustSource?: 'pilot' | 'retrieved' }
  fuel?: FuelPresentation
  state: MassBalanceState
  ready: boolean
  aircraft: AircraftContext | null
  profile: AircraftProfile | null
  category: CategoryDefinition | null
  stations: StationInput[]
  tripArrival?: { arm: number; moment: number; mass: number } | null
  chartEnvelope: EnvelopePoint[]
  result: MathCoreResult | null
  notifications: Notification[]
  energy?: ElectricPresentation
  pilotEntries?: readonly UnverifiedEntry[]
  /** Saved M&B result units (REQ-SYS-051); kg and m when absent. */
  resultUnits?: { mass: MassUnit; arm: ArmUnit }
  /** Saved wind-speed unit (REQ-SYS-051); kt when absent. */
  windSpeedUnit?: WindSpeedUnit
}

const computedExceedances: Readonly<Record<string, string>> = {
  'CRIT-MB-001': 'CG_OUT_OF_ENVELOPE',
  'CRIT-MB-002': 'MTOM_EXCEEDED',
  'CRIT-MB-003': 'CG_MIGRATION_EXCEEDED',
  'CRIT-MB-004': 'MZFM_EXCEEDED',
}

export function canPrintMb(source: MbPrintSource): boolean {
  const result = source.result
  const computedCritical = (note: Notification) => note.severity === 'CRITICAL' &&
    result?.violations.some(v => v.type === computedExceedances[note.id])
  // Only known, successfully computed exceedances may cross the critical-state gate.
  // System/adapter errors and unknown future criticals remain blocked.
  return source.ready && (source.state === 'WARNING' || source.state === 'VERIFIED_SAFE' ||
    (source.state === 'ERROR_CRITICAL' && source.notifications.some(computedCritical))) &&
    !!result?.success && !!source.aircraft && !!source.category &&
    source.profile?.id === source.aircraft.id &&
    [result.takeoffCenterOfGravityPoint, result.zeroFuelCenterOfGravityPoint,
      result.landingCenterOfGravityPoint, ...result.migrationPath,
      ...(result.burnPaths ?? []).flatMap(p => p.points)].every(p =>
      Number.isFinite(p.mass) && p.mass > 0 && Number.isFinite(p.arm) && Number.isFinite(p.moment)) &&
    !result.violations.some(v => v.type === 'INVALID_INPUT' && v.code !== 'OUT_OF_RANGE') &&
    !source.notifications.some(n => n.severity === 'ERROR' || (n.severity === 'CRITICAL' && !computedCritical(n))) &&
    source.stations.every(s => !s.hasError && Number.isFinite(s.weight) && s.weight >= 0 && (!s.mandatory || s.touched))
}

/** CRIT-UI-001 payload; fields name the sections whose values carry the inline [UNVERIFIED] marker. */
export function unverifiedGate(snapshot: MbPrintSnapshot) {
  const items = unverifiedItems(snapshot)
  if (!snapshot.unverified && !snapshot.runwayUnverified && !items.length) return null
  const parameters = [...new Set([...(snapshot.unverified ? ['aircraft.profile.status', 'massBalance.loading', 'massBalance.results', 'massBalance.envelope'] : []),
    ...(items.some(item => item.section === 'M&B results') ? ['massBalance.results'] : []),
    ...(items.some(item => item.section === 'Loading') ? ['massBalance.loading'] : []),
    ...(snapshot.runwayUnverified || snapshot.appendix?.aerodromes.some(leg => leg.unverified) ? ['airport.runway'] : []),
    ...(snapshot.weather.some(row => row.value.includes('[UNVERIFIED]')) || snapshot.appendix?.aerodromes.some(leg => leg.unverifiedWeather?.length) ? ['weather.inputs'] : []),
    ...(snapshot.reports.length ? ['weather.reports'] : []),
    ...(snapshot.unverified && snapshot.fuel?.rows.length ? ['fuel.plan'] : []),
    ...(snapshot.energy?.rows.length ? ['energy.plan'] : []),
    ...((snapshot.unverified && snapshot.performance?.groups.length) || items.some(item => item.section === 'Performance') ? ['performance.results'] : []),
    ...snapshot.pilotEntries.map(entry => entry.parameter)])]
  const notification: Notification = { id: 'CRIT-UI-001', severity: 'CRITICAL', ...keyed('notif.export.unverified'),
    context: 'UI.Validation', persistent: true, dismissible: false,
    action: { label: 'Review', labelKey: 'notif.export.review', event: 'ui.review_unverified', payload: { parameters, canForceSave: true } } }
  return { notification, parameters, status: snapshot.status, items }
}

export interface UnverifiedItem { section: string; label: string; value: string; unit: string; source: string }

/** Every snapshot value that prints with an [UNVERIFIED] marker, so the review list cannot drift from the printout. */
export function unverifiedItems(snapshot: MbPrintSnapshot): UnverifiedItem[] {
  const profile = `Aircraft profile (${snapshot.status.replace(/ \[UNVERIFIED\]$/, '')})`
  const items: UnverifiedItem[] = []
  // Results are only marked on a verified profile when they derive from imported loading.
  const derived = snapshot.unverified ? profile : 'Imported handover file'
  const add = (section: string, label: string, text: string, source: string) => {
    if (!text.includes('[UNVERIFIED')) return
    const clean = text.replace(/\s*\[UNVERIFIED[^\]]*\]/g, '').trim()
    const match = /^([-+]?\d[\d.,]*)\s*(.*)$/.exec(clean)
    items.push({ section, label, value: match?.[1] ?? clean, unit: match?.[2] ?? '', source })
  }
  for (const row of snapshot.loading) add('Loading', row.name, row.quantity, derived)
  for (const row of snapshot.points) {
    add('M&B results', `${row.label} mass`, row.mass, derived)
    add('M&B results', `${row.label} CG`, row.cg, derived)
    add('M&B results', `${row.label} limit`, row.limit.replace(/^[A-Z]+: /, ''), profile)
  }
  for (const row of snapshot.weighingReports) {
    add('Weighing reports', `Weighing ${row.date} mass`, row.mass, profile)
    add('Weighing reports', `Weighing ${row.date} CG`, row.cg, profile)
  }
  for (const row of snapshot.envelope) add('Envelope', `Envelope point at ${row.mass.replace(/ \[UNVERIFIED\]/, '')}`, row.horizontal, profile)
  for (const row of snapshot.fuel?.rows ?? []) add('Fuel plan', row.label, row.value, snapshot.unverified ? profile : row.typed ? 'Pilot-entered fuel plan' : derived)
  for (const row of snapshot.energy?.rows ?? []) add('Energy plan', row.label, row.value, 'Pilot-entered consumption (manual estimate)')
  if (snapshot.runwayUnverified && snapshot.performance?.runway.status === 'declared') {
    const source = snapshot.performance.runway.rows.find(row => row.label === 'Source reference')?.value ?? 'Unknown'
    for (const row of snapshot.performance.runway.rows) add('Airport runway', row.label, row.value, source)
  }
  for (const aerodrome of snapshot.appendix?.aerodromes ?? []) {
    for (const row of aerodrome.rows) {
      if ((aerodrome.unverified && ['TORA / TODA / LDA', 'Elevation / heading', 'Surface and condition', 'Declared slope', 'Obstacles'].includes(row.label)) || aerodrome.unverifiedWeather?.includes(row.label)) {
        items.push({ section: aerodrome.title, label: row.label, value: row.value, unit: '', source: aerodrome.source })
      }
    }
  }
  for (const row of snapshot.weather) add('Weather', row.label, row.value, row.source)
  // Raw text is listed whole; its leading digits are not a value with a unit.
  for (const report of snapshot.reports) items.push({ section: 'Weather', label: `${report.type} ${report.station}${report.stale ? ' (stale)' : ''}`, value: report.raw, unit: '', source: `wxdecoder.com, ${report.time}` })
  for (const { label, value, unit } of snapshot.pilotEntries) items.push({ section: 'Pilot entries', label, value, unit, source: 'Pilot entry' })
  for (const group of snapshot.performance?.groups ?? []) {
    for (const row of group.rows) add('Performance', `${group.title} ${row.label}`, `${row.value}${snapshot.resultMarker}`, derived)
  }
  for (const item of snapshot.performance?.corrected ?? []) {
    if (item.status !== 'applied') continue
    for (const row of item.rows) add('Performance', `${item.title} corrected ${row.label}`, `${row.factored}${snapshot.resultMarker}`, item.source)
  }
  return items
}

const UNVERIFIED_TAG = /(?:\s*·)?\s*\[UNVERIFIED\]/g

/** Copy of the snapshot without per-value [UNVERIFIED] tags; the pack states unverified data once on page one. */
export function omitUnverifiedTags<T>(value: T): T {
  if (typeof value === 'string') return value.replace(UNVERIFIED_TAG, '') as T
  if (Array.isArray(value)) return value.map(omitUnverifiedTags) as T
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, omitUnverifiedTags(v)])) as T
  return value
}

/** Associate exact source notifications with the values they qualify. */
function valueWarnings(source: MbPrintSource, contexts: readonly string[]): Notification[] {
  return source.notifications.filter(n => n.severity !== 'INFO' &&
    (contexts.includes(n.context ?? '') || n.context === 'Aircraft.Status' ||
      n.context === 'MassBalance.Validation'))
}

const UNUSED_VALUE = /^Not entered/
/** Mass and CG rows the Load block already shows. */
const FUEL_ROWS_IN_LOAD = ['Takeoff mass', 'Estimated arrival mass', 'Estimated arrival CG']
/** Repeats "Trip fuel" when the plan has one. */
const TRIP_FUEL_REPEAT = 'Trip fuel burned'

const briefingWarning = (warning: string) => warning.replace(/^WARNING WARN-UI-001: /, 'WARNING: ')

/** Fuel rows that come from the loading and profile alone, not from the typed plan. */
const PROFILE_FUEL_ROWS = ['Usable fuel', 'Excluded unusable fuel', 'Takeoff mass', 'Fuel density used']

const MARKED_RUNWAY_ROWS = ['TORA', 'LDA', 'TODA', 'ASDA (as declared)', 'Declared slope', 'Field elevation', 'Heading', 'Surface']

function runwayIsUnverified(runway: PerformancePresentation['runway'] | undefined): boolean {
  return runway?.status === 'declared' && !runway.verifiedAt
}

/** Declared runway values print as unverified until the pilot has verified the saved declaration. */
function markRunway(runway: PerformancePresentation['runway']): PerformancePresentation['runway'] {
  const copy = JSON.parse(JSON.stringify(runway)) as PerformancePresentation['runway']
  if (copy.status !== 'declared' || copy.verifiedAt) return copy
  return { ...copy, rows: copy.rows.map(row => MARKED_RUNWAY_ROWS.includes(row.label) && !row.verified ? { ...row, value: `${row.value} [UNVERIFIED]` } : row) }
}

function omitUnusedRunwayRows(runway: PerformancePresentation['runway']): PerformancePresentation['runway'] {
  return runway.status === 'declared' ? { ...runway, rows: runway.rows.filter(row => !row.value.includes('Not entered') && row.value !== 'Unknown') } : runway
}

/** One line per phase instead of one entry per correction and rejected source. */
function operationalLines(operational: PerformancePresentation['operational']): string[] {
  const phases = new Map<string, { corrections: string[]; summaries: Set<string> }>()
  for (const row of operational.rows) {
    const [phase = row.label, correction = ''] = row.label.split(' — ')
    const entry = phases.get(phase) ?? { corrections: [], summaries: new Set<string>() }
    entry.corrections.push(correction)
    entry.summaries.add(row.value)
    phases.set(phase, entry)
  }
  return [...phases].map(([phase, { corrections, summaries }]) => `${phase}: ${corrections.join(', ')} — ${[...summaries].join(' ')}`)
}

/** Marks the typed values, and the weather rows already marked, where Performance prints them again. */
function markPerformanceInputs(performance: PerformancePresentation, entries: readonly UnverifiedEntry[], weather: NonNullable<MbPrintSource['weather']>) {
  const marked = new Set(entries.flatMap(entry => entry.row ? [entry.row] : []))
  for (const [source, row] of [['Temperature', 'Outside air temperature'], ['QNH', 'QNH']] as const) {
    if (weather.some(item => item.label === source && item.value.includes('[UNVERIFIED]'))) marked.add(row)
  }
  const mark = (value: string, ...rows: string[]) => rows.some(row => marked.has(row)) ? `${value} [UNVERIFIED]` : value
  const altitude = ['Entered pressure altitude', 'Field elevation', 'QNH']
  const conditions = performance.conditions
  return {
    inputs: performance.inputs.filter(row => !row.value.includes('Not entered')).map(row => ({ ...row, value: mark(row.value, row.label), warnings: row.warnings?.map(briefingWarning) })),
    conditions: conditions ? {
      ...(conditions.landing ? { landing: conditions.landing } : {}),
      pressureAltitude: mark(conditions.pressureAltitude, ...altitude),
      temperature: mark(conditions.temperature, 'Outside air temperature'),
      densityAltitude: mark(conditions.densityAltitude, ...altitude, 'Outside air temperature'),
    } : null,
  }
}

/** Inline markers for the wind-component inputs, matching the weather rows and the runway section. */
function windMarkers(source: MbPrintSource) {
  const marker = (unverified: boolean) => unverified ? ' [UNVERIFIED]' : ''
  const weather = (label: string) => marker(!!source.weather?.some(row => row.label === label && row.value.includes('[UNVERIFIED]')))
  const runway = source.performance ? markRunway(source.performance.runway) : null
  return {
    // A blank heading entry means the value comes from the saved runway.
    heading: marker(!!source.pilotEntries?.some(entry => entry.label === WIND_HEADING_ENTRY) ||
      (runway?.status === 'declared' && runway.rows.some(row => row.label === 'Heading' && row.value.includes('[UNVERIFIED]')))),
    direction: weather('Wind direction'), speed: weather('Wind speed'), gust: weather('Gust'),
  }
}

/** Bracketed components in the selected unit, rounded from the unrounded value; empty when already printed in it. */
function alsoWind(result: Extract<WindComponentResult, { status: 'valid' }>, unit: WindSpeedUnit | undefined) {
  if (!unit || unit === result.unit) return { headwind: '', crosswind: '' }
  const shown = windComponentsInUnit(result, unit)
  const text = (value: number) => ` (${Math.abs(value).toFixed(1)} ${unit})`
  return { headwind: text(shown.headwind), crosswind: text(shown.crosswind) }
}

/** Masses round up; a fuel tank loaded by volume rounds down so fuel on board is never overstated. */
function loadingQuantity(quantity: number, station: AircraftContext['loadPoints'][number] | undefined): string {
  const unit = station?.unit ?? ''
  return station?.fuelTank && ['L', 'gal', 'USG', 'IMPgal'].includes(unit)
    ? formatFuelConservativeNonZero(quantity, getDecimalPrecision(unit))
    : formatMassConservative(quantity, getDecimalPrecision(unit))
}

/** Retrieved report text as held by the Weather panel; staleness is judged when the pack is built. */
function weatherReports(reports: MbPrintSource['reports'], now: Date) {
  const { metar, taf } = reports ?? {}
  return [
    ...(metar ? [{ type: 'METAR' as const, station: metar.station, time: translate('bpk.rep.observed', { time: metar.time }), raw: metar.raw,
      stale: now.getTime() - Date.parse(metar.time) > 60 * 60 * 1000 }] : []),
    ...(taf ? [{ type: 'TAF' as const, station: taf.station, time: translate('bpk.rep.issued', { issued: taf.issued, to: taf.to }), raw: taf.raw,
      stale: now.getTime() >= Date.parse(taf.to) }] : []),
  ].map(report => ({ ...report, heading: `${report.type} ${report.station} · ${report.time} (UTC) · ${report.stale ? `${translate('bpk.rep.stale')} · ` : ''}[UNVERIFIED]` }))
}

/** Presentation only: retain the store's results and notification text without recalculation. */
export function assembleMbPrint(source: MbPrintSource, now: Date) {
  if (!canPrintMb(source) || !source.profile || !source.aircraft || !source.category || !source.result) return null
  const { profile, aircraft, category, result } = source
  const units = parseSourceUnit(aircraft.sourceUnit)
  if (!units) return null
  const { massUnit, armUnit } = units
  const freshness = evaluateVerificationFreshness(profile, now)
  const unverified = freshness.state !== 'fresh'
  const marker = unverified ? ' [UNVERIFIED]' : ''
  // Results computed from imported loading are unverified even with a verified profile.
  const importedLoading = source.stations.some(s => s.imported)
  const resultMarker = unverified || importedLoading ? ' [UNVERIFIED]' : ''
  const importedOnly = unverified ? '' : resultMarker
  const shown = source.resultUnits ?? { mass: 'kg' as const, arm: 'm' as const }
  // The selected unit is added next to kg / m, rounded from the unrounded SI value; kg and m stay as before.
  const alsoMass = (value: number, round: (v: number, d: number) => string) =>
    shown.mass === 'kg' ? '' : ` (${round(massToDisplay(value, shown.mass), 1)} ${shown.mass})`
  const mass = (value: number) => `${formatMassConservative(value, 1)} kg${alsoMass(value, formatMassConservative)}${marker}`
  const massLimit = (value: number) => `${formatMassLimitConservative(value, 1)} kg${alsoMass(value, formatMassLimitConservative)}${marker}`
  const arm = (value: number) => `${formatArm(value, 3)} m${shown.arm === 'm' ? '' : ` (${formatArm(armToDisplay(value, shown.arm), ARM_DISPLAY_DECIMALS[shown.arm])} ${shown.arm})`}${marker}`
  const moment = (value: number) => {
    const text = `${formatArm(value, 3)} kg·m`
    return shown.mass === 'kg' && shown.arm === 'm' ? text
      : `${text} (${formatArm(momentToDisplay(value, shown.mass, shown.arm), 1)} ${momentUnitLabel(shown.mass, shown.arm)})`
  }
  const typedFuel = !!source.pilotEntries?.some(entry => entry.parameter === 'fuel.plan')
  // As in Performance, a kt selection adds nothing, whatever the entered unit.
  const windUnit = source.windSpeedUnit === 'kt' ? undefined : source.windSpeedUnit
  const fuelWarning = (warning: string) => warning.replace(/^WARN-FE-001 — /, '')
  return {
    appendix: source.appendix ? JSON.parse(JSON.stringify(source.appendix)) as BriefingAppendix : null,
    decision: JSON.parse(JSON.stringify(source.decision ?? [])) as DisplayBlock[],
    // Unused inputs and unavailable values carry no information; the decision view names what is missing.
    weather: source.weather?.filter(row => !UNUSED_VALUE.test(row.value)).map(row => ({ ...row })) ?? [],
    reports: weatherReports(source.reports, now),
    pilotEntries: source.pilotEntries?.map(entry => ({ ...entry })) ?? [],
    wind: source.wind?.result.status === 'valid' ? { input: { ...source.wind.input }, result: { ...source.wind.result }, gustSource: source.wind.gustSource ?? 'pilot', also: alsoWind(source.wind.result, windUnit), notifications: compareWindLimits(source.wind.input, profile.windLimits, source.wind.gustSource, windUnit), markers: windMarkers(source) } : null,
    windLimitsNotChecked: source.wind?.result.status === 'valid' ? null : source.wind?.result.status === 'invalid' && source.wind.result.errors.variation && profile.windLimits?.length ? 'wind reference is uncertain' : source.wind ? windLimitsNotChecked(source.wind.input, profile.windLimits) : null,
    performance: source.performance ? {
      ...JSON.parse(JSON.stringify(source.performance)) as PerformancePresentation,
      operationalLines: operationalLines(source.performance.operational),
      runway: omitUnusedRunwayRows(markRunway(source.performance.runway)),
      ...markPerformanceInputs(source.performance, source.pilotEntries ?? [], source.weather ?? []),
      notifications: source.performance.notifications.filter(n => !SHOWN_WITH_VALUE_IDS.includes(n.id)).map(n => ({ ...n })),
      groups: source.performance.groups.map(group => ({ ...group, rows: group.rows.map(row => ({ ...row,
        warnings: [...(row.warnings ?? []).map(briefingWarning), ...(group.mass
          ? source.notifications.filter(n => n.context === 'FuelEndurance.Density' && n.severity !== 'INFO').map(n => n.message) : [])],
      })) })),
    } : null,
    chart: {
      result: JSON.parse(JSON.stringify(result)) as MathCoreResult,
      tripArrival: source.tripArrival ? { ...source.tripArrival } : null,
      envelope: source.chartEnvelope.map(point => ({ ...point })),
      severity: source.notifications.some(n => n.severity === 'CRITICAL') ? 'critical' as const
        : source.state === 'WARNING' ? 'warning' as const : 'success' as const,
    },
    energy: source.energy ? { ...source.energy, rows: source.energy.rows.map(row => ({ ...row, value: `${row.value} [UNVERIFIED]` })) } : null,
    fuel: source.fuel ? {
      ...source.fuel,
      rows: source.fuel.rows.filter(row => !FUEL_ROWS_IN_LOAD.includes(row.label) && !(row.label === TRIP_FUEL_REPEAT && source.fuel?.rows.some(other => other.label === 'Trip fuel')) && (!source.fuel?.reason || ['Usable fuel', 'Excluded unusable fuel'].includes(row.label))).map(row => {
        const typed = typedFuel && !PROFILE_FUEL_ROWS.includes(row.label)
        const imported = importedLoading && !['Excluded unusable fuel', 'Fuel density used'].includes(row.label)
        return { ...row, typed, value: `${row.value}${row.volume ?? ''}${typed || imported ? ' [UNVERIFIED]' : marker}`,
        warnings: [...(row.warnings ?? []).map(fuelWarning), ...(['Usable fuel', 'Excluded unusable fuel', 'Total endurance', 'Fuel shortfall', 'Remaining after trip + reserve', 'Takeoff mass', 'Estimated arrival mass', 'Usable fuel remaining on arrival', 'Estimated arrival CG'].includes(row.label)
          ? source.notifications.filter(n => n.context === 'FuelEndurance.Density' && n.severity !== 'INFO').map(n => n.message) : []),
        ...(row.label === 'Takeoff mass' ? source.notifications.filter(n => n.context === 'MassBalance.TotalMass' && n.severity !== 'INFO').map(n => n.message) : [])] } }),
      warnings: source.fuel.warnings.map(fuelWarning),
    } : null,
    fuelReason: source.fuel?.reason ?? (!source.fuel ? translate('bpk.fuelCurrentUnavailable') : null),
    generated: `${now.toISOString()} (UTC)`,
    identity: `${aircraft.registration} — ${aircraft.manufacturer} ${aircraft.model}`,
    category: category.category,
    marker,
    resultMarker,
    unverified,
    runwayUnverified: runwayIsUnverified(source.performance?.runway),
    lowSafetyMargin: !!source.performance?.corrected.some(item => item.status === 'applied' && item.safetyFactorWarning),
    status: `${profile.status}; ${freshness.state}${marker}`,
    provenance: freshness.provenance ? {
      revision: freshness.provenance.pohRevision,
      verifiedOn: freshness.provenance.verifiedOn,
      sourceDate: freshness.provenance.sourceWeighingDate,
      expiresOn: freshness.expiresOn,
    } : null,
    weighingReports: profile.weighingReports.map(r => ({
      date: r.weighingDate, validFrom: r.validFrom,
      mass: mass(normalizeMassToKg(r.bem, massUnit)), cg: arm(normalizeArmToM(r.emptyCg, armUnit)),
    })),
    sourceUnit: profile.sourceUnit,
    datum: profile.referenceDatumDescription,
    loading: source.stations.map(s => ({
      warnings: valueWarnings(source, []).concat(source.notifications.filter(n =>
        (n.id === 'WARN-MB-005' && n.message === `Station ${s.index} limit exceeded`) ||
        (n.id === 'WARN-UQ-001' && s.weight === 0 && !!aircraft.loadPoints[s.index] && requiresOccupancy(aircraft.loadPoints[s.index]!)))),
      name: s.name, quantity: `${loadingQuantity(s.weight, aircraft.loadPoints[s.index])} ${aircraft.loadPoints[s.index]?.unit ?? ''}${s.imported ? ' [UNVERIFIED]' : marker}`,
    })),
    cgTrajectoryWarnings: source.notifications.filter(n => n.severity !== 'INFO' && n.context === 'MassBalance.CG' &&
      !(n.id === 'CRIT-MB-001' && result.violations.some(v => v.type === 'CG_OUT_OF_ENVELOPE'))),
    points: [
      { label: 'Takeoff', point: result.takeoffCenterOfGravityPoint },
      { label: 'Zero fuel', point: result.zeroFuelCenterOfGravityPoint },
      { label: 'All usable fuel burned', point: result.landingCenterOfGravityPoint },
    ].map(({ label, point }) => ({ label, mass: `${mass(point.mass)}${importedOnly}`, cg: `${arm(point.arm)}${importedOnly}`,
      massWarnings: valueWarnings(source, label === 'Takeoff' ? ['MassBalance.TotalMass', 'FuelEndurance.Density'] : label === 'Zero fuel' ? ['MassBalance.ZFM'] : []),
      cgWarnings: valueWarnings(source, label === 'Takeoff' ? ['FuelEndurance.Density'] : []).concat(label === 'Takeoff' && result.violations.some(v => v.type === 'CG_OUT_OF_ENVELOPE')
        ? source.notifications.filter(n => n.context === 'MassBalance.CG' && n.id === 'CRIT-MB-001' && n.severity !== 'INFO') : []),
      limit: label === 'Takeoff' ? `MTOM: ${massLimit(normalizeMassToKg(category.maxTakeoffMass, massUnit))}` : label === 'Zero fuel' && category.maxZeroFuelMass !== null ? `MZFM: ${massLimit(normalizeMassToKg(category.maxZeroFuelMass, massUnit))}` : translate('bpk.notSpecified') })),
    mtom: massLimit(normalizeMassToKg(category.maxTakeoffMass, massUnit)),
    mzfm: category.maxZeroFuelMass === null ? translate('bpk.notSpecified') : massLimit(normalizeMassToKg(category.maxZeroFuelMass, massUnit)),
    graphType: category.graphType,
    envelope: category.envelope.map(p => ({
      mass: mass(normalizeMassToKg(p.mass, massUnit)),
      horizontal: category.graphType === 'arm' ? arm(normalizeArmToM(p.armOrMoment, armUnit)) : `${moment(normalizeMomentToSI(p.armOrMoment, massUnit, armUnit))}${marker}`,
    })),
    notifications: source.notifications.map(n => ({ id: n.id, severity: n.severity, message: n.message, context: n.context })),
  }
}
export type MbPrintSnapshot = NonNullable<ReturnType<typeof assembleMbPrint>>
