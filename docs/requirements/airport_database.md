# AeroDash Software Requirements - Airport Database (AP)

## Scope and source prerequisite

The shipped airport workflow is manual-only; no integrated airport source,
adapter, dataset or airport-currentness CI exists. `savedAt` is local save
metadata and does not verify an external source. REQ-AP-001, -002, -003, -005,
-006 and -007 describe future database behaviour.

The [AIRAC/source contract](../regulatory/airac-airport-data-contract.md) defines
the prerequisite: an accepted named authorised dataset/provider, coverage,
licence, delivery interface, source version/publication/effective/expiry and
NOTAM policy, and an actual consumer before dataset-freshness CI. Missing source
facts remain unknown; retrieved parameters remain `Unverified` independently of
calendar position. No generic 28-day validity is assumed. #284 remains open on
source hold owned by HQ terminal 1892, with event-based reassessment on a complete
accepted source/consumer contract.

## Requirements

### REQ-AP-001: Airport Data Object Definition

The system shall store an airport record comprising Metadata (ICAO, Name, Elevation) and Runway Infrastructure (Designator, Magnetic Heading, Base Surface Type, Slope, TORA, TODA, ASDA, LDA).

**Status:** Partial. Manual entry stores a validated four-letter ICAO location indicator (or an explicit no-indicator choice with a required airport name), optional airport name, designator, optional heading, TORA, LDA, optional TODA, ASDA and slope, field elevation and surface; a database record is missing. Tests: `frontend/src/core/logic/manual-runway.spec.ts`, `frontend/src/stores/personal-data-export.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/manual-runway-entry.feature`.

### REQ-AP-002: Database Auto-population

When a valid ICAO code is entered, the system shall populate the Airport Data Object from the integrated external aviation database.

**Status:** Not implemented. No airport database or lookup exists; it needs an accepted source.

### REQ-AP-003: Manual Entry Fallback

If an ICAO code is not found in the database, then the system shall set the Airport Mode to `ManualEntry`.

**Status:** Not implemented. There is no ICAO lookup or Airport Mode; manual entry is the only path.

### REQ-AP-004: Surface Condition Selection

When a paved runway is selected, the system shall require a surface condition from Dry, Wet, Standing Water, Slush, Snow or Ice.

**Status:** Implemented. Test: `frontend/src/core/logic/manual-runway.spec.ts`.

### REQ-AP-005: Unverified State for External Data

When the system retrieves airport data from an external source, the system shall set the verification status of all retrieved parameters to `Unverified`.

**Status:** Partial. Imported airport source records are stored as `unverified`, but nothing is retrieved from an external source. Tests: `frontend/src/core/logic/airport-source.spec.ts`, `frontend/src/modules/airport/services/airport-source.repository.spec.ts`.

### REQ-AP-006: Manual Override Fields

The system shall provide editable input fields for all auto-populated airport and runway parameters to enable manual pilot overrides.

**Status:** Partial. The manual runway form offers an editable field for every parameter the app stores, including optional airport name, ASDA and slope; there is no auto-population to override. Tests: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`, `frontend/src/core/logic/manual-runway.spec.ts`, `frontend/src/modules/performance/composables/performance-step.int.spec.ts`.

### REQ-AP-007: Populate runway choices

When airport data is retrieved, the system shall populate the available-runways selection from that data.

**Status:** Not implemented. No airport data is retrieved, so no runway choices are populated.

### REQ-AP-008: Unpaved conditions

When a grass or unpaved runway is selected, the system shall require a surface condition from the list for that type: grass offers Dry (short grass ≤3 cm), Long Grass (>3–8 cm), Wet, Soft Ground, Damaged Turf or Snow/Ice; unpaved offers Wet, Dry (short grass ≤3 cm), Long Grass (>3–8 cm), Wet/Soft Ground, Damaged Turf or Snow/Ice.

**Status:** Implemented. Test: `frontend/src/core/logic/manual-runway.spec.ts`.

### REQ-AP-009: Manual runway inputs

The system shall let the pilot enter an aerodrome identifier, runway designator, TORA, LDA, field elevation, surface type and surface condition without network access.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-156: Manual runway navigation

The system shall provide an Airport navigation entry to manual runway inputs.

**Status:** Implemented. Test: `frontend/tests/offline-production/airport-navigation.spec.ts`.

### REQ-AP-010: Explicit runway units

The system shall use an explicit m or ft unit for each of TORA, LDA and field elevation.

**Status:** Implemented. Test: `frontend/src/core/logic/manual-runway.spec.ts`.

### REQ-AP-011: Available distance validation

If TORA or LDA is empty, nonfinite, zero or negative, then the system shall reject the manual runway inputs.

**Status:** Implemented. Tests: `frontend/src/core/logic/manual-runway.spec.ts`, `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-012: Field elevation scope

