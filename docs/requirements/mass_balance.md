# AeroDash Software Requirements - Mass & Balance (MB)

## Requirements

### REQ-MB-001: Dynamic Envelope Updates

When a certification category is selected, the system shall apply that category’s MTOM.

**Status:** Implemented; `maxTakeoffMass` of the active category is passed to the calculation. Tests: `frontend/src/modules/mass-balance/stores/__tests__/mass-balance.requirements.spec.ts`.

### REQ-MB-002: Automatic CG Recalculation

When a load station value changes, the system shall recalculate total mass.

**Status:** Implemented; `updateStationWeight` recalculates synchronously through the real adapter. Tests: `frontend/src/modules/mass-balance/stores/__tests__/mass-balance.requirements.spec.ts`.

### REQ-MB-003: Synchronous Chart Updates

While calculating mass and balance, the system shall update the CG envelope chart synchronously with user input.

**Status:** Implemented; the chart reads the store result and category envelope, so a station or category change redraws on the next render. Tests: `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.chart-units.spec.ts`, `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.spec.ts`.

### REQ-MB-004: Out of Envelope Notification

If the calculated CG is outside the defined aircraft envelope, then the system shall emit a CRITICAL notification (`CRIT-MB-001`) alerting the pilot that the CG is out of the approved envelope.

**Status:** Implemented; `CG_OUT_OF_ENVELOPE` maps to `CRIT-MB-001`. Not raised for a pure mass excess (that is `CRIT-MB-002`). Tests: `frontend/src/modules/mass-balance/stores/__tests__/mass-balance.store.spec.ts`, `frontend/src/core/logic/mass-balance.logic.spec.ts`, `frontend/src/modules/mass-balance/stores/__tests__/mass-balance.requirements.spec.ts`.

### REQ-MB-005: MTOM Exceedance Notification

If the total mass exceeds MTOM, then the system shall emit a CRITICAL notification (`CRIT-MB-002`) alerting the pilot that the maximum takeoff mass has been exceeded.

**Status:** Implemented; exactly MTOM raises nothing, above MTOM raises `CRIT-MB-002`. Tests: `frontend/src/modules/mass-balance/stores/__tests__/mass-balance.store.spec.ts`, `frontend/src/core/logic/mass-balance.logic.spec.ts`, `frontend/src/modules/mass-balance/stores/__tests__/mass-balance.requirements.spec.ts`.

### REQ-MB-006: Geometric Node Extraction

When calculating mass and balance, the system shall provide geometric coordinates for the CG envelope.

**Status:** Implemented; the store exposes the active envelope in SI (`activeEnvelopeSI`) and the chart draws it. Tests: `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.chart-units.spec.ts`, `frontend/src/modules/mass-balance/stores/__tests__/mass-balance.requirements.spec.ts`.

### REQ-MB-007: Polygon Bounds Verification

When checking mass and CG, the system shall classify the point against the aircraft’s polygonal envelope, including sloped and non-linear boundaries.

**Status:** Implemented; ray-casting over the polygon, boundary points count as inside, and burn legs are checked against concave edges. Tests: `frontend/src/core/logic/mb.envelope.spec.ts`, `frontend/src/core/logic/mass-balance.logic.spec.ts`.

### REQ-MB-008: Take-off and Landing CG

When valid loading values are entered, the system shall calculate takeoff CG.

**Status:** Implemented; `takeoffCenterOfGravityPoint` (mass, arm, moment). Tests: `frontend/src/core/logic/mass-balance.logic.spec.ts`, `frontend/src/modules/mass-balance/stores/__tests__/mass-balance.requirements.spec.ts`.

### REQ-MB-009: MZFM Validation

When calculating mass and balance, the system shall calculate zero-fuel mass (ZFM).

**Status:** Implemented; `zeroFuelCenterOfGravityPoint` is the basic empty mass plus non-fuel stations. The MZFM comparison is REQ-MB-020. Tests: `frontend/src/core/logic/mass-balance.logic.spec.ts`.

