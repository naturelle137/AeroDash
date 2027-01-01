# AeroDash Software Requirements - General & System Requirements (SYS)

Local persistence security tradeoffs and residual-risk ownership: [ADR-015](../architecture/adr/015-local-at-rest-risk.md).

## Requirements

### REQ-SYS-001: Offline Functionality

While no internet connection is available, the system shall support calculations using locally available aircraft and planning data.

**Status:** Implemented. Tests: `frontend/tests/offline-production/offline.spec.ts` (cached preparation offline), `frontend/tests/offline-production/offline-computation-cycle.spec.ts` (aircraft selection, Mass & Balance results and Performance base distances offline; desktop Chromium 390/1440, Pixel 7 Chromium and, with `OFFLINE_WEBKIT=1` (set in CI), iPhone 13 WebKit emulation, not physical devices; CI installs WebKit and publishes screenshots in the `offline-workflow-evidence` artifact).

### REQ-SYS-002: Portable Storage Format

The system shall provide aircraft profiles in a portable structured format.

**Status:** Implemented. Test: `frontend/src/modules/aircraft/__tests__/profile.import.spec.ts` (export, filename and round trip).

### REQ-SYS-003: SI Unit Normalization

When equivalent physical inputs are expressed in different supported units, the system shall return physically equivalent calculation results.

**Status:** Implemented. End-to-end Performance equivalence (table mass kg/lb, distance m/ft, pressure altitude ft/m and temperature °C/°F; runway TORA/LDA and field elevation m/ft; QNH hPa/inHg; OAT °C/°F) for takeoff and landing, including corrected distances, safety factor and runway margins: `frontend/src/modules/performance/composables/performance-unit-equivalence.spec.ts`. Equivalence of kg/lb, m/in/ft, L/gal, wind speed units hPa/inHg/mmHg QNH, °C/°F temperature and direct pressure altitude ft/m (`frontend/src/modules/performance/composables/performance-step.int.spec.ts`) is tested in `frontend/src/core/logic/unit-equivalence.spec.ts`, `frontend/src/core/logic/unit-normalization.spec.ts` and `frontend/src/core/logic/temperature.spec.ts`. Trip distance km/mi/nm with ground speed kt/km/h/mph/m/s is also covered in `frontend/src/core/logic/unit-equivalence.spec.ts`. Weighing report moment inputs are converted to the profile arm unit and tested for equivalence across kg·m, in-lb and ft-lb in `frontend/src/modules/aircraft/components/__tests__/WeighingMoment.spec.ts`.

### REQ-SYS-004: Supported Units

The system shall accept input in these units: volume L/US gal; mass kg/lb; speed km/h, mph, kt, m/s; arm m/in/ft; moment kg·m/in-lb/ft-lb; temperature °C/°F (Weather and Performance pilot entries); altitude ft/m; distance km/mi/nm; pressure hPa/inHg/mmHg.

**Status:** Implemented. Arm m/in/ft is declared as POH Arm Unit beside POH Mass Unit in the aircraft editor and wizard and stored as the combined profile source unit (e.g. `kg-m`, `lb-in`, `lb-ft`), which arm values and arm-lookup and envelope moments follow (`frontend/src/modules/aircraft/__tests__/poh-units.spec.ts`, `frontend/tests/e2e/features/phase-a-fleet-management/poh-units.feature`). Other kinds: volume L/US gal (fuel station unit, `frontend/src/modules/aircraft/components/__tests__/LoadPointsSection.spec.ts`; fuel planning entries, `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts`), mass kg/lb (same station unit test), speed km/h, mph, kt, m/s (wind including Weather forecast entries, with the saved preference setting the unit of an empty entry, `frontend/src/modules/weather/components/ForecastSelection.spec.ts`; aircraft wind limits, `frontend/src/core/logic/unit-equivalence.spec.ts`), moment kg·m/in-lb/ft-lb (weighing report empty moment, stored as the derived empty CG, `frontend/src/modules/aircraft/components/__tests__/WeighingMoment.spec.ts`), temperature °C/°F (Weather and Performance, `frontend/src/core/logic/temperature.spec.ts`), altitude ft/m (runway and field elevation, direct pressure altitude, `frontend/src/modules/performance/composables/performance-step.int.spec.ts`), distance km/mi/nm (trip time helper with the four ground speed units, `frontend/src/core/logic/trip-time.spec.ts`, `frontend/src/modules/fuel-endurance/components/TripTimeHelper.int.spec.ts`) and pressure hPa/inHg/mmHg (QNH including Weather forecast entries). Unit symbols are pinned in `frontend/src/core/domain/units.spec.ts`.