The system shall accept any finite field elevation, including zero and negative values, and shall not use it as pressure altitude.

**Status:** Implemented. Tests: `frontend/src/core/logic/manual-runway.spec.ts`, `frontend/src/modules/performance/composables/pressure-altitude-input.int.spec.ts`.

### REQ-AP-013: Required manual surface

If surface type or a surface condition belonging to that type is missing, then the system shall reject the manual runway inputs.

**Status:** Implemented. Test: `frontend/src/core/logic/manual-runway.spec.ts`.

### REQ-AP-014: Manual runway persistence

When valid manual runway inputs are saved, the system shall persist their original values and units in a versioned local record.

**Status:** Implemented. Test: `frontend/src/modules/airport/stores/manual-runway.int.spec.ts`.

### REQ-AP-015: Manual runway recovery

If a stored manual runway record is damaged, invalid or of an unsupported version, then the system shall not use it and shall display a storage problem.

**Status:** Implemented. Tests: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`, `frontend/src/core/logic/manual-runway.spec.ts`.

### REQ-AP-016: Manual runway storage failure

If saving or clearing manual runway inputs fails, then the system shall display the storage failure.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-017: Manual runway provenance

While saved manual runway inputs are displayed, the system shall label them user-entered and not airport-validated.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-018: Manual runway invalidation

When a manual runway input changes, the system shall immediately stop displaying the saved runway as current.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-019: Unavailable manual runway assessment

If the saved runway or an applicable correction source is unavailable, then the system shall not display a runway comparison.

**Status:** Implemented. Test: `frontend/src/modules/performance/services/corrected-distances.spec.ts`.

The [manual runway contract](../architecture/manual-runway-entry.md) defines units, conversion and storage. REQ-AP-001, -002, -005 and -007 (airport database) remain future scope.

### REQ-AP-020: Manual source dates

When the pilot supplies effective or expiry dates, the system shall retain them with the manual runway.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-021: Declared date check

When displaying a saved runway, the system shall compare its declared dates with a pilot-selectable date.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-022: AIRAC calendar

When displaying a saved runway, the system shall display the AIRAC cycle start for a selected date within the supported published calendar.

**Status:** Implemented. Tests: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`, `frontend/src/core/logic/manual-runway.spec.ts`.

### REQ-AP-023: Unsupported AIRAC date

If the selected date is outside the supported published calendar or invalid, then the system shall indicate that the AIRAC cycle is unavailable.

**Status:** Implemented. Tests: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`, `frontend/src/core/logic/manual-runway.spec.ts`.

### REQ-AP-024: Shared declared date check

When displaying a saved runway in Performance or the briefing, the system shall include the selected date and declared date check with its unverified source status.

**Status:** Implemented. Test: `frontend/src/modules/performance/composables/performance-step.int.spec.ts`.

### REQ-AP-025: Manual source reference

When the pilot supplies a source reference, the system shall retain it with the manual runway and display it as unverified in Performance and the briefing.

**Status:** Implemented. Tests: `frontend/src/modules/performance/composables/performance-step.int.spec.ts`, `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-026: Saved declaration dates

When displaying a saved manual runway, the system shall display its declared effective and expiry dates or indicate when either is unknown.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-027: Reset check date

