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

### REQ-UI-005: Aerodrome selection order

The system shall list the aerodromes in the Flight section selects with the departure aerodrome first and the others in the order they were last saved or selected.

**Status:** Implemented. Tests: `frontend/src/modules/airport/services/recent-airports.repository.spec.ts`, `frontend/tests/offline-production/aerodrome-library.spec.ts`.

### REQ-UI-006: Passenger Profile Selection

The system shall offer the active aircraft's passenger profiles at occupant station inputs.

When a passenger profile is selected, the system shall copy its mass into that station in the station's unit.

When a station mass is edited manually, the system shall retain the entered mass until another explicit change.

**Status:** Implemented. Test: `frontend/src/modules/mass-balance/components/__tests__/MassStationInput.spec.ts` (copy in station unit, manual replacement).

### REQ-UI-007

Retired ID; reserved for historical references.

### REQ-UI-008: Input Out of Range Warning

If QNH is outside 950–1100 hPa or temperature is outside −40–50 °C, then the system shall emit WARNING `WARN-UI-001` identifying the out-of-range input.

While an out-of-range QNH or temperature is entered in Weather, the system shall show `WARN-UI-001` at that Weather field.

**Status:** Implemented for Performance and Weather QNH (950–1100 hPa) and temperature (−40–50 °C). Tests: `frontend/src/modules/weather/WeatherPanel.spec.ts`, `frontend/src/modules/performance/views/PerformanceView.spec.ts`, `frontend/src/modules/performance/composables/performance-step.int.spec.ts`.

### REQ-UI-009: Category Change Recalculation

When the certification category changes, the system shall recalculate category-dependent limits.

**Status:** Implemented. Test: `frontend/tests/e2e/features/phase-a-fleet-management/certification-category-switch.feature`.

### REQ-UI-010: CG Migration Rendering

While an aircraft has a single fuel sequence, the system shall render a trend line connecting takeoff and landing CG.

**Status:** Implemented. Test: `frontend/src/modules/mass-balance/components/__tests__/CGEnvelopeChart.spec.ts` (migration path rendering).

### REQ-UI-011: Dark Mode Support

The system shall provide a toggleable "Dark Mode" (high contrast, black/red or black/green theme).

**Status:** Implemented. Tests: `frontend/src/shared/composables/__tests__/useTheme.spec.ts` (toggle, persistence), `frontend/src/assets/__tests__/theme-contrast.spec.ts` (contrast), `frontend/tests/offline-production/theme-persistence.spec.ts` (reopened online and offline), `frontend/tests/theme-audit/theme-screenshots.spec.ts` (dark and light screenshots and dark axe contrast on Performance, electric energy, training and annotation panels and on the CRITICAL/WARNING notifications, unverified-data dialog, info popover, undo toast and Briefing Pack No-Go status; dark CG chart marks incl. out-of-envelope point), run on desktop Chrome, iPhone 13 WebKit and Pixel 7 emulation in CI.

### REQ-UI-012: Contextual Tooltips

When the user activates the dedicated information icon adjacent to a complex data field or acronym, the system shall display a contextual explanation of that term in a pop-over element (Tooltip).

When Flight Preparation presents contextual explanations, the system shall provide English and German text for the supported terms.

