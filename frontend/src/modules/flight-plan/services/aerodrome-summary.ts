import { derivePressureAltitude } from '@/core/logic/pressure-altitude'
import { rangeText } from '@/modules/weather/range-text'
import { VARIABLE_DIRECTION, correctionWindComponents, runwayWindReferences, type OtherWind, type WindReference } from '@/core/logic/wind-components'
import type { ManualRunwayRecord } from '@/core/logic/manual-runway'
import { formatNumber, translate } from '@/shared/i18n/translate'

export type LegConditionInput = {
  qnh: { qnh: string; qnhUnit: string }
  wind: { windDirection: string; windSpeed: string; unit: string; gustSpeed: string; directionRange?: string }
  otherWinds?: readonly OtherWind[]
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
  wind: { status: 'ready'; text: string } | { status: 'missing'; text: string; /** Set when the stored variation of the runway is what is missing. */ field?: 'magnetic-variation' }
}

/**
 * Conditions entered once for an aerodrome, combined with the saved runway's own elevation and heading.
 * Wind uses the conservative derivation of the performance corrections; a missing input is named, never defaulted.
 */
export function summarizeAerodrome(record: ManualRunwayRecord, conditions: LegConditionInput, options: { windReference?: WindReference } = {}): AerodromeSummary {
  const { runway } = record
  const elevation = `${formatNumber(runway.fieldElevation.value)} ${runway.fieldElevation.unit}`
  const pa = derivePressureAltitude({ qnh: conditions.qnh.qnh, qnhUnit: conditions.qnh.qnhUnit, elevation: String(runway.fieldElevation.value), elevationUnit: runway.fieldElevation.unit })
  const pressureAltitude: AerodromeSummary['pressureAltitude'] = pa.status === 'valid'
    ? { status: 'ready', ft: pa.displayPressureAltitudeFt, text: translate('fpx.sum.pa', { ft: formatNumber(pa.displayPressureAltitudeFt), qnh: conditions.qnh.qnh.trim(), unit: conditions.qnh.qnhUnit, elevation }) }
    : { status: 'missing', text: conditions.qnh.qnh.trim() ? translate('fpx.sum.qnhUnusable') : translate('fpx.sum.qnhEnter') }
  const heading = runway.heading
  let wind: AerodromeSummary['wind']
  if (!conditions.wind.windSpeed.trim() || (!conditions.wind.windDirection.trim() && conditions.wind.directionRange !== VARIABLE_DIRECTION)) wind = { status: 'missing', text: translate('fpx.sum.windEnter') }
  else if (heading === undefined) wind = { status: 'missing', text: translate('fpx.sum.windHeading', { designator: runway.designator }) }
  else {
    // METAR, TAF and model wind are true; a typed wind has the reference the pilot chose for this aerodrome.
    const result = correctionWindComponents({ ...conditions.wind, runwayHeading: String(heading), ...runwayWindReferences(runway), windReference: options.windReference ?? 'not-stated', otherWinds: conditions.otherWinds })
    wind = result.status === 'valid'
      ? { status: 'ready', text: translate(result.headwind >= 0 ? 'fpx.sum.windComponents' : 'fpx.sum.windComponentsTail', { headwind: formatNumber(Math.abs(result.headwind) + 0), crosswind: formatNumber(result.crosswind + 0) }) + (result.bounded ? translate('fpx.sum.windWorstCase', { bound: formatNumber(result.bound) }) : '') + (result.range ? ` (${rangeText(result.range)})` : '') }
      : result.status === 'missing-variation'
        ? { status: 'missing', text: translate('perf.wind.missingVariation', { aerodrome: runway.aerodrome }), field: 'magnetic-variation' }
        : { status: 'missing', text: translate('fpx.sum.windUnusable') }
  }
  return { label: aerodromeLabel(record), elevation, pressureAltitude, wind }
}
