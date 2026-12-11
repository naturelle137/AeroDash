/** Generic distance-over-roll ratios for a missing base value; docs/data_constants/registry.json. */
export const TAKEOFF_DISTANCE_PER_ROLL = 1.9
export const LANDING_DISTANCE_PER_ROLL = 1.67

/** Published base distances take precedence over estimates from their paired distance. */
export function resolveDistance(published: number | null, counterpart: number, operation: 'takeoff' | 'landing', missing: 'roll' | 'distance'): { distance: number; provenance: 'poh' | 'estimated' } {
  if (published !== null) return { distance: published, provenance: 'poh' }
  const factor = operation === 'takeoff' ? TAKEOFF_DISTANCE_PER_ROLL : LANDING_DISTANCE_PER_ROLL
  return { distance: missing === 'distance' ? counterpart * factor : counterpart / factor, provenance: 'estimated' }
}
