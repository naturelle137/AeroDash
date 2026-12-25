# AeroDash Software Requirements - Usability & Quality (UQ)

## Requirements

### REQ-UQ-001: Touch-Friendly Controls

The system shall provide touch-friendly input controls (steppers, sliders, or large hit targets) for all numerical data entry fields.

**Status:** Implemented. Tests: `frontend/src/modules/mass-balance/components/__tests__/MassStationInput.touch-targets.spec.ts` (Mass & Balance station inputs) and `frontend/src/modules/performance/components/numeric-inputs.touch-targets.spec.ts` (Performance and Fuel/Energy inputs), and `frontend/src/modules/export/briefing-pack.touch-targets.spec.ts` (Fuel, Weather, Airport runway entry, Briefing Pack actions and info popovers, Trip Time helper, Training review, Annotation panel, Weather verify, Correction source and Mass & Balance view banners and buttons); the same two specs also cover the selects and text inputs of Correction source, Unit preferences, Result summary, the Mass & Balance aircraft and category selects, Training review, Annotation panel and Trip Time helper (shared helper `frontend/src/shared/utils/__tests__/touch-target-source.ts`); all assert a 44 px minimum hit target. Layout reachability (size, viewport, hit at centre and corners) at 390 px touch (Chromium, Android Chrome emulation via the `touch-android` Pixel 7 project and, in CI, WebKit iPhone 13 via the `touch-webkit` project of `playwright.touch.config.ts`) and 1440 px for the Fleet wizard (every step), the Fleet editor with all sections expanded, the Fleet import, review and verification dialog, Mass & Balance loading, Fuel & Endurance, Weather, the Flight Prep Performance card and `/performance` with all folds opened, and the Briefing Pack: `frontend/tests/e2e/features/phase-b-flight-preparation/touch-flow.feature`. The same audit fails when two measured targets intersect or sit less than 8 px apart (pair list attached per stage); pairs inside one fixed dialog (Briefing Pack) are compared with their shared scroll origin, and pairs across a fixed or sticky bar and scrolled content are compared in viewport coordinates with each target centred.

### REQ-UQ-002: Responsive Layout Adaptation

The system shall adapt the layout to ensure all critical flight data (Envelope, Results) is fully visible without horizontal scrolling on viewports with a minimum width of 320px (standard mobile).

**Status:** Implemented. Test: `frontend/tests/e2e/features/phase-b-flight-preparation/narrow-layout.feature` checks the envelope, results, corrected Performance, correction-source assessment, manual wind results, electric Energy & Endurance, Fuel & Endurance, Weather, Airport runway entry and Briefing Pack preview and checks visible text for clipping at 320, 375, 390, 768, 1024 and 1440 px.

### REQ-UQ-003: Decimal Precision Formatting

The system shall display numerical values with decimal places `m=3, cm=1, mm=0, in=2, kg/lb/L/gal=1`.

**Status:** Implemented for Mass & Balance, Fleet editor and wizard, Briefing Pack, Fuel & Endurance, and Performance mass displays including table bounds, lookup messages and correction-source messages, and Weather and Airport runway displays. Runway and performance distances and elevations in metres keep 0.1 resolution (see below). Other units (kt, hPa, kWh, ft, °C) are outside this requirement.

