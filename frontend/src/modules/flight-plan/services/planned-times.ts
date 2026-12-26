/** When each aerodrome of the flight is used, in epoch milliseconds; null where it is not known. */
export interface PlannedTimes {
  departure: number | null
  arrival: number | null
  /** Arrival plus the entered flight time to the alternate; the arrival itself without one. */
  alternate: number | null
}

const MINUTE = 60_000
// A local date and time as the input writes it.
const instant = (value: string): number | null => {
  const time = /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(value) ? Date.parse(value) : NaN
  return Number.isFinite(time) ? time : null
}

/** The arrival follows from the trip time; the typed arrival counts only without one and not before the departure. */
export function plannedTimes(departure: string, arrival: string, tripMinutes: number | null, alternateMinutes: number | null): PlannedTimes {
  const from = instant(departure)
  const typed = instant(arrival)
  const to = tripMinutes !== null
    ? (from === null ? null : from + tripMinutes * MINUTE)
    : typed !== null && from !== null && typed < from ? null : typed
  return { departure: from, arrival: to, alternate: to === null ? null : to + (alternateMinutes ?? 0) * MINUTE }
}
