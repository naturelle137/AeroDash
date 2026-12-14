/** Load-station kinds and occupancy requirements shared by the profile schemas. */
export const STATION_KINDS = ['occupant', 'baggage', 'fuel'] as const
export const OCCUPANCY_REQUIREMENTS = ['required', 'optional'] as const
export type OccupancyRequirement = (typeof OCCUPANCY_REQUIREMENTS)[number]
export type StationKind = (typeof STATION_KINDS)[number]