### REQ-MB-010: Polygon Definition Output

The system shall output the polygon definition for the CG envelope.

**Status:** Implemented as the selected category's envelope polygon in the chart. Tests: `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.chart-units.spec.ts`.

### REQ-MB-011: CG Migration Exceedance

If any calculated fuel-burn path exits the envelope at any point, the system shall emit a CRITICAL notification (`CRIT-MB-003`) alerting the pilot that the CG migration exceeds the approved envelope during fuel burn.

**Status:** Implemented. Each named burn sequence is checked as its own path (takeoff, tank-transition points, landing); no segment connects two sequences, and a fixed-arm drain in an arm graph is checked as its hyperbolic curve, not a chord. Tank lookups are checked piecewise at every table entry. Tanks outside a sequence burn together with its last tank. Tests: `frontend/src/core/logic/mass-balance.burn-paths.spec.ts`.

### REQ-MB-012: Variable Moment Calculation

The system shall calculate moments using either fixed arms or variable moment tables for each loading station.

**Status:** Implemented; a station uses its fixed arm or interpolates its `armLookup`; fuel tanks use fixed arms or total-moment lookups (REQ-MB-031). Tests: `frontend/src/core/logic/mass-balance.logic.spec.ts`.

### REQ-MB-013: Category stations

When a certification category is selected, the system shall apply that category’s allowed stations.

**Status:** Implemented; stations whose `allowableCategories` exclude the active category are left out of the calculation, `null` means all categories. Tests: `frontend/src/modules/mass-balance/stores/__tests__/mass-balance.requirements.spec.ts`, `frontend/src/modules/mass-balance/stores/__tests__/mass-balance.store.spec.ts`.

### REQ-MB-014: Category envelope

When a certification category is selected, the system shall apply that category’s CG envelope.

**Status:** Implemented; the active category's envelope drives the verdict and the chart. Tests: `frontend/src/modules/mass-balance/stores/__tests__/mass-balance.requirements.spec.ts`, `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.chart-units.spec.ts`.

### REQ-MB-015: CG recalculation

When a load station value changes, the system shall recalculate CG.

**Status:** Implemented; takeoff and landing CG are recalculated on every station change. Tests: `frontend/src/modules/mass-balance/stores/__tests__/mass-balance.requirements.spec.ts`.

### REQ-MB-016: Load coordinates

When calculating mass and balance, the system shall provide geometric coordinates for the load points.

**Status:** Implemented; the result exposes `loadStations` (fuel tanks at usable mass) and the Briefing Pack loading table lists mass, arm and moment per station. The chart plots no station arms. Tests: `frontend/src/core/logic/mass-balance.load-stations.spec.ts`, `frontend/src/modules/export/mb-print.int.spec.ts`, `frontend/src/modules/mass-balance/components/__tests__/CGEnvelopeChart.spec.ts`, `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.chart-units.spec.ts`.

### REQ-MB-017: Tanks-empty CG

When valid loading values are entered, the system shall calculate the CG with all usable fuel burned and label it "tanks empty", never "landing".

**Status:** Implemented; its mass and CG equal the zero-fuel point (all usable fuel burned). The landing is judged at the trip-arrival point in the decision view. Tests: `frontend/src/core/logic/mass-balance.logic.spec.ts`.

### REQ-MB-018: Tank-transition CG

While an aircraft has multiple burn sequences, the system shall calculate CG at every tank-transition boundary in each sequence.

**Status:** Implemented; the result exposes `burnPaths`, one path per sequence, and `migrationPath` keeps the first. Tests: `frontend/src/core/logic/mass-balance.burn-paths.spec.ts`.

### REQ-MB-019: Burn-down region

While an aircraft has multiple burn sequences, the system shall provide a burn-down polygon encompassing every calculated fuel-burn CG position.

**Status:** Implemented; `burnDownRegion` is the convex hull of all sampled sequence positions, including curved and lookup-tank sections. Drawing aid only; it never decides `CRIT-MB-003`. Tests: `frontend/src/core/logic/mass-balance.burn-paths.spec.ts`.