**Status:** Implemented for Performance (aircraft profile select, lookup mass, supported table ranges, correction-source verdicts, POH wind, surface and slope correction inputs, ground and wind correction order), Weather (verify checkboxes) and the manual runway entry (METAR, TAF, QNH source and validity time, true or magnetic direction, model QNH estimate, TORA, TODA, LDA, surface condition, pressure altitude and density altitude of the calculation basis), the Performance base distances, the manual wind component inputs (runway heading and wind direction reference, magnetic variation and direction, gust speed) and gust results, the Flight Prep overall status, the instructor counter-sign panel (training role, name, instructor decision file, in-person key comparison), the instructor notes panel (result, author, note), Mass & Balance (aircraft and certification category select, result mass, arm and moment columns and result unit selects, loading stations, zero-fuel mass, CG, landing CG, loading envelope chart, burn-down region) and Fuel & Endurance (usable fuel, reserve, burn sequence, energy budget and results, trip time helper distance, ground speed and apply), the unit preferences fieldset, the Performance manual configuration select, the Briefing Pack dialog (print and PDF snapshot, [UNVERIFIED] marking and acknowledgement, unapproved handover copy, why the button is unavailable), the handover file exchange on Mass & Balance (save handover file, open handover file), the unverified-data dialog, the Fleet wizard model selector (manufacturer, model, ICAO type designator), the Fleet list (profile status, restore fleet backup, supply POH performance tables), and the Fleet editor (POH mass and arm units, reference datum, station arm and unit, passenger standard weight, operating cost per flight hour and fuel included, profile sign-off, basic empty mass, empty CG, envelope basis, MTOM, unusable fuel, usable energy, reserve floor, demonstrated versus limit wind, performance table phases, source and normalized points, source units and lookup-unavailable state). Tests: `frontend/src/shared/components/__tests__/InfoPopover.spec.ts` (activation and explanation), `frontend/src/modules/aircraft/components/__tests__/FleetHelp.spec.ts` (fleet fields, list status, restore, table import and wizard model selector, labels, EN/DE), `frontend/src/modules/performance/views/PerformanceHelp.spec.ts` (Performance, base distance, weather verification and correction-source verdict help, EN/DE), `frontend/src/modules/performance/components/PerformanceStepPanel.corrections-help.spec.ts` (POH correction and correction order help, labels, EN/DE), `frontend/src/modules/performance/components/ManualWindComponentPanel.spec.ts` (wind result help), `frontend/src/modules/training/TrainingHelp.spec.ts` and `frontend/src/modules/annotations/annotations.spec.ts` (counter-sign and instructor notes help, labels, EN/DE), `frontend/src/modules/mass-balance/components/__tests__/CGEnvelopeChart.spec.ts` (chart and burn-down help), `frontend/src/modules/mass-balance/components/__tests__/ResultSummaryHelp.spec.ts` (result columns and unit selects), `frontend/src/modules/weather/WeatherPanel.spec.ts` and `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (Weather help, EN/DE), `frontend/src/modules/fuel-endurance/components/TripTimeHelper.int.spec.ts` and `frontend/src/modules/performance/components/UnitPreferencesFieldset.help.spec.ts` (trip time helper, unit preferences and manual configuration help, EN/DE), `frontend/src/modules/export/BriefingPackHelp.spec.ts` (Briefing Pack help, EN/DE), `frontend/src/modules/export/HandoverExchange.spec.ts` (handover file exchange help, EN/DE), `frontend/tests/offline-production/contextual-help.spec.ts` and `frontend/tests/offline-production/handover-help.spec.ts` and `frontend/tests/offline-production/fleet-contextual-help.spec.ts` (keyboard, touch target, offline), `frontend/tests/offline-production/fleet-contextual-layout.spec.ts`, `frontend/tests/offline-production/mass-balance-result-help.spec.ts` and `frontend/tests/offline-production/flight-prep-json.spec.ts` and `frontend/tests/offline-production/poh-correction-help.spec.ts` (320 px offline).

### REQ-UI-013: SemVer and Date Display

The system shall display its current semantic version in the About view.

The system shall display the release date of the current version in the About view, or “unknown” when unavailable.

**Status:** Implemented. Test: `frontend/src/views/__tests__/AboutView.spec.ts`.

### REQ-UI-014: Unverified Data Toggle

The system shall provide a toggle control adjacent to each Unverified data field that transitions the status to Verified upon user activation.

**Status:** Partial. The saved manual runway declaration has a pilot verification against its entered source (`ManualRunwayPanel.vue`, REQ-UI-016) and individual persisted verification controls per saved field. Aircraft profiles are verified through the sign-off dialog (`frontend/src/modules/aircraft/components/VerifyProfileDialog.vue`), not an inline toggle per field. Copied Weather inputs have individual pilot verification controls, persisted with the source and value in the flight preparation draft; editing the copied value or its unit clears its verification; replacing the source clears all affected confirmations. Editing a gust preserves unchanged steady-wind confirmations. Automatic METAR fallbacks and manual entries remain unverified. Airport runway fields without a saved manual declaration do not have a per-field toggle (see REQ-UI-016).

### REQ-UI-015: Unverified Data Export Warning

When Save or Export is triggered with unverified calculation parameters, the system shall emit CRITICAL `CRIT-UI-001` identifying the presence of unverified data.

Until the pilot explicitly acknowledges `CRIT-UI-001`, the system shall block Briefing Pack printing, Save and Export.

**Status:** Implemented. Briefing Pack print and PDF, the JSON preparation export, the handover file save and the review submission save require acknowledgement for a non-fresh aircraft profile, unverified weather, energy entries, combustion fuel-plan entries (consumption, trip, reserve, direct trip fuel), loading imported from a handover file and not yet replaced, and pilot-typed corrections, pressure altitude, field elevation or obstacle values, and a typed wind-panel runway heading or applied magnetic variation. JSON and handover saves also gate unverified runway entries; the Briefing Pack gates its printed unverified runway. Loading typed by the pilot follows the profile status (`frontend/src/modules/export/export-gate.ts`, `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.handover.spec.ts`, `frontend/src/modules/export/mb-print.int.spec.ts`).

### REQ-UI-016: Mark All as Verified Option

While the [unverified-data confirmation dialog](#req-ui-015-unverified-data-export-warning) is displayed and the saved manual runway declaration is unverified, the system shall offer a "Mark all as Verified" action that stores the pilot's verification of that declaration against its entered source with a UTC time, bound to the saved record.

An edit to a runway field shall end that field’s verification. An edit to the runway identity or source details, or the declared inclusive expiry date, shall end verification of all fields. Aircraft profiles, weather, estimated results and imported airport source records stay unverified. The action is hidden when nothing can be marked (no saved declaration, no entered source, expired or already verified); on a persistence failure the state is unchanged and an error is shown. Marking invalidates the open preview and never acknowledges `CRIT-UI-001`.

**Status:** Implemented for the saved manual runway declaration (`frontend/src/core/logic/manual-runway.ts`, `frontend/src/modules/airport/stores/manual-runway.store.ts`, `frontend/src/modules/export/MbPrintPreview.vue`; tests in `manual-runway.spec.ts`, `manual-runway.int.spec.ts`, `mb-print.int.spec.ts` and the Briefing Pack scenario in `happy-path.feature`). Imported airport source records are re-assessed as unverified on every load and have no verification.

### REQ-UI-017: Low Safety Factor Export Warning

When Save or Export is triggered with a factor below the greater of the POH minimum and the baseline (takeoff 1.25, landing 1.43), the system shall emit CRITICAL `CRIT-UI-002` identifying the low factor.

**Status:** Implemented for Briefing Pack print and PDF export. The pilot can continue or return to revise; the warning identifies affected operations. Tests: `frontend/src/modules/export/mb-print.int.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/corrected-distances.feature`. Synthetic data only.

### REQ-UI-018: Severity-Based Notification Rendering

When an INFO notification is active, the system shall render it as a toast or banner.

**Status:** Implemented for dismissible session-restore, skipped-profile and update-available INFO banners. Tests: `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.spec.ts`, `frontend/src/modules/aircraft/views/__tests__/FleetManagementView.spec.ts`, `frontend/src/__tests__/App.session-storage-advisory.int.spec.ts`, `frontend/src/stores/__tests__/notices-shared.spec.ts`.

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

**Status:** Implemented. Test: `frontend/tests/e2e/features/phase-a-fleet-management/certification-category-switch.feature`.

### REQ-UI-026: Multi-sequence trend

While an aircraft has multiple fuel sequences, the system shall render the burn-down region as a shaded trend area.

**Status:** Implemented in `CGEnvelopeChart.vue` with hatch pattern, per-sequence labels and dash styles; also in print and PDF. Tests: `CGEnvelopeChart.spec.ts`.

### REQ-UI-027: Release date display

The system shall display its release date in the About view.

**Status:** Implemented. Test: `frontend/src/views/__tests__/AboutView.spec.ts`.

### REQ-UI-028: Unverified review action

While the unverified-data warning is displayed, the system shall offer a review action listing every unverified parameter.

**Status:** Implemented for the Briefing Pack confirmation: "Review unverified data" lists each unverified value in the pack with its unit and source, and never acknowledges (`frontend/src/modules/export/mb-print.ts`, `frontend/src/modules/export/mb-print.int.spec.ts`).

### REQ-UI-029: Low-factor confirmation

While the low-factor export warning is active, the system shall offer a confirmation action.

**Status:** Implemented for Briefing Pack print and PDF: the `CRIT-UI-002` dialog offers continue or return. Test: `frontend/src/modules/export/mb-print.int.spec.ts`.

### REQ-UI-030: Warning rendering

When a WARNING notification is active, the system shall render it as a dismissible alert or field indicator.

**Status:** Implemented for the Mass & Balance banner. Dismissal is not stored and hides only that banner; a changed, or resolved and recurring, WARNING shows again; calculation, export gate and decision view are unchanged. Fuel & Endurance `WARN-FE-001`, `WARN-FE-003` and `WARN-FE-004` render as labelled dismissible alerts with the same rules, each dismissed separately; a changed shortfall, reserve deficit or aircraft shows the alert again, and the Briefing Pack still lists a dismissed warning. Performance `WARN-UI-001` renders as a field alert. `WARN-PF-002` (beside each operation's safety factor) and wind-limit `WARN-WX-001` (per exceeded limit) render as labelled dismissible alerts with the same rules; another aircraft or a changed exceeding wind shows them again, and the export gate and Briefing Pack are unchanged. `WARN-AC-002`, `WARN-FE-002`, `WARN-MB-005` and `WARN-UQ-001` render in the Mass & Balance banner; `WARN-AC-001` and `WARN-AC-002` render in the Fleet page alert. Tests: `frontend/src/modules/performance/services/corrected-distances.spec.ts`; `frontend/src/modules/performance/components/ManualWindComponentPanel.spec.ts`; `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts`; `frontend/src/modules/fuel-endurance/components/ElectricEnergyCard.int.spec.ts`; `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.spec.ts`; `frontend/src/modules/performance/views/PerformanceView.spec.ts`; `frontend/tests/e2e/features/phase-b-flight-preparation/severity-rendering.feature`.

### REQ-UI-031: Critical rendering

When a CRITICAL notification is active, the system shall render it as a blocking modal or flashing alert.

**Status:** Implemented for the Mass & Balance banner, Performance and Flight Prep Performance `CRIT-PF-002` (notification and runway comparison) and CRITICAL wind notes as a flashing alert (1 flash per second) without dismiss control; with `prefers-reduced-motion` it is static, and a text label and thicker border carry the meaning. Export `CRIT-UI-001` and `CRIT-UI-002` render as blocking modal dialogs. Tests: as REQ-UI-030; `frontend/src/modules/export/mb-print.int.spec.ts`; `frontend/src/assets/__tests__/critical-alert.spec.ts`; `frontend/src/modules/performance/services/corrected-distances.spec.ts`; `frontend/src/modules/performance/components/ManualWindComponentPanel.spec.ts`; `frontend/tests/e2e/features/phase-b-flight-preparation/corrected-distances.feature`; `frontend/tests/e2e/features/phase-b-flight-preparation/manual-wind-components.feature`.

### REQ-UI-032: Flight-state points

The system shall overlay the ZFM CG point on the loading chart.

**Status:** Implemented. Test: `frontend/src/modules/mass-balance/components/__tests__/CGEnvelopeChart.spec.ts` (ZFM, TOM and TE markers).

### REQ-UI-033: Burn-region overlay

While an aircraft has multiple fuel sequences, the system shall overlay the burn-down polygon as a shaded area on the loading chart.

**Status:** Implemented together with REQ-UI-026; the convex region may cover positions no sequence reaches and is stated so in the chart's text alternative.

### REQ-UI-034: Catalogue powertrain hint

When a selected catalogue model declares an electric powertrain during profile creation, the system shall preselect `Electric`.

**Status:** Implemented. Test: `frontend/src/modules/aircraft/components/__tests__/IdentitySection.spec.ts` (catalogue hint).

### REQ-UI-035: Powertrain override

When creating an aircraft profile, the system shall allow the pilot to override the preselected powertrain.

**Status:** Implemented. Test: `frontend/src/modules/aircraft/components/__tests__/IdentitySection.spec.ts` (radio choice after a hint).

### REQ-UI-036: Electric battery section

While an aircraft is electric, the wizard and editor shall show the Battery Pack section.

**Status:** Implemented. Tests: `frontend/src/modules/aircraft/__tests__/AircraftProfileEditorView.spec.ts` (editor), `frontend/tests/e2e/features/phase-a-fleet-management/electric-aircraft-wizard.feature` (wizard).

### REQ-UI-037: Combustion battery section

While an aircraft is combustion-powered, the wizard and editor shall hide the Battery Pack section.

**Status:** Implemented. Tests: `frontend/src/modules/aircraft/__tests__/AircraftProfileEditorView.spec.ts` (editor), `frontend/tests/e2e/features/phase-a-fleet-management/electric-aircraft-wizard.feature` (wizard).

### REQ-UI-038: Editor powertrain controls

While editing a persisted aircraft profile, the system shall provide no input control that writes to powertrain.

**Status:** Implemented. Tests: `frontend/src/modules/aircraft/__tests__/AircraftProfileEditorView.spec.ts`, `frontend/src/modules/aircraft/components/__tests__/IdentitySection.spec.ts` (locked powertrain).

### REQ-UI-039: Editor catalogue mismatch

When a different-powertrain catalogue model is selected while editing a persisted profile, the system shall retain the stored powertrain value.

**Status:** Implemented. Test: `frontend/src/modules/aircraft/components/__tests__/IdentitySection.spec.ts` (hints ignored while locked).

### REQ-UI-040: Takeoff point overlay

The system shall overlay the takeoff CG point on the loading chart.

**Status:** Implemented. Test: `frontend/src/modules/mass-balance/components/__tests__/CGEnvelopeChart.spec.ts` (TOM marker).

### REQ-UI-041: Tanks-empty point overlay

The system shall overlay the tanks-empty CG point (TE, all usable fuel burned) on the loading chart.

**Status:** Implemented. Test: `frontend/src/modules/mass-balance/components/__tests__/CGEnvelopeChart.spec.ts` (TE marker).

## Design References

- **<a name="notificationScheme"></a>Notification Scheme:** [`docs/architecture/notification_schema.md`](../architecture/notification_schema.md)

### REQ-UI-042: Preparation order

When displaying Flight Preparation, the system shall place Fuel/Endurance before Performance in visual, DOM, keyboard and sticky navigation order.

**Status:** Implemented. Test: `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.units-order.spec.ts`; the homepage Flight Preparation order is also tested in `frontend/src/views/__tests__/HomeView.spec.ts`.

### REQ-UI-043: Inline units

When displaying QNH, pressure-altitude field elevation or manual runway quantities, the system shall place the accessibly named unit selector directly right of its numeric field without a separate visible unit heading.

**Status:** Implemented for manual runway quantities, tested in `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts`; QNH and pressure-altitude field elevation in `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.units-order.spec.ts` and `frontend/src/modules/performance/views/PerformanceView.spec.ts`.

### REQ-UI-044: Pressure-altitude method details

When displaying QNH-derived pressure-altitude inputs, the system shall initially collapse the expandable NOAA/NWS method explanation.

**Status:** Implemented. Test: `frontend/src/modules/performance/views/PerformanceView.spec.ts`.

### REQ-UI-046: Performance navigation

The system shall expose Performance through the homepage Flight Preparation section and its standalone route without a separate top-level navigation entry.

**Status:** Implemented. Test: `frontend/src/views/__tests__/HomeView.spec.ts`; the navigation list of `App.vue` has no Performance entry in the navigation list of `App.vue`.

### REQ-UI-047: Performance icon

When displaying the homepage Performance entry, the system shall show its icon with the same size, alignment and visual treatment as Mass & Balance.

**Status:** Implemented. Test: `frontend/src/views/__tests__/HomeView.spec.ts`.

### REQ-UI-048: Demo start

When the pilot starts a demo on a loaded Mass & Balance plan, the system shall edit an in-memory copy of the plan and show a persistent "DEMO" indicator with a discard control.

**Status:** Implemented. Test: `frontend/tests/e2e/features/phase-b-flight-preparation/demo-what-if.feature`.

### REQ-UI-049: Demo isolation

While a demo is active, the system shall not write the demo copy to local storage and shall not offer printing of the briefing pack.

**Status:** Implemented. Test: `frontend/tests/e2e/features/phase-b-flight-preparation/demo-what-if.feature` (no write to the saved plan, no Briefing Pack or export until discard), `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.spec.ts`.

### REQ-UI-050: Demo discard

When the pilot discards the demo, the system shall restore the saved plan and its results unchanged.

**Status:** Implemented. Test: `frontend/tests/e2e/features/phase-b-flight-preparation/demo-what-if.feature`.

### REQ-UI-051: Demo session inputs

When the pilot discards a demo, the system shall restore the fuel burn sequence, fuel planning inputs and Performance inputs to their values from before the demo started.

**Status:** Implemented. Test: `frontend/src/shared/composables/useDemoScratch.int.spec.ts`.

### REQ-UI-052: Demo unit preferences

While a demo is active, the system shall keep unit preference changes in memory and restore the previous preferences when the demo ends.

**Status:** Implemented. Tests: `frontend/src/shared/composables/useDemoScratch.int.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/demo-what-if.feature`.

### REQ-UI-053: Signed Performance inputs

When entering headwind or runway slope for takeoff or landing, the system shall allow negative values with the device keyboard.

**Status:** Implemented for Performance headwind and runway slope. Test: `frontend/src/modules/performance/views/PerformanceView.spec.ts`; `DecimalInput` offers a minus-capable keyboard (`frontend/src/shared/components/__tests__/DecimalInput.spec.ts`).

### REQ-UI-054: Instructor notes

When the user adds, edits or deletes an instructor note anchored to a Mass & Balance result, takeoff or landing distance, or displayed result warning, the system shall store it on the device with its self-declared author and show it beside the results.

**Status:** Implemented. Tests: `frontend/src/modules/annotations/annotations.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/instructor-notes.feature`.

### REQ-UI-055: Notes never mask warnings

The system shall display instructor notes separately from system notifications and shall not let a note clear, hide or alter any system notification.

**Status:** Implemented. Tests: `frontend/src/modules/annotations/annotations.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/instructor-notes.feature`.

### REQ-UI-056: Mobile Wind focus

When a Flight Prep wind input receives keyboard focus on a mobile viewport, the system shall keep it visible above the fixed navigation and Briefing Pack action.

**Status:** Implemented. Tests: `manual-wind-components.feature` (wind controls reachable), `mobile-input-visibility.feature` (390x844 and 375x667).

### REQ-UI-057: Mobile Flight Prep visibility

When a pilot scrolls or focuses Flight Prep fields and active obstacle warnings on a mobile viewport, the system shall allow them to appear fully clear of fixed navigation and actions.

**Status:** Implemented. Tests: `obstacle-constraint.feature` (obstacle fields and warning), `mobile-input-visibility.feature` (390x844 and 375x667: Mass & Balance loading, fuel, performance, runway, pressure altitude, wind and weather inputs).

### REQ-UI-058: Notifications in their sections

The Flight Preparation view shall display each current WARNING and CRITICAL notification in the section of the module that raised it.

**Status:** Implemented. Tests: `frontend/tests/offline-production/live-warning-pack.spec.ts`, `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.spec.ts`.

### REQ-UI-060: Decision view is no approval

The Flight Preparation view shall present the decision view as paired values and not as a flight approval, verdict or pilot-limit check.

**Status:** Implemented. Tests: `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.spec.ts`, `frontend/src/core/logic/decision-view.spec.ts`.

### REQ-UI-061: Unsaved aircraft edits

If the pilot leaves the aircraft editor with unsaved changes, then the system shall ask in an in-app dialog, focused on keeping the edits, before discarding them.

**Status:** Implemented. Tests: `frontend/src/modules/aircraft/__tests__/AircraftProfileEditorView.spec.ts`, `frontend/tests/e2e/features/phase-a-fleet-management/editor-unsaved-changes.feature`.

### REQ-UI-062: No overall status

The Flight Preparation view shall not show an overall flight status.

**Status:** Implemented. CRITICAL notifications remain in their sections. Tests: `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.spec.ts`, `frontend/tests/offline-production/live-warning-pack.spec.ts`.

### REQ-UI-065: Unassessed wind limits

While the selected aircraft has stored wind limits and the wind components or an entered gust cannot be computed, the Flight Preparation view shall list "Wind limits" as an unavailable assessment in the Performance section.

**Status:** Implemented. Test: `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.spec.ts`.

### REQ-UI-066: Used temperature and wind in Performance

The Flight Preparation view shall show the temperature and wind used in Performance read-only with their source and a link to the matching Weather entry.

**Status:** Implemented. Tests: `frontend/src/modules/performance/components/FlightPrepWeatherOnce.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/weather-first-inputs.feature`.

### REQ-UI-067: Performance weather overrides

While a temperature, headwind component or wind override is entered in Flight Preparation Performance, including one restored from a saved draft, the system shall keep its override section open and marked active.

The Weather wind shall not be applied to takeoff or landing distances as a headwind component without a pilot entry.

**Status:** Implemented. Tests: `frontend/src/modules/performance/components/FlightPrepWeatherOnce.spec.ts`, `frontend/src/shared/composables/__tests__/useFlightPrepDraft.spec.ts`, `frontend/tests/offline-production/flight-prep-draft.spec.ts`.

### REQ-UI-068: Start a new preparation

When the pilot confirms "New preparation" for the loaded aircraft, the system shall clear that aircraft's payload to the Reset Payload values, fuel or energy entries, weather entries and retrieved reports, Performance and wind entries, acknowledgements and stored preparation draft.

**Status:** Implemented. Tests: `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.new-preparation.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/new-preparation.feature`, `frontend/tests/offline-production/flight-prep-draft.spec.ts`.

### REQ-UI-069: New preparation keeps standing data

When a new preparation is started, the system shall keep the fleet, the saved runway declaration and the unit preferences.

**Status:** Implemented. Test: `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.new-preparation.spec.ts`.

### REQ-UI-070: Undo a new preparation

While the undo offer for a new preparation is displayed, when the pilot selects "Undo", the system shall restore the cleared payload, fuel or energy, weather, Performance and wind entries.

**Status:** Implemented. Test: `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.new-preparation.spec.ts`.

### REQ-UI-071: New preparation invalidates the Briefing Pack

When a new preparation is started, the system shall invalidate any open Briefing Pack.

**Status:** Implemented. Test: `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.new-preparation.spec.ts`.

### REQ-UI-072: No new preparation in a demo

While a demo is active, the system shall not offer "New preparation".

**Status:** Implemented. Test: `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.new-preparation.spec.ts`.

### REQ-UI-073: User guide access from Home

The system shall offer access to the English and German user guide from the Home help area.

**Status:** Implemented. Tests: `frontend/src/views/__tests__/HomeView.spec.ts`, `frontend/tests/offline-production/help.spec.ts`.

### REQ-UI-074: User guide access from About

The system shall offer access to the English and German user guide from the About view.

**Status:** Implemented. Tests: `frontend/src/views/__tests__/AboutView.spec.ts`, `frontend/tests/offline-production/help.spec.ts`.

### REQ-UI-075: Flight section

The system shall place a Flight section first in Flight Prep with the planned departure time, a departure aerodrome with runway, a destination aerodrome with runway, an optional alternate and a local-flight toggle that sets the destination to the departure.

The system shall offer the saved manual runways as the only aerodrome library and shall show each selected runway's declared elevation, bearing, distances and surface.

When a new preparation starts, the system shall switch local flight off.

While local flight is off and no destination is chosen, the system shall name the destination as missing for landing.

The system shall keep the saved local-flight choice of a stored preparation.

Where a device holds a saved runway but no saved local-flight choice at app start, the system shall treat that preparation as local and keep the runway as its departure.

**Status:** Implemented. Tests: `frontend/src/modules/flight-plan/stores/flight-plan.store.spec.ts`, `frontend/src/modules/flight-plan/services/aerodrome-summary.spec.ts`, `frontend/tests/offline-production/flight-section.spec.ts`. Landing at the destination is REQ-PF-102, at the alternate REQ-PF-110.

### REQ-UI-076: Aerodrome named on results

The system shall name the aerodrome and runway in the title of each takeoff and landing result, on screen and in the Briefing Pack, while the flight has a destination other than the departure.

**Status:** Implemented. Tests: `frontend/src/modules/performance/composables/performance-step.destination.spec.ts`, `frontend/tests/offline-production/destination-landing.spec.ts`.

### REQ-UI-077: Decision view position

The Flight Preparation view shall show the decision view with Load, Fuel and Runways blocks above More tools.

**Status:** Implemented. Tests: `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/decision-view.feature`.

### REQ-UI-078: Load answers

The decision view shall pair TOM with MTOM, the trip-arrival mass with MLM (MTOM when the profile states no MLM) and the CG at takeoff and at trip arrival with the forward and aft envelope limit at that mass.

**Status:** Implemented. Tests: `frontend/src/core/logic/decision-view.spec.ts`, `frontend/src/modules/mass-balance/services/decision-view-input.spec.ts`.

### REQ-UI-079: Burn path statement

The decision view shall state whether the burn path to empty tanks stays inside the envelope.

**Status:** Implemented for combustion aircraft whose takeoff CG lies inside the envelope. Tests: `frontend/src/modules/mass-balance/services/decision-view-input.spec.ts`.

### REQ-UI-080: Fuel answer

The decision view shall pair the usable fuel on board with trip, alternate, reserve and extra fuel, name each entered part, any entered minutes and the surplus or shortfall in the unit the pilot entered.

**Status:** Implemented for combustion aircraft; electric aircraft keep the energy plan in its section. Tests: `frontend/src/modules/mass-balance/services/decision-view-format.spec.ts`.

### REQ-UI-081: Runway answers

The decision view shall pair, for the saved runway, TOR with TORA, TOD with TODA (TORA without TODA), LD with LDA and LR with LDA, and name the runway, masses, temperature, wind component, surface and safety factor, and for a local flight the pressure altitude.

**Status:** Implemented. Rows read missing until corrected distances exist for the aircraft. Tests: `frontend/src/modules/mass-balance/services/decision-view-input.spec.ts`.

### REQ-UI-082: Failing value

If a decision-view value lies beyond its limit, then the decision view shall mark the row by colour and by text stating the exceedance or shortfall.

**Status:** Implemented. Tests: `frontend/src/modules/mass-balance/services/decision-view-format.spec.ts`.

### REQ-UI-083: Missing value

If a decision-view row cannot be computed, then the decision view shall state "missing:" with the one input that supplies it and link to that input.

**Status:** Implemented. Tests: `frontend/src/modules/mass-balance/services/decision-view-input.spec.ts`.

### REQ-UI-084: Tanks-empty label

The system shall label the all-usable-fuel-burned point "tanks empty" and never "landing" or "LM".

**Status:** Implemented. Tests: `frontend/src/core/logic/mass-balance.logic.spec.ts`, `frontend/src/modules/mass-balance/components/__tests__/CGEnvelopeChart.spec.ts`.

### REQ-UI-085: Optional maximum landing mass

Where a certification category states a maximum landing mass, the system shall compare the trip-arrival mass with it, and shall never default one.

**Status:** Implemented. Tests: `frontend/src/core/adapters/aircraft.schema.spec.ts`, `frontend/src/core/logic/profile-migrations.spec.ts`, `frontend/src/modules/aircraft/components/__tests__/EnvelopeSection.spec.ts`.

### REQ-UI-086: More tools area

The Flight Preparation view shall hold the JSON preparation export, handover file export and import, instructor counter-sign, instructor notes, forecast retrieval, the QNH source and validity record and the per-flight manual correction source fields in one closed More tools area after the main sections.

**Status:** Implemented. The area opens itself while a tool holds an entry or a handover notice, so a value that feeds a result is never hidden. Tests: `frontend/tests/e2e/features/phase-b-flight-preparation/more-tools.feature`, `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.spec.ts`.

### REQ-UI-087: Pilot order of Flight Prep

The Flight Preparation view shall order its sections Flight, Aircraft, Load, Fuel, Conditions, Takeoff & landing, Summary, with a link to each, and shall show at most 25 inputs in the main flow of a cross-country flight with a saved aircraft and saved aerodromes while More tools is closed.

**Status:** Implemented. Tests: `frontend/tests/offline-production/flight-prep-order.spec.ts`, `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.units-order.spec.ts`.

### REQ-UI-088: Answer line at each step

The Flight Preparation view shall show the decision view's Load, Fuel and runway blocks, with the same values and wording, at the Load, Fuel and Takeoff & landing inputs that change them.

**Status:** Implemented. Tests: `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/step-answers.feature`.

### REQ-UI-089: Failing values of an over-limit loading

If a complete and valid loading exceeds MTOM or a CG limit, then the decision view and the Load answer line shall show the computed values instead of a missing input.

**Status:** Implemented. Tests: `frontend/src/modules/mass-balance/services/decision-view-input.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/step-answers.feature`.

### REQ-UI-090: Plan the return flight

When the pilot plans the return flight from a two-aerodrome preparation of a combustion aircraft with a fuel arrival estimate, the Flight Preparation view shall swap departure and destination, keep the alternate, the load and the fuel entries, and take the destination conditions as departure conditions.

**Status:** Implemented. Destination conditions, date and time, and the entries tied to the aerodrome left behind start empty. Tests: `frontend/tests/e2e/features/phase-b-flight-preparation/return-flight.feature`, `frontend/src/modules/flight-plan/stores/flight-plan.store.spec.ts`.

### REQ-UI-091: Estimated fuel load of a return flight

When a return flight is planned, the Flight Preparation view shall set each tank to its unusable fuel plus the usable fuel the arrival estimate leaves in it, in the tank's unit rounded down, and mark that load and the load and fuel answers as estimated until the pilot confirms or changes it.

**Status:** Implemented. Several tanks empty in the order of the chosen burn sequence. Tests: `frontend/src/modules/fuel-endurance/services/return-tank-loads.spec.ts`, `frontend/src/modules/mass-balance/stores/estimated-load.spec.ts`.

### REQ-UI-092: Keep the other flight direction

When a return flight is planned, the Flight Preparation view shall keep the outbound preparation on the device and let the pilot switch between the two directions, also after a reload.

**Status:** Implemented. Tests: `frontend/tests/e2e/features/phase-b-flight-preparation/return-flight.feature`, `frontend/src/modules/mass-balance/composables/use-return-flight.spec.ts`.

### REQ-UI-093: Confirm replacing a stored preparation

If planning a return flight would replace a stored preparation, then the Flight Preparation view shall ask the pilot to confirm before it changes either preparation.

**Status:** Implemented. Tests: `frontend/tests/e2e/features/phase-b-flight-preparation/return-flight.feature`, `frontend/src/modules/mass-balance/composables/use-return-flight.spec.ts`.

### REQ-UI-094: Dates and times in the chosen language

The system shall display dates and times in Flight Preparation and the Briefing Pack in the format of the chosen language and name the time zone of each time it knows.

**Status:** Implemented. Tests: `frontend/src/shared/i18n/date-text.spec.ts`, `frontend/tests/offline-production/german-wording.spec.ts`.

### REQ-UI-095: Landing pair per runway direction

While no runway in use is named for the destination or the alternate, the decision view and Briefing Pack shall answer landing distance and landing roll for each saved runway direction of that aerodrome, each with that direction's wind component.

Where the destination or the alternate has more than one saved runway direction, the Flight section shall let the pilot name one of them as the runway in use, and shall offer all directions by default.

If a landing correction is withheld for a runway direction, then the decision view shall show a distance of that direction only where it already exceeds LDA, and shall otherwise name the missing correction.

**Status:** Implemented. Tests: `frontend/tests/e2e/features/phase-b-flight-preparation/landing-directions.feature`, `frontend/src/modules/mass-balance/services/decision-view-input.spec.ts`, `frontend/src/modules/flight-plan/stores/flight-plan.store.spec.ts`.

### REQ-UI-099: Other takeoff directions

While the departure has more than one saved runway direction, the decision view and the Takeoff & landing answer shall list each direction that is not planned below the planned direction's pairs, as a closed entry that states its tightest takeoff pair, marks a failing one and opens to all takeoff rows.

When the pilot selects "Plan with this runway" for a direction, the Flight Preparation view shall make it the departure runway without any entry, keep the former one in the list and clear the typed headwind component, slope and runway heading of the former one.

While a typed entry changes the planned direction's takeoff, the list shall state that the other directions are calculated without it.

A missing input of another direction shall not keep the Flight Preparation view from opening on its answers.

**Status:** Implemented. Briefing Pack page one and local-flight landing pairs per direction are planned work. Tests: `frontend/tests/e2e/features/phase-b-flight-preparation/departure-directions.feature`, `frontend/src/modules/mass-balance/services/decision-view-input.spec.ts`.

### REQ-UI-096: German surplus wording

Where the chosen language is German, the system shall name a surplus of mass, fuel or distance differently from the fuel reserve.

**Status:** Implemented. Tests: `frontend/tests/offline-production/german-wording.spec.ts`.

### REQ-UI-097: Takeoff & landing keeps overrides closed

The Takeoff & landing section shall keep override and unit inputs in collapsed sections that open only while an override is typed, shall state the runway answer only through the answer line (REQ-UI-088), and shall show the derivation (table values, corrections, density altitude, method text) only in the Briefing Pack appendix.

**Status:** Implemented. Tests: `frontend/tests/e2e/features/phase-b-flight-preparation/takeoff-landing-pairs.feature`, `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.spec.ts`.

### REQ-UI-098: Cross-country answers on the first screen

The decision view, the step answers and Briefing Pack page one shall state for each leg of a flight with a destination one condition note naming aerodrome and runway (or following the title that names them), wind component, temperature and surface.

The Briefing Pack appendix shall be the only place that states how a destination or alternate pressure altitude was derived, and shall state it for each aerodrome.

If the only missing answers are landing pairs that need a correction the aircraft profile lacks, then the Flight Preparation view shall open a restored flight on its answers.

If a restored flight fails a load row and no runway or weather entry is open, then the Flight Preparation view shall open it on its answers.

If a station is loaded beyond its limit or the zero fuel mass exceeds its maximum, then the decision view shall name the value and the limit in a failing load row.

While a completely entered loading exceeds a limit, the decision view shall name each answer withheld for that reason as missing a loading within limits and link it to the load entries.

While a completely entered loading exceeds a limit, the decision view shall name a mass or distance as missing its entry only while that entry is empty.

If the only missing takeoff answers need a correction the aircraft profile lacks, then the Flight Preparation view shall open a restored flight on its answers.

Where a destination or alternate runway block holds a failing pair, the decision view shall list it before the runway blocks without one.

While the viewport is 390 px wide, the decision view shall keep each condition note on one line.

**Status:** Implemented. Tests: `frontend/tests/e2e/features/phase-b-flight-preparation/opening-view.feature`.