### REQ-SYS-005: Update Available Notification

When a new software version is detected during an active session, the system shall display an INFO notification (`INFO-SYS-001`) offering a reload action.

**Status:** Implemented. Test: `frontend/src/__tests__/App.session-storage-advisory.int.spec.ts` (banner and reload action) and `frontend/src/stores/__tests__/pwa-update.store.spec.ts`.

### REQ-SYS-006: Safe Version Verification

When the application initializes online, the system shall compare the local version with the remote minimum safe version.

**Status:** Implemented. Tests: `frontend/src/stores/__tests__/app-version.store.spec.ts`, `frontend/src/stores/__tests__/app-version.remote.spec.ts`.

### REQ-SYS-007: Centralized Notification Service

When a functional module emits a notification, the system shall make it available through the application’s shared notification interface.

**Status:** Implemented. M&B, fuel/electric planning, Performance and wind limit notes, fleet notices (WARN-AC-001, WARN-AC-002, INFO-AC-001, shown on the Fleet page only), the session-restore notice and the update-available notice (both INFO `INFO-SYS-001`, kept out of the warning summary, export gate and print) share the `Notification` schema (`frontend/src/core/domain/notification.schema.ts`) and publish through `useNotificationsStore`. Tests: `frontend/src/stores/__tests__/notifications.store.spec.ts`, `frontend/src/modules/aircraft/__tests__/fleet.store.spec.ts`, `frontend/src/stores/__tests__/notices-shared.spec.ts`, `frontend/src/core/domain/notification.schema.spec.ts`.

### REQ-SYS-008: Uniform Notification Model

The system shall expose each notification with a unique ID, severity, message and persistence flag.

**Status:** Implemented. Test: `frontend/src/core/domain/notification.schema.spec.ts`.

### REQ-SYS-009: Connectivity State Detection

When the browser reports a connectivity change, the system shall update the visible browser online/offline status.

**Status:** Implemented. Test: `frontend/src/modules/connectivity/connectivity.store.spec.ts` (initial state, events and restored pages).

### REQ-SYS-010: Online Feature Availability

While connectivity is Offline, the system shall disable cloud sync, share-code generation/retrieval and weather/airport API queries.

**Status:** Partial. Implemented for weather queries; cloud sync, share codes and airport APIs do not exist yet. Test: `frontend/tests/offline-production/connectivity.spec.ts`.

### REQ-SYS-011: Input Validation Before Core Logic

When a core calculation is requested, the system shall validate all module inputs against their input schema before calculation.

**Status:** Implemented for M&B and for fuel endurance, electric energy, trip arrival and envelope, wind components, pressure altitude, obstacle gradient and POH distance, interpolation and corrections; low-level interpolation and S9 correction helpers throw a typed error instead of returning a result. Tests: `frontend/src/core/logic/invalid-input-rejection.spec.ts` (missing, wrong-type, non-finite and out-of-range input per entry point), `frontend/src/core/adapters/performance.safety-factor.adapter.spec.ts`, `frontend/src/modules/mass-balance/stores/__tests__/fuel-plausibility.int.spec.ts`.

### REQ-SYS-012: Validation Failure Error Notification

If input validation fails, then the system shall emit an ERROR notification (`ERR-SYS-001`) containing the invalid field path or tank name and either a plain-language reason or, where no reason exists, the validation failure code.

