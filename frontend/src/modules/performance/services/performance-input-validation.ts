import { OPERATIONS } from '@/core/logic/performance.correction-sources'
import { OSF_MAX, OSF_MIN } from '@/core/logic/performance.safety-factor'
import { numericInputCode } from '@/core/logic/input-validation-code'
import type { PressureAltitudeDerivation, PressureAltitudeDraft } from '@/core/logic/pressure-altitude'
import type { RejectedField } from '@/shared/composables/useValidationNotification'
import type { PressureAltitudeMethod } from '../composables/pressure-altitude-input'
import { SLOPE_LIMIT_PERCENT, type CorrectionInputs, type SafetyFactorSelections } from './corrected-distances'
import type { ObstacleAssessment, ObstacleInput } from './obstacle-constraint'
import { parseLookupNumber } from './poh-inspection'

export type PerformanceEntries = {
  /** Effective temperature text, including a Weather or METAR fallback. */
  temperature: string
  method: PressureAltitudeMethod
  direct: string
  /** The pilot's own QNH and field-elevation entries; they decide whether a blank partner is missing. */
  draft: PressureAltitudeDraft
  effectiveDraft: PressureAltitudeDraft
  derivation: PressureAltitudeDerivation
  corrections: CorrectionInputs
  correctionRequired: Record<'takeoff' | 'landing', boolean>
  /** The wind component waits for a stored magnetic variation; that input is named where it is entered, not as a rejected entry. */
  missingVariation?: Record<'takeoff' | 'landing', boolean>
  safetyFactors: SafetyFactorSelections
  obstacle: ObstacleInput
  obstacleAssessment: ObstacleAssessment
}

const PA_FIELDS = { qnh: 'qnh', qnhUnit: 'qnhUnit', elevation: 'fieldElevation', elevationUnit: 'fieldElevationUnit' } as const

/**
 * Performance entries the lookup, corrections or obstacle check reject, using their parsers and
 * limits. Blank entries are missing only when the corresponding calculation requires them.
 */
export function rejectedPerformanceEntries(entries: PerformanceEntries): RejectedField[] {
  const rejected: RejectedField[] = []
  const number = (field: string, text: string, accepts: (value: number) => boolean = () => true, thousandsAmbiguous = false) => {
    if (!text.trim()) return
    const value = parseLookupNumber(text, thousandsAmbiguous)
    if (value === null || !accepts(value)) rejected.push({ field: `performance.${field}`, code: numericInputCode(text, thousandsAmbiguous) })
  }

  number('temperature', entries.temperature)
  if (entries.method === 'direct') number('pressureAltitude', entries.direct, undefined, true)
  if (entries.method === 'qnh-elevation' && entries.derivation.status === 'invalid') {
    const { draft, effectiveDraft, derivation } = entries
    for (const key of Object.keys(PA_FIELDS) as (keyof typeof PA_FIELDS)[]) {
      if (!derivation.errors[key]) continue
      const field = `performance.${PA_FIELDS[key]}`
      if (key === 'qnhUnit' || key === 'elevationUnit') {
        if (effectiveDraft[key === 'qnhUnit' ? 'qnh' : 'elevation'].trim()) rejected.push({ field, code: 'INVALID_SELECTION' })
      } else if (effectiveDraft[key].trim()) {
        rejected.push({ field, code: numericInputCode(effectiveDraft[key], key === 'elevation' || effectiveDraft.qnhUnit === 'hPa') })
      } else if (draft[key === 'qnh' ? 'elevation' : 'qnh'].trim()) {
        rejected.push({ field, code: 'MISSING' })
      }
    }
  }
  for (const operation of OPERATIONS) {
    const inputs = entries.corrections[operation]
    for (const key of ['headwind', 'slope'] as const) {
      if (key === 'headwind' && entries.missingVariation?.[operation]) continue
      if (entries.correctionRequired[operation] && !inputs[key].trim()) rejected.push({ field: `performance.${operation}.${key}`, code: 'MISSING' })
    }
    number(`${operation}.headwind`, inputs.headwind)
    number(`${operation}.slope`, inputs.slope, (value) => Math.abs(value) < SLOPE_LIMIT_PERCENT)
    for (const key of ['windFactor', 'surfaceFactor', 'slopeFactor'] as const) number(`${operation}.${key}`, inputs[key] ?? '', (value) => value > 0)
    for (const key of ['windAddend', 'surfaceAddend', 'slopeAddend'] as const) number(`${operation}.${key}`, inputs[key] ?? '', undefined, true)
    for (const kind of ['wind', 'surface', 'slope'] as const) {
      const factor = inputs[`${kind}Factor`]?.trim() ?? ''
      const addend = inputs[`${kind}Addend`]?.trim() ?? ''
      const source = inputs[`${kind}Source`]?.trim() ?? ''
      if (factor && addend) {
        rejected.push({ field: `performance.${operation}.${kind}Addend`, code: 'INVALID_SELECTION' })
      } else if ((factor && parseLookupNumber(factor) !== null && parseLookupNumber(factor)! > 0) || (addend && parseLookupNumber(addend, true) !== null)) {
        if (!source) rejected.push({ field: `performance.${operation}.${kind}Source`, code: 'MISSING' })
      } else if (source && !factor && !addend) {
        rejected.push({ field: `performance.${operation}.${kind}Factor`, code: 'MISSING' })
      }
    }
    const safety = entries.safetyFactors[operation]
    if (safety.preset === 'custom') {
      if (!safety.custom.trim()) rejected.push({ field: `performance.${operation}.safetyFactor`, code: 'MISSING' })
      else number(`${operation}.safetyFactor`, safety.custom, (value) => value >= OSF_MIN && value <= OSF_MAX)
    }
  }
  const { obstacle, obstacleAssessment } = entries
  if (obstacleAssessment.status === 'invalid') {
    for (const key of ['height', 'distance'] as const) {
      if (obstacleAssessment.errors[key]) rejected.push({ field: `performance.obstacle.${key}`, code: numericInputCode(obstacle[key], true) })
    }
  }
  return rejected
}