When the pilot selects today for the declared date check, the system shall use the device's current local date.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-028: Selected date limitation

When displaying the declared date check in Performance or the briefing, the system shall indicate that the selected date does not advance automatically.

**Status:** Implemented. Test: `frontend/src/modules/performance/composables/performance-step.int.spec.ts`.

### REQ-AP-151: Automatic local check date

While the automatic local date is selected, the system shall update the check date when the device local date changes.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-152: Fixed check date

When the pilot selects a check date, the system shall retain it until the pilot selects the automatic local date.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-029: Recent declaration date checks

When displaying a recent manual runway declaration, the system shall show its declared date check for the selected date.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-031: Recent runway date selection

While recent runway declarations are displayed, the system shall allow the pilot to change their check date.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-032: Recent runway directions

When saving a manual runway declaration, the system shall retain recent declarations for other runway directions at the same aerodrome.

**Status:** Implemented. Tests: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`, `frontend/src/modules/airport/services/recent-airports.repository.spec.ts`.

### REQ-AP-033: Recent declaration sources and dates

When displaying a recent manual runway declaration, the system shall display its unverified source reference and declared effective and expiry dates, indicating unknown values.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-035: Recent declared expiry countdown

When displaying a recent manual runway declaration, the system shall show the days from the selected check date to its declared inclusive expiry, or unknown when unavailable.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-034: Declared expiry interval

When displaying a saved runway, the system shall show the signed number of calendar days until its declared expiry, or unknown when unavailable.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-036: Declared effective interval

When displaying a saved or recent runway or its briefing, the system shall show the signed number of calendar days until its declared effective date, or unknown when unavailable.

**Status:** Implemented. Tests: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`, `frontend/src/modules/performance/composables/performance-step.int.spec.ts`.

### REQ-AP-037: Automatic date disclosure

While the automatic local date is selected, the briefing shall identify the device date as the source of the check date.

**Status:** Implemented. Test: `frontend/src/modules/performance/composables/performance-step.int.spec.ts`.

### REQ-AP-038: Unsaved declaration date check

When an unsaved manual runway declaration has valid, consistent declared dates, the system shall compare them with the selected check date even if other fields are incomplete.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-039: Unsaved declared date intervals

When displaying a valid unsaved declaration date check, the system shall show signed days to each declared date or indicate that it is unknown.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-040: Invalid unsaved dates

If an unsaved runway declaration has invalid or contradictory source dates, then the system shall explain why its date check is unavailable.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-041: Device-date comparison

While a fixed check date is selected, the system shall also show the saved runway's declared date check against the device local date in the runway panel, Performance and briefing.

