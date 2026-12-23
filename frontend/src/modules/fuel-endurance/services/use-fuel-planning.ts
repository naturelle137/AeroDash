import { ambiguousComma, ambiguousCommaMessage, planningDecimal as decimal } from './planning-decimal'
import { computed, getCurrentScope, onScopeDispose, ref, toRaw, watch } from 'vue'
import { plainCopy, useDemoScratch } from '@/shared/composables/useDemoScratch'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import { assessTripEnvelope } from './trip-envelope'
import { arrivalCgForPlanning, arrivalSequenceChoices } from './arrival-cg'
import { usableFuelForPlanning } from './usable-fuel'
import { calculateTripArrival } from '@/core/logic/trip-arrival'
import { calculateFuelEndurance } from '@/core/logic/fuel-endurance'
import { formatFuelVolume } from '@/core/logic/unit-preferences'
import { formatFuelConservativeNonZero as down, formatMassConservativeNonZero as up } from '@/core/logic/display-rounding'
import { fuelEntryToKg, uniformFuelEntryDensity, type FuelEntryUnit } from '@/core/logic/fuel-mass'
import { planningValidationNotifications } from './planning-validation'
import { useLoadedUnitPreferences } from '@/modules/performance/stores/unit-preferences.store'
import { formatArmInUnit, armToDisplay } from '@/core/logic/mb-display-units'
import { tripTimeHelperChecks, useTripTimeHelper } from './use-trip-time-helper'
import { NotificationSchema } from '@/core/domain/notification.schema'
import { keyed } from '@/shared/i18n/notification-text'

export const FUEL_UNIT_LABELS: Record<FuelEntryUnit, string> = { kg: 'kg', lb: 'lb', L: 'L', USG: 'US gal' }
const unitLabel = (unit: FuelEntryUnit) => FUEL_UNIT_LABELS[unit]