**Status:** Implemented for Mass & Balance, fuel and electric planning (published to the shared notifications), the Performance adapter, the Performance screens (lookup mass, temperature, pressure altitude, QNH, field elevation, corrections, custom safety factor and obstacle entries; displayed on the Performance screen), and the wind components and manual runway inputs (published to shared notifications; one notification per module naming each field and code once, no entered value). Test: `frontend/src/modules/fuel-endurance/services/planning-validation.int.spec.ts`, `frontend/src/modules/performance/components/ManualWindComponentPanel.validation.spec.ts`, `frontend/src/modules/performance/components/PerformanceStepPanel.validation.spec.ts`, `frontend/src/modules/performance/views/PerformanceView.validation.spec.ts`, `frontend/src/modules/airport/stores/manual-runway.validation.spec.ts`, `frontend/src/modules/mass-balance/stores/__tests__/fuel-plausibility.int.spec.ts`, `frontend/src/core/adapters/performance.safety-factor.adapter.spec.ts`, `frontend/src/modules/mass-balance/stores/__tests__/mass-balance.store.spec.ts`.

### REQ-SYS-013: Session Payload Persistence

When preflight values change, the system shall save the active session locally after the configured debounce interval.

When an electric aircraft’s planning entries change, the system shall save the typed energy, power, trip and reserve entries in its local draft.

If the page is left while a local save is pending, then the system shall write that save immediately.

**Status:** Implemented. Tests: `frontend/src/stores/__tests__/session-persistence.store.spec.ts` (debounced save, page leave), `frontend/src/modules/airport/components/ManualRunwayPanel.spec.ts` (typed runway, page leave), `frontend/src/shared/composables/__tests__/useFlightPrepDraft.spec.ts` (electric entries, page leave), `frontend/tests/e2e/features/phase-b-flight-preparation/stress-invalidation.feature` UJ-STRESS-003.

### REQ-SYS-014: Erasure of All Personal Data

When the user confirms erasure, the system shall permanently delete all personal data under its control across all storage locations in one user action.

**Status:** Implemented. Tests: `frontend/src/modules/aircraft/__tests__/data-rights.service.int.spec.ts`, `frontend/src/views/__tests__/PrivacyView.spec.ts`.

### REQ-SYS-015: Export of All Personal Data

When the user requests a copy of their data, the system shall produce an export of all personal data under its control in a structured, commonly used machine-readable format.

**Status:** Implemented. Tests: `frontend/src/modules/aircraft/__tests__/data-rights.service.int.spec.ts`, `frontend/src/stores/personal-data-export.spec.ts`.

### REQ-SYS-016: Disclaimer Acknowledgement

If the user has not acknowledged the disclaimer, then the system shall prevent use of the safety-critical functions.

**Status:** Implemented. Test: `frontend/src/__tests__/App.disclaimer-gate.int.spec.ts` (blocked shell and restored route). See [Disclaimer Acknowledgement](../architecture/disclaimer-acknowledgement.md).

### REQ-SYS-017: In-App Contribution Intake — Three-Channel Entry

The system shall offer exactly three in-app contribution channels: defect report, feature request and security vulnerability report.

**Status:** Implemented. Test: `frontend/src/shared/components/__tests__/ContributeCategoryGrid.spec.ts`.

### REQ-SYS-018: Prefilled GitHub Issue Handoff for Defects and Feature Requests

When the user submits a defect or feature form, the system shall open a new GitHub issue tab with the matching template and all entered fields prefilled in the title/body.

**Status:** Implemented. Test: `frontend/src/views/__tests__/ContributeView.int.spec.ts`.

### REQ-SYS-019: Security Advisory Link-Only Handoff

When the security channel is selected, the system shall explain that vulnerability reports are handled privately on GitHub.

**Status:** Implemented. Test: `frontend/src/shared/components/__tests__/ContributeSecurityCard.spec.ts`.

### REQ-SYS-020: Local aircraft storage

The system shall retain aircraft profiles locally for offline use.

**Status:** Implemented. Test: `frontend/src/modules/aircraft/__tests__/fleet.repository.int.spec.ts`.

### REQ-SYS-021: Local calculation availability

While the application is cached for offline use, the system shall make its calculation logic available without a network connection.

**Status:** Implemented. Test: `frontend/tests/offline-production/offline.spec.ts`.

### REQ-SYS-022: Portable flight plans

The system shall provide flight plans in a portable structured format.