**Status:** Implemented. Tests: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`, `frontend/src/modules/performance/composables/performance-step.int.spec.ts`.

### REQ-AP-042: Unsaved and recent device-date comparison

While a fixed check date is selected, the system shall also compare valid unsaved and recent runway declarations with the device local date.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-043: Exported runway date checks

When exporting flight preparation JSON, the system shall include the selected and device-date checks for the current saved runway or unknown if none is current.

**Status:** Implemented. Test: `frontend/src/modules/export/flight-prep-json.spec.ts`.

### REQ-AP-044: Briefing unsaved runway date checks

When a runway draft with declared dates is not current, the briefing shall show its selected and device-date checks as unverified pilot declarations.

**Status:** Implemented. Test: `frontend/src/modules/performance/composables/performance-step.int.spec.ts`.

### REQ-AP-045: Exported declared date intervals

When exporting flight preparation JSON, the system shall include signed days to declared effective and inclusive expiry dates for saved and draft runways against the selected and device dates, or null when unavailable.

**Status:** Implemented. Test: `frontend/src/modules/export/flight-prep-json.spec.ts`.

### REQ-AP-046: Briefing device-date intervals

While a fixed runway check date is selected, the briefing shall show signed days from the device date to the current saved runway's declared effective and inclusive expiry dates, or unknown when unavailable.

**Status:** Implemented. Test: `frontend/src/modules/performance/composables/performance-step.int.spec.ts`.

### REQ-AP-047: Remove a recent runway

The system shall let the pilot remove an individual recent runway declaration offline without changing the current runway or draft.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-048: Filter recent runway declarations

The system shall let the pilot filter recent runway declarations by their declared date check for the selected date.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-049: Recent date check totals

When displaying recent runway declarations, the system shall show the count for each declared date check for the selected date across all recent declarations.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-050: Recent device date totals

While a fixed check date is selected, the system shall show the count for each declared date check against the device local date across all recent runway declarations.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-051: Recent device-date filter

While a fixed check date is selected, the system shall let the pilot filter recent declarations by their device-date check.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-052: Different date checks

While a fixed check date is selected, the system shall let the pilot filter recent declarations to those with different selected-date and device-date checks.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-053: Unsaved runway source in briefing

While a runway declaration has unsaved changes, the briefing shall show its unverified source reference and declared dates, or unknown where absent.

**Status:** Implemented. Test: `frontend/src/modules/performance/composables/performance-step.int.spec.ts`.

### REQ-AP-054: Search recent declarations

While recent runway declarations are displayed, the system shall allow filtering them by aerodrome or runway designator without network access.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-055: Unreadable recent declarations

If recent runway declarations cannot be read, then the system shall indicate that the history is unavailable while preserving its stored data.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-056: Search recent sources

While recent runway declarations are displayed, the system shall allow filtering them by their user-declared source reference without network access.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-057: Order recent declarations by expiry

While recent runway declarations are displayed, the system shall allow ordering them by declared expiry date with missing dates last.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-058: Order recent declarations by effective date

While recent runway declarations are displayed, the system shall allow ordering them by declared effective date with missing dates last.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-059: Unknown draft dates

While an unsaved runway has an aerodrome or designator and no declared dates, the system shall display an unknown date-check state.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-060: Briefing unknown draft dates

While an unsaved runway has an aerodrome or designator and no declared dates, the briefing shall show its unknown date checks as unverified pilot declarations.

**Status:** Implemented. Test: `frontend/src/modules/performance/composables/performance-step.int.spec.ts`.

### REQ-AP-061: Briefing invalid draft dates

If an unsaved runway declaration has invalid or contradictory source dates, then the briefing shall explain why its date check is unavailable.

**Status:** Implemented. Test: `frontend/src/modules/performance/composables/performance-step.int.spec.ts`.

### REQ-AP-062: Recent device-date offsets

While a fixed check date is selected, the system shall show days to declared effect and inclusive expiry from the device date for each recent runway, or unknown where unavailable.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-063: Saved runway device-date offsets

While a fixed check date is selected, the system shall show days to declared effect and inclusive expiry from the device date for the saved runway, or unknown where unavailable.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-064: Unsaved runway device-date offsets

While a fixed check date is selected, the system shall show days to declared effect and inclusive expiry from the device date for a valid unsaved runway date check, or unknown where unavailable.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-065: Incomplete source details

While recent runway declarations are displayed, the system shall allow filtering for missing source reference, effective date or expiry date.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-066: Filter by missing source detail

While filtering incomplete recent declarations, the system shall allow selecting a specific missing source reference, effective date or expiry date.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-067: Source-only draft date check

While an unsaved runway has a source reference and no declared dates, the system shall show an unknown date check in the runway panel and briefing.

**Status:** Implemented. Tests: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`, `frontend/src/modules/performance/composables/performance-step.int.spec.ts`.

### REQ-AP-068: Value-only draft date check

While an unsaved runway contains a distance, elevation or surface and no declared dates, the system shall show an unknown date check in the runway panel and briefing.

**Status:** Implemented. Tests: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`, `frontend/src/modules/performance/composables/performance-step.int.spec.ts`.

### REQ-AP-070: Differing runway date checks

While the selected and device date checks differ, the system shall highlight the difference in the runway panel and briefing.

**Status:** Implemented. Tests: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`, `frontend/src/modules/performance/composables/performance-step.int.spec.ts`.

