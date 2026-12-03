import { ambiguousComma, ambiguousCommaMessage, planningDecimal as decimal } from './planning-decimal'
import { computed, getCurrentScope, onScopeDispose, ref, toRaw, watch } from 'vue'
import { calculateElectricAddedReserve, calculateElectricEndurance, calculateElectricEnergy } from '@/core/logic/electric-energy'
import { planningValidationNotifications } from './planning-validation'
import { tripTimeHelperChecks, useTripTimeHelper } from './use-trip-time-helper'
import { NotificationSchema } from '@/core/domain/notification.schema'
import { useDemoScratch } from '@/shared/composables/useDemoScratch'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'

const ELECTRIC_WARNINGS = [
  { id: 'WARN-FE-003', context: 'FuelEndurance.ElectricReserve', message: 'Estimated remaining energy is below the reserve floor.' },
  { id: 'WARN-FE-004', context: 'FuelEndurance.ElectricAddedReserve', message: 'Estimated remaining energy after trip and added reserve is below the reserve floor.' },
] as const
const ELECTRIC_WARNING_IDS: readonly string[] = ELECTRIC_WARNINGS.map(w => w.id)
/** Ids of every notification the fuel and electric planners raise into the Mass & Balance list. */
export const ENERGY_WARNING_IDS: readonly string[] = ['WARN-FE-001', ...ELECTRIC_WARNING_IDS]

// Displayed values never overstate what remains: remainders, margins and times round down,
// energy needed rounds up. The tolerance absorbs binary representation error only.
const SCALE = 1000, EPSILON = 1e-6
const down = (n: number) => Math.floor(n * SCALE + EPSILON) / SCALE + 0
const up = (n: number) => Math.ceil(n * SCALE - EPSILON) / SCALE + 0