- Mass & Balance answer rows, zero-fuel mass, limits and chart description show kg/lb with one decimal and m/in with 3/2 decimals (ft arms: 3). Chart tick labels are axis scales, not values; their decimals follow the tick step. Tests: `frontend/src/modules/mass-balance/components/__tests__/ResultSummary.spec.ts`, `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.limit-units.spec.ts`.
- Briefing Pack preview and PDF show loading quantities (kg/lb/L/gal), results, limits, weighing reports and envelope points at these decimals; fuel tanks loaded by volume round down. Tests: `frontend/src/modules/export/mb-print.int.spec.ts`.
- Estimated arrival CG shows three decimals in metres in the Load answer and the Briefing Pack. Test: `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts`.
- An Empty CG derived from a moment in the Fleet editor and wizard shows at the arm precision. Tests: `frontend/src/modules/aircraft/components/__tests__/WeighingMoment.spec.ts`, `frontend/src/modules/aircraft/views/__tests__/AircraftProfileWizardView.spec.ts`.
- Fuel & Endurance results show kg with one decimal; a positive value below 0.1 shows as `<0.1`. Test: `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts`.
- Performance lookup and correction-source messages show kg with one decimal; a mass above a limit rounds up and the limit down. Tests: `frontend/src/modules/performance/services/poh-inspection.spec.ts`.
- Input fields, and repeated profile, planning and declaration entries (including Fleet review values), keep the entered or stored precision; a converted passenger standard weight therefore shows unrounded in its input field.
- Runway and performance distances and field elevations show metres with 0.1 resolution, not three decimals (rounding per REQ-UQ-007).
- No supported arm unit is cm or mm.

### REQ-UQ-004: Conservative Rounding Strategy

When displaying a safety-critical mass, the system shall round upward.

**Status:** Implemented, including trip, reserve, required and shortfall fuel and displayed takeoff and arrival mass in Fuel & Endurance, and the Performance masses used. Test: `frontend/src/core/logic/display-rounding.spec.ts`.

### REQ-UQ-005: Active Unit Display

The system shall statically display the active unit of measurement adjacent to every numerical input and output field.

**Status:** Implemented for loading, Fuel/Endurance, electric planning, Weather, Wind, Runway and Performance inputs and results, for loading, fuel and energy results and for Fleet editor and wizard envelope columns, envelope inputs, load-station arms, weighing-report BEM and Empty CG and the wizard weighing summary (source-unit mass, arm and moment unit, or stated missing) and for the passenger standard weight (the profile unit that Mass & Balance converts it from); dimensionless values state what they are. Tests: `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.units-order.spec.ts`, `frontend/src/modules/aircraft/services/source-unit-labels.spec.ts`, `frontend/src/modules/aircraft/components/__tests__/WeighingReportsSection.spec.ts`, `frontend/src/modules/aircraft/components/__tests__/PassengerProfilesSection.units.spec.ts`, `frontend/src/modules/aircraft/views/__tests__/AircraftProfileWizardView.spec.ts`; Mass & Balance station input units also in `frontend/src/modules/mass-balance/components/__tests__/MassStationInput.spec.ts`.

### REQ-UQ-006: Zero-Value Plausibility Check

When a required occupant station has numeric mass zero, the system shall emit WARNING `WARN-UQ-001` identifying the affected station by name.

**Status:** Implemented. Test: `frontend/src/modules/mass-balance/stores/__tests__/mass-balance.store.spec.ts`.

### REQ-UQ-007: Distance rounding

When displaying a required distance, the system shall round upward.

**Status:** Implemented for Performance raw table distances (up) the runway margin in metres and percent (positive down, negative away from zero; an insufficient runway never shows `0.0`) and declared TORA/TODA/LDA (down). Calculations stay unrounded. Test: `frontend/src/modules/performance/services/performance-presentation.spec.ts`.

### REQ-UQ-008: Endurance rounding

When displaying endurance, the system shall round downward.

**Status:** Implemented for electric endurance (`use-electric-planning.ts`, rounded down) and fuel endurance values (`frontend/src/core/logic/display-rounding.spec.ts`).

### REQ-UQ-009: Remaining fuel rounding

When displaying remaining fuel, the system shall round downward.

**Status:** Implemented. Test: `frontend/src/core/logic/display-rounding.spec.ts`.

### REQ-UQ-010: Optional empty occupant

When an explicitly optional occupant station has numeric mass zero, the system shall accept it without an empty-seat warning or confirmation.

**Status:** Implemented. Test: `frontend/src/modules/mass-balance/stores/occupancy.int.spec.ts`.

### REQ-UQ-011: Default occupancy

While an occupant station omits occupancy, the system shall treat it as required.

**Status:** Implemented. Test: `frontend/src/core/logic/station-kind.spec.ts`.