### REQ-MB-020: MZFM warning

If ZFM exceeds the aircraft’s specified MZFM, then the system shall emit a CRITICAL notification (`CRIT-MB-004`) identifying the exceedance.

**Status:** Implemented; `MZFM_EXCEEDED` maps to `CRIT-MB-004` when the category defines an MZFM; exactly MZFM raises nothing. Tests: `frontend/src/modules/mass-balance/stores/__tests__/mass-balance.store.spec.ts`, `frontend/src/core/logic/mass-balance.logic.spec.ts`.

### REQ-MB-021: Mass-limit difference

While a valid M&B result and a positive category limit exist, the system shall state in kg, from unrounded values, whether takeoff mass is below, exactly at or above MTOM, and likewise zero-fuel mass against MZFM when the category defines one.

**Status:** Implemented; the takeoff relation is the Load answer row, the zero-fuel relation stands below the chart, both from the unrounded kg values and the limit converted to kg for imperial profiles. Tests: `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.limit-units.spec.ts`, `frontend/src/modules/mass-balance/components/__tests__/ResultSummary.spec.ts`, `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.exact-limit.spec.ts`, `frontend/src/modules/mass-balance/utils/__tests__/mass-limit-difference.spec.ts`.

### REQ-MB-022: Mass-limit difference rounding

The system shall never display a positive margin larger than, or an excess smaller than, the unrounded difference, and shall show a non-zero sub-0.1 kg difference as such.

**Status:** Implemented; margins are floored and excesses ceiled against the unrounded difference, a positive margin below 0.1 kg shows as `<0.1`, an excess shows at least 0.1 kg. Tests: `frontend/src/modules/mass-balance/utils/__tests__/mass-limit-difference.spec.ts`, `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.exact-limit.spec.ts`.

### REQ-MB-023: Mass-limit scope statement

The system shall state next to the mass-limit difference that it is an arithmetic comparison with entered profile limits and not a flight-suitability determination.

**Status:** Implemented; the scope statement is shown with the difference and absent when no difference is shown. Tests: `frontend/src/modules/mass-balance/components/__tests__/ResultSummary.spec.ts`.

### REQ-MB-024: Neutral chart label

The system shall describe the chart's success state in its accessible label only as inside the entered envelope for the calculated state.

**Status:** Implemented; the success label reads as inside the entered envelope for the calculated state. Tests: `frontend/src/modules/mass-balance/components/__tests__/CGEnvelopeChart.spec.ts`.

### REQ-MB-025: Mass-limit label rounding

The system shall display MTOM and MZFM next to the calculated masses in kg with their unit and rounded down, so a displayed limit never exceeds the entered limit.

**Status:** Implemented; MTOM and MZFM are shown in kg with unit, rounded down. Tests: `frontend/src/modules/mass-balance/components/__tests__/ResultSummary.spec.ts`, `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.limit-units.spec.ts`.

### REQ-MB-026: Chart coordinate units

The system shall plot the selected category's envelope and the calculated CG points in kg and m (arm graph) or kg·m (moment graph), normalized with the same conversion used for the calculation, and label both axes with these units.

**Status:** Implemented; envelope and points share the SI conversion and the axes are labelled `CG Arm (m)` or `CG Moment (kg·m)` and `Mass (kg)`. Tests: `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.chart-units.spec.ts`, `frontend/src/modules/mass-balance/components/__tests__/CGEnvelopeChart.spec.ts`.

### REQ-MB-027: Source-unit moment normalization

The system shall interpret stored envelope and arm-table moments as the profile source mass unit multiplied by its arm unit (e.g. lb·in for `lb-in`, lb·ft for `lb-ft`) and convert them to kg·m with both the mass and the length factor before calculation, charting and printing.