**Status:** Implemented. Tests: `frontend/src/modules/export/flight-prep-json.spec.ts`, `frontend/tests/offline-production/flight-prep-json.spec.ts`.

### REQ-SYS-023: No silent activation

While an active-session update is waiting, the system shall prevent silent replacement of the running application.

**Status:** Implemented. Test: `frontend/src/stores/__tests__/pwa-update.store.spec.ts` (no silent update in session).

### REQ-SYS-024: Unsafe version block

If the local version is below the minimum safe version, then the system shall block execution.

**Status:** Implemented. Tests: `frontend/src/stores/__tests__/app-version-blocked.spec.ts`, `frontend/src/stores/__tests__/app-version.offline.int.spec.ts`.

### REQ-SYS-025: Enable online features

When connectivity returns to Online, the system shall re-enable network-dependent features.

**Status:** Implemented for browser-connectivity gating of weather retrieval. Cloud sync, share codes and airport APIs do not exist yet. Test: `frontend/tests/offline-production/connectivity.spec.ts`.

### REQ-SYS-026: Reject invalid calculation inputs

If input validation fails, then the system shall prevent the core calculation from executing.

**Status:** Implemented for M&B and for fuel endurance, electric energy, trip arrival and envelope, wind components, pressure altitude, obstacle gradient and POH distance, interpolation and corrections; low-level interpolation and S9 correction helpers throw a typed error instead of returning a result. Tests: `frontend/src/core/logic/invalid-input-rejection.spec.ts` (missing, wrong-type, non-finite and out-of-range input per entry point), `frontend/src/core/adapters/performance.safety-factor.adapter.spec.ts`.

### REQ-SYS-027: Validation context

When an input-validation error is reported, the system shall identify its originating module in the notification context.

**Status:** Implemented (`MassBalance.Validation`, `Performance.Validation`, `FuelEndurance.Validation`, `Wind.Validation`, `Runway.Validation`). Test: `frontend/src/modules/fuel-endurance/services/planning-validation.spec.ts`, `frontend/src/modules/performance/components/ManualWindComponentPanel.validation.spec.ts`, `frontend/src/modules/airport/stores/manual-runway.validation.spec.ts`, `frontend/src/modules/mass-balance/stores/__tests__/mass-balance.store.spec.ts`, `frontend/src/core/adapters/performance.safety-factor.adapter.spec.ts`.

### REQ-SYS-028: Session restoration

When the page reloads with a valid saved session, the system shall restore its preflight values.

**Status:** Implemented. Test: `frontend/src/stores/__tests__/session-persistence.store.spec.ts`.

### REQ-SYS-029: Invalid saved session

If the saved session is absent or fails schema validation, then the system shall start a clean session.

**Status:** Implemented. Test: `frontend/src/stores/__tests__/session-persistence.store.spec.ts`.

### REQ-SYS-070: Incomplete station entry

If a saved session holds an empty or rejected station entry, then the system shall restore the other entries and leave that station empty.

**Status:** Implemented; the entry is stored as `null` in the active session, the per-aircraft stash, the return-flight slot and the data file. Tests: `frontend/src/stores/__tests__/session-persistence.store.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/incomplete-loading-reload.feature`.

### REQ-SYS-030: Aircraft switch

When a different aircraft profile is selected, the system shall clear the previous session payload.

**Status:** Implemented. Test: `frontend/src/stores/__tests__/session-persistence.store.spec.ts` (aircraft switch). The switched-away entries are kept in a per-aircraft stash and restored when that aircraft is selected again.

### REQ-SYS-031: Erasure failure reporting

If any personal data cannot be deleted, then the system shall report the erasure failure.

**Status:** Implemented. Tests: `frontend/src/modules/aircraft/__tests__/data-rights.service.int.spec.ts`, `frontend/src/views/__tests__/PrivacyView.spec.ts`.

### REQ-SYS-032: Incomplete erasure status

While any requested personal-data deletion has failed, the system shall not report erasure as complete.

**Status:** Implemented. Tests: `frontend/src/views/__tests__/PrivacyView.spec.ts`, `frontend/src/__tests__/App.lock-erase-retry.int.spec.ts`.

### REQ-SYS-033: Data copy delivery

