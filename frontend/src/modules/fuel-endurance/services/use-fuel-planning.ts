import { ambiguousComma, ambiguousCommaMessage, planningDecimal as decimal } from './planning-decimal'
import { computed, getCurrentScope, onScopeDispose, ref, toRaw, watch } from 'vue'
import { plainCopy, useDemoScratch } from '@/shared/composables/useDemoScratch'
import { useMassBalanceStore, type TaxiBlocker } from '@/modules/mass-balance/stores/mass-balance.store'
import { assessTripEnvelope } from './trip-envelope'
import { arrivalCgForPlanning, arrivalSequenceChoices } from './arrival-cg'
import { usableFuelForPlanning } from './usable-fuel'
import { calculateTripArrival } from '@/core/logic/trip-arrival'
import { calculateFuelEndurance, calculateFuelNeed } from '@/core/logic/fuel-endurance'
import type { FuelAmountKind } from '@/core/domain/flightprep-draft.schema'
import { useFlightPlanStore } from '@/modules/flight-plan/stores/flight-plan.store'
import { formatFuelVolume } from '@/core/logic/unit-preferences'
import { formatFuelConservativeNonZero as down, formatMassConservativeNonZero as up } from '@/core/logic/display-rounding'
import { fuelEntryToKg, uniformFuelEntryDensity, type FuelEntryUnit } from '@/core/logic/fuel-mass'
import { planningValidationNotifications } from './planning-validation'
import { useLoadedUnitPreferences } from '@/modules/performance/stores/unit-preferences.store'
import { formatArmInUnit, armToDisplay } from '@/core/logic/mb-display-units'
import { tripTimeHelperChecks, useTripTimeHelper } from './use-trip-time-helper'
import { NotificationSchema } from '@/core/domain/notification.schema'
import { keyed } from '@/shared/i18n/notification-text'
import { useFleetStore } from '@/modules/aircraft/stores/fleet.store'
import { useWorkspaceStore } from '@/modules/sync/workspace.store'
import { usualText, type UsualFuel } from '@/modules/aircraft/services/usual-fuel-form'
import { useI18n } from '@/shared/i18n/translate'

export const FUEL_UNIT_LABELS: Record<FuelEntryUnit, string> = { kg: 'kg', lb: 'lb', L: 'L', USG: 'US gal' }
const unitLabel = (unit: FuelEntryUnit) => FUEL_UNIT_LABELS[unit]

const TAXI_BLOCKER_REASONS: Record<TaxiBlocker, string> = {
  'burn sequence': 'Choose an explicit named burn sequence for all category-available tanks.',
  'taxi fuel': 'Enter a taxi fuel amount of at most the usable fuel on board.',
  'fuel tank data': 'Valid current Mass & Balance loading is required.',
}

