# AeroDash Software Requirements - Detailed Aircraft Data (AD)

## Requirements

### REQ-AD-001: Basic Aircraft Attributes

The system shall store for each aircraft: registration, manufacturer, model, ICAO type designator.

**Status:** Implemented. Test: `frontend/src/core/adapters/aircraft.schema.spec.ts`.

### REQ-AD-002: Load Point Configuration

The system shall allow the configuration of up to $20$ load points containing the following attributes: Name, arm/moment, optional operational limit, default quantity, unit, and optional allowable certification categories.

**Status:** Implemented. Test: `frontend/src/core/adapters/aircraft.schema.spec.ts`.

### REQ-AD-003: Fuel Tank Configuration

The system shall allow the configuration of up to 10 fuel tanks as a specific type of load point, extending it with the following additional attributes: Unusable fuel, permissible fuel types (MoGas, AvGas 100LL, Jet A-1, AvGas UL91, Diesel), and burn sequence order (ordinal position per named sequence, e.g., `Standard`, `Alternative`) for each tank across one or more named burn sequences.

**Status:** Implemented. Test: `frontend/src/core/adapters/aircraft.schema.spec.ts`.

### REQ-AD-004: Weighing Report Data

The system shall store BEM, empty CG and date of weighing report.

**Status:** Implemented. Test: `frontend/src/core/adapters/aircraft.schema.spec.ts` (synthetic values).

### REQ-AD-005: Flight Envelope Definition

The system shall store flight envelope limits: graph type (arm or moment) and load range defined by a minimum of four and a maximum of 20 points (arm/moment + mass).

**Status:** Implemented. Test: `frontend/src/core/adapters/aircraft.schema.spec.ts`.

### REQ-AD-006: Operating Cost Tracking

The system shall store an aircraft’s cost per hour.

**Status:** Implemented. Tests: `frontend/src/modules/aircraft/__tests__/operating-cost.spec.ts`, `frontend/src/modules/aircraft/__tests__/AircraftProfileEditorView.spec.ts`, `frontend/tests/e2e/features/phase-a-fleet-management/operating-cost.feature`.

### REQ-AD-007: Reference Datum Storage

The system shall store the reference datum definition (description and location) for each aircraft.

**Status:** Implemented. Test: `frontend/src/core/adapters/aircraft.schema.spec.ts`.

### REQ-AD-008: Performance Profile Definition

The system shall allow the configuration of Performance Profiles for distinct flight phases (Takeoff Roll, Takeoff Distance 50ft, Landing Roll, Landing Distance 50ft).

**Status:** Implemented. Tests: `frontend/src/core/adapters/aircraft.schema.spec.ts`, `frontend/src/core/logic/profile-migrations.spec.ts` (synthetic values).

### REQ-AD-009: Performance Data Points

The system shall allow the definition of a maximum of 1000 performance data points for each performance profile, consisting of a result value (Distance) and a set of condition values (Mass, Pressure Altitude, Temperature).

**Status:** Implemented. Tests: `frontend/src/core/adapters/aircraft.schema.spec.ts` (1000-point boundary), `frontend/src/core/logic/profile-migrations.spec.ts`.

### REQ-AD-031: In-app performance table entry

When a pilot enters a performance table in the aircraft wizard or editor, the system shall require declared units and a complete mass × pressure altitude × temperature grid, name each missing cell, and warn without blocking when distance does not rise with mass, pressure altitude or temperature.

**Status:** Implemented. Tests: `frontend/src/modules/aircraft/__tests__/performance-table-entry.spec.ts`, `frontend/src/modules/aircraft/components/PerformanceTablesSection.spec.ts`, `frontend/tests/e2e/features/phase-a-fleet-management/performance-table-entry.feature` (synthetic values).

### REQ-AD-033: In-app climb table and climb speed entry

When a pilot enters the POH climb table in the aircraft wizard or editor, the system shall require declared units, a source reference and a complete pressure altitude × temperature (× mass) grid of rates of climb, accept only a rate of climb at a stated climb speed, and warn without blocking when the rate rises with mass, pressure altitude or temperature.

**Status:** Implemented; the climb speed (value, unit, IAS/CAS, source) is entered beside it and a profile without either stays valid. The obstacle-row link opens the climb section. Tests: `frontend/src/modules/aircraft/services/climb-table-entry.spec.ts`, `frontend/src/modules/aircraft/components/PerformanceTablesSection.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/obstacle-climb.feature` (synthetic values).

### REQ-AD-032: Spreadsheet paste of performance grids

