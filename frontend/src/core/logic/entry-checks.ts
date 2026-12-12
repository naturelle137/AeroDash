/**
 * Checks for pilot-entered weather text, shared by the Weather fields and Performance — P1.
 *
 * Reports only: no entry is changed, dropped or defaulted, and a blank entry is not judged.
 */
import { ambiguousCommaMessage, parseDecimalNumber } from './decimal-text'
import { numericInputCode } from './input-validation-code'
import { QNH_ADVISORY_HPA, TEMPERATURE_ADVISORY_C, qnhToHpa, type QnhUnit } from './pressure-altitude'
import { temperatureC } from './temperature'
import type { TemperatureUnit } from '../domain/units'

export function temperatureWarning(value: number, unit: TemperatureUnit): string | null {
  const celsius = temperatureC(value, unit)
  return celsius < TEMPERATURE_ADVISORY_C.min || celsius > TEMPERATURE_ADVISORY_C.max
    ? `WARNING WARN-UI-001: Temperature ${value} ${unit} is outside the standard ${TEMPERATURE_ADVISORY_C.min}–${TEMPERATURE_ADVISORY_C.max} °C range. Check the value.` : null
}

export function qnhWarning(value: number, unit: QnhUnit): string | null {
  const hpa = qnhToHpa(value, unit)
  return hpa < QNH_ADVISORY_HPA.min || hpa > QNH_ADVISORY_HPA.max
    ? `WARNING WARN-UI-001: QNH ${value} ${unit}${unit === 'hPa' ? '' : ` (${hpa.toFixed(1)} hPa)`} is outside the standard ${QNH_ADVISORY_HPA.min}–${QNH_ADVISORY_HPA.max} hPa range. Check the value.` : null
}

/** Error naming the field for text that is not a usable number; null for blank or numeric text. */
export function numberEntryError(text: string, label: string, thousandsAmbiguous = false): string | null {
  if (!text.trim() || parseDecimalNumber(text, thousandsAmbiguous) !== null) return null
  const code = numericInputCode(text, thousandsAmbiguous)
  if (code === 'AMBIGUOUS') return ambiguousCommaMessage(text, label)
  return `${label} must be a ${code === 'NOT_FINITE' ? 'finite ' : ''}number.`
}
