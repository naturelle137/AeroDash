/**
 * Active weighing report selection — P1 Safety Core.
 *
 * A weighing report supplies BEM and empty CG only from its `validFrom` calendar
 * date (UTC) onward. A report entered in advance must never feed a calculation
 * or a sign-off before that date. Pure: today's date is passed in, never read.
 * Every ambiguous or malformed input fails closed instead of picking a report.
 */

const DAY_MS = 86_400_000
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/** UTC epoch-day index of a real 'YYYY-MM-DD' calendar date, else null. */
function epochDay(iso: string): number | null {
  if (typeof iso !== 'string' || !ISO_DATE_RE.test(iso)) return null
  const ms = Date.parse(`${iso}T00:00:00.000Z`)
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== iso) return null
  return Math.floor(ms / DAY_MS)
}

export type WeighingReportSelection<T extends { readonly validFrom: string }> =
  | { readonly status: 'active'; readonly report: T; readonly validFrom: string }
  | { readonly status: 'none' }
  /** Every report starts after `today`; `firstValidFrom` is the earliest start. */
  | { readonly status: 'not-yet-valid'; readonly firstValidFrom: string }
  /** Several reports share the latest applicable `validFrom`. */
  | { readonly status: 'ambiguous'; readonly validFrom: string }
  /** A `validFrom` or `today` is not a real calendar date. */
  | { readonly status: 'invalid-date' }

/** Whether a report starting on `validFrom` is already valid on `today` ('YYYY-MM-DD', UTC). */
export function isWeighingReportValidOn(validFrom: string, today: string): boolean {
  const from = epochDay(validFrom)
  const day = epochDay(today)
  return from !== null && day !== null && from <= day
}

/** Select the report with the latest `validFrom` on or before `today` (UTC calendar date). */
export function selectActiveWeighingReport<T extends { readonly validFrom: string }>(
  reports: ReadonlyArray<T>,
  today: string,
): WeighingReportSelection<T> {
  const day = epochDay(today)
  if (reports.length === 0) return { status: 'none' }
  if (day === null) return { status: 'invalid-date' }

  let best: T | null = null
  let bestDay = -Infinity
  let tied = false
  let earliestFuture: string | null = null
  let earliestFutureDay = Infinity
  for (const r of reports) {
    const from = epochDay(r.validFrom)
    if (from === null) return { status: 'invalid-date' }
    if (from > day) {
      if (from < earliestFutureDay) {
        earliestFutureDay = from
        earliestFuture = r.validFrom
      }
      continue
    }
    if (from > bestDay) {
      best = r
      bestDay = from
      tied = false
    } else if (from === bestDay) {
      tied = true
    }
  }
  if (best === null) return { status: 'not-yet-valid', firstValidFrom: earliestFuture! }
  if (tied) return { status: 'ambiguous', validFrom: best.validFrom }
  return { status: 'active', report: best, validFrom: best.validFrom }
}

/** Human-readable reason a selection produced no active report. */
export function weighingSelectionReason(
  selection: Exclude<WeighingReportSelection<{ validFrom: string }>, { status: 'active' }>,
): string {
  switch (selection.status) {
    case 'none':
      return 'the profile has no weighing report'
    case 'not-yet-valid':
      return `the first report is valid from ${selection.firstValidFrom}`
    case 'ambiguous':
      return `several reports share the valid-from date ${selection.validFrom}`
    case 'invalid-date':
      return 'a weighing report has an invalid valid-from date'
  }
}
