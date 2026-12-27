# Manual runway entry

Performance includes an offline manual-runway form. The pilot copies declared
values from official sources (AIP/aerodrome chart, NOTAM); AeroDash consults no
airport database or online service and labels the entry **user-entered, not
airport-validated**.

The saved summary displays both declared date boundaries, including unknown
dates. The summary, Performance and briefing identify NOTAM/SUP coverage as unknown.
Individual recent runway declarations can be removed without changing the current
saved runway or unsaved form.
Recent declarations can be filtered by their date check, including unknown; totals cover all recent declarations independently of the filter. Neither verifies currency or changes stored data.
An optional inclusive expiry deadline filters recent declarations by their pilot-declared expiry; unknown expiry dates are excluded while the filter is active.

An independent filter finds recent declarations missing a source reference or either date; complete details do not establish source currency.
The search also matches the user-declared source reference without verifying it.
With a fixed check date, a separate filter identifies declarations whose selected and device date checks differ.
With a fixed check date, separate totals use the device local date for comparison.

| Field | Contract |
| :--- | :--- |
| ICAO location indicator | Exactly four letters A–Z, entered text is trimmed and uppercased; or the explicit "No ICAO indicator" choice, which requires the airport name |
| Runway designator | Required trimmed text, 1–20 characters, no control characters |
| TORA, LDA | Separate required decimal values, finite and > 0, each with explicit `m` or `ft`; optional TODA uses the same validation |
| Decimal separator | TORA, LDA, TODA, field elevation, depth and heading accept one comma or point; repeated or mixed separators are rejected; a comma plus exactly three digits in a distance or elevation is rejected as ambiguous |
| Airport name | Optional trimmed text, 1–60 characters, no control characters; blank means not declared |
| ASDA | Optional decimal, finite and > 0, explicit `m` or `ft`; stored and shown as declared, never compared with TORA, TODA or LDA and never used in a calculation |
| Slope | Optional percentage > 0 and ≤ 20 with a required `up` or `down` direction along the runway designator; blank means not declared, never zero. Performance copies it only on an explicit pilot action, as a signed value (down = negative), and withdraws it when the runway changes. Unverified |
| Record version | 4; versions 1–3 load with airport name, ASDA and slope undeclared |
| Field elevation | Required finite decimal, zero/negative allowed, explicit `m` or `ft` |
| Surface | Required type (paved, grass/unpaved) and a condition from REQ-AP-004/REQ-AP-008 |

Fresh units follow the pilot's preferences; no surface, distance or elevation is inferred. Field
elevation is geometric and is never used as pressure altitude. The pilot may
explicitly copy it into the [QNH derivation](pressure-altitude.md); the stored
declaration is unchanged.

## Tiers

- P1 `core/logic/manual-runway.ts` validates the text draft, defines the strict
  Zod record, normalizes copies and recovers stored records.
- P2 `modules/airport` stores the record (`localStorage`
  `aerodash.performance.manual-runway.v1`), orchestrates edit/save/discard/clear
  in a Pinia store and renders `ManualRunwayPanel.vue` inside Performance.

## Storage and recovery

The record `{schemaVersion: 3, savedAt, runway}` keeps the pilot's original
values and units; normalized values are never persisted. Damaged JSON, any
contract violation or a higher `schemaVersion` is not used and is reported
visibly; saving or clearing replaces it. Write/clear failures are displayed and
the runway is not shown as saved. "Delete all local data" removes the key through
the shared `aerodash` prefix; afterwards the Privacy view re-reads the live runway
store from storage, so the same tab never keeps showing an erased runway as
saved/current, while a key that could not be removed stays visible next to the
"Erasure incomplete" alert.

The saved `aerodrome` is a display and identity label: the ICAO indicator, else the airport name. Only the ICAO
indicator selects weather: METAR/TAF surface suggestions and the saved-runway METAR wind, temperature and QNH match
a station by it, and a runway without one never matches automatically. Record version 7 migrates version 6: a
four-letter alphabetic aerodrome becomes the ICAO indicator; other text moves to the airport name when that is empty;
when both exist the record is flagged `needsReview`, keeps both texts, and is not a current declaration until the pilot
enters an indicator or chooses "No ICAO indicator". Distances, surface and verification are never changed. No airport
database or lookup is involved.

