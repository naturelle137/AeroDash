# AeroDash user guide

[Deutsch](README-DE.md)

AeroDash helps organise flight preparation; it is not a certified aviation device. The pilot in command must check inputs and results against the official, aircraft-specific POH/AFM and obtain the required official weather, NOTAMs and briefing. See the [disclaimer](../../DISCLAIMER.md) and [assumptions](../../ASSUMPTIONS.md). Profile verification records your check; it is not independent validation or approval.

## 1. Add and verify an aircraft

Open **Fleet** and create an aircraft or import a user-supplied exchange JSON. A fleet backup can also be restored after reviewing its contents; restored profiles are Draft. Import does not establish correctness. Compare registration, weighing report, stations, limits, envelope, fuel details and any performance tables and their source units with the documents for the actual aircraft. Fleet lets you review imported performance points in original and normalized units. No default aircraft-specific performance tables are supplied.

Use **Verify** only after checking the profile; enter your initials, POH/AFM revision and verification date. Re-verify when prompted, including after a changed weighing report or expired sign-off. Draft, unattributed or expired data is unverified; editing a profile can require a new verification. Select the aircraft for Flight Preparation. Export a fleet backup if you need a separate copy of local profiles.

## 2. Load and check mass and balance

In **Flight Preparation**, select the applicable category and enter occupants, baggage and tank quantities for the actual loading. Check each displayed unit, including unusable fuel, and correct missing or invalid fields. Review the mass limits, CG and envelope chart and all notifications. An empty optional seat is different from an occupant with missing mass. The all-usable-fuel-burned endpoint is not the trip arrival point or a landing-suitability assessment. Changing loading, category or aircraft updates or invalidates dependent results.

## 3. Plan fuel or electric energy

For a combustion aircraft, choose a manual fuel planning mode. Duration-based planning uses explicit average consumption, trip duration and reserve; it assumes constant consumption and provides no regulatory reserve default. Direct trip fuel accepts a fuel mass without duration-based endurance or reserve budgeting. Available fuel excludes unusable fuel and category-unavailable tanks. Enter valid current loading first. Check the displayed trip arrival mass, remaining fuel and any reserve warning; the estimate is not a landing verdict. Trip arrival CG requires supported tank geometry and, for multiple available tanks, an explicitly selected complete named burn sequence. If unavailable, read the reason rather than assuming a CG.

For an electric profile, enter available energy and average power, and trip duration for the trip budget. The displayed endurance and reserve margin are estimates. Manual fuel planning inputs reset on aircraft change or reopening the preparation view; re-enter and check them.

## 4. Weather, runway and performance

Weather can retrieve METAR and TAF on request when online and offers selected forecasts and manual entries. Check station, observation or issue time, validity, source and warnings. Reports may be missing, stale or unsupported. These services and model forecasts are situational aids, not official briefings; obtain required information from authorised sources. Choose values explicitly when offered, and check any automatically presented unverified observation fallback. Manual entries remain possible offline.

In Performance, enter temperature and either pressure altitude directly or select the QNH and field-elevation method. Enter and save a **manual runway** with its declared TORA, LDA, elevation, surface and units as applicable. It is a pilot declaration, not an airport-validated record. Check runway direction and wind use the same reference for advisory wind components. Obstacle gradient is geometry only and does not establish obstacle clearance.

Takeoff uses current valid M&B takeoff mass; landing uses the valid trip-arrival mass from fuel planning. Missing inputs can leave one phase unavailable. Review table distances and available corrections against the aircraft manual. Raw table distances are uncorrected. Corrections and runway comparisons depend on supported sources and inputs; a partial comparison cannot establish runway fit. Pilot-supplied corrections and weather-derived values need verification. Estimated gap-filled or extrapolated distances are marked **ESTIMATED**; manual values take precedence where supported. Extrapolation requires explicit acknowledgement for the current inputs and may be blocked outside supported limits. Acknowledgement is not an operational approval.

## 5. Warnings, units and briefing

Read and resolve input errors and critical warnings before relying on any result. Warnings identify conditions needing attention; acknowledgement does not make data correct or replace pilot judgement. Draft, expired or unattributed profile data and applicable external values may be marked unverified. The briefing marks affected values **[UNVERIFIED]** and estimated performance values **ESTIMATED**. Check the displayed provenance and assumptions, including any low-margin or incomplete-correction warning.

Choose units alongside the relevant entries and check the units shown with every result. Performance defaults include hPa for QNH, ft for pressure altitude and field elevation, and m for runway distance; supported selectors retain their explicit units. Source-table units can differ from display units: review both before verification.

Open **Briefing Pack** when it is available. Review the current snapshot and warnings; acknowledge unverified data or low safety factor when prompted, or return to correct the inputs. Print with the browser or download the locally generated PDF. Changes to preparation invalidate an open snapshot: reopen and review it before printing or downloading. The pack is a record of the current preparation, not a flight release. An optional student handover label does not record instructor approval.

## 6. Offline and local data

Load the app online first so the production app is cached, and keep the aircraft on the device. Then cached preparation and briefing print/PDF can work offline. Weather retrieval needs connectivity; offline use cannot obtain a fresh remote safety-version check. Aircraft profiles, session data and preferences are stored in the browser on this device; clearing browser storage can remove them. Export backups before clearing data or moving devices. Cloud sync is not currently available.
