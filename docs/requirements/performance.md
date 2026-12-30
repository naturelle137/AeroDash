# AeroDash Software Requirements - Performance (PF)

## Requirements

### REQ-PF-096: Wind for corrections

When a valid Weather wind and runway bearing are available, the system shall use their derived along-runway component in takeoff and landing corrections unless the pilot enters an override.

**Status:** Implemented. Tests: `frontend/src/modules/performance/composables/performance-step.int.spec.ts` and `frontend/tests/e2e/features/phase-b-flight-preparation/metar-runway-wind.feature`.

### REQ-PF-097: Uncertain wind references

When wind and runway references differ, the system shall convert using the variation stored with the runway.
When a wind or runway reference is undeclared, the system shall use the worst component within the stored variation magnitude.
When a needed variation is missing, the system shall identify the missing aerodrome variation.

**Status:** Implemented. The default is an uncertainty bound, not a local variation. Tests: `frontend/src/core/logic/wind-components.spec.ts`.

### REQ-PF-098: Gust in corrections

When a valid gust is reported, the system shall calculate headwind credit from mean wind and tailwind and crosswind from gust speed.

**Status:** Implemented. Tests: `frontend/src/core/logic/wind-components.spec.ts`.

### REQ-PF-099: Correction overrides

When the pilot enters a wind component or slope override, the system shall mark it as pilot-entered in Performance and the Briefing Pack.

**Status:** Implemented. Tests: `frontend/tests/e2e/features/phase-b-flight-preparation/metar-runway-wind.feature`.

### REQ-PF-001: Distinct Performance Variables

When calculating performance, the system shall calculate Takeoff Run (TOR).

**Status:** Implemented. Tests: `frontend/src/core/logic/performance.poh-distance.spec.ts`, `frontend/src/modules/performance/services/poh-inspection.spec.ts`.

### REQ-PF-002: Bilinear Interpolation

When the requested mass, pressure altitude and temperature are within the aircraft’s tabulated range, the system shall return the interpolated POH distance defined by the [interpolation contract](../architecture/performance-bilinear-interpolation-contract.md).

**Status:** Implemented. Tests: `frontend/src/core/logic/performance.bilinear-interpolation.spec.ts`, `frontend/src/modules/performance/services/poh-inspection.spec.ts`.

### REQ-PF-003: Hierarchical Fallback

When a POH correction exists for wind, surface or slope, the system shall use that correction for that parameter.