When a personal-data export is produced, the system shall make it available for the user to retain.

**Status:** Implemented. Tests: `frontend/src/views/__tests__/PrivacyView.spec.ts`, `frontend/tests/offline-production/personal-data.spec.ts`.

### REQ-SYS-034: Channel descriptions

The system shall display a one-sentence plain-language description for each contribution channel.

**Status:** Implemented. Test: `frontend/src/shared/components/__tests__/ContributeCategoryGrid.spec.ts`.

### REQ-SYS-035: Channel help

When the user activates a contribution channel’s info tooltip, the system shall explain when to use that channel.

**Status:** Implemented. Test: `frontend/src/shared/components/__tests__/ContributeCategoryGrid.spec.ts`, `frontend/tests/e2e/features/phase-sys-pwa/contribute.feature`.

### REQ-SYS-036: Issue data retention

When the GitHub issue tab opens, the system shall discard the in-app report values.

**Status:** Implemented. Test: `frontend/src/views/__tests__/ContributeView.int.spec.ts`, `frontend/tests/e2e/features/phase-sys-pwa/contribute.feature`.

### REQ-SYS-037: Issue transmission boundary

The system shall transmit in-app issue values only through the GitHub URL the user explicitly chooses to open.

**Status:** Implemented. Test: `frontend/src/views/__tests__/ContributeView.int.spec.ts` (values only in the opened GitHub URL).

### REQ-SYS-038: Private advisory handoff

When the user activates the security-report button, the system shall open the repository’s private advisory creation form in a new tab.

**Status:** Implemented. Test: `frontend/src/shared/components/__tests__/ContributeSecurityCard.spec.ts` (link, new tab).

### REQ-SYS-039: No security detail collection

The system shall provide no in-app field for collecting security-report content.

**Status:** Implemented. Test: `frontend/src/shared/components/__tests__/ContributeSecurityCard.spec.ts` (card has no input fields).

### REQ-SYS-050: Unit storage

The system shall preserve aircraft values expressed in these supported units: volume L/US gal; mass kg/lb; speed km/h, mph, kt, m/s; arm m/in/ft; moment kg·m/in-lb/ft-lb; temperature °C/°F; altitude ft/m; distance km/mi/nm; pressure hPa/inHg/mmHg.

**Status:** Partial. Aircraft profile fields (`frontend/src/core/adapters/aircraft.schema.ts`) store: volume L/US gal as the fuel station unit `L`/`USG` (`frontend/src/core/adapters/aircraft.schema.spec.ts`); mass kg/lb in the profile source unit, station unit and passenger standard weight (`frontend/src/core/adapters/aircraft.schema.spec.ts`, `frontend/src/modules/aircraft/components/__tests__/PassengerProfilesSection.units.spec.ts`) and in performance tables (`frontend/src/core/adapters/performance-source-units.spec.ts`); speed km/h, mph, kt, m/s as the wind limit unit, limits without one loading as kt (`frontend/src/core/adapters/aircraft.schema.spec.ts`, `frontend/src/core/logic/wind-limits.spec.ts`); arm m/in/ft through the profile source unit, which weighing report empty CG and station arms follow, declared in the editor and wizard or imported, entered numbers staying unconverted (`frontend/src/modules/aircraft/__tests__/poh-units.spec.ts`, `frontend/src/core/adapters/aircraft.schema.spec.ts`, `frontend/src/core/logic/unit-normalization.spec.ts`); moment kg·m/in-lb/ft-lb in arm-lookup and envelope values as the product of the source mass and arm units (`frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.chart-units.spec.ts`, `frontend/src/core/logic/unit-normalization.spec.ts`), while a weighing report moment entry is stored only as empty CG; temperature °C/°F and altitude ft/m (pressure altitude) in performance table source units (`frontend/src/core/adapters/performance-source-units.spec.ts`). A profile `sourceUnit` outside `kg|lb` with optional `-m|-in|-ft` is rejected on import and by every new write (`UNSUPPORTED_SOURCE_UNIT`); a stored or backed-up profile with one still loads, is flagged unusable for M&B and Performance with a Fleet-editor reason, and is never read as kg/m (`frontend/src/core/logic/profile-migrations.spec.ts`, `frontend/src/modules/aircraft/__tests__/fleet.repository.migration.int.spec.ts`, `frontend/src/modules/aircraft/__tests__/fleet.import.spec.ts`). No profile field stores distance km/mi/nm (performance table distances are m/ft) or pressure hPa/inHg/mmHg.

