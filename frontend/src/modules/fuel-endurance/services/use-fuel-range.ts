import { computed } from 'vue'
import { calculateFuelRange, type FuelRangeResult } from '@/core/logic/fuel-range'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import type { FuelPlanning } from './use-fuel-planning'

/** The possible tank loads of the current loading; null until the fuel the flight needs is known. */
export function useFuelRange(planning: FuelPlanning) {
  const store = useMassBalanceStore()
  return computed<FuelRangeResult | null>(() => {
    const aircraft = store.aircraft
    const requiredFuelKg = planning.requiredKg.value
    const need = planning.need.value
    if (!aircraft || aircraft.powertrain === 'electric' || requiredFuelKg === null || !need) return null
    const tanks = store.availableStations.flatMap((station) => {
      const point = aircraft.loadPoints[station.index]
      return point?.fuelTank
        ? [{
            index: station.index,
            unit: point.unit,
            permissibleFuelTypes: point.fuelTank.permissibleFuelTypes,
            unusable: point.fuelTank.unusableFuel,
            limit: point.operationalLimit,
            entered: Number.isFinite(station.weight) ? station.weight : -1,
          }]
        : []
    })
    if (tanks.length === 0) return null
    const base = store.fuelRangeBase
    if (!base) return { ok: false, missing: 'loading' }
    const sequenceName = planning.sequence.value
    return calculateFuelRange({
      base: base.input,
      tanks,
      taxiFuelKg: need.taxiKg ?? 0,
      tripFuelKg: need.tripKg,
      requiredFuelKg,
      sequenceName,
      sequenceTankCount: aircraft.loadPoints.filter((point) => point.fuelTank?.burnSequences.some((entry) => entry.sequenceName === sequenceName)).length,
      maxRampMassKg: base.maxRampMassKg,
      maxLandingMassKg: base.maxLandingMassKg,
      overloadedStation: base.overloadedStation,
    })
  })
}