### REQ-UQ-012: Invalid empty-seat inputs

If an occupant input is blank, invalid, negative or nonfinite, then the system shall reject it as an empty-seat value.

**Status:** Implemented. Test: `frontend/src/modules/mass-balance/stores/occupancy.int.spec.ts`.

### REQ-UQ-013: Occupancy editing

When a station’s occupancy is edited, the system shall preserve that choice independently of station kind.

**Status:** Implemented. Test: `frontend/src/modules/aircraft/__tests__/LoadPointsSection.spec.ts` (occupancy configuration).

### REQ-UQ-014: Occupancy persistence

When a profile is saved and reloaded, the system shall retain each station’s configured occupancy.

**Status:** Implemented. Test: `frontend/src/modules/aircraft/__tests__/fleet.repository.int.spec.ts`.

### REQ-UQ-015: Occupancy exchange

When a profile is exported and imported, the system shall retain each station’s configured occupancy.

**Status:** Implemented. Test: `frontend/src/modules/aircraft/__tests__/profile.import.spec.ts`.

### REQ-UQ-016: No inferred occupancy

The system shall determine occupancy from the configured value rather than the station label or position.

**Status:** Implemented. Test: `frontend/src/core/logic/station-kind.spec.ts` (label-independent).

### REQ-UQ-017: Combined occupant station

While a station represents combined crew/passenger seating, the system shall require only the aggregate occupant mass.

**Status:** Implemented. Test: `frontend/src/modules/mass-balance/stores/occupancy.int.spec.ts`.

### REQ-UQ-018: Non-occupant zero

When a fuel or baggage/cargo station has mass zero, the system shall not emit the occupant-zero warning.

**Status:** Implemented. Test: `frontend/src/modules/mass-balance/stores/occupancy.int.spec.ts`.

### REQ-UQ-019: Missing station kind

While a station has no kind, the system shall apply occupant-station plausibility rules.

**Status:** Implemented. Test: `frontend/src/core/logic/station-kind.spec.ts`.

### REQ-UQ-020: Positive occupant validation

When an occupant station has positive mass, the system shall apply the existing positive-mass input safeguards regardless of occupancy.

**Status:** Implemented. Tests: `frontend/src/modules/mass-balance/components/__tests__/MassStationInput.spec.ts` (invalid and capacity input), `frontend/src/modules/mass-balance/stores/occupancy.int.spec.ts`.

### REQ-UQ-021: One bar on phones

While the viewport is narrower than 768 px, Flight Prep shall keep at most 15 % of a 390 × 844 px viewport covered by fixed elements: the main navigation and one bar holding the step chips, the Summary action (once an aircraft is selected) and the Briefing Pack action.

**Status:** Implemented. Test: `frontend/tests/e2e/features/phase-b-flight-preparation/phone-bar.feature` (English and German).

### REQ-UQ-022: One aerodrome per phone screen

At a 390 px viewport width, the Conditions step shall fit the closed entry of one aerodrome, from its heading to the METAR/TAF retrieval action, into 640 px of height in English and German and show the not-an-official-briefing note once for the step.

**Status:** Implemented. Test: `frontend/tests/offline-production/conditions-fit.spec.ts` (with and without alternate; no horizontal scrolling at 320 px; 44 px targets with 8 px spacing).

### REQ-UQ-023: First input on the first phone screen

While the viewport is narrower than 768 px and a new or restored incomplete preparation is at the top of Flight Prep, a 390 × 844 px viewport shall show the planned date and time and the departure selection entirely above the bar.

While the viewport is narrower than 768 px, Flight Prep shall show the section link list only while it has keyboard focus and shall keep it available to assistive technology.

**Status:** Implemented. Test: `frontend/tests/e2e/features/phase-b-flight-preparation/first-input.feature` (English and German; section links shown at 1440 px).

## Design References

- **<a name="notificationScheme"></a>Notification Scheme:** [`docs/architecture/notification_schema.md`](../architecture/notification_schema.md)