When a pilot pastes a tab-, semicolon- or comma-separated grid for one mass, the system shall reject non-numeric, thousands-grouped or surplus cells and refuse axes that differ from the masses already entered.

**Status:** Implemented. Test: `frontend/src/modules/aircraft/__tests__/performance-table-entry.spec.ts`.

### REQ-AD-010: Checklist Storage

The system shall store checklists associated with each aircraft.

**Status:** Implemented. Tests: `frontend/src/modules/aircraft/services/checklist-editor.spec.ts`, `frontend/src/modules/aircraft/__tests__/AircraftProfileEditorView.spec.ts`, `frontend/tests/e2e/features/phase-a-fleet-management/aircraft-checklists.feature`.

### REQ-AD-011: Certification Categories

The system shall store for each aircraft the available certification categories (Normal, Utility, Aerobatic) with a unique set of Mass & Balance limits (MTOM and CG Envelope polygon) per certification category.

**Status:** Implemented. Tests: `frontend/src/core/adapters/aircraft.schema.spec.ts`, `frontend/tests/e2e/features/phase-a-fleet-management/certification-category-switch.feature`.

### REQ-AD-012: Variable Loading Stations

The system shall store loading station definitions as either a fixed scalar lever arm or a variable lookup table (Mass/Volume vs. Moment).

**Status:** Implemented. Test: `frontend/src/core/adapters/aircraft.schema.spec.ts`.

### REQ-AD-013: Weighing Report Versioning

The system shall store a "Valid From" date for each EM/arm value to support weighing report versioning.

The system shall use the weighing report with the latest "Valid From" date on or before the current UTC calendar date as the source of BEM and empty CG.

If every weighing report has a "Valid From" date after the current UTC calendar date, the system shall block M&B with CRIT-SYS-001 and name the earliest valid-from date.

If several weighing reports share the latest applicable "Valid From" date or any such date is not a real calendar date, the system shall block M&B with CRIT-SYS-001.

When the UTC date reaches a weighing report's "Valid From" date, the system shall recalculate an open M&B view and treat a sign-off bound to the superseded report as expired.

The system shall refuse a verification sign-off while no weighing report is valid on the current UTC date and display the reason.

The aircraft editor shall mark each weighing report whose "Valid From" date is after the current UTC date as not yet valid.

**Status:** Implemented. Tests: `frontend/src/core/logic/weighing-report-selection.spec.ts`, `frontend/src/core/adapters/aircraft.schema.spec.ts`, `frontend/src/modules/aircraft/__tests__/fleet.store.spec.ts`, `frontend/src/modules/mass-balance/stores/__tests__/mass-balance.store.spec.ts`, `frontend/tests/e2e/features/phase-a-fleet-management/weighing-report-valid-from.feature`.

### REQ-AD-014: Original Unit Preservation

The system shall store aircraft profile data (POH/AFM values and units of the values) in the original unit of the manufacturer's documentation.

**Status:** Implemented. Tests: `frontend/src/core/adapters/aircraft.schema.spec.ts`, `frontend/src/modules/aircraft/__tests__/fleet.import.spec.ts`.

### REQ-AD-029: Confirmed POH unit change

If the pilot changes the declared POH mass or arm unit of an aircraft with entered values, then the system shall apply the change only after explicit confirmation, without converting the entered numbers.

**Status:** Implemented. Tests: `frontend/src/modules/aircraft/__tests__/poh-units.spec.ts`, `frontend/tests/e2e/features/phase-a-fleet-management/poh-units.feature`.

### REQ-AD-015: Surface Condition Factors

The system shall store surface condition definitions that include a distinct performance correction factor for Take-off and Landing distances.

**Status:** Implemented. Tests: `frontend/src/core/adapters/aircraft.schema.spec.ts`, `frontend/src/core/logic/profile-migrations.spec.ts`.

### REQ-AD-016: Operational Safety Factors

The system shall store POH-mandated minimum Operational Safety Factors for Takeoff and Landing within the aircraft profile.

**Status:** Implemented. Tests: `frontend/src/core/adapters/aircraft.schema.spec.ts`, `frontend/src/core/logic/profile-migrations.spec.ts`.

### REQ-AD-017: Wind Limit Storage

The system shall store per-aircraft wind limits for each applicable component (Maximum Crosswind, Maximum Tailwind, Maximum Total Wind, Maximum Gust) with a classification of either `Demonstrated` (advisory, from certification flight testing) or `Limit` (mandatory, from POH limitations section).

