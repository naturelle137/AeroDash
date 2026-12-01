# AeroDash Software Requirements - User Interface (UI)

## Requirements

### REQ-UI-001: Manufacturer Model Population

When the user selects a manufacturer from the dropdown, the model dropdown shall be populated with models for that manufacturer.

**Status:** Implemented. Test: `frontend/src/modules/aircraft/__tests__/AircraftModelSelector.spec.ts`.

### REQ-UI-002: Manual Model Entry

When 'Other' is selected for manufacturer, the system shall replace the model dropdown with a text input field for manual entry.

**Status:** Implemented. Test: `frontend/src/modules/aircraft/__tests__/AircraftModelSelector.spec.ts`.

### REQ-UI-003: ICAO Designator Auto-fill

When a model is selected, the ICAO aircraft type designator field shall be auto-filled.

**Status:** Implemented. Test: `frontend/src/modules/aircraft/__tests__/AircraftModelSelector.spec.ts`.

### REQ-UI-004: Bidirectional ICAO Lookup

When a valid ICAO type designator is entered, the system shall display a selection list of matching Manufacturer/Model combinations.

**Status:** Implemented. Test: `frontend/src/modules/aircraft/__tests__/AircraftModelSelector.spec.ts`.

### REQ-UI-005: Recent Airports Display

The system shall display the 5 most recently used airports at the top of the airport selection interface.

**Status:** Implemented. Tests: `frontend/src/modules/airport/services/recent-airports.repository.spec.ts`, `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`, `manual-runway-entry.feature`.

### REQ-UI-006: Passenger Profile Selection

The system shall offer the active aircraft's passenger profiles at occupant station inputs.

When a passenger profile is selected, the system shall copy its mass into that station in the station's unit.

When a station mass is edited manually, the system shall retain the entered mass until another explicit change.

### REQ-UI-007

Retired ID; reserved for historical references.

### REQ-UI-008: Input Out of Range Warning

If QNH is outside 950–1100 hPa or temperature is outside −40–50 °C, then the system shall emit WARNING `WARN-UI-001` identifying the out-of-range input.

### REQ-UI-009: Category Change Recalculation

When the certification category changes, the system shall recalculate category-dependent limits.

**Status:** Implemented. Test: `frontend/tests/e2e/features/phase-a-fleet-management/certification-category-switch.feature`.

### REQ-UI-010: CG Migration Rendering

While an aircraft has a single fuel sequence, the system shall render a trend line connecting takeoff and landing CG.

**Status:** Implemented. Test: `frontend/src/modules/mass-balance/components/__tests__/CGEnvelopeChart.spec.ts` (migration path rendering).

### REQ-UI-011: Dark Mode Support

The system shall provide a toggleable "Dark Mode" (high contrast, black/red or black/green theme).

**Status:** Implemented. Tests: `frontend/src/shared/composables/__tests__/useTheme.spec.ts` (toggle, persistence), `frontend/src/assets/__tests__/theme-contrast.spec.ts` (contrast).

### REQ-UI-012: Contextual Tooltips

When the user activates the dedicated information icon adjacent to a complex data field or acronym, the system shall display a contextual explanation of that term in a pop-over element (Tooltip).

When Flight Preparation presents contextual explanations, the system shall provide English and German text for the supported terms.

**Status:** Implemented. Test: `frontend/src/shared/components/__tests__/InfoPopover.spec.ts` (activation and explanation).

### REQ-UI-013: SemVer and Date Display

The system shall display its current semantic version in the About view.

The system shall display the release date of the current version in the About view, or “unknown” when unavailable.

### REQ-UI-014: Unverified Data Toggle

The system shall provide a toggle control adjacent to each Unverified data field that transitions the status to Verified upon user activation.

### REQ-UI-015: Unverified Data Export Warning

When Save or Export is triggered with unverified calculation parameters, the system shall emit CRITICAL `CRIT-UI-001` identifying the presence of unverified data.

Until the pilot explicitly acknowledges `CRIT-UI-001`, the system shall block Briefing Pack printing, Save and Export.

**Status:** Implemented. Briefing Pack print and PDF, the JSON preparation export and the handover file save require acknowledgement when the aircraft profile verification is not fresh (`frontend/src/modules/export/export-gate.ts`, `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.handover.spec.ts`, `frontend/src/modules/export/mb-print.int.spec.ts`).

### REQ-UI-016: Mark All as Verified Option

