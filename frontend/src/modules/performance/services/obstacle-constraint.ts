import type { ManualRunway, RunwayObstacle } from '@/core/logic/manual-runway'
import { ambiguousCommaMessage } from '@/core/logic/decimal-text'
import { DEFAULT_UNIT_PREFERENCES, type UnitPreferences } from '@/core/logic/unit-preferences'
import { parseLookupNumber } from './poh-inspection'
import { formatNumber as formatLocalised, translate } from '@/shared/i18n/translate'
import { localizeCoreText } from './core-text'

export const OBSTACLE_UNITS = ['ft', 'm'] as const
export type ObstacleUnit = typeof OBSTACLE_UNITS[number]

export type ObstacleInput = { height: string; heightUnit: ObstacleUnit; distance: string; distanceUnit: ObstacleUnit }

/** An empty entry starts in the saved field-elevation (height) and runway-distance (distance) units. */
export const emptyObstacleInput = (
  { fieldElevation, runwayDistance }: Pick<UnitPreferences, 'fieldElevation' | 'runwayDistance'> = DEFAULT_UNIT_PREFERENCES,
): ObstacleInput => ({ height: '', heightUnit: fieldElevation, distance: '', distanceUnit: runwayDistance })

export type ObstacleAssessment =
  | { status: 'none' }
  | { status: 'invalid'; errors: { height?: string; distance?: string } }
  | { status: 'active'; height: number; heightUnit: ObstacleUnit; distance: number; distanceUnit: ObstacleUnit }

function field(raw: string, which: 'height' | 'distance'): { value: number } | { error: string } {
  const label = translate(which === 'height' ? 'perf.obstacle.height' : 'perf.obstacle.distance')
  const value = parseLookupNumber(raw, true)
  // The core names the field in English; the label is mapped back to the chosen language.
  if (value === null) return { error: localizeCoreText(ambiguousCommaMessage(raw, which === 'height' ? 'obstacle height' : 'obstacle distance')) ?? translate('perf.obstacle.notNumber', { label }) }
  if (value <= 0) return { error: translate('perf.obstacle.notPositive', { label }) }
  return { value }
}

/** Both fields blank is "no obstacle"; any partial or invalid entry is never active. */
export function assessObstacle(input: ObstacleInput): ObstacleAssessment {
  if (!input.height.trim() && !input.distance.trim()) return { status: 'none' }
  const height = input.height.trim() ? field(input.height, 'height') : { error: translate('perf.obstacle.enterHeight') }
  const distance = input.distance.trim() ? field(input.distance, 'distance') : { error: translate('perf.obstacle.enterDistance') }
  if ('error' in height || 'error' in distance) {
    return { status: 'invalid', errors: { ...('error' in height ? { height: height.error } : {}), ...('error' in distance ? { distance: distance.error } : {}) } }
  }
  return { status: 'active', height: height.value, heightUnit: input.heightUnit, distance: distance.value, distanceUnit: input.distanceUnit }
}

const plain = (value: number) => formatLocalised(value, { maximumFractionDigits: 20 })

export function describeObstacle(assessment: ObstacleAssessment): string {
  return assessment.status === 'active'
    ? translate('perf.obstacle.describe', { height: plain(assessment.height), heightUnit: assessment.heightUnit, distance: plain(assessment.distance), distanceUnit: assessment.distanceUnit })
    : assessment.status === 'invalid' ? translate('perf.obstacle.invalid') : translate('perf.obstacle.none')
}

/** Stated once in the briefing appendix, beside the obstacle rows. */
export const obstacleMethod = (): string => translate('svc.obstacle.method')

/** The displayed obstacle rows; a runway obstacle gets a numbered row, the earlier per-flight entry keeps its original label. */
export const obstacleRowLabel = (index: number): string => translate('perf.obstacle.rowNumbered', { n: index + 1 })

/** TODA when declared, else TORA: the end the obstacle distance is counted from. */
export const obstacleDistanceBasis = (runway: Pick<ManualRunway, 'toda'>): 'TODA' | 'TORA' => runway.toda ? 'TODA' : 'TORA'

export function describeRunwayObstacle(obstacle: RunwayObstacle, basis: 'TODA' | 'TORA'): string {
  const { height, distance } = obstacle
  return translate('perf.obstacle.runwayRow', {
    description: obstacle.description, height: plain(height.value), heightUnit: height.unit,
    reference: translate(height.reference === 'amsl' ? 'perf.obstacle.amsl' : 'perf.obstacle.aboveAerodrome'),
    distance: plain(distance.value), distanceUnit: distance.unit, basis,
    source: obstacle.source ? translate('perf.obstacle.source', { source: obstacle.source }) : '',
  })
}