### REQ-SYS-051: Unit display

The system shall display physical values in the user’s selected supported unit.

**Status:** Partial. The user selects QNH (hPa/inHg/mmHg), field elevation, declared runway distance and pressure altitude (m/ft), and Performance temperature (°C/°F), in `frontend/src/modules/performance/components/UnitPreferencesFieldset.vue`, temperature also at the Weather and Performance entries, and the mass (kg/lb) and arm (m/in/ft) display unit, with the derived moment unit, for M&B results, the load-station table and the CG envelope chart labels (axes, ticks, accessible name; geometry unchanged), and the fuel card's estimated arrival CG; the Briefing Pack preview, print and PDF show a differing selection in brackets next to the kg and m value, also for the fuel section's arrival CG (masses rounded up and limits down separately in each unit from the unrounded value; verdict, chart geometry and gate unchanged), the Performance and Briefing Pack calculation basis shows temperature in the selected temperature unit and density altitude (approximation, rounded up from the unrounded value) with its advisory text in the pressure-altitude unit, and the per-phase performance mass adds a selected lb value in brackets, rounded up (lookup, 5000 ft advisory threshold and results unchanged; a unit change invalidates an open preview); the fuel card trip-arrival masses (takeoff, trip fuel, arrival, remaining fuel) show the selected mass unit with its unit, masses rounded up and remaining fuel down from the unrounded value; entries, calculation and table lookup stay in their units, and other M&B displays keep their current units. With runway distance ft selected, the calculated base and corrected take-off and landing distances, the declared available distance and the runway margin also show feet beside the metres in Performance, Flight Prep and the Briefing Pack (required rounded up, available and margin down, a shortfall never 0 ft). The Performance obstacle height starts in the saved field-elevation unit and its distance in the saved runway-distance unit. Saved preferences set only the unit of an empty entry; typed text converts only through the existing unit selector, and printed and exported briefings state the unit with each value. The wind-speed unit (kt, km/h, mph, m/s; default kt) sets the unit of an empty Performance manual wind, Weather wind and Weather forecast wind entry, and the Wind Limits summary adds the stored limit converted to it from its stored unit, rounded down to 0.1, next to the stored value and unit when they differ; a non-kt selection also shows the Performance manual wind and gust headwind, tailwind and crosswind and the limit named in a wind-limit warning in that unit, headwind rounded down and tailwind and crosswind up to 0.1 from the unrounded value, while kt keeps the entered unit (stored limits, entries and comparison unchanged); the Briefing Pack preview, print and PDF keep the printed headwind, tailwind, crosswind and wind-limit warning values and add a differing non-kt selection in brackets with the same rounding (limits down), and a changed selection invalidates an open preview (entered wind and gust speeds unchanged; gust components are not printed). The user selects the fuel volume unit (L/US gal; a saved preference without one reads as L) in the unit preferences; until chosen, fuel entries start in kg and no volume is shown. A chosen unit sets the unit of an empty Fuel & Endurance trip fuel and consumption entry when a uniform fuel density is known (typed and restored entries keep their unit and convert only through the unit selector), and adds usable, trip, reserve, trip-plus-reserve, shortfall and remaining fuel volumes in brackets beside the fuel mass values from the unrounded value (usable and remaining down, trip, reserve, trip plus reserve and shortage up), and the same bracketed volumes beside the fuel masses in the Briefing Pack preview, print and PDF with the unit stated (a changed selection invalidates an open preview); calculation, density, profile storage and verdicts are unchanged. Other volume follows the entry or profile unit. The trip distance unit (km, mi, nm; default nm) and ground-speed unit (kt, km/h, mph, m/s; default kt) set the unit of an empty trip time helper entry in combustion and electric planning; a restored per-aircraft draft keeps its saved units and the trip time calculation and explicit apply are unchanged. Tests: `frontend/src/core/logic/unit-preferences.spec.ts`, `frontend/src/modules/performance/composables/performance-step.int.spec.ts`, `frontend/src/modules/performance/services/obstacle-constraint.spec.ts`, `frontend/src/core/logic/temperature.spec.ts`, `frontend/src/core/logic/mb-display-units.spec.ts`, `frontend/src/modules/performance/services/performance-presentation.spec.ts`, `frontend/src/modules/mass-balance/components/__tests__/ResultSummary.spec.ts`, `frontend/src/modules/export/mb-print.int.spec.ts`, `frontend/src/modules/export/briefing-pdf.int.spec.ts`, `frontend/tests/offline-production/fuel-volume-briefing.spec.ts`, `frontend/src/core/logic/unit-equivalence.spec.ts`, `frontend/src/modules/aircraft/components/__tests__/WindLimitsSummary.spec.ts`, `frontend/src/modules/performance/components/ManualWindComponentPanel.spec.ts`, `frontend/src/core/logic/wind-components.spec.ts`, `frontend/src/core/logic/wind-limits.spec.ts`, `frontend/src/modules/performance/components/FlightPrepPerformance.units.spec.ts`, `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts`, `frontend/src/shared/composables/__tests__/useFlightPrepDraft.spec.ts`.