**Status:** Implemented; mass and length factors are applied to envelope and arm-table moments. Tests: `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.chart-units.spec.ts`, `frontend/src/modules/mass-balance/stores/__tests__/mass-balance.store.int.spec.ts`, `frontend/src/modules/export/mb-print.int.spec.ts`. The `*.int.spec.ts` files run under `pnpm test:integration`, not `pnpm test:unit`.

### REQ-MB-028: No limit-proximity band

The system shall not highlight a calculated mass below its entered limit as approaching that limit.

**Status:** Implemented; 979 kg and 981 kg below a 1000 kg limit are presented identically. Tests: `frontend/src/modules/mass-balance/components/__tests__/ResultSummary.spec.ts`.

### REQ-MB-029: Neutral within-limit presentation

While the M&B result is within entered limits, the system shall present the banner, state badges and chart in neutral colours distinct from the pending state.

**Status:** Implemented; the within-limit banner and state badges use neutral surface tokens with no success or green colour, the pending state shows no banner, and the chart palette is neutral. Tests: `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.neutral-style.spec.ts`, `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.spec.ts`, `frontend/src/modules/mass-balance/components/__tests__/CGEnvelopeChart.spec.ts`.

### REQ-MB-030: Exact-limit cross-check

When the unrounded takeoff mass equals MTOM or the zero-fuel mass equals MZFM in the current valid result, the system shall show one prompt naming each such limit that no arithmetic mass difference remains and that loading and entered category/profile limits require POH/AFM re-check.

**Status:** Implemented; equality is judged on unrounded values, shown once, and dropped for invalid or changed input. Tests: `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.exact-limit.spec.ts`, `frontend/src/modules/mass-balance/components/__tests__/ResultSummary.spec.ts`.

### REQ-MB-031: Lookup fuel tank contribution

When a fuel tank has a lookup table and no fixed arm, the system shall add the table moment at the total current tank load minus the table moment at the unusable fuel quantity, and the current load minus unusable fuel as mass, keeping unusable fuel in BEM exactly once.

**Status:** Implemented; F(q) − F(u) moment and q − u mass. Tests: `frontend/src/core/logic/mass-balance.logic.spec.ts`, `frontend/src/core/logic/fuel-lookup-total-moment.spec.ts`, `frontend/src/modules/mass-balance/stores/__tests__/lookup-fuel.int.spec.ts`. The `*.int.spec.ts` file runs under `pnpm test:integration`, not `pnpm test:unit`.

### REQ-MB-032: Lookup fuel geometry validation

If a fuel lookup table has fewer than two finite points, quantities that are negative or not strictly ascending, moments outside the SI bounds, or does not cover both the unusable fuel quantity and the current tank load, then the system shall block the M&B result with a visible validation error without sorting, clamping or extrapolating.

**Status:** Implemented; the adapter rejects invalid or non-covering tables without sorting, clamping or extrapolating, and the store shows the error. Tests: `frontend/src/core/logic/mass-balance.logic.spec.ts`, `frontend/src/core/logic/fuel-lookup-total-moment.spec.ts`, `frontend/src/modules/mass-balance/stores/__tests__/lookup-fuel.int.spec.ts`, `frontend/src/modules/mass-balance/services/lookup-fuel-input.spec.ts`. The `*.int.spec.ts` file runs under `pnpm test:integration`, not `pnpm test:unit`.

### REQ-MB-033: Fuel load below unusable fuel

If the current total load of any category-available fuel tank is below its unusable fuel quantity, then the system shall block the M&B result with a visible validation error identifying the tank instead of treating usable fuel as zero.

**Status:** Implemented for lookup and fixed-arm tanks; the tank is named in the error and no result is kept. Tests: `frontend/src/modules/mass-balance/stores/__tests__/lookup-fuel.int.spec.ts`, `frontend/src/modules/mass-balance/stores/__tests__/fixed-arm-fuel.int.spec.ts`. Both files run under `pnpm test:integration`, not `pnpm test:unit`.

### REQ-MB-034: Lookup fuel units

