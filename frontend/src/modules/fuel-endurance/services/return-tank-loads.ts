import { AircraftContextSchema } from '@/modules/mass-balance/data/aircraft-context.schema'
import type { StationInput } from '@/modules/mass-balance/stores/mass-balance.types'
import { formatFuelConservative } from '@/core/logic/display-rounding'
import { fuelKgToTankQuantity, isFuelQuantityUnit } from '@/core/logic/fuel-mass'
import { usableFuelForPlanning } from './usable-fuel'

export type ReturnTankLoads =
  | { ok: true; loads: { index: number; quantity: number }[] }
  | { ok: false; reason: 'unavailable' | 'sequence' }

/**
 * The total load of each tank on arrival, in the tank's own unit: its unusable fuel plus what the
 * arrival estimate leaves usable. The trip burn empties the tanks in the order of the named sequence.
 * The usable part rounds down like its display, so no tank ever holds more than the estimate shows.
 */
export function returnTankLoads(
  aircraft: unknown, category: string | null, stations: readonly StationInput[], tripFuelKg: number, sequence: string,
): ReturnTankLoads {
  const unavailable = { ok: false, reason: 'unavailable' } as const
  const fuel = usableFuelForPlanning(aircraft, category, stations)
  const profile = AircraftContextSchema.safeParse(aircraft)
  if (!fuel.ok || !profile.success || !Number.isFinite(tripFuelKg) || tripFuelKg < 0 || tripFuelKg > fuel.usableFuelKg)
    return unavailable
  const tanks = fuel.tanks.map((tank) => {
    const point = profile.data.loadPoints[tank.index]!
    return { ...tank, point, order: point.fuelTank!.burnSequences.find((entry) => entry.sequenceName === sequence)?.ordinalPosition }
  })
  if (tanks.length > 1) {
    const orders = new Set(tanks.map((tank) => tank.order))
    if (!sequence || orders.has(undefined) || orders.size !== tanks.length) return { ok: false, reason: 'sequence' }
    tanks.sort((a, b) => a.order! - b.order!)
  }
  let toBurn = tripFuelKg
  const loads: { index: number; quantity: number }[] = []
  for (const tank of tanks) {
    const burned = Math.min(toBurn, tank.usableFuelKg)
    toBurn -= burned
    const { unit, fuelTank } = tank.point
    if (!isFuelQuantityUnit(unit)) return unavailable
    const usable = fuelKgToTankQuantity(tank.usableFuelKg - burned, unit, fuelTank!.permissibleFuelTypes)
    if (!Number.isFinite(usable)) return unavailable
    // Six decimals only remove the binary noise of the addition.
    loads.push({ index: tank.index, quantity: Number((fuelTank!.unusableFuel + Number(formatFuelConservative(usable))).toFixed(6)) })
  }
  return { ok: true, loads }
}
