# AeroDash Software Requirements - Fuel & Endurance (FE)

## Design References

- [Trip arrival estimate](../../ARCHITECTURE.md#trip-arrival-estimate)
- [Powertrain discriminator](../architecture/adr/009-powertrain-discriminator.md)

## Requirements

### REQ-FE-001: Fuel Density Calculation

When a fuel type is selected, the system shall automatically calculate mass using the specific density of that fuel type: AvGas, MoGas = 0.72 kg/L, Jet A-1, Diesel = 0.84 kg/L.

**Status:** Implemented. Tests: `frontend/src/core/logic/fuel-density.spec.ts`, `frontend/src/modules/fuel-endurance/services/usable-fuel.spec.ts`.

### REQ-FE-002: Endurance Calculation

The system shall calculate maximum flight time (Endurance) based on usable fuel quantity and planned fuel flow rate.

**Status:** Implemented. `frontend/src/core/logic/fuel-endurance.spec.ts` checks the calculation and invalid inputs; `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts` checks current tank inputs in the card. Synthetic arithmetic only; constant consumption assumed.

### REQ-FE-003: Endurance Exceedance Warning

If the fuel needed for the plan (trip, alternate, reserve and extra) exceeds the usable fuel, then the system shall emit a WARNING notification (`WARN-FE-001`) alerting the pilot about insufficient fuel for the planned mission.

**Status:** Implemented. `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts` covers the notification, equality, reserve-only shortfall and clearing; `frontend/tests/offline-production/fuel-endurance.spec.ts` exercises the browser flow with synthetic data.

### REQ-FE-004: Fuel Burn Sequence

When calculating fuel consumption for a named burn sequence, the system shall drain tanks in the configured order.

**Status:** Implemented. Tests: `frontend/src/modules/fuel-endurance/services/arrival-cg.spec.ts`.

### REQ-FE-005: Estimated trip arrival mass

When the user enters a valid explicit consumption and trip duration, the system shall calculate estimated arrival mass as validated M&B takeoff mass minus trip fuel burned.

**Status:** Implemented. `frontend/src/core/logic/trip-arrival.spec.ts` passes calculated trip burn into the arrival calculation; `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts` checks validated takeoff mass and retained reserve.

### REQ-FE-006: Electric Endurance Card

While the selected aircraft is electric, the system shall label the Mass & Balance endurance card `Energy & Endurance`.

**Status:** Implemented. Test: `frontend/tests/offline-production/electric-energy.spec.ts` (synthetic profile).

### REQ-FE-007: Independent sequences

While an aircraft has multiple named burn sequences, the system shall calculate fuel-state progression independently for each sequence.

**Status:** Implemented. Synthetic integrated and Chromium tests cover independent M&B waypoints and arrival sequence selection: `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts`, `frontend/tests/offline-production/fuel-sequences.spec.ts`.

### REQ-FE-008: Electric fuel controls

While the selected aircraft is electric, the system shall hide fuel-tank rows, burn-sequence selectors and fuel-type controls.

**Status:** Implemented. Synthetic Chromium coverage checks electric planning and absent fuel controls: `frontend/tests/offline-production/electric-energy.spec.ts`.

### REQ-FE-009: Direct trip arrival mass

When direct Trip Fuel mode has explicit finite nonnegative fuel quantity (REQ-FE-054) and valid current M&B and usable inventory, the system shall calculate estimated arrival mass as takeoff mass minus that trip fuel.

**Status:** Implemented. Tests: `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts`.

### REQ-FE-010: Explicit manual plan

When using duration-based combustion planning, the system shall require explicit positive finite average consumption (kg/h by default, REQ-FE-054).

**Status:** Implemented. Tests (cited by ID in test names): `frontend/src/core/logic/fuel-endurance.spec.ts`, `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts`. Synthetic arithmetic only; constant consumption assumed.

### REQ-FE-011: Explicit durations

When using duration-based combustion planning, the system shall require explicit finite nonnegative trip and user-chosen reserve durations in minutes.

**Status:** Implemented. Tests (cited by ID in test names): `frontend/src/core/logic/fuel-endurance.spec.ts`, `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts`. Synthetic arithmetic only; constant consumption assumed. The optional trip time helper (distance and ground speed) fills the trip duration only on explicit apply (`frontend/src/modules/fuel-endurance/components/TripTimeHelper.int.spec.ts`).

### REQ-FE-012: Usable inventory

When using manual combustion fuel planning, the system shall exclude unusable fuel and tanks unavailable in the selected category from the existing tank loads.

**Status:** Implemented. Tests: `frontend/src/modules/fuel-endurance/services/usable-fuel.spec.ts`, `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts`.

### REQ-FE-013: Invalid inventory

If a tank load, fuel unit or fuel type is unsupported or invalid, then the system shall block endurance results.

**Status:** Implemented. Tests: `frontend/src/modules/fuel-endurance/services/usable-fuel.spec.ts`.

### REQ-FE-014: Aircraft without a draft

When an aircraft without a saved preparation draft is selected, the system shall start manual combustion fuel planning unconfigured.

**Status:** Implemented. Tests: `frontend/src/shared/composables/__tests__/useFlightPrepDraft.spec.ts`.

### REQ-FE-015: Per-aircraft draft restoration

When an aircraft with a valid saved preparation draft is loaded, the system shall restore its manual combustion fuel planning method and inputs.

**Status:** Implemented. The saved sequence is restored only if it remains available; restored inputs undergo normal validation. Tests: `frontend/src/shared/composables/__tests__/useFlightPrepDraft.spec.ts`.

### REQ-FE-016: Arrival fuel

When displaying a trip arrival estimate, the system shall show usable fuel remaining before reserve budgeting.

**Status:** Implemented; the Fuel step states it once, below the answer. Tests: `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts`, `frontend/src/modules/export/fuel-print.int.spec.ts`.

### REQ-FE-017: Unavailable arrival estimate

If current M&B loading or fuel inventory is invalid or unavailable, then the system shall block the arrival estimate with a visible reason.

**Status:** Implemented. Tests: `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts`, `frontend/src/modules/fuel-endurance/services/usable-fuel.spec.ts`.

### REQ-FE-018: Impossible trip

If trip fuel exceeds usable fuel, then the system shall block the arrival estimate with a visible reason.

**Status:** Implemented. Tests: `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts`.

### REQ-FE-019: Explicit planning method

When configuring a manual fuel plan, the system shall require selection of duration-based planning or direct Trip Fuel.

**Status:** Implemented. Tests: `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts`.

### REQ-FE-020: Method reset

When the planning method changes, the system shall clear manual inputs and invalidate prior results.

**Status:** Implemented. Tests: `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts`.

### REQ-FE-021: Direct output scope

While direct Trip Fuel mode is selected, the system shall require a pilot-entered reserve, as fuel or as time at the planned average consumption, before stating required fuel or a surplus.

**Status:** Implemented. Duration-based endurance is omitted; no reserve value is suggested. Tests: `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts`, `frontend/src/modules/mass-balance/services/decision-view-input.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/reserve-extra-fuel.feature`.

### REQ-FE-022: Invalid direct fuel

If direct Trip Fuel is blank, negative, malformed or nonfinite, then the system shall block the arrival estimate with a visible reason.

Current scope: REQ-FE-002 and manual arithmetic are available in Flight Preparation; REQ-FE-003 emits a notification for a duration-based shortfall. Consumption is assumed constant; reserve is user chosen without a regulatory default. Zero margin is arithmetic equality, not a safety verdict. REQ-FE-005 estimated trip arrival mass retains reserve and does not assess landing or operational suitability. REQ-FE-009 direct Trip Fuel arrival is available without duration, consumption or reserve inputs. Reserve remains aboard and unusable fuel is not subtracted again. Fixed-arm trip arrival CG supports one tank or an explicitly selected complete named multi-tank sequence, including empty available tanks. Variable-arm trip CG supports one lookup tank using total-load moment differences (REQ-MB-031 and REQ-FE-034) and explicit sequences mixing fixed-arm and lookup tanks, including nonzero unusable fuel that is never burned (REQ-FE-037). Supported fixed-arm and lookup-tank trip burn paths are assessed against the current envelope through tank switches and lookup knots. Electric endurance uses explicit available energy and average power; the existing M&B zero-fuel landing output is separate.

**Status:** Implemented. Tests: `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts`.

### REQ-FE-023: Fixed-arm trip arrival CG

When either manual planning mode has valid current M&B, valid usable inventory and exactly one category-available tank with an explicit finite fixed arm and no lookup table, the system shall calculate estimated arrival CG as (takeoff moment minus trip fuel multiplied by tank arm) divided by arrival mass in SI.

**Status:** Implemented. Tests: `frontend/src/modules/fuel-endurance/services/arrival-cg.spec.ts`, `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts`.

### REQ-FE-024: Unsupported arrival CG

If the configuration does not support trip arrival CG, then the system shall show a reason without suppressing otherwise valid arrival mass.

**Status:** Implemented. Tests: `frontend/src/modules/fuel-endurance/services/arrival-cg.spec.ts`, `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts`.

### REQ-FE-025: Current arrival CG

When aircraft, category, loading, method or planning inputs change, the system shall invalidate or recompute estimated arrival CG from current inputs.

**Status:** Implemented. Tests: `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts`.

### REQ-FE-026: Arrival CG presentation

When displaying estimated arrival CG, the system shall label its unit in metres.

**Status:** Implemented. Tests: `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts` (metre label asserted); `frontend/tests/offline-production/fuel-endurance.spec.ts` (Playwright).

### REQ-FE-027: Arrival assessment boundary

When displaying estimated trip arrival, the system shall distinguish it from the separate all-usable-fuel-burned M&B endpoint.

**Status:** Implemented. Tests: `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts` (arrival leaves the full-burn endpoint unchanged; the on-screen distinction wording is shown with a valid estimate and absent without one).

### REQ-FE-028: Explicit arrival sequence

While multiple fuel tanks are category-available, the system shall require an explicit named burn sequence selection for trip arrival CG.

**Status:** Implemented. Tests: `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts`.

### REQ-FE-029: Complete arrival sequence

If a selected multi-tank sequence does not cover every category-available tank exactly once with distinct finite positive integer order values, then the system shall suppress trip arrival CG with a visible reason.

**Status:** Implemented. Tests: `frontend/src/modules/fuel-endurance/services/arrival-cg.spec.ts`, `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts`.

### REQ-FE-030: Excluded sequence references

If a selected multi-tank sequence includes a category-excluded tank, then the system shall suppress trip arrival CG with a visible reason.

**Status:** Implemented. Tests: `frontend/src/modules/fuel-endurance/services/arrival-cg.spec.ts`.

### REQ-FE-031: Ordered arrival moment

When a valid multi-tank sequence has category-available tanks that each have either a finite fixed arm or a lookup table, the system shall calculate trip arrival moment by subtracting the moment of the usable fuel burned from each tank in sequence order from takeoff moment in SI, using mass × arm for fixed-arm tanks and F(before) − F(after) for lookup tanks.

**Status:** Implemented. Tests: `frontend/src/modules/fuel-endurance/services/arrival-cg.spec.ts`.

### REQ-FE-032: Sequence context reset

When the aircraft profile or certification category changes, the system shall clear the arrival sequence selection.

**Status:** Implemented. Tests: `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts`.

### REQ-FE-033: Sequence session reset

When the preparation view opens or the planning method changes, the system shall leave the arrival sequence unselected.

**Status:** Implemented. Tests: `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts`.

### REQ-FE-034: Single lookup-tank arrival moment

When either manual planning mode has valid current M&B and exactly one category-available tank with a lookup table, no fixed arm, the system shall calculate trip arrival moment as takeoff moment minus the table moment at the takeoff tank load plus the table moment at the remaining tank load, in SI.

**Status:** Implemented. Tests: `frontend/src/modules/fuel-endurance/services/arrival-cg.spec.ts`, `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts`, `frontend/src/core/logic/fuel-lookup-total-moment.spec.ts`.

### REQ-FE-035: Lookup geometry validation

If the lookup table has fewer than two finite points, quantities that are not strictly ascending, a first point other than zero quantity and zero moment, or does not cover the current tank load, then the system shall suppress trip arrival CG with a visible reason without clamping, sorting or extrapolating.

**Status:** Implemented. Tests: `frontend/src/modules/fuel-endurance/services/arrival-cg.spec.ts`.

### REQ-FE-036: Unsupported lookup configurations

If a category-available lookup tank also declares a fixed arm, then the system shall suppress trip arrival CG with a visible reason.

**Status:** Implemented. Tests: `frontend/src/modules/fuel-endurance/services/arrival-cg.spec.ts`.

### REQ-FE-037: Mixed-geometry sequence validation

If a multi-tank sequence with a lookup tank (with any unusable fuel) lacks a complete selected sequence, or a lookup tank fails REQ-FE-035 or cannot supply its burn, then the system shall suppress trip arrival CG with a visible reason without clamping, sorting or extrapolating.

**Status:** Implemented. Tests: `frontend/src/modules/fuel-endurance/services/arrival-cg.spec.ts`.

### REQ-FE-038: Manual electric energy budget

While a valid electric battery profile is selected, the system shall calculate estimated trip energy and reserve margin from explicit available energy, average power and trip duration.

**Status:** Implemented. Test: `frontend/src/modules/fuel-endurance/components/ElectricEnergyCard.int.spec.ts` (synthetic profile).

### REQ-FE-039: Electric reserve warning

If estimated remaining energy is below the profile reserve floor, the system shall display a warning and emit a WARNING (`WARN-FE-003`) to the shared notifications.

**Status:** Implemented. Test: `frontend/src/modules/fuel-endurance/components/ElectricEnergyCard.int.spec.ts` (synthetic profile).

### REQ-FE-040: Invalid electric budget

If an electric budget input is missing or invalid, the system shall suppress the estimated budget.

**Status:** Implemented. Test: `frontend/src/modules/fuel-endurance/components/ElectricEnergyCard.int.spec.ts` (synthetic profile).

### REQ-FE-041: Electric time to depletion

While a valid battery profile, available energy and positive average consumption are provided, the system shall show estimated time to depletion without requiring trip duration.

**Status:** Implemented. Test: `frontend/src/modules/fuel-endurance/components/ElectricEnergyCard.int.spec.ts` (synthetic profile).

### REQ-FE-042: Electric time above reserve

While electric endurance is available, the system shall show estimated time above the profile reserve floor, clamped to zero.

**Status:** Implemented. Test: `frontend/src/modules/fuel-endurance/components/ElectricEnergyCard.int.spec.ts` (synthetic profile).

### REQ-FE-043: Electric endurance briefing

While electric endurance is available, the briefing shall show the current estimates.

**Status:** Implemented. Test: `frontend/tests/offline-production/electric-energy.spec.ts` (synthetic profile).

### REQ-FE-044: Trip burn path assessment

When a valid trip and supported envelope are available, the system shall assess the continuous path through tank switches and lookup-table knots against the envelope.

**Status:** Implemented. Tests (synthetic geometry): `frontend/src/core/logic/trip-envelope.spec.ts`, `frontend/src/modules/fuel-endurance/services/trip-envelope.spec.ts`, `frontend/tests/offline-production/fuel-endurance.spec.ts`.

### REQ-FE-045: Unavailable trip burn path

If trip path assessment is unsupported or inputs are invalid, the system shall display an unavailable result with a reason.

**Status:** Implemented. Tests (synthetic inputs): `frontend/src/modules/fuel-endurance/services/trip-envelope.spec.ts`, `frontend/src/modules/export/briefing-pdf.int.spec.ts`.

### REQ-FE-046: Trip burn path briefing

When displaying the current fuel briefing, the system shall include the trip burn path result and its limitations.

**Status:** Implemented. Tests (synthetic inputs): `frontend/src/modules/export/fuel-print.int.spec.ts` (including the appendix), `frontend/src/modules/export/briefing-pdf.int.spec.ts`.

### REQ-FE-047: Pilot-added electric reserve

When a valid electric trip and an explicit finite nonnegative pilot-added reserve duration are provided, the system shall show its estimated energy, remaining energy after trip and reserve, and difference to the profile reserve floor.

**Status:** Implemented. Test: `frontend/src/modules/fuel-endurance/components/ElectricEnergyCard.int.spec.ts` (synthetic profile).

### REQ-FE-048: Invalid added electric reserve

If the pilot-added reserve duration is missing or invalid, the system shall suppress the added reserve budget without suppressing valid trip-only estimates.

**Status:** Implemented. Test: `frontend/src/modules/fuel-endurance/components/ElectricEnergyCard.int.spec.ts` (synthetic profile).

### REQ-FE-049: Added electric reserve briefing

When displaying the electric briefing, the system shall include the current added reserve budget or its unavailability reason and its limitations.

**Status:** Implemented. Test: `frontend/tests/offline-production/electric-energy.spec.ts` (synthetic profile).

### REQ-FE-050: Unknown fuel density warning

When M&B normalizes a fuel tank whose first permissible fuel type is missing or unknown, the system shall emit a WARNING (`WARN-FE-002`) identifying the fallback density.

**Status:** Implemented. Test: `frontend/src/modules/mass-balance/stores/__tests__/mass-balance.store.int.spec.ts`.

### REQ-FE-051: Added electric reserve warning

If estimated remaining energy after trip and pilot-added reserve is below the profile reserve floor, the system shall display a warning and emit a WARNING (`WARN-FE-004`) to the shared notifications.

**Status:** Implemented. Test: `frontend/src/modules/fuel-endurance/components/ElectricEnergyCard.int.spec.ts` (synthetic profile).

### REQ-FE-052: Electric warning lifecycle

The system shall keep each electric reserve warning in the shared notifications once while its shortfall exists, through independent Mass & Balance recalculation, and clear it on correction, aircraft switch, loss of the electric budget or Flight Preparation exit.

**Status:** Implemented. Tests: `frontend/src/modules/fuel-endurance/components/ElectricEnergyCard.int.spec.ts` (synthetic profile) and `frontend/tests/offline-production/electric-energy.spec.ts`.

### REQ-FE-053: Conservative electric rounding

The system shall round displayed electric remaining energy, margins and endurance times down, and trip and added reserve energy up, and shall never display a negative margin as zero.

**Status:** Implemented. Test: `frontend/src/modules/fuel-endurance/components/ElectricEnergyCard.int.spec.ts` (synthetic profile).

### REQ-FE-054: Fuel entry units

When entering direct Trip Fuel or average consumption, the system shall accept kg (default), lb, L and US gal (per hour for consumption) beside the field, convert in the P1 core without rounding, and never reinterpret an entered number when the unit changes. Volume units shall use the single density of the fuel types the available tanks may hold, show that density, and be unavailable with a reason when a type is unknown or densities differ; no fallback density applies. Drafts and handover files keep the units (absent means kg) and the Briefing Pack shows the entered value with its unit next to the kg result.

**Status:** Implemented. Tests: `frontend/src/core/logic/fuel-mass.spec.ts`, `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts`.

### REQ-FE-055: Ambiguous planning input

When a fuel or electric planning input contains a comma followed by exactly three digits, the system shall reject it as ambiguous between decimal and thousands separators.

**Status:** Implemented. Tests: `frontend/src/modules/fuel-endurance/services/planning-decimal.spec.ts`, `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts`, `frontend/src/modules/fuel-endurance/components/ElectricEnergyCard.int.spec.ts`.

### REQ-FE-056: Ambiguous input explanation

When rejecting an ambiguous planning input, the system shall explain both possible readings.

**Status:** Implemented. Tests: `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts`, `frontend/src/modules/fuel-endurance/components/ElectricEnergyCard.int.spec.ts`, `frontend/tests/offline-production/flight-prep-draft.spec.ts`, `frontend/tests/offline-production/electric-energy.spec.ts`.

### REQ-FE-057: Trip arrival chart marker

When a current trip arrival CG is available, the system shall display its estimated arrival mass and CG as a separately labelled point on the screen and briefing pack envelope charts.

**Status:** Implemented. Tests: `frontend/src/modules/mass-balance/components/__tests__/CGEnvelopeChart.spec.ts`, `frontend/tests/offline-production/mixed-arrival-cg.spec.ts`.

### REQ-FE-058: Alternate fuel comparison

When a flight has a planned alternate, the system shall include its entered fuel in the usable fuel comparison in Flight Preparation and the Briefing Pack.

**Status:** Implemented. Tests: `frontend/src/core/logic/decision-view.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/alternate-fuel.feature`.

### REQ-FE-059: Required fuel

When planning fuel with either method, the system shall compare usable fuel with the sum of entered taxi fuel, trip, alternate, reserve and entered extra fuel.

**Status:** Implemented in the Fuel step, Summary, Briefing Pack and handover file. Tests: `frontend/src/core/logic/fuel-endurance.spec.ts`, `frontend/src/core/logic/decision-view.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/reserve-extra-fuel.feature`.

### REQ-FE-060: Extra fuel

The system shall accept an optional extra fuel entry, as fuel or as time at the planned average consumption.

**Status:** Implemented; reserve and extra fuel stay on board in the landing mass. Tests: `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts`.

### REQ-FE-061: Unusable reserve or extra entry

If an entered reserve or extra cannot be converted to fuel, then the system shall withhold the required fuel and surplus and name the input that supplies it.

**Status:** Implemented. Tests: `frontend/src/modules/fuel-endurance/components/FuelEnduranceCard.int.spec.ts`, `frontend/src/modules/mass-balance/services/decision-view-input.spec.ts`.

### REQ-FE-062: Taxi fuel

The system shall accept one optional taxi and run-up fuel amount in both planning methods and count an empty entry as none.

**Status:** Implemented; drafts, return flight, handover file and Briefing Pack carry it. Tests: `frontend/src/modules/fuel-endurance/components/TaxiFuel.int.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/taxi-fuel.feature`.

### REQ-FE-063: Masses after taxi

When taxi fuel is entered, the system shall take it from the tanks in the order of the burn sequence that supplies the trip and calculate takeoff and landing mass, CG, burn path and runway distances from the remaining load.

**Status:** Implemented. Tests: `frontend/src/core/logic/taxi-fuel.spec.ts`, `frontend/src/modules/mass-balance/stores/__tests__/taxi-fuel.store.spec.ts`.

### REQ-FE-064: Taxi fuel that cannot be taken out

If entered taxi fuel cannot be taken out of the tanks, then the system shall withhold the takeoff values and name the input that supplies it (`WARN-FE-005`).

**Status:** Implemented. Tests: `frontend/src/modules/mass-balance/stores/__tests__/taxi-fuel.store.spec.ts`.

### REQ-FE-065: Starting from the aircraft's figures

When a preparation starts without stored entries, after a new preparation, or as a planned return flight, the system shall fill the fuel entries from the aircraft's usual fuel figures and name each figure's source.

**Status:** Implemented. Tests: `frontend/src/modules/fuel-endurance/components/UsualFuel.int.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/usual-fuel.feature`.

### REQ-FE-066: Existing preparation entries

While a preparation holds entries or a changed load, the system shall keep its fuel entries when the aircraft profile changes.

**Status:** Implemented. Tests: `frontend/src/modules/fuel-endurance/components/UsualFuel.int.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/usual-fuel.feature`.

### REQ-FE-067: Saving usual figures from the Fuel step

When the pilot saves the fuel entries as the aircraft's usual values, the system shall store them in the profile and keep the source of each unchanged figure.

**Status:** Implemented. Tests: `frontend/src/modules/fuel-endurance/components/UsualFuel.int.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/usual-fuel.feature`.

### REQ-FE-068: Possible fuel for the load

When the fuel a flight needs is known, the system shall state on the Fuel step the needed tank load, rounded up, beside the largest tank load within every limit, rounded down, naming the limit that one display step more breaks.

**Status:** Implemented. Limits: ramp mass, MTOM, maximum zero-fuel mass, landing mass, CG, tank, station and fuel table. CG is judged as on the Summary: takeoff and the burn path to empty tanks. Landing mass is takeoff mass less the trip fuel, at most the usable fuel after taxi. Both figures are tank loads in the tank unit, unusable fuel included. The step is 1 kg, lb or L, and 0.1 gal. Tests: `frontend/src/core/logic/fuel-range.spec.ts`, `frontend/src/modules/fuel-endurance/components/FuelRangeLine.int.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/fuel-for-load.feature`.

### REQ-FE-069: Fuel minimum and no fit

If a tank load below the maximum breaks a limit, then the system shall state the lowest tank load from which every load up to the maximum is within limits, and if no load fits, the system shall name the limit instead of an amount.

**Status:** Implemented. Tests: `frontend/src/core/logic/fuel-range.spec.ts`, `frontend/src/modules/fuel-endurance/components/FuelRangeLine.int.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/fuel-for-load.feature`.

### REQ-FE-070: Possible fuel across several tanks

While several tanks are category-available, the system shall split each candidate total in the proportions of the entered usable fuel, state the split, and require a named burn sequence covering every tank.

**Status:** Implemented. A missing sequence, missing tank loads, unequal tank units or densities, and an incomplete loading are named instead of a maximum. Tests: `frontend/src/core/logic/fuel-range.spec.ts`, `frontend/src/modules/fuel-endurance/components/FuelRangeLine.int.spec.ts`.

### REQ-FE-071: Fuel maximum scope

The system shall state when a tank has no entered limit, and shall state that runway length is not part of the maximum only while a runway pair of the flight fails.

**Status:** Implemented. Tests: `frontend/src/core/logic/fuel-range.spec.ts`, `frontend/src/modules/fuel-endurance/components/FuelRangeLine.int.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/fuel-for-load.feature`.
