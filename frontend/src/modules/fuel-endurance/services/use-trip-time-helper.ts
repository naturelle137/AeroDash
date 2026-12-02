import { computed, ref, type Ref } from 'vue'
import { tripTimeMinutes, type TripDistanceUnit, type TripSpeedUnit } from '@/core/logic/trip-time'
import { ambiguousComma, planningDecimal } from './planning-decimal'

export interface TripTimeHelperEntries {
  distance: string
  distanceUnit: TripDistanceUnit
  speed: string
  speedUnit: TripSpeedUnit
}

/**
 * Optional distance and ground speed helper for a trip duration entry. It never writes
 * the duration except through `apply`; the duration stays an explicit entry that can be
 * edited afterwards without touching the helper inputs.
 */
export function useTripTimeHelper(duration: Ref<string>) {
  const distance = ref('')
  const distanceUnit = ref<TripDistanceUnit>('nm')
  const speed = ref('')
  const speedUnit = ref<TripSpeedUnit>('kt')
  const result = computed(() => {
    // Blank is never 0 and an ambiguous comma is never guessed.
    if (distance.value.trim() === '' || speed.value.trim() === '' || ambiguousComma(distance.value) || ambiguousComma(speed.value)) return null
    const trip = tripTimeMinutes(planningDecimal(distance.value), distanceUnit.value, planningDecimal(speed.value), speedUnit.value)
    return trip.ok ? trip : null
  })
  const minutes = computed(() => result.value?.minutes ?? null)
  /** The duration currently equals the helper result, so distance and speed explain it. */
  const applied = computed(() => minutes.value !== null && duration.value.trim() === String(minutes.value))
  function apply(): void {
    if (minutes.value !== null) duration.value = String(minutes.value)
  }
  function entries(): TripTimeHelperEntries {
    return { distance: distance.value, distanceUnit: distanceUnit.value, speed: speed.value, speedUnit: speedUnit.value }
  }
  function restore(saved?: Partial<TripTimeHelperEntries>): void {
    distance.value = saved?.distance ?? ''
    distanceUnit.value = saved?.distanceUnit ?? 'nm'
    speed.value = saved?.speed ?? ''
    speedUnit.value = saved?.speedUnit ?? 'kt'
  }
  return { distance, distanceUnit, speed, speedUnit, minutes, applied, apply, entries, restore }
}
export type TripTimeHelper = ReturnType<typeof useTripTimeHelper>

/** Validation checks for the helper entries; blank entries are unconfigured. */
export const tripTimeHelperChecks = (prefix: string, helper: TripTimeHelper) => [
  { path: `${prefix}.tripDistance`, raw: helper.distance.value, isValid: (v: number) => v >= 0 },
  { path: `${prefix}.groundSpeed`, raw: helper.speed.value, isValid: (v: number) => v > 0 },
]