### REQ-SYS-052: Cold-start update

When an update is detected on a classified cold start with no active session, the system shall apply the update without an active-session consent prompt.

**Status:** Implemented. Test: `frontend/src/stores/__tests__/pwa-update.store.spec.ts`.

### REQ-SYS-053: Session detection failure

If session storage is unavailable during update classification, then the system shall use the consent-required update path.

**Status:** Implemented. Test: `frontend/src/stores/__tests__/pwa-update.store.spec.ts`, `frontend/src/__tests__/App.session-storage-advisory.int.spec.ts`.

### REQ-SYS-054: Connectivity meaning

The system shall describe browser connectivity as distinct from Internet reachability, cache readiness and source freshness.

**Status:** Implemented. Test: `frontend/src/shared/components/ConnectivityStatus.spec.ts`.

### REQ-SYS-055: Cached preparation reopening

When a previously cached application is reopened offline, the system shall restore valid locally persisted aircraft and manual runway data.

**Status:** Implemented. Test: `frontend/tests/offline-production/offline.spec.ts`.

### REQ-SYS-056: Optional app lock

Where the user has enabled the app lock, the system shall require the passcode in each new or reloaded tab before showing aircraft or preparation data, including offline.

**Status:** Implemented. Test: `frontend/src/stores/__tests__/app-lock.store.spec.ts`.

### REQ-SYS-057: App lock limits

The system shall state wherever the app lock is offered or shown that it does not encrypt stored data.

**Status:** Implemented. Test: `frontend/src/shared/components/__tests__/AppLockScreen.spec.ts`. The Privacy page states it as well (`frontend/src/views/PrivacyView.vue`).

### REQ-SYS-058: Forgotten app lock passcode

If the user has forgotten the passcode, then the system shall offer deletion of all local data as the only way to remove the lock.

**Status:** Implemented. Test: `frontend/src/__tests__/App.lock-erase-retry.int.spec.ts`.

### REQ-SYS-063: Rendering failure screen

If rendering a route view fails, then the system shall replace that view with a high-contrast application error message.

**Status:** Implemented. Tests: `frontend/src/shared/components/__tests__/ErrorBoundary.spec.ts`, `frontend/tests/offline-production/render-error.spec.ts`.

### REQ-SYS-064: Restart after rendering failure

While the application error message is shown, the system shall offer an application restart that reloads the application and keeps locally saved data.

**Status:** Implemented. Test: `frontend/tests/offline-production/render-error.spec.ts`.

## Design References

- **<a name="notificationScheme"></a>Notification Scheme:** [`docs/architecture/notification_schema.md`](../architecture/notification_schema.md)
- **<a name="dataRights"></a>Data-Rights (Erasure & Bulk Export):** [`docs/architecture/data-rights.md`](../architecture/data-rights.md)
- **<a name="disclaimerAck"></a>Disclaimer Acknowledgement:** [`docs/architecture/disclaimer-acknowledgement.md`](../architecture/disclaimer-acknowledgement.md)

