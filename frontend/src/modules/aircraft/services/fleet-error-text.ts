import { textOf, LocalizedError } from '@/shared/i18n/localized'
import { translate } from '@/shared/i18n/translate'
import { NoActiveWeighingReportError } from '../stores/fleet.store'

/** Why no weighing report is in force; the wording comes from core and is mapped here for display. */
function weighingReason(reason: string): string {
  if (reason === 'the profile has no weighing report') return translate('fleet.err.reason.none')
  const notYet = /^the first report is valid from (.+)$/.exec(reason)
  if (notYet) return translate('fleet.err.reason.notYet', { date: notYet[1]! })
  const ambiguous = /^several reports share the valid-from date (.+)$/.exec(reason)
  if (ambiguous) return translate('fleet.err.reason.ambiguous', { date: ambiguous[1]! })
  if (reason === 'a weighing report has an invalid valid-from date') return translate('fleet.err.reason.invalid')
  return reason
}

/** Fleet and import failures in the chosen language; anything else keeps its own message. */
export function fleetErrorText(err: Error): string {
  if (err instanceof NoActiveWeighingReportError) return translate('fleet.err.noWeighingReport', { reason: weighingReason(String(err.params?.reason)) })
  return err instanceof LocalizedError ? textOf(err) : err.message
}