The aerodrome library keeps every saved aerodrome until the pilot removes it, last saved or selected first, each as
`{shared, runways}`: identifier, ICAO, field elevation and magnetic variation once, every other value per direction.
The former flat list is migrated on read and written back on the next change; directions are grouped only on identical
ICAO, elevation and variation, and no stored value changes. An opposite direction joins its origin only with the
same ICAO indicator, or airport name without one; the form refuses to save any other. The departure keeps its own flat record. A save carries the
values it changed to sibling directions (name, elevation, variation) or the opposite direction (surface, source and
dates), and withdraws the departure's verification of those values. Selecting one as the departure replaces the form after confirmation and retains
the original save time, source and declared dates. Recency does not verify currency.
A failed write is reported and leaves the stored library unchanged. A malformed library is neither used nor overwritten; local-data erasure removes it.
Each recent direction displays its unverified source reference and declared date boundaries, including unknown values, without selecting it.
It also displays days to the declared inclusive expiry for the selected check date, or unknown when unavailable; negative days indicate past expiry, not source verification.
Version 2 recovery retains an optional source reference and declared dates;
invalid references are rejected rather than silently discarded.

## Conversion and display

[NIST SP 811 Appendix B.9](https://www.nist.gov/pml/special-publication-811/nist-guide-si-appendix-b-conversion-factors/nist-guide-si-appendix-b9)
defines 1 ft = 0.3048 m exactly (`FT_TO_M`). Each value converts independently.
Displayed available distances round **down** to 0.1 m (with a 1e-6 tolerance
for IEEE-754 artefacts); elevation rounds to the nearest 0.1. Arithmetic vectors
(not aerodrome data):

| Original | Displayed copy |
| :--- | :--- |
| 3280 ft | 999.7 m |
| 2000 ft | 609.6 m |
| 1000 ft | 304.8 m |
| −100 ft | −30.5 m |
| −30.48 m | −100.0 ft |

## Assessment boundary

The saved summary appears only while the form is valid and identical to the
saved record; any edit hides it immediately until save or discard. Performance
uses the saved surface only where an accepted source covers the aircraft and
condition. It compares corrected, factored distances with declared TORA or LDA;
when TODA is supplied, takeoff ground roll must also fit TORA. Missing inputs,
unsupported sources and storage errors block the comparison. Raw table values
remain unchanged. A comparison is not operational approval or a go/no-go decision.

## Save time and source currency

`savedAt` serializes the save date supplied by P2 (defaulting to the local clock).
The runway panel shows it as `YYYY-MM-DD HH:MM UTC` (to the minute, independent of device locale and time zone, matching the UTC date checks); an unparseable stored time shows as unavailable. Stored data and export keep the original value.
The store's `current` state means valid saved values equal the current form;
it does not mean current source information. No external source is verified.
Publication and NOTAM coverage remain unknown; effective and expiry dates are optional pilot declarations.
Saving, re-saving, editing or offline recovery cannot establish source currency.
The existing Performance and briefing consumers retain manual provenance.

The [AIRAC/source contract](../regulatory/airac-airport-data-contract.md) defines
the future source prerequisite and separate currency/verification boundaries.
It does not infer expiry from AIRAC or the local save date.

## Declared date check

A valid unsaved declaration also shows the selected date check before saving. Invalid or contradictory declared dates produce an unknown date verdict; the check does not validate the source or restrictions.

Optional pilot-entered effective and inclusive expiry dates are stored with the runway. The session-only check date defaults to the local date when the runway store is created and can be changed. Performance and briefing carry the same date and check, and a change invalidates the briefing snapshot. Missing dates leave currency unknown. Dates are user declarations, not source verification. A calendar cycle starts every 28 days from 2026-10-29 within the supported published calendar; this date-only indication does not expire a runway or establish NOTAM/SUP coverage. Version 1 and 2 records are recovered into version 3 in memory and remain usable. An optional pilot-declared source reference persists with the runway and appears in Performance and briefing; it is unverified and changes invalidate the saved display.

An unreadable recent-declaration history is reported separately from the current runway and preserved without replacement. Manual entry remains available.

The check date defaults to the device local date and refreshes while the app is open and on focus or visibility changes. A pilot-selected date stays fixed until “Use today” is selected. Device clock accuracy and background timer scheduling are outside the app’s control; neither mode verifies source currency.

With a fixed date, the saved declaration is also checked against the device date in the runway panel, Performance and briefing. This separate check updates on the same timer and focus events and does not verify the source.

The saved summary, Performance and briefing show calendar days from the check date to the pilot-declared inclusive expiry. Zero is the expiry date; negative values are past it. A missing expiry or invalid check date leaves the interval unknown. This is not a source-currency verdict.

The saved summary, recent list, Performance and briefing show days to the declared effective date. Zero is that date; negative values are after it. Missing or invalid dates remain unknown. This interval does not verify the source.

Saved declaration fields retain independent pilot verification against the entered source. Editing a field clears its verification; changing identity or source details clears all. Declared expiry ends all verification. Legacy whole-declaration confirmation migrates to the declared fields; unconfirmed legacy values remain unverified. Briefing output marks each unverified field.