While the [unverified-data confirmation dialog](#req-ui-015-unverified-data-export-warning) is displayed, the system shall offer a "Mark all as Verified" action that sets all current airport parameters to `Verified` in the local database.

**Status:** Not implemented. No stored airport parameter carries a persisted verification state: airport source records are re-assessed as unverified on every load and stored verification is deliberately discarded. The action stays hidden until a persisted, source-attributed verification model is decided.

### REQ-UI-017: Low Safety Factor Export Warning

When Save or Export is triggered with a factor below the greater of the POH minimum and the baseline (takeoff 1.25, landing 1.43), the system shall emit CRITICAL `CRIT-UI-002` identifying the low factor.

**Status:** Implemented for Briefing Pack print and PDF export. The pilot can continue or return to revise; the warning identifies affected operations. Tests: `frontend/src/modules/export/mb-print.int.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/corrected-distances.feature`. Synthetic data only.

### REQ-UI-018: Severity-Based Notification Rendering

When an INFO notification is active, the system shall render it as a toast or banner.

**Status:** Implemented for the session-restore INFO banner, which the pilot can dismiss. Tests: `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.spec.ts`.

### REQ-UI-019: CG Envelope Polygon Rendering

The system shall render the active CG envelope polygon as the loading-chart background.

**Status:** Implemented. Test: `frontend/src/modules/mass-balance/components/__tests__/CGEnvelopeChart.spec.ts` (envelope polygon).

### REQ-UI-020: Connectivity State Indicator

The system shall display the browser connectivity state as text and an icon in the application header or status bar.

**Status:** Implemented. Tests: `frontend/src/shared/components/ConnectivityStatus.spec.ts` and `frontend/tests/offline-production/connectivity.spec.ts`.

### REQ-UI-021: Powertrain Selector in Aircraft Wizard

When creating an aircraft profile, the system shall offer `Combustion` and `Electric` powertrain choices.

**Status:** Implemented. Test: `frontend/src/modules/aircraft/components/__tests__/IdentitySection.spec.ts` (powertrain choices and selection).

### REQ-UI-022: Powertrain-Gated Editor Sections

While an aircraft is electric, the wizard and editor shall hide the fuel-tank toggle, Add Fuel Tank action, fuel-type selector and burn-sequence editor.

**Status:** Implemented. Tests: `frontend/src/modules/aircraft/components/__tests__/LoadPointsSection.spec.ts` and `frontend/src/modules/aircraft/__tests__/AircraftProfileEditorView.spec.ts`. Stored tank data stays unchanged while hidden.

### REQ-UI-023: Powertrain Field Immutability in Aircraft Editor

While editing a persisted aircraft profile, the system shall display its powertrain as a read-only label.

**Status:** Implemented. Test: `frontend/src/modules/aircraft/__tests__/AircraftProfileEditorView.spec.ts`.

### REQ-UI-024: Range override

While an operational-range warning is active, the system shall allow entry confirmation.

When a QNH or temperature entry is confirmed, the system shall mark its `WARN-UI-001` notice as confirmed by the pilot while keeping the warning active in the summary and Briefing Pack.

When the confirmed value, its unit or source, or the aircraft changes, or the draft is restored or the page reloads, the system shall clear the confirmation.

**Status:** Implemented for Performance QNH and temperature. Test: `frontend/src/modules/performance/composables/performance-step.int.spec.ts`.

### REQ-UI-025: Category display

When category-dependent limits change, the system shall update their displayed values.

### REQ-UI-026: Multi-sequence trend

While an aircraft has multiple fuel sequences, the system shall render the burn-down region as a shaded trend area.

**Status:** Implemented in `CGEnvelopeChart.vue` with hatch pattern, per-sequence labels and dash styles; also in print and PDF. Tests: `CGEnvelopeChart.spec.ts`.

### REQ-UI-027: Release date display

The system shall display its release date in the About view.

### REQ-UI-028: Unverified review action

While the unverified-data warning is displayed, the system shall offer a review action listing every unverified parameter.

**Status:** Implemented for the Briefing Pack confirmation: "Review unverified data" lists each value printed with `[UNVERIFIED]` with its unit and source, and never acknowledges (`frontend/src/modules/export/mb-print.ts`, `frontend/src/modules/export/mb-print.int.spec.ts`).

### REQ-UI-029: Low-factor confirmation

While the low-factor export warning is active, the system shall offer a confirmation action.

### REQ-UI-030: Warning rendering

When a WARNING notification is active, the system shall render it as a dismissible alert or field indicator.

**Status:** Implemented for the Mass & Balance banner. Dismissal is not stored and hides only that banner; a changed, or resolved and recurring, WARNING shows again; calculation, notifications list, export gate and summary are unchanged. Tests: `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.spec.ts`; `frontend/tests/e2e/features/phase-b-flight-preparation/severity-rendering.feature`.

### REQ-UI-031: Critical rendering

When a CRITICAL notification is active, the system shall render it as a blocking modal or flashing alert.

**Status:** Implemented for the Mass & Balance banner as a flashing alert (1 flash per second) without dismiss control; with `prefers-reduced-motion` it is static, and a text label and thicker border carry the meaning. Tests: as REQ-UI-030.

### REQ-UI-032: Flight-state points

The system shall overlay the ZFM CG point on the loading chart.

### REQ-UI-033: Burn-region overlay

While an aircraft has multiple fuel sequences, the system shall overlay the burn-down polygon as a shaded area on the loading chart.

**Status:** Implemented together with REQ-UI-026; the convex region may cover positions no sequence reaches and is stated so in the chart's text alternative.

### REQ-UI-034: Catalogue powertrain hint

When a selected catalogue model declares an electric powertrain during profile creation, the system shall preselect `Electric`.

### REQ-UI-035: Powertrain override

When creating an aircraft profile, the system shall allow the pilot to override the preselected powertrain.

### REQ-UI-036: Electric battery section

While an aircraft is electric, the wizard and editor shall show the Battery Pack section.

### REQ-UI-037: Combustion battery section

While an aircraft is combustion-powered, the wizard and editor shall hide the Battery Pack section.

### REQ-UI-038: Editor powertrain controls

While editing a persisted aircraft profile, the system shall provide no input control that writes to powertrain.

### REQ-UI-039: Editor catalogue mismatch

When a different-powertrain catalogue model is selected while editing a persisted profile, the system shall retain the stored powertrain value.

### REQ-UI-040: Takeoff point overlay

The system shall overlay the takeoff CG point on the loading chart.

### REQ-UI-041: Landing point overlay

The system shall overlay the landing CG point on the loading chart.

## Design References

- **<a name="notificationScheme"></a>Notification Scheme:** [`docs/architecture/notification_schema.md`](../architecture/notification_schema.md)

### REQ-UI-042: Preparation order

When displaying Flight Preparation, the system shall place Fuel/Endurance before Performance in visual, DOM, keyboard and sticky navigation order.

### REQ-UI-043: Inline units

When displaying QNH, pressure-altitude field elevation or manual runway quantities, the system shall place the accessibly named unit selector directly right of its numeric field without a separate visible unit heading.

### REQ-UI-044: Pressure-altitude method details

When displaying QNH-derived pressure-altitude inputs, the system shall initially collapse the expandable NOAA/NWS method explanation.

### REQ-UI-046: Performance navigation

The system shall expose Performance through the homepage Flight Preparation section and its standalone route without a separate top-level navigation entry.

### REQ-UI-047: Performance icon

When displaying the homepage Performance entry, the system shall show its icon with the same size, alignment and visual treatment as Mass & Balance.

### REQ-UI-048: Demo start

When the pilot starts a demo on a loaded Mass & Balance plan, the system shall edit an in-memory copy of the plan and show a persistent "DEMO" indicator with a discard control.

### REQ-UI-049: Demo isolation

While a demo is active, the system shall not write the demo copy to local storage and shall not offer printing of the briefing pack.

### REQ-UI-050: Demo discard

When the pilot discards the demo, the system shall restore the saved plan and its results unchanged.

### REQ-UI-051: Demo session inputs

When the pilot discards a demo, the system shall restore the fuel burn sequence, fuel planning inputs and Performance inputs to their values from before the demo started.

### REQ-UI-052: Demo unit preferences

While a demo is active, the system shall keep unit preference changes in memory and restore the previous preferences when the demo ends.

### REQ-UI-053: Signed Performance inputs

When entering headwind or runway slope for takeoff or landing, the system shall allow negative values with the device keyboard.

### REQ-UI-054: Instructor notes

When the user adds, edits or deletes an instructor note anchored to a Mass & Balance result, takeoff or landing distance, or displayed result warning, the system shall store it on the device with its self-declared author and show it beside the results.

### REQ-UI-055: Notes never mask warnings

The system shall display instructor notes separately from system notifications and shall not let a note clear, hide or alter any system notification.

### REQ-UI-056: Mobile Wind focus

When a Flight Prep wind input receives keyboard focus on a mobile viewport, the system shall keep it visible above the fixed navigation and Briefing Pack action.

### REQ-UI-057: Mobile Flight Prep visibility

When a pilot scrolls or focuses Flight Prep fields and active obstacle warnings on a mobile viewport, the system shall allow them to appear fully clear of fixed navigation and actions.

### REQ-UI-058: Active preparation notifications

The Flight Preparation view shall display current WARNING and CRITICAL notifications from shared preparation state.

### REQ-UI-059: Unavailable assessments

The Flight Preparation view shall identify unavailable assessments alongside the notification summary.

### REQ-UI-060: Advisory summary

The Flight Preparation view shall identify the notification summary as advisory and not a flight approval or suitability verdict.
