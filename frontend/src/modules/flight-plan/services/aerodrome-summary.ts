import { derivePressureAltitude } from '@/core/logic/pressure-altitude'
import { correctionWindComponents, missingVariationText, runwayWindReferences, type WindReference } from '@/core/logic/wind-components'
import type { ManualRunwayRecord } from '@/core/logic/manual-runway'

export type LegConditionInput = {
  qnh: { qnh: string; qnhUnit: string }
  wind: { windDirection: string; windSpeed: string; unit: string; gustSpeed: string }
}

/** The aerodrome and runway a result line belongs to. */
export function aerodromeLabel(record: ManualRunwayRecord): string {
  return `${record.runway.aerodrome} runway ${record.runway.designator}`
}

export function libraryKey(runway: { aerodrome: string; designator: string }): string {
  return `${runway.aerodrome.toLowerCase()}|${runway.designator.toLowerCase()}`
}

export type AerodromeSummary = {
  label: string
  elevation: string
  /** Pressure altitude from this aerodrome's QNH and its own elevation; no second input. */
  pressureAltitude: { status: 'ready'; ft: number; text: string } | { status: 'missing'; text: string }
  wind: { status: 'ready'; text: string } | { status: 'missing'; text: string; /** Set when the stored variation of the runway is what is missing. */ field?: 'magnetic-variation' }
}

/**
 * Conditions entered once for an aerodrome, combined with the saved runway's own elevation and heading.
 * Wind uses the conservative derivation of the performance corrections; a missing input is named, never defaulted.
 */
export function summarizeAerodrome(record: ManualRunwayRecord, conditions: LegConditionInput, options: { windReference?: WindReference } = {}): AerodromeSummary {
  const { runway } = record
  const elevation = `${runway.fieldElevation.value} ${runway.fieldElevation.unit}`
  const pa = derivePressureAltitude({ qnh: conditions.qnh.qnh, qnhUnit: conditions.qnh.qnhUnit, elevation: String(runway.fieldElevation.value), elevationUnit: runway.fieldElevation.unit })
  const pressureAltitude: AerodromeSummary['pressureAltitude'] = pa.status === 'valid'
    ? { status: 'ready', ft: pa.displayPressureAltitudeFt, text: `${pa.displayPressureAltitudeFt} ft (QNH ${conditions.qnh.qnh.trim()} ${conditions.qnh.qnhUnit}, elevation ${elevation})` }
    : { status: 'missing', text: conditions.qnh.qnh.trim() ? 'QNH not usable; correct it here.' : 'Enter QNH for this aerodrome.' }
  const heading = runway.heading
  let wind: AerodromeSummary['wind']
  if (!conditions.wind.windSpeed.trim() || !conditions.wind.windDirection.trim()) wind = { status: 'missing', text: 'Enter wind direction and speed for this aerodrome.' }
  else if (heading === undefined) wind = { status: 'missing', text: `Declare the heading of runway ${runway.designator} to derive wind components.` }
  else {
    // METAR, TAF and model wind are true; a typed wind has the reference the pilot chose for this aerodrome.
    const result = correctionWindComponents({ ...conditions.wind, runwayHeading: String(heading), ...runwayWindReferences(runway), windReference: options.windReference ?? 'not-stated' })
    wind = result.status === 'valid'
      ? { status: 'ready', text: `${result.headwind >= 0 ? 'headwind' : 'tailwind'} ${Math.abs(result.headwind)} kt, crosswind ${result.crosswind} kt${result.bounded ? ` (unstated reference bounded by variation ±${result.bound}°)` : ''}` }
      : result.status === 'missing-variation'
        ? { status: 'missing', text: missingVariationText(runway.aerodrome), field: 'magnetic-variation' }
        : { status: 'missing', text: 'Wind not usable; correct the entry.' }
  }
  return { label: aerodromeLabel(record), elevation, pressureAltitude, wind }
}