### REQ-AP-071: Differing recent runway date checks

While a recent runway declaration has different selected and device date checks, the system shall highlight the difference beside that declaration.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-072: Declared expiry deadline filter

While recent runway declarations are displayed, the system shall allow filtering for known declared expiry dates on or before a pilot-selected date.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-073: Recent declaration selection check

When selecting a recent runway declaration, the system shall show its declared date checks before replacing the current form.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-074: Date check at save

While an unsaved runway declaration has content, the system shall show its declared date checks or date error beside the save action.

**Status:** Implemented. Test: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-075: AIRAC age before saving

If the selected date precedes the saved runway's UTC save date, then the system shall report its AIRAC age as unknown.

**Status:** Implemented. Tests: `frontend/src/core/logic/manual-runway.spec.ts`, `frontend/src/modules/export/flight-prep-json.spec.ts`.

### REQ-AP-076: Obstacles saved with the runway

The system shall store up to 20 pilot-entered take-off obstacles with the saved runway, each with description, height with its reference (above aerodrome elevation or AMSL), distance from the end of TODA (TORA when no TODA is declared) and an optional source reference.

**Status:** Implemented. Obstacles stay unverified; AeroDash supplies no obstacle data. Tests: `frontend/src/core/logic/manual-runway-obstacles.spec.ts`, `frontend/src/modules/airport/components/ManualRunwayPanel.obstacles.spec.ts`.

### REQ-AP-077: Obstacle entry validation

If an obstacle description is blank, or its height or distance is blank, non-numeric, non-finite or not above zero, or a unit or height reference is not selected, then the system shall reject the runway save and mark the field.

**Status:** Implemented. Tests: `frontend/src/core/logic/manual-runway-obstacles.spec.ts`, `frontend/src/modules/airport/components/ManualRunwayPanel.obstacles.spec.ts`.

### REQ-AP-078: Obstacle record migration

When a saved runway record from an earlier version is loaded, the system shall keep it without loss and without obstacles.

**Status:** Implemented (record version 8 and later). Export files carry the record, so obstacles round-trip. Test: `frontend/src/core/logic/manual-runway-obstacles.spec.ts`.

### REQ-AP-153: Airport source replacement

When an import would replace stored airport source records, the system shall require explicit confirmation before replacement.