If a fuel lookup tank lacks an explicit supported source unit, tank unit or known fuel type, or declares both a fixed arm and a lookup table, then the system shall block the M&B result with a visible validation error.

**Status:** Implemented; missing or unsupported units, unknown fuel type and a tank with both fixed arm and table are blocked. Tests: `frontend/src/modules/mass-balance/stores/__tests__/lookup-fuel.int.spec.ts`, `frontend/src/core/logic/mass-balance.logic.spec.ts`. The `*.int.spec.ts` file runs under `pnpm test:integration`, not `pnpm test:unit`.

### REQ-MB-035: Fixed-arm fuel at unusable quantity

When a valid fixed-arm fuel tank's current total load equals its unusable fuel quantity, the system shall add zero fuel mass and zero fuel moment to BEM.

**Status:** Implemented; a fixed-arm tank at its unusable quantity adds zero mass and moment. Tests: `frontend/src/modules/mass-balance/stores/__tests__/fixed-arm-fuel.int.spec.ts`, `frontend/src/core/logic/mass-balance.logic.spec.ts`. The `*.int.spec.ts` file runs under `pnpm test:integration`, not `pnpm test:unit`.

### REQ-MB-036: Fuel boundary correction and output suppression

While a tank load is below its unusable fuel quantity, the system shall retain the entered quantity for correction, identify the tank and minimum total load in its entered unit, and withhold current M&B summary, CG result markers, trip arrival outputs and printable briefing results until the input is corrected.

**Status:** Implemented; the typed quantity is retained, the error names the tank and the minimum in its entered unit, `lastResult` stays empty (so summary and markers are absent), and trip arrival and the printable briefing are blocked until corrected. Tests: `frontend/src/modules/mass-balance/stores/__tests__/fixed-arm-fuel.int.spec.ts`, `frontend/src/modules/export/fuel-print.int.spec.ts`, `frontend/src/modules/mass-balance/components/__tests__/MassStationInput.spec.ts`. The `*.int.spec.ts` files run under `pnpm test:integration`, not `pnpm test:unit`.

## Design References

- **<a name="notificationScheme"></a>Notification Scheme:** [`docs/architecture/notification_schema.md`](../architecture/notification_schema.md)

### REQ-MB-037: Station limit warning

When a station load exceeds its operational limit, the system shall emit a WARNING (`WARN-MB-005`) identifying the station.

**Status:** Implemented. Tests: `frontend/src/modules/mass-balance/stores/__tests__/mass-balance.store.spec.ts`, `frontend/src/modules/mass-balance/stores/__tests__/fuel-plausibility.int.spec.ts` (runs under `pnpm test:integration`).

### REQ-MB-038: Fuel above tank capacity

While a tank load is above its operational limit, the system shall retain the entered quantity, show it against the limit as a failing value naming the tank, and withhold the fuel and trip arrival values that need a load within limits.

**Status:** Implemented. Tests: `frontend/src/modules/mass-balance/components/__tests__/MassStationInput.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/incomplete-loading-reload.feature`.

### REQ-MB-039: Mass before taxi

If the loaded mass before taxi exceeds the profile's maximum ramp mass, or MTOM when the profile states no ramp mass, then the system shall show it as a failing Load value and emit a CRITICAL notification (`CRIT-MB-005`).

While no takeoff mass can be computed, if the loaded mass exceeds MTOM but not the maximum ramp mass, then the system shall show it as a failing Load value against MTOM and emit `CRIT-MB-005`.

**Status:** Implemented. Tests: `frontend/src/core/logic/taxi-fuel.spec.ts`, `frontend/src/modules/mass-balance/stores/__tests__/taxi-fuel.store.spec.ts`.

### REQ-MB-040: Maximum ramp mass entry

The system shall accept an optional maximum ramp mass per certification category and require its source with it.

**Status:** Implemented in the aircraft editor and exchange files. Tests: `frontend/src/modules/mass-balance/stores/__tests__/taxi-fuel.store.spec.ts`.