export function useElectricPlanning() {
  const store = useMassBalanceStore()
  const available = ref(''), power = ref(''), minutes = ref(''), reserveMinutes = ref('')
  const tripHelper = useTripTimeHelper(minutes)
  watch(() => store.aircraft?.id, () => { available.value = ''; power.value = ''; minutes.value = ''; tripHelper.restore(); reserveMinutes.value = '' }, { flush: 'sync' })
  useDemoScratch(
    () => ({ available: available.value, power: power.value, minutes: minutes.value, tripHelper: tripHelper.entries(), reserveMinutes: reserveMinutes.value }),
    (saved) => { available.value = saved.available; power.value = saved.power; minutes.value = saved.minutes; tripHelper.restore(saved.tripHelper); reserveMinutes.value = saved.reserveMinutes },
  )
  const presentation = computed(() => {
    const ambiguous = [available.value, power.value, minutes.value, reserveMinutes.value, tripHelper.distance.value, tripHelper.speed.value].some(ambiguousComma)
    const pack = ambiguous ? undefined : store.aircraft?.batteryPack
    const endurance = pack && calculateElectricEndurance(pack.usableEnergyKwh, pack.reserveFloorKwh, decimal(available.value), decimal(power.value))
    const result = pack && calculateElectricEnergy(pack.usableEnergyKwh, pack.reserveFloorKwh, decimal(available.value), decimal(power.value), decimal(minutes.value))
    const added = result && pack && calculateElectricAddedReserve(decimal(power.value), decimal(reserveMinutes.value), result.remaining, pack.reserveFloorKwh)
    const format = (n: number) => n.toLocaleString('en-GB', { maximumFractionDigits: 3 })
    const tripBelowFloor = Boolean(result && result.margin < 0)
    const addedBelowFloor = Boolean(added && added.margin < 0)
    return {
      inputKey: JSON.stringify([available.value, power.value, minutes.value, tripHelper.entries(), reserveMinutes.value, pack]),
      reason: ambiguous ? ambiguousCommaMessage : result ? null : 'Enter finite available energy within usable capacity, positive average consumption and nonnegative trip duration; a valid battery profile is required.',
      reserveReason: added ? null : 'Enter an explicit finite nonnegative added reserve duration and valid trip inputs.',
      enduranceReason: endurance ? null : 'Enter finite available energy within usable capacity and positive average consumption; a valid battery profile is required.',
      rows: [
        ...(endurance ? [
          { label: 'Estimated time to depletion', value: `${format(down(endurance.depletion))} min` },
          { label: 'Estimated time above reserve floor', value: `${format(down(endurance.aboveReserve))} min` },
        ] : []),
        ...(result && pack ? [
        { label: 'Current available energy', value: `${format(decimal(available.value))} kWh` },
        { label: 'Average consumption', value: `${format(decimal(power.value))} kW` },
        { label: 'Planned trip duration', value: `${format(decimal(minutes.value))} min` },
        ...(tripHelper.applied.value ? [
          { label: 'Trip distance', value: `${tripHelper.distance.value.trim().replace(',', '.')} ${tripHelper.distanceUnit.value}` },
          { label: 'Ground speed', value: `${tripHelper.speed.value.trim().replace(',', '.')} ${tripHelper.speedUnit.value}` },
        ] : []),
        { label: 'Reserve floor', value: `${format(pack.reserveFloorKwh)} kWh` },
        { label: 'Estimated trip energy', value: `${format(up(result.trip))} kWh` },
        { label: 'Estimated remaining energy', value: `${format(down(result.remaining))} kWh` },
        { label: 'Difference to reserve floor', value: `${format(down(result.margin))} kWh` },
        ] : []),
        ...(added ? [
          { label: 'Pilot-added reserve duration', value: `${format(decimal(reserveMinutes.value))} min` },
          { label: 'Estimated added reserve energy', value: `${format(up(added.reserve))} kWh` },
          { label: 'Estimated remaining energy after trip and added reserve', value: `${format(down(added.afterReserve))} kWh` },
          { label: 'Difference to reserve floor after trip and added reserve', value: `${format(down(added.margin))} kWh` },
        ] : []),
      ],
      reserveWarning: addedBelowFloor ? 'Warning: estimated remaining energy after trip and added reserve is below the reserve floor.' : null,
      warning: tripBelowFloor ? 'Warning: estimated remaining energy is below the reserve floor.' : null,
    }
  })
  const validationNotifications = computed(() => {
    const pack = store.aircraft?.batteryPack
    return planningValidationNotifications([
      ...tripTimeHelperChecks('electricEnergy', tripHelper),
      { path: 'electricEnergy.available', raw: available.value, isValid: v => v >= 0 && (!pack || v <= pack.usableEnergyKwh) },
      { path: 'electricEnergy.power', raw: power.value, isValid: v => v > 0 },
      { path: 'electricEnergy.minutes', raw: minutes.value, isValid: v => v >= 0 },
      { path: 'electricEnergy.reserveMinutes', raw: reserveMinutes.value, isValid: v => v >= 0 },
    ])
  })
  // Recalculation replaces the shared list wholesale, so presence is re-checked on every change.
  watch(
    [() => Boolean(presentation.value.warning), () => Boolean(presentation.value.reserveWarning), () => store.notifications.map(n => n.id).join()],
    ([trip, added]) => {
      const wanted = [trip, added]
      const present = toRaw(store.notifications).filter(n => ELECTRIC_WARNING_IDS.includes(n.id)).map(n => n.id)
      if (ELECTRIC_WARNINGS.every((w, i) => wanted[i] === present.includes(w.id)) && present.length === wanted.filter(Boolean).length) return
      store.notifications = [
        ...toRaw(store.notifications).filter(n => !ELECTRIC_WARNING_IDS.includes(n.id)),
        ...ELECTRIC_WARNINGS.filter((_, i) => wanted[i]).map(w => NotificationSchema.parse({ id: w.id, severity: 'WARNING', message: w.message, context: w.context })),
      ]
    },
    { immediate: true, flush: 'sync' },
  )
  if (getCurrentScope()) onScopeDispose(() => {
    store.notifications = toRaw(store.notifications).filter(n => !ELECTRIC_WARNING_IDS.includes(n.id))
  })
  return { available, power, minutes, tripHelper, reserveMinutes, presentation, validationNotifications }
}
export type ElectricPlanning = ReturnType<typeof useElectricPlanning>
export type ElectricPresentation = ElectricPlanning['presentation']['value']