/** A reserve or extra entry: absent, waiting for the consumption, unusable, or an amount. */
export type FuelAddend =
  | { readonly status: 'none' | 'needs-consumption' | 'invalid' }
  | { readonly status: 'ok'; readonly kg: number; readonly minutes: number | null }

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
  const taxi = ref('')
  const taxiUnitChoice = ref<FuelEntryUnit | null>(null)
  const taxiUnit = computed<FuelEntryUnit>({ get: () => taxiUnitChoice.value ?? emptyEntryUnit(), set: (unit) => { taxiUnitChoice.value = unit } })
  watch(taxi, (text) => { if (text.trim() && taxiUnitChoice.value === null) taxiUnitChoice.value = taxiUnit.value }, { flush: 'sync' })
  const reserveKind = ref<FuelAmountKind>('fuel')
  const reserveUnitChoice = ref<FuelEntryUnit | null>(null)
  const reserveUnit = computed<FuelEntryUnit>({ get: () => reserveUnitChoice.value ?? emptyEntryUnit(), set: (unit) => { reserveUnitChoice.value = unit } })
  const extra = ref('')
  const extraKind = ref<FuelAmountKind>('fuel')
  const extraUnitChoice = ref<FuelEntryUnit | null>(null)
  const extraUnit = computed<FuelEntryUnit>({ get: () => extraUnitChoice.value ?? emptyEntryUnit(), set: (unit) => { extraUnitChoice.value = unit } })
  watch(reserve, (text) => { if (text.trim() && reserveUnitChoice.value === null) reserveUnitChoice.value = reserveUnit.value }, { flush: 'sync' })
  watch(extra, (text) => { if (text.trim() && extraUnitChoice.value === null) extraUnitChoice.value = extraUnit.value }, { flush: 'sync' })
  // A number typed as fuel must never be read as minutes, or the reverse.
  watch(reserveKind, () => { reserve.value = ''; reserveUnitChoice.value = null }, { flush: 'sync' })
  watch(extraKind, () => { extra.value = ''; extraUnitChoice.value = null }, { flush: 'sync' })
  function clearAddends(): void {
    reserveKind.value = 'fuel'
    reserve.value = ''
    reserveUnitChoice.value = null
    extraKind.value = 'fuel'
    extra.value = ''
    extraUnitChoice.value = null
  }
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
      clearAddends()
      taxi.value = ''
      taxiUnitChoice.value = null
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
      clearAddends()
      applyUsualAmounts()
    },
    { flush: 'sync' },
  )
  const fleet = useFleetStore()
  const workspaces = useWorkspaceStore()
  const { locale } = useI18n()
  /** The loaded aircraft's own usual figures, read from its profile as it is now. */
  const usual = computed<UsualFuel | undefined>(() => {
    const id = store.aircraft?.id
    if (!id || store.aircraft?.powertrain === 'electric') return undefined
    return (workspaces.orgActive ? workspaces.orgProfiles : fleet.profiles).find((profile) => profile.id === id)?.usualFuel
  })
  /** Consumption and reserve from the aircraft, for the method now chosen; nothing the profile does not state. */
  function applyUsualAmounts(): void {
    const figures = usual.value
    if (!figures || !method.value) return
    if (figures.consumption) {
      consumptionUnitChoice.value = figures.consumption.unit
      consumption.value = usualText(figures.consumption.value, locale.value)
    }
    const reserved = figures.reserve
    // The duration method takes its reserve as time; a reserve amount of fuel is never converted.
    if (!reserved || (method.value === 'duration' && reserved.kind !== 'time')) return
    if (method.value === 'direct') reserveKind.value = reserved.kind
    if (reserved.kind === 'fuel') reserveUnitChoice.value = reserved.unit
    reserve.value = usualText(reserved.value, locale.value)
  }
  /** Start the fuel entries from the aircraft's usual figures; other entries stay. */
  function applyUsual(): void {
    const figures = usual.value
    if (!figures) return
    if (figures.method && method.value !== figures.method.value) {
      const kept = { extraKind: extraKind.value, extra: extra.value, extraUnit: extraUnitChoice.value, sequence: sequence.value }
      // Changing the method clears the entries of the other one and fills in the aircraft's.
      method.value = figures.method.value
      extraKind.value = kept.extraKind
      extraUnitChoice.value = kept.extraUnit
      extra.value = kept.extra
      sequence.value = kept.sequence
    } else applyUsualAmounts()
    if (figures.taxi) {
      taxiUnitChoice.value = figures.taxi.unit
      taxi.value = usualText(figures.taxi.value, locale.value)
    }
  }
  /** The profile became a draft; the chosen burn sequence stays with the unchanged loading. */
  function markProfileDraft(): void {
    const chosen = sequence.value
    store.markProfileDraft()
    sequence.value = chosen
  }
  /** The source of each entry that currently is the aircraft's usual figure; absent otherwise. */
  const fromAircraft = computed(() => {
    const figures = usual.value
    const same = (raw: string, value: number) => decimal(raw) === value
    const taxiFigure = figures?.taxi
    const consumptionFigure = figures?.consumption
    const reserved = figures?.reserve
    return {
      method: figures?.method && method.value === figures.method.value ? figures.method.source : undefined,
      taxi: taxiFigure && taxiUnit.value === taxiFigure.unit && same(taxi.value, taxiFigure.value) ? taxiFigure.source : undefined,
      consumption: method.value && consumptionFigure && consumptionUnit.value === consumptionFigure.unit && same(consumption.value, consumptionFigure.value) ? consumptionFigure.source : undefined,
      reserve: method.value && reserved && reserveEntryKind.value === reserved.kind
        && (reserved.kind === 'time' || reserveUnit.value === reserved.unit) && same(reserve.value, reserved.value) ? reserved.source : undefined,
    }
  })
  /** True when an entry no longer is the usual figure it would have started with. */
  function differsFromUsual(): boolean {
    const figures = usual.value
    if (!figures) return false
    const marked = fromAircraft.value
    return (!!figures.method && !marked.method) || (!!figures.taxi && !marked.taxi)
      || (!!method.value && !!figures.consumption && !marked.consumption)
      || (!!method.value && !!figures.reserve && !(method.value === 'duration' && figures.reserve.kind !== 'time') && !marked.reserve)
  }
  /** Empty entries follow the volume-unit preference again. */
  function resetUnits(): void {
    directUnitChoice.value = null
    consumptionUnitChoice.value = null
    reserveUnitChoice.value = null
    extraUnitChoice.value = null
    taxiUnitChoice.value = null
  }
  useDemoScratch(
    () => plainCopy({ method: method.value, directTripFuel: directTripFuel.value, directTripFuelUnit: directTripFuelUnit.value, consumption: consumption.value, consumptionUnit: consumptionUnit.value, trip: trip.value, tripHelper: tripHelper.entries(), reserve: reserve.value, reserveKind: reserveKind.value, reserveUnit: reserveUnit.value, extra: extra.value, extraKind: extraKind.value, extraUnit: extraUnit.value, taxi: taxi.value, taxiUnit: taxiUnit.value, sequence: sequence.value }),
    (saved) => {
      // Method first: changing it clears the dependent fields, which are then restored.
      method.value = saved.method
      directTripFuel.value = saved.directTripFuel
      directUnitChoice.value = saved.directTripFuelUnit ?? 'kg'
      consumption.value = saved.consumption
      consumptionUnitChoice.value = saved.consumptionUnit ?? 'kg'
      trip.value = saved.trip
      tripHelper.restore(saved.tripHelper)
      // Kind before value: changing the kind clears the entry.
      reserveKind.value = saved.reserveKind
      reserve.value = saved.reserve
      reserveUnitChoice.value = saved.reserveUnit
      extraKind.value = saved.extraKind
      extra.value = saved.extra
      extraUnitChoice.value = saved.extraUnit
      taxi.value = saved.taxi
      taxiUnitChoice.value = saved.taxiUnit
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
  function addend(raw: string, kind: FuelAmountKind, unit: FuelEntryUnit): FuelAddend {
    if (!raw.trim()) return { status: 'none' }
    const entered = decimal(raw)
    if (!Number.isFinite(entered)) return { status: 'invalid' }
    if (kind === 'fuel') {
      const kg = toKg(raw, unit)
      return Number.isFinite(kg) && kg >= 0 ? { status: 'ok', kg, minutes: null } : { status: 'invalid' }
    }
    const perHour = toKg(consumption.value, consumptionUnit.value)
    if (!Number.isFinite(perHour) || perHour <= 0) return { status: 'needs-consumption' }
    const kg = (entered / 60) * perHour
    return Number.isFinite(kg) ? { status: 'ok', kg, minutes: entered } : { status: 'invalid' }
  }
  /** The duration method always takes its reserve as time. */
  const reserveEntryKind = computed<FuelAmountKind>(() => (method.value === 'duration' ? 'time' : reserveKind.value))
  // The density comes from the aircraft's tanks, not from their loads: an unfinished or excessive tank
  // entry must not turn a volume taxi entry into an unusable one and hide the loading.
  const taxiDensityKgPerL = computed(() => {
    const types = (store.aircraft?.loadPoints ?? [])
      .filter((point) => point.fuelTank && (point.allowableCategories === null || point.allowableCategories.some((c) => c === store.activeCategory)))
      .flatMap((point) => point.fuelTank!.permissibleFuelTypes)
    const uniform = types.length ? uniformFuelEntryDensity([...new Set(types)]) : null
    return uniform?.ok ? uniform.densityKgPerL : undefined
  })
  const taxiAddend = computed<FuelAddend>(() => {
    if (!taxi.value.trim()) return { status: 'none' }
    const kg = fuelEntryToKg(decimal(taxi.value), taxiUnit.value, taxiDensityKgPerL.value)
    return Number.isFinite(kg) && kg >= 0 ? { status: 'ok', kg, minutes: null } : { status: 'invalid' }
  })
  // Mass & Balance subtracts the taxi fuel, so every takeoff value is the one after taxi.
  watch(
    () => [taxiAddend.value.status, taxiAddend.value.status === 'ok' ? taxiAddend.value.kg : 0, sequence.value] as const,
    ([status, kg, name]) => store.setTaxiFuel(status === 'ok' ? { status, kg } : { status: status === 'none' ? 'none' : 'invalid' }, name),
    { immediate: true, flush: 'sync' },
  )
  const reserveAddend = computed(() => addend(reserve.value, reserveEntryKind.value, reserveUnit.value))
  const extraAddend = computed(() => addend(extra.value, extraKind.value, extraUnit.value))
  /** Whether an entry needs the planned consumption, so the direct method asks for it too. */
  const needsConsumption = computed(() => method.value === 'duration' || (method.value === 'direct' && (reserveKind.value === 'time' || extraKind.value === 'time')))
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
  /** Entered taxi fuel in kg; null without an entry or for one that is not a valid amount. */
  const taxiKg = computed(() => (taxiAddend.value.status === 'ok' ? taxiAddend.value.kg : null))
  /** Taxi, trip, reserve and extra; null until each of them that applies is usable. An unusable extra is never left out. */
  const need = computed(() => {
    const tripKg = method.value === 'direct' ? directTripFuelKg.value : plan.value?.tripFuelKg ?? null
    const reserved = reserveAddend.value
    const added = extraAddend.value
    if (tripKg === null || taxiAddend.value.status === 'invalid' || reserved.status !== 'ok' || (added.status !== 'ok' && added.status !== 'none')) return null
    const extraKg = added.status === 'ok' ? added.kg : null
    const requiredKg = calculateFuelNeed({ taxiFuelKg: taxiKg.value, tripFuelKg: tripKg, reserveFuelKg: reserved.kg, extraFuelKg: extraKg })
    return requiredKg === null ? null : {
      requiredKg, taxiKg: taxiKg.value, tripKg, reserveKg: reserved.kg, reserveMinutes: reserved.minutes,
      extraKg, extraMinutes: added.status === 'ok' ? added.minutes : null,
    }
  })
  const flightPlan = useFlightPlanStore()
  /** Undefined without a planned alternate; null while its fuel cannot be computed. */
  const plannedAlternateKg = computed(() => flightPlan.alternateRef
    ? alternateFuel({ minutes: flightPlan.alternateMinutes, fuel: flightPlan.alternateFuel, unit: flightPlan.alternateFuelUnit })?.kg ?? null
    : undefined)
  /** Everything the plan needs, the alternate included; null while a part is missing. */
  const requiredKg = computed(() => need.value && plannedAlternateKg.value !== null ? need.value.requiredKg + (plannedAlternateKg.value ?? 0) : null)
  /** Every entered part against the usable fuel; the margin only once all parts are known. */
  const comparison = computed(() => {
    if (!fuel.value.ok || !method.value) return null
    const usableKg = fuel.value.usableFuelKg
    const tripKg = method.value === 'direct' ? directTripFuelKg.value : plan.value?.tripFuelKg ?? null
    const reserved = reserveAddend.value
    const added = extraAddend.value
    const knownKg = (taxiKg.value ?? 0) + (tripKg ?? 0) + (reserved.status === 'ok' ? reserved.kg : 0) + (added.status === 'ok' ? added.kg : 0) + (plannedAlternateKg.value ?? 0)
    return {
      requiredKg: requiredKg.value,
      marginKg: requiredKg.value === null ? null : usableKg - requiredKg.value,
      /** The parts known so far already exceed the fuel, whatever the missing ones are. */
      short: knownKg > usableKg,
      reserveShortfall: reserved.status === 'ok' && reserved.kg > usableKg,
    }
  })
  watch([() => Boolean(comparison.value?.short), () => store.notifications.some(n => n.id === 'WARN-FE-001')], ([warning, present]) => {
    if (warning === present) return
    const notifications = toRaw(store.notifications).filter((notification) => notification.id !== 'WARN-FE-001')
    if (warning) {
      notifications.push(NotificationSchema.parse({
        id: 'WARN-FE-001',
        severity: 'WARNING',
        ...keyed('fuel.notice.shortfall'),
        context: 'FuelEndurance.Plan',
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
    !method.value
      ? []
      : [
          ...(method.value === 'direct' ? [{ path: 'fuelEndurance.directTripFuel', raw: directTripFuel.value, isValid: (v: number) => v >= 0, unitUnavailable: volumeUnit(directTripFuelUnit.value) }] : []),
          ...(needsConsumption.value ? [{ path: 'fuelEndurance.consumption', raw: consumption.value, isValid: (v: number) => v > 0, unitUnavailable: volumeUnit(consumptionUnit.value) }] : []),
          ...(method.value === 'duration' ? [...tripTimeHelperChecks('fuelEndurance', tripHelper), { path: 'fuelEndurance.trip', raw: trip.value, isValid: (v: number) => v >= 0 }] : []),
          { path: 'fuelEndurance.taxi', raw: taxi.value, isValid: (v: number) => v >= 0, unitUnavailable: volumeUnit(taxiUnit.value) },
          { path: 'fuelEndurance.reserve', raw: reserve.value, isValid: v => v >= 0, unitUnavailable: reserveEntryKind.value === 'fuel' && volumeUnit(reserveUnit.value) },
          { path: 'fuelEndurance.extra', raw: extra.value, isValid: v => v >= 0, unitUnavailable: extraKind.value === 'fuel' && volumeUnit(extraUnit.value) },
        ],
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
    if (store.taxiBlocker) return { ok: false as const, reason: TAXI_BLOCKER_REASONS[store.taxiBlocker] }
    const takeoffFuel = usableFuelForPlanning(store.aircraft, store.activeCategory, store.takeoffStations)
    const mb = store.lastResult
    if (
      !takeoffFuel.ok ||
      !mb?.success ||
      store.hasErrorNotification ||
      mb.violations.some((v) => v.type === 'STATION_LIMIT_EXCEEDED')
    ) {
      return { ok: false as const, reason: 'Valid current Mass & Balance loading is required.' }
    }
    const result = calculateTripArrival({
      takeoffMassKg: mb.takeoffCenterOfGravityPoint.mass,
      usableFuelKg: takeoffFuel.usableFuelKg,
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
      store.takeoffStations,
      store.lastResult,
      arrival.value.tripFuelKg,
      sequence.value,
    )
  })
  const tripArrivalPoint = computed(() => arrival.value?.ok && arrivalCg.value?.ok
    ? { mass: arrival.value.arrivalMassKg, arm: arrivalCg.value.arrivalCgM, moment: arrivalCg.value.arrivalMomentKgM }
    : null)
  const pathAssessment = computed(() => arrival.value?.ok
    ? assessTripEnvelope(store.aircraft, store.activeCategory, store.takeoffStations, store.lastResult, arrival.value.tripFuelKg, sequence.value, store.activeEnvelopeSI, store.activeCategoryDef?.graphType)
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
      reserveKind.value,
      reserveUnit.value,
      extra.value,
      extraKind.value,
      extraUnit.value,
      taxi.value,
      taxiUnit.value,
      flightPlan.alternateRef ? [flightPlan.alternateMinutes, flightPlan.alternateFuel, flightPlan.alternateFuelUnit] : null,
      sequence.value,
    ])
    const ambiguous = [
      ...(method.value === 'direct' ? [directTripFuel.value] : method.value === 'duration' ? [trip.value, tripHelper.distance.value, tripHelper.speed.value] : []),
      ...(method.value ? [taxi.value, reserve.value, extra.value] : []),
      ...(needsConsumption.value ? [consumption.value] : []),
    ].some(ambiguousComma)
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
    const amount = (label: string, kg: number, round: 'up' | 'down') => row(label, round === 'up' ? up(kg) : down(kg), 'kg', volumeText(kg, round))
    const consumptionRows = () => {
      row('Planned average consumption', entered(consumption.value), `${unitLabel(consumptionUnit.value)}/h`)
      if (consumptionUnit.value !== 'kg') row('Consumption converted', up(toKg(consumption.value, consumptionUnit.value)), 'kg/h')
    }
    const reserved = reserveAddend.value
    const added = extraAddend.value
    if (plan.value) {
      consumptionRows()
      row('Planned flight duration', entered(trip.value), 'min')
      if (tripHelper.applied.value) {
        row('Trip distance', entered(tripHelper.distance.value), tripHelper.distanceUnit.value)
        row('Ground speed', entered(tripHelper.speed.value), tripHelper.speedUnit.value)
      }
    } else if (method.value === 'direct' && [reserved, added].some((a) => a.status === 'ok' && a.minutes !== null)) consumptionRows()
    // The duration method states its parts only once the trip itself is complete.
    if (plan.value || method.value === 'direct') {
      const tripKg = plan.value?.tripFuelKg ?? directTripFuelKg.value
      if (taxiKg.value !== null && taxiUnit.value !== 'kg') row('Taxi fuel entered', entered(taxi.value), unitLabel(taxiUnit.value))
      if (reserved.status === 'ok' && reserved.minutes !== null) row('Reserve duration', entered(reserve.value), 'min')
      if (reserved.status === 'ok' && reserved.minutes === null && reserveUnit.value !== 'kg') row('Reserve fuel entered', entered(reserve.value), unitLabel(reserveUnit.value))
      if (added.status === 'ok' && added.minutes !== null) row('Extra duration', entered(extra.value), 'min')
      if (added.status === 'ok' && added.minutes === null && extraUnit.value !== 'kg') row('Extra fuel entered', entered(extra.value), unitLabel(extraUnit.value))
      if (plan.value) row('Total endurance', down(plan.value.enduranceMinutes), 'min')
      if (taxiKg.value !== null) amount('Taxi fuel', taxiKg.value, 'up')
      if (tripKg !== null) amount('Trip fuel', tripKg, 'up')
      if (plannedAlternateKg.value != null) amount('Alternate fuel', plannedAlternateKg.value, 'up')
      if (reserved.status === 'ok') amount('Required reserve fuel', reserved.kg, 'up')
      if (added.status === 'ok') amount('Extra fuel', added.kg, 'up')
    }
    const totals = comparison.value
    if (totals && totals.requiredKg !== null && totals.marginKg !== null) {
      amount('Required fuel', totals.requiredKg, 'up')
      if (totals.marginKg < 0) amount('Fuel shortfall', -totals.marginKg, 'up')
      else amount('Remaining after required fuel', totals.marginKg, 'down')
    }
    if (totals?.short)
      warnings.push('WARN-FE-001 — Insufficient fuel for the entered fuel plan.')
    if (totals?.reserveShortfall)
      warnings.push('Usable fuel is insufficient even for the reserve alone.')
    if (totals?.marginKg === 0)
      warnings.push('Zero margin: exactly the entered arithmetic budget.')
    if (method.value === 'direct' && directTripFuelUnit.value !== 'kg' && arrival.value?.ok)
      row('Trip fuel entered', entered(directTripFuel.value), unitLabel(directTripFuelUnit.value))
    if (density.value?.ok && [
      ...(method.value === 'direct' ? [directTripFuelUnit.value] : []), ...(needsConsumption.value ? [consumptionUnit.value] : []), ...(taxi.value.trim() ? [taxiUnit.value] : []),
      ...(reserve.value.trim() && reserveEntryKind.value === 'fuel' ? [reserveUnit.value] : []), ...(extra.value.trim() && extraKind.value === 'fuel' ? [extraUnit.value] : []),
    ].some((unit) => unit === 'L' || unit === 'USG'))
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
      rows: rows.map(row => ({ ...row, warnings: ['Required fuel', 'Fuel shortfall', 'Remaining after required fuel', 'Required reserve fuel'].includes(row.label)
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
    usual,
    applyUsual,
    markProfileDraft,
    fromAircraft,
    differsFromUsual,
    density,
    volumeUnavailableReason,
    trip,
    tripHelper,
    reserve,
    reserveKind,
    reserveUnit,
    reserveAddend,
    extra,
    extraKind,
    extraUnit,
    extraAddend,
    taxi,
    taxiUnit,
    taxiAddend,
    taxiKg,
    needsConsumption,
    need,
    comparison,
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
    requiredKg,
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