**Status:** Partial. Correction selection supports accepted configurations. Pilot-entered whole-distance wind multipliers or additive corrections and takeoff and landing ground-roll surface and slope multipliers or additive corrections are applied with unverified sources and partial-result disclosure. Other aircraft manuals and landing corrections remain unsupported; see [remaining work](../architecture/performance-correction-sources.md#remaining-work). Tests (synthetic data): `frontend/src/core/logic/performance.correction-sources.spec.ts`, `frontend/src/modules/performance/services/corrected-distances.spec.ts`.

### REQ-PF-004: Correction Application Isolation

When applying surface friction or runway slope corrections, the system shall apply them only to TOR and LR.

**Status:** Implemented. Tests: `frontend/src/core/logic/performance.safety-factor.spec.ts`, `frontend/src/modules/performance/services/corrected-distances.spec.ts`.

### REQ-PF-005: Missing Data Estimation

If one takeoff base distance is missing, then the system shall derive it using `TOD = TOR × 1.9` before applying the Operational Safety Factor.

**Status:** Implemented. Tests: `frontend/src/core/logic/performance.estimation.spec.ts`, `frontend/src/core/logic/performance.poh-distance.spec.ts`, `frontend/src/modules/performance/services/poh-inspection.spec.ts`, `frontend/src/modules/performance/services/corrected-distances.spec.ts`.

### REQ-PF-006: Operational Required Distance

When calculating performance, the system shall multiply the corrected distance by the selected Operational Safety Factor to obtain Operational Required Distance.

**Status:** Implemented. Tests: `frontend/src/core/logic/performance.safety-factor.spec.ts`, `frontend/src/modules/performance/services/corrected-distances.spec.ts`.

### REQ-PF-007: Safety Margin Calculation

When calculating performance, the system shall report Available Runway minus Operational Required Distance as the absolute safety margin.

**Status:** Implemented. Tests: `frontend/src/core/logic/performance.safety-factor.spec.ts`, `frontend/src/modules/performance/services/corrected-distances.spec.ts`.

### REQ-PF-008: Estimated height at saved obstacles

For each obstacle saved with the departure runway, the system shall show the aircraft's estimated height above the aerodrome at the obstacle next to the obstacle height, marked ESTIMATED, derived from the verified aircraft's POH climb table and climb speed with 50 ft at the factored takeoff distance, the POH climb gradient from there, no headwind credit and the full tailwind added.

**Status:** Implemented. Ground speed is the true airspeed at the POH climb speed and the density altitude; mass, pressure altitude and temperature are those of the takeoff distance. The aircraft's height rounds down and the obstacle's up. The method and its limits (no turn, acceleration or engine-failure segment) appear once in the briefing appendix; no verdict and no pilot margin. Tests: `frontend/src/core/logic/performance.climb-clearance.spec.ts`, `frontend/src/modules/performance/services/obstacle-climb.spec.ts`, `frontend/src/modules/mass-balance/services/decision-view-format.spec.ts`.

### REQ-PF-009: Obstacle rows without an estimate or not above the obstacle

If the estimated height is not above the obstacle, then the system shall mark the row by colour and text. If the obstacle lies within the takeoff distance to 50 ft, then the system shall say so and show no height estimate. If the aircraft profile has no climb table or climb speed, then the system shall read "missing: POH climb table (aircraft profile)" or the climb speed and link to the profile.

**Status:** Implemented. A climb table that must be extended past its range gives no estimate and reads missing; more than 10 % beyond the worse end of an axis gives none at all (REQ-PF-010). No row reads as clear. Tests: `frontend/src/core/logic/decision-view.spec.ts`, `frontend/src/modules/performance/services/obstacle-climb.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/obstacle-climb.feature`.

### REQ-PF-010: Extrapolation Limits and Penalties

If a requested condition exceeds a POH axis maximum by more than 10% of that maximum, then the system shall block performance-distance output.

**Status:** Implemented. Tests: `frontend/src/modules/performance/services/poh-inspection.spec.ts`.

### REQ-PF-011: Performance Benefit Capping

When conditions are better than the POH table minimum, the system shall return no distance shorter than the documented best-case POH value.

**Status:** Implemented for nondecreasing lower axes; ambiguous or decreasing altitude and temperature axes remain blocked. Tests: `frontend/src/core/logic/performance.phase-lookup.spec.ts`, `frontend/src/modules/performance/services/poh-inspection.spec.ts`.

### REQ-PF-085: Lower-axis estimate marking

When a distance uses a below-minimum pressure-altitude or temperature boundary, the system shall mark that distance and its derived results as ESTIMATED in Flight Prep and the briefing pack.

**Status:** Implemented. Tests: `frontend/src/modules/performance/services/corrected-distances.spec.ts`, `frontend/src/modules/export/briefing-pdf.int.spec.ts`, `frontend/tests/offline-production/flight-prep-performance.spec.ts`.

### REQ-PF-092: High Density Altitude Notification

While a performance result is assessed, the system shall show the density altitude (`PA + 118.8 ft/°C × (OAT − ISA)`, ISA = 15 °C − 1.98 °C/1000 ft × PA) marked as an approximation, and if it is 5000 ft or higher, the system shall emit a persistent, non-dismissible WARNING notification (`WARN-PF-003`).

**Status:** Implemented. The 5000 ft threshold is a software advisory, not an aircraft limit; density altitude is never used for table lookups. Tests: `frontend/src/core/logic/density-altitude.spec.ts`, `frontend/src/modules/performance/services/density-altitude-notification.spec.ts`.

### REQ-PF-093: Extrapolated data notification

While a result uses extrapolated data, the system shall emit a persistent, non-dismissible WARNING notification (`WARN-PF-004`).

**Status:** Implemented. Tests: `frontend/src/modules/performance/composables/performance-step.int.spec.ts`.

### REQ-PF-012: Extrapolation Acknowledgment

While a result uses extrapolated data, the system shall withhold acceptance of that result until explicit pilot acknowledgement.

**Status:** Implemented. Tests: `frontend/src/modules/performance/composables/performance-step.int.spec.ts`.

### REQ-PF-013: Pressure Altitude Formula

When deriving pressure altitude from QNH and field elevation, the system shall use `PA(ft) = Elevation(ft) + [288.15 / (0.0065 × 0.3048)] × [1 − (QNH(hPa) / 1013.25)^(1 / 5.25588)]` per the [pressure-altitude contract](../architecture/pressure-altitude.md).

**Status:** Implemented. Tests: `frontend/src/core/logic/pressure-altitude.spec.ts`, `frontend/src/modules/performance/composables/pressure-altitude-input.int.spec.ts`.

### REQ-PF-014

Retired ID; reserved for historical references.

**Status:** Retired. No behaviour to verify.

### REQ-PF-015: Runway Insufficient Notification

If the Operational Required Distance exceeds the published Available Distance (TORA/LDA), the system shall emit a CRITICAL notification (`CRIT-PF-002`) alerting the pilot that the runway is insufficient for the required distance.

**Status:** Implemented. Tests: `frontend/src/core/logic/performance.safety-factor.spec.ts`, `frontend/src/modules/performance/services/corrected-distances.spec.ts`.

### REQ-PF-016: Low Safety Factor Warning

If the user-selected Operational Safety Factor is lower than the greater of the POH-mandated factor and the regulatory baseline (Takeoff: 1.25, Landing: 1.43), then the system shall emit a WARNING notification (`WARN-PF-002`) alerting the pilot that the safety factor is below the recommended minimum. Displayed safety factors are rounded down to two decimals, never up, so the warning never shows a factor equal to the minimum it violates; distances, triggers and the runway comparison use the unrounded factor.

**Status:** Implemented. Tests: `frontend/src/core/logic/performance.safety-factor.spec.ts`, `frontend/src/modules/performance/services/corrected-distances.spec.ts`.

### REQ-PF-017: Estimated Value Marking

When a performance value is derived using REQ-PF-005 or its landing counterpart, the system shall label it `ESTIMATED (CAA SSL 07)` in the UI.

**Status:** Implemented. Tests: `frontend/src/modules/performance/services/corrected-distances.spec.ts`, `frontend/src/modules/export/briefing-pdf.int.spec.ts`.

### REQ-PF-018: Takeoff distance

When calculating performance, the system shall calculate Takeoff Distance to 50 ft (TOD).

**Status:** Implemented. Tests: `frontend/src/core/logic/performance.poh-distance.spec.ts`, `frontend/src/modules/performance/services/poh-inspection.spec.ts`.

### REQ-PF-019: Landing roll

When calculating performance, the system shall calculate Landing Roll (LR).

**Status:** Implemented. Tests: `frontend/src/core/logic/performance.poh-distance.spec.ts`, `frontend/src/modules/performance/services/poh-inspection.spec.ts`.

### REQ-PF-020: Landing distance

When calculating performance, the system shall calculate Landing Distance from 50 ft (LD).

**Status:** Implemented. Tests: `frontend/src/core/logic/performance.poh-distance.spec.ts`, `frontend/src/modules/performance/services/poh-inspection.spec.ts`.

### REQ-PF-021: Missing POH corrections

If the POH has no correction for a parameter, then the system shall use the applicable FSM 3/75 fallback defined in the [source contract](../architecture/performance-correction-sources.md#fsm-375-estimate-req-pf-021).

**Status:** Partial. Take-off fallback is implemented for uphill slope, dry short grass, long grass, damaged turf, grass Wet after the pilot's explicit damp-grass confirmation (no standing water), paved standing water or slush with a pilot-entered depth above 0 and at most 1 cm, and snow on paved or grass runways with a pilot-selected type and depth (normal-moist up to 5 cm, powder up to 8 cm; on grass the pilot states snow rather than ice), compounded per the [source contract](../architecture/performance-correction-sources.md#combination-rule-stated-by-the-source); landing, wind and other surfaces without applicable manual corrections remain disclosed as uncorrected. Tests: `frontend/src/core/logic/performance.fsm-estimates.spec.ts`, `frontend/src/modules/performance/services/corrected-distances.spec.ts`.

### REQ-PF-022: Whole-distance corrections

When applying density-altitude or wind corrections, the system shall apply them to the entire distance.

**Status:** Implemented. Tests: `frontend/src/core/logic/performance.safety-factor.spec.ts`.

### REQ-PF-023: Landing estimation

If one landing base distance is missing, then the system shall derive it using `LD = LR × 1.67` before applying the Operational Safety Factor.

**Status:** Implemented. Tests: `frontend/src/modules/performance/services/poh-inspection.spec.ts`.

### REQ-PF-024: Factor presets

The system shall offer the EASA Standard (takeoff 1.25, landing 1.43), POH/AFM Specific and Short Field (landing 1.15) factor presets.

**Status:** Implemented. Tests: `frontend/src/core/logic/performance.safety-factor.spec.ts`.

### REQ-PF-025: Custom factor

The system shall allow a custom Operational Safety Factor from 1.00 through 3.00 inclusive.

**Status:** Implemented. Tests: `frontend/src/core/logic/performance.safety-factor.spec.ts`.

### REQ-PF-026: Percentage margin

When calculating performance, the system shall report the safety margin as `100 × (Available Runway − Operational Required Distance) / Operational Required Distance` for a positive required distance.

**Status:** Implemented. Tests: `frontend/src/core/logic/performance.safety-factor.spec.ts`.

### REQ-PF-101: Required versus declared distance with uncredited benefits

While no omitted correction is a blocking omission, the system shall show the required distance, the declared available distance and their difference and shall name each uncredited benefit, without fit or verdict wording.

If a tailwind, an unfavourable slope or a wet, contaminated or unpaved surface lacks a correction source, then the system shall withhold a sufficient comparison and name the missing correction and where to enter it.

**Status:** Implemented. Tests: `frontend/src/core/logic/performance.correction-sources.spec.ts`, `frontend/src/modules/performance/services/corrected-distances.spec.ts`.

### REQ-PF-027: Extrapolation penalty

If worse conditions exceed a positive POH axis maximum by at most 10%, then the system shall apply a single 20% distance penalty to the clamped boundary distance.

**Status:** Implemented. Tests: `frontend/src/core/logic/performance.extrapolation.spec.ts`, `frontend/src/core/logic/performance.phase-lookup.spec.ts`, `frontend/src/modules/performance/services/poh-inspection.spec.ts`.

### REQ-PF-028: Nonpositive boundary

If a worse-condition request exceeds a POH axis maximum of zero or less, then the system shall block extrapolation.

**Status:** Implemented. Tests: `frontend/src/core/logic/performance.extrapolation.spec.ts`, `frontend/src/core/logic/performance.phase-lookup.spec.ts`.

### REQ-PF-029: Fixed extrapolation limits

The system shall prevent the user from overriding the 10% extrapolation cap and 20% penalty.

**Status:** Implemented. Tests: `frontend/src/core/logic/performance.extrapolation.spec.ts`.

### REQ-PF-030: Extrapolated export

While an extrapolated result is unacknowledged, the system shall prevent its export.

**Status:** Implemented. Tests: `frontend/src/modules/export/briefing-pdf.int.spec.ts`, `frontend/src/modules/performance/composables/performance-step.int.spec.ts`.

### REQ-PF-031: Reset acknowledgement

When an input change triggers a new extrapolation assessment, the system shall clear the prior acknowledgement.

**Status:** Implemented. Tests: `frontend/src/modules/performance/composables/performance-step.int.spec.ts`.

### REQ-PF-032: Estimated export marker

When an estimated performance value is exported, the system shall label it `ESTIMATED (CAA SSL 07)` in the export.

**Status:** Implemented. Tests: `frontend/src/modules/export/briefing-pdf.int.spec.ts`.

### REQ-PF-041: Raw table inspection

When the pilot opens Performance, the system shall offer persisted Fleet profiles for raw POH table inspection.

**Status:** Implemented. Tests: `frontend/src/modules/performance/views/PerformanceView.spec.ts`.

### REQ-PF-042: Complete reviewed source

If a selected profile is Draft, invalid or lacks a complete positive-distance rectangular grid for both members of either TOR/TOD or LR/LD, or has duplicate or corrupt grids, then the system shall block raw distance output.

**Status:** Implemented. Tests: `frontend/src/core/logic/performance.poh-distance.spec.ts`, `frontend/src/modules/performance/services/poh-inspection.spec.ts`.

### REQ-PF-043: Supported application lookup

If a requested condition lies outside a required table's axes and does not meet REQ-PF-073 or REQ-PF-082 (bounded extrapolation), then the system shall block that phase group.

**Status:** Implemented. Tests: `frontend/src/core/logic/performance.phase-lookup.spec.ts`, `frontend/src/modules/performance/services/poh-inspection.spec.ts`.

### REQ-PF-044: Required lookup inputs

If mass in kg, pressure altitude in ft or temperature in °C is empty, nonfinite or unsupported, then the system shall block raw distance output.

**Status:** Implemented. Tests: `frontend/src/modules/performance/services/poh-inspection.spec.ts`, `frontend/src/modules/performance/views/PerformanceView.spec.ts`.

### REQ-PF-045: Result invalidation

When a lookup input or the selected profile changes, the system shall synchronously recompute raw distances for the current inputs.

**Status:** Implemented. Tests: `frontend/src/modules/performance/views/PerformanceView.spec.ts`.

### REQ-PF-046: Raw distance scope

While raw table distances are displayed, the system shall identify them as uncorrected table values without operational factors or runway assessment.

**Status:** Implemented. Tests: `frontend/src/modules/performance/views/PerformanceView.spec.ts`, Flight Prep Chromium scenario.

### REQ-PF-047: Import table review

When a Fleet profile contains performance tables, the system shall offer read-only inspection of every imported point before explicit user verification.

The raw inspection slice does not implement estimation, extrapolation,
correction selection or operational runway comparison. Those requirements remain future scope.
Synthetic Test fixtures establish wiring only; applicable aircraft POH/AFM citations and
independent reference cases are required for aircraft-specific validation.

**Status:** Implemented. Tests: `frontend/src/modules/performance/services/poh-inspection.int.spec.ts`, `frontend/tests/offline-production/fleet-table-review.spec.ts`.

### REQ-PF-048: Source-unit preservation

When performance tables are imported, the system shall preserve each table's declared source units and numeric source values through export and persistence.

**Status:** Implemented. Tests: `frontend/src/modules/performance/services/poh-inspection.int.spec.ts`.

### REQ-PF-049: Original and normalized review

When a Fleet performance table is reviewed, the system shall display its original points alongside normalized kg/ft/°C/m lookup points.

**Status:** Implemented. Test: `frontend/src/modules/performance/services/poh-inspection.int.spec.ts` (synthetic points).

### REQ-PF-050: Invalid source declarations

If a performance unit declaration is unsupported, incomplete or conflicting, then the system shall reject the profile with a visible validation error.

**Status:** Implemented. Tests: `frontend/src/modules/performance/views/PerformanceView.spec.ts`, `frontend/src/modules/performance/services/poh-inspection.spec.ts`.

### REQ-PF-051: Legacy performance units

When a performance table has no source-unit declaration, the system shall identify its legacy kg/ft/°C/m contract independently of M&B sourceUnit.

**Status:** Implemented. Tests: `frontend/src/modules/performance/services/poh-inspection.int.spec.ts`.

### REQ-PF-052: Source-unit conversion

When computing raw distances from declared source units, the system shall normalize each performance axis independently according to the [source-unit contract](../architecture/performance-source-units.md).

**Status:** Implemented. Tests: `frontend/src/modules/performance/services/poh-inspection.spec.ts`.

### REQ-PF-053: Source review invalidation

When performance source values, unit declarations or references are edited, the system shall require a new Draft verification before raw distance computation.

**Status:** Implemented. Tests: `frontend/src/modules/performance/views/PerformanceView.spec.ts`, `frontend/src/modules/performance/services/poh-inspection.int.spec.ts`.

### REQ-PF-054: Explicit pressure-altitude method

The system shall require the pilot to choose either direct pressure-altitude entry or derivation from QNH and field elevation before raw distance computation.

**Status:** Implemented. Tests: `frontend/src/modules/performance/views/PerformanceView.spec.ts`.

### REQ-PF-055: Direct entry preservation

When the pressure-altitude method changes, the system shall retain the direct pressure-altitude entry unchanged.

**Status:** Implemented. Tests: `frontend/src/modules/performance/views/PerformanceView.spec.ts`.

### REQ-PF-056: Pressure-altitude input domain

If QNH is not a finite hPa value from 850 through 1100 or field elevation is not a finite ft/m value from −1500 through 15000 ft, then the system shall block derivation with a visible reason.

**Status:** Implemented. Tests: `frontend/src/core/logic/pressure-altitude.spec.ts`, `frontend/src/modules/performance/views/PerformanceView.spec.ts`.

### REQ-PF-057: Derived pressure-altitude display

When pressure altitude is derived, the system shall display the result rounded toward positive infinity to whole ft with negative zero normalized, together with the entered QNH, elevation, units, elevation source and method limits.

**Status:** Implemented. Tests: `frontend/src/core/logic/pressure-altitude.spec.ts`, `frontend/src/modules/performance/views/PerformanceView.spec.ts`.

### REQ-PF-058: Runway elevation reuse

When the pilot explicitly requests it, the system shall copy the saved manual runway field elevation and unit into the derivation and label that source.

**Status:** Implemented. Tests: `frontend/src/modules/performance/composables/pressure-altitude-input.int.spec.ts`, `frontend/src/modules/performance/views/PerformanceView.spec.ts`.

### REQ-PF-059: Copied elevation invalidation

When a saved manual runway is edited or cleared, the system shall remove an unchanged elevation copied from it.

**Status:** Implemented. Tests: `frontend/src/modules/performance/composables/pressure-altitude-input.int.spec.ts`, `frontend/src/modules/performance/views/PerformanceView.spec.ts`.

### REQ-PF-060: Pressure-altitude invalidation

When the pressure-altitude method, a source value, a unit or the elevation source changes, the system shall immediately clear the prior raw distances.

**Status:** Implemented. Tests: `frontend/src/modules/performance/views/PerformanceView.spec.ts`.

### REQ-PF-061: Non-persistent derivation

The system shall not persist pressure-altitude inputs or derived pressure altitude.

**Status:** Implemented. Tests: `frontend/src/modules/performance/views/PerformanceView.spec.ts`, `frontend/src/modules/performance/composables/performance-step.int.spec.ts`.

### REQ-PF-062: Explicit source assessment

When the pilot requests it, the system shall assess wind, surface and slope correction sources for the selected profile and saved manual runway, for takeoff and landing.

**Status:** Implemented. Tests: `frontend/src/core/logic/performance.correction-sources.spec.ts`, `frontend/src/modules/performance/views/PerformanceView.spec.ts`.

### REQ-PF-063: Source provenance display

When a source assessment is displayed, the system shall show each candidate's document, revision, section and origin.

**Status:** Implemented. Missing provenance is identified as not recorded. Tests: `frontend/src/modules/performance/views/PerformanceView.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/correction-source-assessment.feature`.

### REQ-PF-064: Unsupported reasons

If no candidate is applicable to a correction, then the system shall show that correction as unavailable with each candidate's specific reasons.

**Status:** Implemented. Tests: `frontend/src/core/logic/performance.correction-sources.spec.ts`.

### REQ-PF-065: No unaccepted selection

The system shall not present a correction source as selected unless its configuration, revision, target, range, baseline and numeric contract are accepted.

**Status:** Implemented. Tests: `frontend/src/core/logic/performance.correction-sources.spec.ts`.

### REQ-PF-066: No source without base tables

If a profile lacks complete POH base tables, then the system shall block source assessment.

**Status:** Implemented. Tests: `frontend/src/core/logic/performance.correction-sources.spec.ts`, `frontend/src/modules/performance/views/PerformanceView.spec.ts`.

### REQ-PF-067: Legacy surface factors

While a profile stores surface factors without source evidence, the system shall identify them as unused in the source assessment.

**Status:** Implemented. Tests: `frontend/src/core/logic/performance.correction-sources.spec.ts`.

### REQ-PF-068: Source assessment invalidation

When the profile, a runway input, the saved runway or a lookup input changes, the system shall immediately clear the prior source assessment.

Accepted Tecnam manual configurations supply source-specific corrections. The limited FSM fallback is described below. See the [source assessment contract](../architecture/performance-correction-sources.md).

## Design References

- **<a name="notificationScheme"></a>Notification Scheme:** [`docs/architecture/notification_schema.md`](../architecture/notification_schema.md)

**Status:** Implemented. Tests: `frontend/src/core/logic/performance.correction-sources.spec.ts`, `frontend/src/modules/performance/views/PerformanceView.spec.ts`.

### REQ-PF-069: Current takeoff mass

When Flight Prep computes takeoff distances, the system shall use its current validated M&B takeoff mass.

**Status:** Implemented. Tests: `frontend/src/modules/performance/services/flight-prep-masses.spec.ts`, `frontend/src/modules/performance/services/poh-inspection.spec.ts`.

### REQ-PF-070: Current landing mass

When Flight Prep computes landing distances for a combustion aircraft, the system shall use its current valid trip-arrival mass.

**Status:** Implemented. Tests: `frontend/src/modules/performance/services/flight-prep-masses.spec.ts`, `frontend/src/modules/performance/services/poh-inspection.spec.ts`.

### REQ-PF-088: Electric landing mass

When Flight Prep computes landing distances for an electric aircraft, the system shall use its current valid M&B takeoff mass and state that electric energy use does not reduce mass.

**Status:** Implemented. Tests: `frontend/src/modules/performance/services/flight-prep-masses.spec.ts`, `frontend/tests/offline-production/electric-energy.spec.ts`.

### REQ-PF-071: Independent phase availability

If the landing mass is unavailable or invalid, then the system shall block landing distances independently of valid takeoff distances.

**Status:** Implemented. Tests: `frontend/src/modules/performance/services/flight-prep-masses.spec.ts`, `frontend/src/modules/performance/services/poh-inspection.spec.ts`.

### REQ-PF-072: Shared current presentation

When preparation inputs change, the system shall invalidate the shared Performance presentation synchronously.

**Status:** Implemented. Tests: `frontend/src/modules/performance/composables/performance-step.int.spec.ts`.

### REQ-PF-073: Supported mass benefit cap

If a positive requested mass is below a required table minimum and every row is nondecreasing in mass, then the system shall use the minimum-mass boundary distance at the requested in-range pressure altitude and temperature.

**Status:** Implemented. Tests: `frontend/src/core/logic/performance.phase-lookup.spec.ts`, `frontend/src/modules/performance/services/poh-inspection.spec.ts`.

### REQ-PF-074: Unsupported mass benefit cap

If any required table row decreases with mass, then the system shall block below-minimum mass lookup for that phase group.

**Status:** Implemented. Tests: `frontend/src/core/logic/performance.phase-lookup.spec.ts`.

### REQ-PF-075: Fresh unit preferences

Where no valid saved unit preference exists, the system shall default to hPa QNH, ft pressure altitude, ft field elevation and m runway distances.

**Status:** Implemented. Tests: `frontend/src/modules/performance/composables/performance-step.int.spec.ts`.

### REQ-PF-076: Physical length conversion

When an entered length unit changes, the system shall convert its value to preserve the physical quantity.

**Status:** Implemented. Tests: `frontend/src/modules/performance/composables/pressure-altitude-input.int.spec.ts`, `frontend/src/modules/performance/composables/performance-step.int.spec.ts`.

### REQ-PF-077: Saved units

When saved preferences or runway declarations reopen, the system shall preserve their explicit units.

**Status:** Implemented. Tests: `frontend/src/modules/performance/composables/performance-step.int.spec.ts`.

### REQ-PF-078: Session numeric conditions

When the page reloads without a saved preparation draft to restore, the system shall start numeric pressure-altitude and QNH inputs empty.

**Status:** Implemented. Tests: `frontend/src/modules/performance/composables/performance-step.int.spec.ts`, `frontend/src/modules/performance/composables/pressure-altitude-input.int.spec.ts`.

### REQ-PF-079: Live calculation

While lookup inputs are complete and supported, the system shall display current phase distances without a calculation trigger.

**Status:** Implemented. Tests: `frontend/src/modules/performance/views/PerformanceView.spec.ts`, `frontend/src/modules/performance/services/corrected-distances.spec.ts`.

### REQ-PF-080: Supported range presentation

When displaying supported table ranges, the system shall apply REQ-UQ-003/004 presentation precision without rounding calculation bounds.

**Status:** Implemented. Test: `frontend/src/modules/performance/views/PerformanceView.spec.ts`.

### REQ-PF-094: Identical supported ranges

When all four phase tables share identical raw mass, pressure-altitude and temperature bounds, the system shall display those ranges once under "All four tables".

**Status:** Implemented. Test: `frontend/src/modules/performance/views/PerformanceView.spec.ts`.

### REQ-PF-095: Supported range fold

While supported table ranges are folded, when a lookup is blocked by the profile or tables or is extrapolated or refused, the system shall open the fold.

**Status:** Implemented. Tests: `frontend/src/modules/performance/views/PerformanceView.spec.ts`, `frontend/tests/offline-production/performance-ranges.spec.ts`.

### REQ-PF-081: Explicit P208 manual configuration

If the pilot has not selected an applicable P208 manual configuration, then the system shall leave its correction sources unsupported.

**Status:** Implemented. Tests: `frontend/src/core/logic/performance.correction-sources.spec.ts`, `frontend/src/modules/performance/services/corrected-distances.spec.ts`.

### REQ-PF-082: Upper-axis extrapolation lookup

If the source does not prohibit extrapolation, a requested mass, pressure altitude or temperature exceeds a required table maximum by at most 10% and the table never decreases along any axis, then the system shall return the boundary distance with the REQ-PF-027 penalty marked as an extrapolated estimate.

**Status:** Implemented. Tests: `frontend/src/core/logic/performance.phase-lookup.spec.ts`, `frontend/src/modules/performance/services/poh-inspection.spec.ts`.

### REQ-PF-083: Unacknowledged extrapolated lookup

While an extrapolated lookup result is unacknowledged, the system shall withhold its distances and every correction or runway comparison derived from them.

**Status:** Implemented. Tests: `frontend/src/modules/performance/composables/performance-step.int.spec.ts`.

### REQ-PF-084: Acknowledgement binding

When any input, profile, mass or runway changes, the system shall revoke the extrapolation acknowledgement.

**Status:** Implemented. Tests: `frontend/src/modules/performance/composables/performance-step.int.spec.ts`.

### REQ-PF-089: Pilot-entered surface multiplier

When a pilot supplies a positive finite surface multiplier and its source and section, the system shall apply it to the ground roll for the selected operation in place of the built-in surface correction.

**Status:** Implemented with unverified applicability and ordering; partial-result restrictions remain. Test: `frontend/src/modules/performance/services/corrected-distances.spec.ts`.

### REQ-PF-086: Pilot ground correction order

When both pilot-entered surface and slope corrections are provided, the system shall apply them in the selected order to ground roll.

**Status:** Implemented with unverified applicability and partial-result restrictions. Test: `frontend/src/modules/performance/services/corrected-distances.spec.ts`.

### REQ-PF-087: Pilot wind correction order

When both a pilot-entered wind correction and a pilot-entered surface or slope correction are provided, the system shall apply them in the selected order.

**Status:** Implemented with unverified applicability and partial-result restrictions. Surface and slope corrections still change ground roll only. Test: `frontend/src/modules/performance/services/corrected-distances.spec.ts`.

### REQ-PF-103: Profile POH corrections

When a Verified aircraft profile with a valid sign-off holds POH wind, surface or slope corrections for an operation, the system shall apply them as the aircraft-manual source and cite each rule's page or section on the corrected distances without per-flight factor entry.

**Status:** Implemented. Contract: [profile POH corrections](../architecture/performance-correction-sources.md#profile-poh-corrections). Tests: `frontend/src/core/logic/performance.poh-corrections.spec.ts`, `frontend/src/modules/performance/services/corrected-distances.poh.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/poh-corrections.feature`.

### REQ-PF-090: Decimal comma in numeric entries

When a Performance or shared Weather numeric entry contains one decimal comma or one decimal point, the system shall treat both as the same value; if it contains more than one separator or both kinds, the system shall reject it.

**Status:** Implemented. Test: `frontend/src/core/logic/decimal-text.spec.ts`.

### REQ-PF-091: Ambiguous decimal comma

If a pressure altitude, field elevation, mass, QNH in hPa or obstacle height or distance contains a comma followed by exactly three digits, then the system shall reject it with an error naming both readings and shall not calculate from it.

**Status:** Implemented. Test: `frontend/src/core/logic/decimal-text.spec.ts`.

### REQ-PF-100: Saved runway obstacles in Flight Prep and briefing

While the current saved runway holds obstacles, the system shall list each in Flight Prep takeoff and in the Briefing Pack performance section as an input row and shall offer no per-flight obstacle entry.

**Status:** Implemented. A height above AMSL is reduced by the declared field elevation first. An obstacle entered per flight before this change stays as one legacy row until saved to the runway or removed. Tests: `frontend/src/modules/performance/composables/performance-step.int.spec.ts`, `frontend/src/modules/export/mb-print.int.spec.ts`.

### REQ-PF-102: Landing at the destination

While the flight is not local and a destination is chosen, the system shall calculate landing distance with the destination's saved runway, field elevation, QNH, temperature and wind and the trip-arrival mass, and shall compare it with the destination LDA, while takeoff keeps the departure runway, conditions and takeoff mass.

If a destination condition is missing or the flight has no destination, then the system shall name the missing input and shall not calculate landing from the departure's runway or conditions.

**Status:** Implemented. The wind keeps the worst-case derivation of REQ-PF-097; a landing headwind override and slope belong to the landing only. The trip distance is still entered by the pilot. Tests: `frontend/src/modules/performance/composables/performance-step.destination.spec.ts`, `frontend/tests/offline-production/destination-landing.spec.ts`.

### REQ-PF-110: Landing at the planned alternate

While the flight has a planned alternate, the system shall calculate its landing distance and landing roll with the alternate's saved runway, field elevation, QNH, temperature, wind and declared slope and the mass on arrival there (takeoff mass minus trip fuel minus alternate fuel), compare them with the alternate LDA as a third runway group in Flight Prep and the Briefing Pack, and list the alternate's runway and conditions in the Briefing Pack appendix.

If an alternate input is missing, then the system shall name it as missing at the place where it is entered and shall not use the departure's or the destination's values; without an alternate the system shall show no alternate inputs and leave the answers unchanged.

**Status:** Implemented. The Mass & Balance landing-mass row keeps the heavier destination arrival mass. A result outside the POH table range is withheld at the alternate. Tests: `frontend/src/modules/performance/composables/performance-step.alternate.spec.ts`, `frontend/src/modules/performance/services/flight-prep-masses.spec.ts`, `frontend/src/modules/mass-balance/services/decision-view-input.spec.ts`, `frontend/tests/offline-production/alternate-landing.spec.ts`.

### REQ-PF-111: Takeoff on every saved departure direction

While the departure has more than one saved runway direction, the system shall calculate takeoff roll and takeoff distance to 50 ft for each direction that is not planned, with the departure's wind entry, temperature, pressure altitude and takeoff mass, that runway's heading, declared slope, surface, distances and obstacles, and the same corrections and safety factor as the planned direction, and shall leave the planned direction's results unchanged.

The system shall apply a typed headwind component, runway slope, runway heading and correction factor or addend to the planned direction only.

If an input of one direction is missing, then the system shall name it for that direction only.

**Status:** Implemented. A result outside the POH table range follows the planned direction's acknowledgment. Tests: `frontend/src/modules/performance/composables/performance-step.departure.spec.ts`, `frontend/src/modules/mass-balance/services/decision-view-input.spec.ts`.

### REQ-PF-104: Profile climb table and climb speed

Where the aircraft profile states a POH climb table (rate of climb by pressure altitude and temperature, optionally mass) with its page or section reference and a POH climb speed (IAS or CAS), the system shall verify them with the profile, return the profile to Draft on edit and round-trip them in the exchange file.

**Status:** Implemented; entered in the aircraft wizard and editor (REQ-AD-033) or by exchange file. A table states a mass on every row or on none, forms a regular grid and declares its source units; profiles without them stay valid. Tests: `frontend/src/core/adapters/aircraft.schema.spec.ts`, `frontend/src/core/logic/profile-migrations.spec.ts`, `frontend/src/modules/aircraft/__tests__/fleet.import.spec.ts`.
