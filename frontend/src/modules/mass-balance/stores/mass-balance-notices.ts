import { keyed } from '@/shared/i18n/notification-text'
import type { MessageKey } from '@/shared/i18n/catalogue'
import { LOOKUP_FUEL_MESSAGES } from '@/modules/mass-balance/services/lookup-fuel-input'

/** Core and service reasons are English sentences; map each known one to its catalogue key. */
const FUEL_REASON_KEYS: ReadonlyArray<readonly [string, MessageKey]> = [
  ['A supported explicit source unit is required for the fuel moment table.', 'notif.mb.fuel.unsupportedSourceUnit'],
  ["The tank unit is missing. In the aircraft editor, open Load Stations → Unit and select the unit using the aircraft's approved source data.", 'notif.mb.fuel.tankUnitMissing'],
  ['An explicit supported tank unit and fuel type are required; fallback density is not used.', 'notif.mb.fuel.unsupportedTankUnit'],
  [LOOKUP_FUEL_MESSAGES.INVALID_GEOMETRY, 'notif.mb.fuel.invalidGeometry'],
  ['Tank load and unusable fuel must be nonnegative numbers.', 'notif.mb.fuel.notANumber'],
  [LOOKUP_FUEL_MESSAGES.BELOW_UNUSABLE, 'notif.mb.fuel.belowUnusable'],
  [LOOKUP_FUEL_MESSAGES.LOOKUP_OUT_OF_RANGE, 'notif.mb.fuel.outOfRange'],
  [LOOKUP_FUEL_MESSAGES.NUMERIC_OVERFLOW, 'notif.mb.fuel.overflow'],
]

const MIN_LOAD = /^(.*) Minimum total load is (.+) (\S*)\.$/

/** Message triple for a rejected fuel tank input; the reason is mapped by its text, unknown reasons stay English. */
export function fuelInvalidInput(tank: string, reason: string) {
  const known = FUEL_REASON_KEYS.find(([text]) => text === reason)
  if (known) return keyed(known[1], { tank })
  const min = MIN_LOAD.exec(reason)
  if (min && min[1] === LOOKUP_FUEL_MESSAGES.BELOW_UNUSABLE) return keyed('notif.mb.fuel.belowUnusableMin', { tank, min: min[2]!, unit: min[3]! })
  return keyed('notif.mb.fuel.other', { tank, reason })
}