### REQ-SYS-059: Missing weighing report notification

When M&B finds no weighing report for the selected aircraft, the system shall emit a CRITICAL notification (`CRIT-SYS-001`).

**Status:** Implemented. Test: `frontend/src/modules/mass-balance/stores/__tests__/mass-balance.store.spec.ts`.

### REQ-SYS-060: Calculation failure notification

When the M&B calculation throws unexpectedly, the system shall emit a CRITICAL notification (`CRIT-SYS-002`).

**Status:** Implemented. Test: `frontend/src/modules/mass-balance/stores/__tests__/mass-balance.store.spec.ts`.

### REQ-SYS-061: Persistent update notification

While an active-session update is waiting, the system shall keep its update notification visible until the update is applied.

**Status:** Implemented. Tests: `frontend/src/__tests__/App.session-storage-advisory.int.spec.ts`, `frontend/tests/e2e/features/phase-sys-pwa/version-gate.feature`.

### REQ-SYS-062: Offline user guide

While the device is offline, the system shall display the user guide, including its notification reference, in English and German.

**Status:** Implemented. Test: `frontend/tests/offline-production/help.spec.ts`.

### REQ-SYS-065: Data file

When the user saves all data, the system shall write aircraft, aerodromes, flight preparations, return flight and unit preferences to one local file and state that the file holds personal data.

**Status:** Implemented. Test: `frontend/src/stores/data-file.int.spec.ts`.

### REQ-SYS-066: Restore preview

When the user selects a data file, the system shall list its contents and what the device already holds before writing anything.

**Status:** Implemented. Test: `frontend/src/stores/data-file.int.spec.ts`.

### REQ-SYS-067: Restore conflicts

If the device holds a different version of an item in the file, then the system shall keep the device version unless the user chooses the file version.

**Status:** Implemented. Test: `frontend/src/stores/data-file.int.spec.ts`.

### REQ-SYS-068: All-or-nothing restore

If a data file is damaged, edited, too large or newer, the storage is full or a restore is interrupted, then the system shall leave the stored data unchanged and report the reason.

**Status:** Implemented. Test: `frontend/src/stores/data-file.int.spec.ts`.

### REQ-SYS-069: Restored verification

When the user verifies a restored aircraft, the system shall prefill the previous initials, POH revision and date.

**Status:** Implemented. Test: `frontend/src/stores/data-file.int.spec.ts`.

### REQ-SYS-071: Persistent storage request

When the first aircraft is saved, the system shall ask the browser once to keep the stored data, and shall work the same when the browser refuses.

**Status:** Implemented. Test: `frontend/src/shared/composables/useStorageState.spec.ts`.

### REQ-SYS-072: Storage and last copy

The system shall show on the Fleet and Privacy pages whether the browser keeps the data, where it can tell, and when the last copy was saved or that none was.

**Status:** Implemented. Test: `frontend/tests/offline-production/storage-status.spec.ts`.

### REQ-SYS-073: Change since the last copy

While aircraft, aerodromes or preparations differ from the last saved copy, the system shall say so beside the copy's date without a notification or dialog. A preparation whose loads and category are those the app sets itself does not count.

**Status:** Implemented. Tests: `frontend/src/stores/data-file.int.spec.ts`, `frontend/tests/offline-production/storage-status.spec.ts`.

### REQ-SYS-074: Share sheet

Where a touch device offers to share files, the system shall hand the data file to the share sheet, otherwise download it, and shall not count a cancelled share as a saved copy.

**Status:** Implemented. Tests: `frontend/src/shared/utils/__tests__/hand-over-file.spec.ts`, `frontend/tests/offline-production/storage-status.spec.ts`.

### REQ-SYS-075: Restore losses

When the restore preview would drop a return flight, stored loads or parts the file lists as left out, the system shall name them before writing.

**Status:** Implemented. Tests: `frontend/src/stores/data-file.int.spec.ts`, `frontend/src/shared/components/DataFileActions.spec.ts`.
