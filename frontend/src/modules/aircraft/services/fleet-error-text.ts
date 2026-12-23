import { translate } from '@/shared/i18n/translate'
import {
  IncompleteSignoffError,
  InvalidRegistrationError,
  InvalidVerificationDateError,
  NoActiveWeighingReportError,
  VerifiedMutationError,
} from '../stores/fleet.store'
import { ImportError } from './profile.import'

const quoted = (message: string): string => /"([^"]*)"/.exec(message)?.[1] ?? ''

/** Why no weighing report is in force; the wording comes from core and is mapped here for display. */
function weighingReason(message: string): string {
  const reason = message.replace(/^No weighing report is valid today \(UTC\): /, '')
  if (reason === 'the profile has no weighing report') return translate('fleet.err.reason.none')
  const notYet = /^the first report is valid from (.+)$/.exec(reason)
  if (notYet) return translate('fleet.err.reason.notYet', { date: notYet[1]! })
  const ambiguous = /^several reports share the valid-from date (.+)$/.exec(reason)
  if (ambiguous) return translate('fleet.err.reason.ambiguous', { date: ambiguous[1]! })
  if (reason === 'a weighing report has an invalid valid-from date') return translate('fleet.err.reason.invalid')
  return reason
}

/** Known fleet and import failures in the chosen language; anything else keeps its own message. */
export function fleetErrorText(err: Error): string {
  const message = err.message
  if (err instanceof VerifiedMutationError) return translate('fleet.err.verifiedMutation', { id: quoted(message) })
  if (err instanceof InvalidRegistrationError) return translate('fleet.err.invalidRegistration', { registration: quoted(message) })
  if (err instanceof IncompleteSignoffError) return translate('fleet.err.incompleteSignoff')
  if (err instanceof InvalidVerificationDateError) return translate('fleet.err.invalidVerificationDate')
  if (err instanceof NoActiveWeighingReportError) return translate('fleet.err.noWeighingReport', { reason: weighingReason(message) })
  if (err instanceof ImportError) {
    const invalidReg = /^Restore failed: invalid registration "(.*)"\.$/.exec(message)
    if (invalidReg) return translate('fleet.err.restore.invalidRegistration', { registration: invalidReg[1]! })
    const conflict = /^Restore conflict: registration "(.*)" already exists\. No aircraft were imported\.$/.exec(message)
    if (conflict) return translate('fleet.err.restore.conflict', { registration: conflict[1]! })
    if (message === 'Restore failed: backup exceeds the 5 MB limit.') return translate('fleet.err.restore.tooLarge')
    if (message === 'Restore failed: invalid JSON.') return translate('fleet.err.restore.invalidJson')
    if (message === 'Restore failed: expected a fleet backup envelope.') return translate('fleet.err.restore.envelope')
    if (message === 'Restore failed: unsupported fleet backup version. Update the app for newer backups.') return translate('fleet.err.restore.version')
    if (message === 'Restore failed: profile count must match all records (1–100).') return translate('fleet.err.restore.count')
    if (message === 'Restore failed: invalid export timestamp.') return translate('fleet.err.restore.timestamp')
    const badSig = /^Import refused: the signature is invalid \((.*)\)\.$/.exec(message)
    if (badSig) return translate('fleet.err.import.badSignature', { reason: badSig[1]! })
    if (message === 'Import refused: the file is signed by a key none of your organizations trusts.') return translate('fleet.err.import.untrusted')
    if (message === 'Import refused: the file is not signed by a trusted organization signer.') return translate('fleet.err.import.unsigned')
    if (message === 'Import failed: file is empty') return translate('fleet.err.import.empty')
    const tooLarge = /^Import failed: file is too large \(max (\d+) KB\)\.$/.exec(message)
    if (tooLarge) return translate('fleet.err.import.tooLarge', { kb: tooLarge[1]! })
    if (message === 'Import failed: only .json exchange files are accepted') return translate('fleet.err.import.onlyJson')
    if (message === 'Invalid JSON: could not parse exchange file') return translate('fleet.err.import.invalidJson')
  }
  return message
}

