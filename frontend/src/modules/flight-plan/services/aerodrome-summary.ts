import { derivePressureAltitude } from '@/core/logic/pressure-altitude'
import { correctionWindComponents, type WindReference } from '@/core/logic/wind-components'
import type { ManualRunwayRecord } from '@/core/logic/manual-runway'
import { formatNumber, translate } from '@/shared/i18n/translate'

export type LegConditionInput = {
  qnh: { qnh: string; qnhUnit: string }
  wind: { windDirection: string; windSpeed: string; unit: string; gustSpeed: string }
}

/** The aerodrome and runway a result line belongs to. */
export function aerodromeLabel(record: ManualRunwayRecord): string {
  return translate('fpx.aerodrome.label', { aerodrome: record.runway.aerodrome, designator: record.runway.designator })
}

export function libraryKey(runway: { aerodrome: string; designator: string }): string {
  return `${runway.aerodrome.toLowerCase()}|${runway.designator.toLowerCase()}`
}

export type AerodromeSummary = {
  label: string
  elevation: string
  /** Pressure altitude from this aerodrome's QNH and its own elevation; no second input. */
  pressureAltitude: { status: 'ready'; ft: number; text: string } | { status: 'missing'; text: string }
  wind: { status: 'ready'; text: string } | { status: 'missing'; text: string }
}

/**
 * Conditions entered once for an aerodrome, combined with the saved runway's own elevation and heading.
 * Wind uses the conservative derivation of the performance corrections; a missing input is named, never defaulted.
 */
export function summarizeAerodrome(record: ManualRunwayRecord, conditions: LegConditionInput, options: { windRetrieved?: boolean; runwayReference?: WindReference } = {}): AerodromeSummary {
  const { runway } = record
  const elevation = `${formatNumber(runway.fieldElevation.value)} ${runway.fieldElevation.unit}`
  const pa = derivePressureAltitude({ qnh: conditions.qnh.qnh, qnhUnit: conditions.qnh.qnhUnit, elevation: String(runway.fieldElevation.value), elevationUnit: runway.fieldElevation.unit })
  const pressureAltitude: AerodromeSummary['pressureAltitude'] = pa.status === 'valid'
    ? { status: 'ready', ft: pa.displayPressureAltitudeFt, text: translate('fpx.sum.pa', { ft: formatNumber(pa.displayPressureAltitudeFt), qnh: conditions.qnh.qnh.trim(), unit: conditions.qnh.qnhUnit, elevation }) }
    : { status: 'missing', text: conditions.qnh.qnh.trim() ? translate('fpx.sum.qnhUnusable') : translate('fpx.sum.qnhEnter') }
  const heading = runway.heading
  let wind: AerodromeSummary['wind']
  if (!conditions.wind.windSpeed.trim() || !conditions.wind.windDirection.trim()) wind = { status: 'missing', text: translate('fpx.sum.windEnter') }
  else if (heading === undefined) wind = { status: 'missing', text: translate('fpx.sum.windHeading', { designator: runway.designator }) }
  else {
    // METAR, TAF and model wind are true; a typed wind has no stated reference, so the worst case bound applies.
    const result = correctionWindComponents({ ...conditions.wind, runwayHeading: String(heading), runwayReference: options.runwayReference ?? 'not-stated', windReference: options.windRetrieved ? 'true' : 'not-stated' })
    wind = result.status === 'valid'
      ? { status: 'ready', text: translate('fpx.sum.windComponents', { headwind: formatNumber(result.headwind + 0), crosswind: formatNumber(result.crosswind + 0) }) + (result.worstCase ? translate('fpx.sum.windWorstCase', { bound: formatNumber(result.bound) }) : '') }
      : { status: 'missing', text: translate('fpx.sum.windUnusable') }
  }
  return { label: aerodromeLabel(record), elevation, pressureAltitude, wind }
}