**Status:** Implemented. Tests: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`, `frontend/src/modules/airport/services/airport-source.repository.spec.ts`.

### REQ-AP-154: Airport source preservation

If an airport source import is cancelled or cannot be safely stored, then the system shall preserve the existing stored records.

**Status:** Implemented. Tests: `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`, `frontend/src/modules/airport/services/airport-source.repository.spec.ts`.

### REQ-AP-155: Standing water and slush depth

Where the surface condition is Standing Water or Slush, the system shall accept an optional pilot-entered depth in cm greater than 0 and save it with the runway without inferring it.

**Status:** Implemented. Tests: `frontend/src/core/logic/manual-runway.spec.ts`, `frontend/src/modules/performance/services/corrected-distances.spec.ts`.

### REQ-AP-157: Snow type and depth

Where the surface condition is paved Snow, the system shall accept an optional pilot-selected snow type (normal / moist or powder) and a pilot-entered depth in cm greater than 0 and save both with the runway without inferring either.

**Status:** Implemented. Tests: `frontend/src/core/logic/manual-runway.spec.ts`, `frontend/src/modules/performance/services/corrected-distances.spec.ts`.

### REQ-AP-158: Decimal comma in manual runway entry

The system shall accept one decimal comma or decimal point, with equal results, in the TORA, LDA, TODA, field elevation and surface depth inputs.

If such an input holds more than one separator, or both a comma and a point, then the system shall reject it.

If a TORA, LDA, TODA or field elevation input holds a comma followed by exactly three digits, then the system shall reject it with an error naming both readings and shall not store it.

**Status:** Implemented. Tests: `frontend/src/core/logic/manual-runway.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/manual-runway-entry.feature`.

### REQ-AP-159: Aerodrome runway directions

The system shall store saved runways as aerodromes with one or more runway directions, holding identifier, field elevation and magnetic variation once per aerodrome.

**Status:** Implemented. Tests: `frontend/src/core/logic/aerodrome-library.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/aerodrome-directions.feature`.

### REQ-AP-160: Opposite runway direction

When the pilot adds the opposite direction of a saved runway, the system shall pre-fill the shared values, reciprocal designator and reciprocal bearing as editable inputs and leave declared distances, slope direction and obstacles empty.

**Status:** Implemented. Tests: `frontend/src/modules/airport/stores/manual-runway.opposite.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/aerodrome-directions.feature`.

### REQ-AP-163: Opposite direction identity

If the ICAO indicator, or without one the airport name, of an opposite direction differs from its origin, then the system shall refuse to save it.

**Status:** Implemented. Tests: `frontend/src/core/logic/aerodrome-library.spec.ts`, `frontend/src/modules/airport/stores/manual-runway.opposite.spec.ts`.

### REQ-AP-161: Library migration

When the system reads separately saved runway directions, it shall group them into one aerodrome only if ICAO indicator, field elevation and magnetic variation are identical, without changing a stored value.

**Status:** Implemented. Test: `frontend/src/core/logic/aerodrome-library.spec.ts`.

### REQ-AP-162: Changed shared values

When a saved direction changes name, field elevation or magnetic variation, the system shall apply the change to the other directions of the aerodrome, and a surface or source change to the opposite direction.

If such a change reaches the departure runway, then the system shall withdraw the verification of the changed values.

**Status:** Implemented. Tests: `frontend/src/core/logic/aerodrome-library.spec.ts`, `frontend/src/modules/airport/stores/manual-runway.opposite.spec.ts`.

### REQ-AP-164: Aerodrome library retention

The system shall keep every saved aerodrome in the library until the pilot removes it.

**Status:** Implemented. Tests: `frontend/src/modules/airport/services/recent-airports.repository.spec.ts`, `frontend/tests/offline-production/aerodrome-library.spec.ts`.

### REQ-AP-165: Aerodrome library write failure

If the browser cannot store a change to the aerodrome library, then the system shall tell the pilot and leave the stored library unchanged.

**Status:** Implemented. Tests: `frontend/src/modules/airport/services/recent-airports.repository.spec.ts`, `frontend/tests/offline-production/aerodrome-library.spec.ts`.

### REQ-AP-166: Asking for a weather station

If a weather retrieval finds no ICAO indicator or no METAR for an aerodrome of the flight that has no stored weather station, then the system shall ask the pilot for one without proposing a station.

**Status:** Implemented. Test: `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.weather-station.spec.ts`.

### REQ-AP-167: Stored weather station

The system shall keep a picked weather station once per aerodrome in the library, where the pilot can change or remove it, and use it for the next retrieval without asking.

**Status:** Implemented. Tests: `frontend/src/core/logic/aerodrome-library.weather-station.spec.ts`, `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.weather-station.spec.ts`, `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`.

### REQ-AP-168: Naming another station

While weather shown for an aerodrome comes from another station, the system shall name that station in the proposal, Conditions, Summary note and Briefing appendix.

**Status:** Implemented. Test: `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.weather-station.spec.ts`.

### REQ-AP-169: Values of another station

The system shall use a QNH from another station as entered and derive pressure altitude from the elevation of the aerodrome of the flight.

**Status:** Implemented. Test: `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.weather-station.spec.ts`.

### REQ-AP-170: Former weather station

When the pilot changes or removes an aerodrome's weather station, the system shall remove the values retrieved from the former station and keep typed values.

**Status:** Implemented. Test: `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.weather-station.spec.ts`.

### REQ-AP-171: Weather station and earlier data

When a library stored without weather stations is opened, the system shall keep it unchanged.

**Status:** Implemented (record version 9). Test: `frontend/src/core/logic/aerodrome-library.weather-station.spec.ts`.