**Status:** Implemented. Tests: `frontend/src/core/adapters/aircraft.schema.spec.ts`, `frontend/src/core/logic/profile-migrations.spec.ts`.

### REQ-AD-018: Share-Code Secrecy

When the user publishes an aircraft by share code, the system shall show the code once, keep the aircraft profile's `shareCode` null, and list active shares for revocation in the Fleet view.

**Status:** Implemented in development (ADR-017). The code is a bearer secret that exports and backups would copy, so the profile does not keep it; the server stores only its SHA-256. Tests: `frontend/src/modules/aircraft/components/ShareCodePanel.spec.ts`, `backend/test/share.int.spec.ts`, `frontend/tests/sync-e2e/share-code.spec.ts`, `frontend/src/core/adapters/aircraft.schema.spec.ts`. Absent while `VITE_SYNC_API_URL` is unset; operation held by #285.

### REQ-AD-019: Owner Identifier Storage

The system shall persist `ownerId: null` for a new local profile without a supplied owner value and shall store the workspace id assigned by the server in a synchronized profile.

**Status:** Implemented. The server assigns the workspace id on every synchronized write; it never grants access. Tests: `frontend/src/modules/aircraft/__tests__/fleet.store.spec.ts`, `frontend/src/modules/aircraft/__tests__/IdentitySection.spec.ts`, `backend/test/sync.int.spec.ts`.

### REQ-AD-020: Powertrain Discriminator

The system shall store each aircraft profile’s powertrain as `combustion` or `electric`.

**Status:** Implemented. Tests: `frontend/src/core/adapters/aircraft.schema.spec.ts`, `frontend/src/modules/aircraft/__tests__/fleet.repository.int.spec.ts`.

### REQ-AD-021: Battery Pack Description

While `powertrain` is `electric`, the system shall store exactly one battery pack record containing `usableEnergyKwh` (> 0), `reserveFloorKwh` (≥ 0 and < `usableEnergyKwh`), and optionally `nominalVoltage` (V, > 0) and `chemistry` (free text).

**Status:** Implemented. Tests: `frontend/src/core/adapters/aircraft.schema.spec.ts`, `frontend/src/modules/aircraft/components/__tests__/BatteryPackSection.spec.ts`.

### REQ-AD-022: Powertrain Field Exclusivity

If an electric aircraft profile contains a fuel tank load point, then the system shall reject the profile.

**Status:** Implemented. Test: `frontend/src/core/adapters/aircraft.schema.spec.ts`.

### REQ-AD-023: Operating-Cost Export Minimisation

When the user exports an aircraft profile, the system shall exclude the operating-cost fields (`costPerHour`, `fuelCostIncluded`) from the exported exchange file, unless the user explicitly opts in to include operating-cost data.

**Status:** Implemented. Test: `frontend/src/modules/aircraft/__tests__/profile.import.spec.ts`.

### REQ-AD-024: Fuel inclusion

The system shall store whether the aircraft’s cost per hour includes fuel.

**Status:** Implemented. Test: `frontend/src/core/adapters/aircraft.schema.spec.ts`.

### REQ-AD-025: Legacy powertrain

If an existing aircraft record has no powertrain value, then the system shall treat it as `combustion`.

**Status:** Implemented. Tests: `frontend/src/core/adapters/aircraft.schema.spec.ts`, `frontend/src/modules/aircraft/__tests__/fleet.repository.int.spec.ts`.

### REQ-AD-026: Combustion battery exclusion

If a combustion aircraft profile contains a battery pack, then the system shall reject the profile.

**Status:** Implemented. Tests: `frontend/src/core/adapters/aircraft.schema.spec.ts`, `frontend/src/modules/aircraft/__tests__/fleet.repository.int.spec.ts`.

### REQ-AD-027: Legacy owner preservation

When loading or importing a profile with a string owner value, the system shall preserve that value exactly.

**Status:** Implemented. Tests: `frontend/src/core/adapters/aircraft.schema.spec.ts`, `frontend/src/modules/aircraft/__tests__/fleet.store.spec.ts`.

### REQ-AD-028: Invalid owner rejection

If a profile owner value is neither omitted, null nor a string, then the system shall reject the profile.

**Status:** Implemented. Tests: `frontend/src/core/adapters/aircraft.schema.spec.ts`, `frontend/src/modules/aircraft/__tests__/fleet.store.spec.ts`.

## Design References

- **<a name="aircraftDataModel"></a>Aircraft Data Model:** [`docs/architecture/aircraft_data_model.md`](../architecture/aircraft_data_model.md)
