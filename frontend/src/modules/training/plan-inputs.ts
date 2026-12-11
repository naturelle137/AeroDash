import type { TrainingPlan } from '@/core/domain/training-review.schema'
import type { ManualConfiguration, Operation } from '@/core/logic/performance.correction-sources'
import type { CorrectionConditions, CorrectionInputs } from '@/modules/performance/services/corrected-distances'

/** Every field but headwind and slope; a new correction input fails the type check until it is listed. */
function factors(c: CorrectionConditions) {
  return {
    windFactor: c.windFactor ?? '', windAddend: c.windAddend ?? '', windSource: c.windSource ?? '',
    surfaceFactor: c.surfaceFactor ?? '', surfaceAddend: c.surfaceAddend ?? '', surfaceSource: c.surfaceSource ?? '',
    slopeFactor: c.slopeFactor ?? '', slopeAddend: c.slopeAddend ?? '', slopeSource: c.slopeSource ?? '',
    groundOrder: c.groundOrder ?? 'surface-first', windOrder: c.windOrder ?? 'after-ground',
  } satisfies Record<Exclude<keyof CorrectionConditions, 'headwind' | 'slope'>, string>
}

/** Session-only entries that change a result and are not part of the saved draft. */
export function manualPlanInputs(corrections: CorrectionInputs, configuration: ManualConfiguration): TrainingPlan['manual'] {
  const of = (operation: Operation) => factors(corrections[operation])
  return { configuration, corrections: { takeoff: of('takeoff'), landing: of('landing') } }
}
