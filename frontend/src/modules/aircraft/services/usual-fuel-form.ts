import type { AircraftProfileUsualFuel } from '@/core/adapters/aircraft.schema'
import type { FuelAmountKind } from '@/core/domain/flightprep-draft.schema'
import type { FuelEntryUnit } from '@/core/logic/fuel-mass'
import { ambiguousComma, planningDecimal } from '@/modules/fuel-endurance/services/planning-decimal'

export type UsualFuel = AircraftProfileUsualFuel

/** The usual fuel figures as typed in the aircraft profile. */
export interface UsualFuelForm {
  method: '' | 'duration' | 'direct'
  methodSource: string
  taxi: string
  taxiUnit: FuelEntryUnit
  taxiSource: string
  consumption: string
  consumptionUnit: FuelEntryUnit
  consumptionSource: string
  reserveKind: FuelAmountKind
  reserve: string
  reserveUnit: FuelEntryUnit
  reserveSource: string
}

export type UsualFuelField = 'methodSource' | 'taxi' | 'taxiSource' | 'consumption' | 'consumptionSource' | 'reserve' | 'reserveSource'
export type UsualFuelError = 'number' | 'ambiguous' | 'positive' | 'source' | 'value'

/** A stored figure as entry text; German shows a decimal comma unless it would read as ambiguous. */
export function usualText(value: number, locale: string): string {
  const text = String(value)
  const comma = text.replace('.', ',')
  return locale === 'de' && !ambiguousComma(comma) ? comma : text
}

export function usualFuelForm(usual: UsualFuel | undefined, locale: string): UsualFuelForm {
  const text = (value: number | undefined) => (value === undefined ? '' : usualText(value, locale))
  return {
    method: usual?.method?.value ?? '',
    methodSource: usual?.method?.source ?? '',
    taxi: text(usual?.taxi?.value),
    taxiUnit: usual?.taxi?.unit ?? 'kg',
    taxiSource: usual?.taxi?.source ?? '',
    consumption: text(usual?.consumption?.value),
    consumptionUnit: usual?.consumption?.unit ?? 'kg',
    consumptionSource: usual?.consumption?.source ?? '',
    reserveKind: usual?.reserve?.kind ?? 'fuel',
    reserve: text(usual?.reserve?.value),
    reserveUnit: usual?.reserve?.kind === 'fuel' ? usual.reserve.unit : 'kg',
    reserveSource: usual?.reserve?.source ?? '',
  }
}

/**
 * Checks every entry before it is stored: a figure needs its source and a source needs its figure.
 * `usualFuel` is undefined when nothing is entered, and is only to be stored without errors.
 */
export function evaluateUsualFuel(form: UsualFuelForm): { usualFuel: UsualFuel | undefined; errors: Partial<Record<UsualFuelField, UsualFuelError>> } {
  const errors: Partial<Record<UsualFuelField, UsualFuelError>> = {}
  const usual: UsualFuel = {}
  if (form.method) {
    if (form.methodSource.trim()) usual.method = { value: form.method, source: form.methodSource.trim() }
    else errors.methodSource = 'source'
  } else if (form.methodSource.trim()) errors.methodSource = 'value'
  const figure = (name: 'taxi' | 'consumption' | 'reserve', positive: boolean): { value: number; source: string } | null => {
    const raw = form[name].trim()
    const source = form[`${name}Source`].trim()
    if (!raw) {
      if (source) errors[name] = 'value'
      return null
    }
    const value = planningDecimal(raw)
    if (!Number.isFinite(value)) errors[name] = ambiguousComma(raw) ? 'ambiguous' : 'number'
    else if (positive && value <= 0) errors[name] = 'positive'
    if (!source) errors[`${name}Source`] = 'source'
    return errors[name] || !source ? null : { value, source }
  }
  const taxi = figure('taxi', false)
  if (taxi) usual.taxi = { ...taxi, unit: form.taxiUnit }
  const consumption = figure('consumption', true)
  if (consumption) usual.consumption = { ...consumption, unit: form.consumptionUnit }
  const reserve = figure('reserve', false)
  if (reserve) usual.reserve = form.reserveKind === 'time' ? { kind: 'time', ...reserve } : { kind: 'fuel', ...reserve, unit: form.reserveUnit }
  return { usualFuel: Object.keys(usual).length ? usual : undefined, errors }
}