export function useFuelPlanning() {
  const store = useMassBalanceStore()
  const unitPreferences = useLoadedUnitPreferences()
  const sequence = ref('')
  const sequences = computed(() => arrivalSequenceChoices(store.aircraft, store.activeCategory))
  watch(
    () => [store.aircraft, store.activeCategory],
    () => {
      sequence.value = ''
    },
    { deep: true, flush: 'sync' },
  )
  const method = ref('')
  const directTripFuel = ref('')
  const consumption = ref('')
  // An empty entry takes the preferred volume unit when a uniform density is known; typed or restored entries pin their unit.
  const directUnitChoice = ref<FuelEntryUnit | null>(null)
  const consumptionUnitChoice = ref<FuelEntryUnit | null>(null)
  const emptyEntryUnit = (): FuelEntryUnit => (densityKgPerL.value !== undefined && unitPreferences.fuelVolumeChosen ? unitPreferences.preferences.fuelVolume : 'kg')
  const directTripFuelUnit = computed<FuelEntryUnit>({ get: () => directUnitChoice.value ?? emptyEntryUnit(), set: (unit) => { directUnitChoice.value = unit } })
  const consumptionUnit = computed<FuelEntryUnit>({ get: () => consumptionUnitChoice.value ?? emptyEntryUnit(), set: (unit) => { consumptionUnitChoice.value = unit } })
  const trip = ref('')
  const reserve = ref('')
  const tripHelper = useTripTimeHelper(trip)
  watch(directTripFuel, (text) => { if (text.trim() && directUnitChoice.value === null) directUnitChoice.value = directTripFuelUnit.value }, { flush: 'sync' })
  watch(consumption, (text) => { if (text.trim() && consumptionUnitChoice.value === null) consumptionUnitChoice.value = consumptionUnit.value }, { flush: 'sync' })
  watch(
    () => store.aircraft?.id,
    () => {
      method.value = ''
      directTripFuel.value = ''
      directUnitChoice.value = null
      consumption.value = ''
      consumptionUnitChoice.value = null
      trip.value = ''
      tripHelper.restore()
      reserve.value = ''
    },
    { flush: 'sync' },
  )
  watch(
    method,
    () => {
      sequence.value = ''
      directTripFuel.value = ''
      directUnitChoice.value = null
      consumption.value = ''
      consumptionUnitChoice.value = null
      trip.value = ''
      tripHelper.restore()
      reserve.value = ''
    },
    { flush: 'sync' },
  )
  /** Empty entries follow the volume-unit preference again. */
  function resetUnits(): void {
    directUnitChoice.value = null
    consumptionUnitChoice.value = null
  }
  useDemoScratch(
    () => plainCopy({ method: method.value, directTripFuel: directTripFuel.value, directTripFuelUnit: directTripFuelUnit.value, consumption: consumption.value, consumptionUnit: consumptionUnit.value, trip: trip.value, tripHelper: tripHelper.entries(), reserve: reserve.value, sequence: sequence.value }),
    (saved) => {
      // Method first: changing it clears the dependent fields, which are then restored.
      method.value = saved.method
      directTripFuel.value = saved.directTripFuel
      directUnitChoice.value = saved.directTripFuelUnit ?? 'kg'
      consumption.value = saved.consumption
      consumptionUnitChoice.value = saved.consumptionUnit ?? 'kg'
      trip.value = saved.trip
      tripHelper.restore(saved.tripHelper)
      reserve.value = saved.reserve
      sequence.value = saved.sequence
    },
  )
  const fuel = computed(() =>
    usableFuelForPlanning(store.aircraft, store.activeCategory, store.stations),
  )
  const density = computed(() =>
    fuel.value.ok ? uniformFuelEntryDensity(fuel.value.permissibleFuelTypes) : null,
  )
  const volumeUnavailableReason = computed(() =>
    density.value && !density.value.ok ? `Litres and US gallons are unavailable: ${density.value.reason}; no fallback density is used.` : null,
  )
  const densityKgPerL = computed(() => (density.value?.ok ? density.value.densityKgPerL : undefined))
  const toKg = (raw: string, unit: FuelEntryUnit) => fuelEntryToKg(decimal(raw), unit, densityKgPerL.value)
  const result = computed(() =>
    method.value === 'duration' && fuel.value.ok
      ? calculateFuelEndurance({
          usableFuelKg: fuel.value.usableFuelKg,
          consumptionKgPerHour: toKg(consumption.value, consumptionUnit.value),
          tripMinutes: decimal(trip.value),
          reserveMinutes: decimal(reserve.value),
        })
      : null,
  )
  const plan = computed(() => (result.value?.ok ? result.value.plan : null))
  /**
   * Fuel to a planned alternate from the pilot's entries: time at the planned consumption (duration method)
   * or a directly entered amount (direct method). Null for a blank, ambiguous or invalid entry.
   */
  function alternateFuel(entries: { minutes: string; fuel: string; unit: FuelEntryUnit | null }): { kg: number; minutes: number | null } | null {
    if (method.value === 'direct') {
      if (!entries.fuel.trim() || entries.unit !== directTripFuelUnit.value || ambiguousComma(entries.fuel)) return null
      const kg = toKg(entries.fuel, directTripFuelUnit.value)
      return Number.isFinite(kg) && kg >= 0 ? { kg, minutes: null } : null
    }
    if (method.value !== 'duration' || !entries.minutes.trim() || ambiguousComma(entries.minutes)) return null
    const minutes = decimal(entries.minutes)
    const perHour = toKg(consumption.value, consumptionUnit.value)
    const kg = (minutes / 60) * perHour
    return Number.isFinite(minutes) && minutes >= 0 && Number.isFinite(perHour) && perHour > 0 && Number.isFinite(kg) ? { kg, minutes } : null
  }
  /** The directly entered trip fuel in kg; null for another method or an entry that is not a valid amount. */
  const directTripFuelKg = computed(() => {
    if (method.value !== 'direct') return null
    const kg = toKg(directTripFuel.value, directTripFuelUnit.value)
    return Number.isFinite(kg) && kg >= 0 ? kg : null
  })
  watch([() => Boolean(plan.value?.warning), () => store.notifications.some(n => n.id === 'WARN-FE-001')], ([warning, present]) => {
    if (warning === present) return
    const notifications = toRaw(store.notifications).filter((notification) => notification.id !== 'WARN-FE-001')
    if (warning) {
      notifications.push(NotificationSchema.parse({
        id: 'WARN-FE-001',
        severity: 'WARNING',
        ...keyed('fuel.notice.shortfall'),
        context: 'FuelEndurance.Duration',
      }))
    }
    store.notifications = notifications
  }, { immediate: true, flush: 'sync' })
  if (getCurrentScope()) onScopeDispose(() => {
    store.notifications = toRaw(store.notifications).filter(n => n.id !== 'WARN-FE-001')
  })
  const volumeUnit = (unit: FuelEntryUnit) => (unit === 'L' || unit === 'USG') && densityKgPerL.value === undefined
  // Only the entries of the selected method count; blank entries stay unconfigured.
  const validationNotifications = computed(() => planningValidationNotifications(
    method.value === 'direct'
      ? [{ path: 'fuelEndurance.directTripFuel', raw: directTripFuel.value, isValid: v => v >= 0, unitUnavailable: volumeUnit(directTripFuelUnit.value) }]
      : method.value === 'duration'
        ? [
            { path: 'fuelEndurance.consumption', raw: consumption.value, isValid: v => v > 0, unitUnavailable: volumeUnit(consumptionUnit.value) },
            ...tripTimeHelperChecks('fuelEndurance', tripHelper),
            { path: 'fuelEndurance.trip', raw: trip.value, isValid: v => v >= 0 },
            { path: 'fuelEndurance.reserve', raw: reserve.value, isValid: v => v >= 0 },
          ]
        : [],
  ))
  const arrival = computed(() => {
    if (!fuel.value.ok || !method.value) return null
    const tripFuelKg =
      method.value === 'direct' ? toKg(directTripFuel.value, directTripFuelUnit.value) : plan.value?.tripFuelKg
    if (tripFuelKg === undefined) return null
    if (!Number.isFinite(tripFuelKg) || tripFuelKg < 0) {
      return {
        ok: false as const,
        reason: volumeUnavailableReason.value && [directTripFuelUnit.value, consumptionUnit.value].some((u) => u === 'L' || u === 'USG')
          ? volumeUnavailableReason.value
          : 'Enter explicit nonnegative Trip Fuel. Blank fields are unconfigured.',
      }
    }
    const mb = store.lastResult
    if (
      !mb?.success ||
      store.hasErrorNotification ||
      mb.violations.some((v) => v.type === 'STATION_LIMIT_EXCEEDED')
    ) {
      return { ok: false as const, reason: 'Valid current Mass & Balance loading is required.' }
    }
    const result = calculateTripArrival({
      takeoffMassKg: mb.takeoffCenterOfGravityPoint.mass,
      usableFuelKg: fuel.value.usableFuelKg,
      tripFuelKg,
    })
    if (result.ok) return result
    return {
      ok: false as const,
      reason:
        result.reason === 'TRIP_EXCEEDS_USABLE_FUEL'
          ? 'Trip fuel exceeds available usable fuel; reduce the trip or correct the tank loads.'
          : 'Mass & Balance and fuel inventory must contain valid, consistent masses.',
    }
  })
  const arrivalCg = computed(() => {
    if (!arrival.value?.ok) return null
    return arrivalCgForPlanning(
      store.aircraft,
      store.activeCategory,
      store.stations,
      store.lastResult,
      arrival.value.tripFuelKg,
      sequence.value,
    )
  })
  const tripArrivalPoint = computed(() => arrival.value?.ok && arrivalCg.value?.ok
    ? { mass: arrival.value.arrivalMassKg, arm: arrivalCg.value.arrivalCgM, moment: arrivalCg.value.arrivalMomentKgM }
    : null)
  const pathAssessment = computed(() => arrival.value?.ok
    ? assessTripEnvelope(store.aircraft, store.activeCategory, store.stations, store.lastResult, arrival.value.tripFuelKg, sequence.value, store.activeEnvelopeSI, store.activeCategoryDef?.graphType)
    : `Unavailable: ${arrival.value && !arrival.value.ok ? arrival.value.reason : !fuel.value.ok ? fuel.value.reason : 'Configure a valid fuel plan.'}`)
  /** Arrival CG in metres, plus the saved result arm unit when it differs; converted from the unrounded SI arm. */
  const armUnit = computed(() => unitPreferences.preferences.resultArm)
  const arrivalCgDisplay = (m: number) => {
    const unit = armUnit.value
    return { value: formatArmInUnit(armToDisplay(m, unit), unit), unit }
  }

  /** Bracketed volume in the selected unit, from the unrounded mass; empty without a selection or uniform density. */
  const volumeText = (kg: number, round: 'down' | 'up') => {
    const unit = unitPreferences.fuelVolumeChosen ? unitPreferences.preferences.fuelVolume : undefined
    return unit && densityKgPerL.value !== undefined ? ` (${formatFuelVolume(kg, densityKgPerL.value, unit, round)})` : ''
  }

  const presentation = computed<FuelPresentation>(() => {
    const inputKey = JSON.stringify([
      method.value,
      directTripFuel.value,
      directTripFuelUnit.value,
      consumption.value,
      consumptionUnit.value,
      trip.value,
      tripHelper.entries(),
      reserve.value,
      sequence.value,
    ])
    const ambiguous = (method.value === 'direct' ? [directTripFuel.value] : method.value === 'duration' ? [consumption.value, trip.value, reserve.value, tripHelper.distance.value, tripHelper.speed.value] : []).some(ambiguousComma)
    const reason = ambiguous ? ambiguousCommaMessage : !fuel.value.ok
      ? fuel.value.reason
      : !method.value
        ? 'Choose a planning method to configure the plan.'
        : arrival.value && !arrival.value.ok
          ? arrival.value.reason
          : !arrival.value?.ok
            ? 'Enter positive consumption and explicit nonnegative trip and reserve durations. Blank fields are unconfigured.'
            : null
    const rows: FuelPresentation['rows'][number][] = []
    const warnings: string[] = []
    const row = (label: string, value: string, unit: string, volume?: string) =>
      rows.push({ label, value: `${value} ${unit}`, ...(volume ? { volume } : {}) })
    // Pilot-entered inputs keep the entered precision.
    const entered = (raw: string) => raw.trim().replace(',', '.')
    if (fuel.value.ok) {
      row('Usable fuel', down(fuel.value.usableFuelKg), 'kg', volumeText(fuel.value.usableFuelKg, 'down'))
      row('Excluded unusable fuel', up(fuel.value.excludedUnusableKg), 'kg')
    }
    if (plan.value) {
      row('Planned average consumption', entered(consumption.value), `${unitLabel(consumptionUnit.value)}/h`)
      if (consumptionUnit.value !== 'kg') row('Consumption converted', up(toKg(consumption.value, consumptionUnit.value)), 'kg/h')
      row('Planned flight duration', entered(trip.value), 'min')
      if (tripHelper.applied.value) {
        row('Trip distance', entered(tripHelper.distance.value), tripHelper.distanceUnit.value)
        row('Ground speed', entered(tripHelper.speed.value), tripHelper.speedUnit.value)
      }
      row('Reserve duration', entered(reserve.value), 'min')
      row('Total endurance', down(plan.value.enduranceMinutes), 'min')
      row('Trip fuel', up(plan.value.tripFuelKg), 'kg', volumeText(plan.value.tripFuelKg, 'up'))
      row('Required reserve fuel', up(plan.value.reserveFuelKg), 'kg', volumeText(plan.value.reserveFuelKg, 'up'))
      row('Trip + reserve fuel', up(plan.value.requiredFuelKg), 'kg', volumeText(plan.value.requiredFuelKg, 'up'))
      if (plan.value.marginKg < 0) row('Fuel shortfall', up(-plan.value.marginKg), 'kg', volumeText(-plan.value.marginKg, 'up'))
      else row('Remaining after trip + reserve', down(plan.value.marginKg), 'kg', volumeText(plan.value.marginKg, 'down'))
      if (plan.value.warning)
        warnings.push('WARN-FE-001 — Insufficient fuel for the entered trip plus reserve.')
      if (plan.value.reserveShortfall)
        warnings.push('Usable fuel is insufficient even for the reserve alone.')
      if (plan.value.marginKg === 0)
        warnings.push('Zero margin: exactly the entered arithmetic budget.')
    }
    if (method.value === 'direct' && directTripFuelUnit.value !== 'kg' && arrival.value?.ok)
      row('Trip fuel entered', entered(directTripFuel.value), unitLabel(directTripFuelUnit.value))
    if (density.value?.ok && ['L', 'USG'].includes(method.value === 'direct' ? directTripFuelUnit.value : consumptionUnit.value))
      row('Fuel density used', `${density.value.densityKgPerL} (${density.value.fuelType})`, 'kg/L')
    if (arrival.value?.ok) {
      row('Takeoff mass', up(arrival.value.takeoffMassKg), 'kg')
      row('Trip fuel burned', up(arrival.value.tripFuelKg), 'kg', volumeText(arrival.value.tripFuelKg, 'up'))
      row('Estimated arrival mass', up(arrival.value.arrivalMassKg), 'kg')
      row('Usable fuel remaining on arrival', down(arrival.value.remainingFuelKg), 'kg', volumeText(arrival.value.remainingFuelKg, 'down'))
    }
    if (arrivalCg.value?.ok) {
      const shown = arrivalCgDisplay(arrivalCg.value.arrivalCgM)
      row('Estimated arrival CG', formatArmInUnit(arrivalCg.value.arrivalCgM, 'm'), shown.unit === 'm' ? 'm' : `m (${shown.value} ${shown.unit})`)
    }
    return {
      inputKey,
      reason,
      method: method.value,
      sequence: sequence.value,
      rows: rows.map(row => ({ ...row, warnings: ['Trip + reserve fuel', 'Fuel shortfall', 'Remaining after trip + reserve', 'Required reserve fuel'].includes(row.label)
        ? warnings.filter(w => row.label !== 'Required reserve fuel' || w.includes('reserve alone')) : [] })),
      warnings,
      pathAssessment: pathAssessment.value,
      cgReason: arrivalCg.value && !arrivalCg.value.ok ? arrivalCg.value.reason : null,
    }
  })
  return {
    method,
    directTripFuel,
    directTripFuelUnit,
    consumption,
    consumptionUnit,
    resetUnits,
    density,
    volumeUnavailableReason,
    trip,
    tripHelper,
    reserve,
    sequence,
    sequences,
    fuel,
    result,
    plan,
    alternateFuel,
    directTripFuelKg,
    arrival,
    arrivalCg,
    tripArrivalPoint,
    pathAssessment,
    arrivalCgDisplay,
    volumeText,
    presentation,
    validationNotifications,
  }
}
export type FuelPlanning = ReturnType<typeof useFuelPlanning>
export interface FuelPresentation {
  readonly inputKey: string
  readonly reason: string | null
  readonly method: string
  readonly sequence: string
  readonly rows: readonly { readonly label: string; readonly value: string; readonly volume?: string; readonly warnings?: readonly string[] }[]
  readonly warnings: readonly string[]
  readonly pathAssessment: string
  readonly cgReason: string | null
}
