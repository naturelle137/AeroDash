/**
 * Density altitude by the FAA Pilot's Handbook of Aeronautical Knowledge rule of
 * thumb: DA = PA + 118.8 ft/°C × (OAT − ISA), with ISA = 15 °C − 1.98 °C per
 * 1000 ft of pressure altitude. It is an approximation for the troposphere,
 * not a POH/AFM value, and is never used for table lookups.
 */
// Source-tracked in docs/data_constants/registry.json.
export const ISA_SEA_LEVEL_C = 15 as const
export const ISA_LAPSE_C_PER_1000FT = 1.98 as const
export const DA_FT_PER_C = 118.8 as const
/** Software advisory threshold, not an aircraft limit: from here performance degrades markedly. */
export const HIGH_DENSITY_ALTITUDE_FT = 5000 as const

export function isaTemperatureC(pressureAltitudeFt: number): number {
  return ISA_SEA_LEVEL_C - ISA_LAPSE_C_PER_1000FT * pressureAltitudeFt / 1000
}

/** Unrounded density altitude (ft); NaN for non-finite input. */
export function densityAltitudeFt(pressureAltitudeFt: number, temperatureC: number): number {
  if (!Number.isFinite(pressureAltitudeFt) || !Number.isFinite(temperatureC)) return NaN
  return pressureAltitudeFt + DA_FT_PER_C * (temperatureC - isaTemperatureC(pressureAltitudeFt))
}

export function isHighDensityAltitude(densityAltFt: number): boolean {
  return densityAltFt >= HIGH_DENSITY_ALTITUDE_FT
}
