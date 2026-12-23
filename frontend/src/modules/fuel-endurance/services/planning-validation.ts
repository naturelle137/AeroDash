import { ambiguousComma, planningDecimal } from './planning-decimal'
import type { Notification } from '@/core/domain/notification.schema'
import { keyed } from '@/shared/i18n/notification-text'

export type PlanningFailureCode = 'AMBIGUOUS_DECIMAL' | 'NOT_A_NUMBER' | 'OUT_OF_RANGE' | 'VOLUME_UNIT_UNAVAILABLE'
export interface PlanningFieldCheck {
  readonly path: string
  readonly raw: string
  readonly isValid: (value: number) => boolean
  /** Set when the entry's unit cannot be converted to kg. */
  readonly unitUnavailable?: boolean
}

/** First failure code for one entry; a blank entry is unconfigured, not invalid. */
function failureCode(check: PlanningFieldCheck): PlanningFailureCode | null {
  if (check.raw.trim() === '') return null
  if (ambiguousComma(check.raw)) return 'AMBIGUOUS_DECIMAL'
  const value = planningDecimal(check.raw)
  if (!Number.isFinite(value)) return 'NOT_A_NUMBER'
  if (check.unitUnavailable) return 'VOLUME_UNIT_UNAVAILABLE'
  return check.isValid(value) ? null : 'OUT_OF_RANGE'
}

/**
 * One ERR-SYS-001 naming every invalid field path and its code. The entered text is never echoed.
 * Returns an empty list while all entries are valid or blank.
 */
export function planningValidationNotifications(checks: readonly PlanningFieldCheck[]): Notification[] {
  const failures = checks.flatMap(check => {
    const code = failureCode(check)
    return code ? [`${check.path} (${code})`] : []
  })
  if (!failures.length) return []
  return [{
    id: 'ERR-SYS-001',
    severity: 'ERROR',
    ...keyed('fuel.notice.invalidInput', { fields: failures.join(', ') }),
    context: 'FuelEndurance.Validation',
    persistent: false,
    dismissible: true,
  }]
}
