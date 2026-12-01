# AeroDash user guide

[Deutsch](README-DE.md)

AeroDash helps organise flight preparation; it is not a certified aviation device. The pilot in command must check inputs and results against the official, aircraft-specific POH/AFM and obtain the required official weather, NOTAMs and briefing. See the [disclaimer](../../DISCLAIMER.md) and [assumptions](../../ASSUMPTIONS.md). Profile verification records your check; it is not independent validation or approval.

## 1. Add and verify an aircraft

Open **Fleet** and create an aircraft or import a user-supplied exchange JSON. A fleet backup can also be restored after reviewing its contents; restored profiles are Draft. Import does not establish correctness. Compare registration, weighing report, stations, limits, envelope, fuel details and any performance tables and their source units with the documents for the actual aircraft. Fleet lets you review imported performance points in original and normalized units. No default aircraft-specific performance tables are supplied.

Use **Verify** only after checking the profile; enter your initials, POH/AFM revision and verification date. Re-verify when prompted, including after a changed weighing report (also when a report entered in advance becomes valid) or expired sign-off. Draft, unattributed or expired data is unverified; editing a profile can require a new verification. Select the aircraft for Flight Preparation. Export a fleet backup if you need a separate copy of local profiles. In mass, fuel quantity and moment fields (Fleet and M&B loading), `1,200` is rejected as ambiguous and not stored, so enter `1.2` or `1200`; arm and CG fields accept `1,234` as 1.234.

## 2. Load and check mass and balance

In **Flight Preparation**, select the applicable category and enter occupants, baggage and tank quantities for the actual loading. Check each displayed unit, including unusable fuel, and correct missing or invalid fields. Review the mass limits, CG and envelope chart and all notifications. An empty optional seat is different from an occupant with missing mass. The all-usable-fuel-burned endpoint is not the trip arrival point or a landing-suitability assessment. With several burn sequences the chart labels each sequence path and shades a hatched burn-down region around all of them. The region is convex, may cover positions no sequence reaches, and never decides a limit exceedance; only the sequence paths do. Changing loading, category or aircraft updates or invalidates dependent results.

## 3. Plan fuel or electric energy

For a combustion aircraft, choose a manual fuel planning mode. Duration-based planning uses explicit average consumption, trip duration and reserve; it assumes constant consumption and provides no regulatory reserve default. Direct trip fuel accepts a fuel mass without duration-based endurance or reserve budgeting. Available fuel excludes unusable fuel and category-unavailable tanks. Enter valid current loading first. Check the displayed trip arrival mass, remaining fuel and any reserve warning; the estimate is not a landing verdict. Trip arrival CG requires supported tank geometry and, for multiple available tanks, an explicitly selected complete named burn sequence. If unavailable, read the reason rather than assuming a CG. Fuel masses show kg with one decimal, rounded conservatively: usable and remaining fuel and margin down; trip, reserve and required fuel, shortfall and aircraft masses up. Endurance in minutes is rounded down. A positive mass below 0.1 kg shows as `<0.1`.

For an electric profile, enter available energy and average power, and trip duration for the trip budget. The displayed endurance and reserve margin are estimates. Electric and combustion planning inputs are saved locally per aircraft and restored when that aircraft is loaded, including after reopening or reload; a saved burn sequence is restored only if still available. An aircraft without a saved draft starts unconfigured. Review restored inputs and results; they are validated again.

## 4. Weather, runway and performance

Weather can retrieve METAR and TAF on request when online and offers selected forecasts and manual entries. Check station, observation or issue time, validity, source and warnings. Reports may be missing, stale or unsupported. These services and model forecasts are situational aids, not official briefings; obtain required information from authorised sources. Choose values explicitly when offered, and check any automatically presented unverified observation fallback. Manual entries remain possible offline.

In Performance, enter temperature and either pressure altitude directly or select the QNH and field-elevation method. Enter and save a **manual runway** with its declared TORA, LDA, elevation, surface and units as applicable. Numeric entries in Performance and Weather accept one decimal comma or point; repeated or mixed separators are rejected. For pressure altitude, elevation, mass, QNH in hPa, obstacle height or distance and runway distances, `1,200` is rejected as ambiguous, so enter `1.2` or `1200`. It is a pilot declaration, not an airport-validated record. Declare whether the runway heading and a manual wind direction are true or magnetic; retrieved METAR, TAF and model wind is true. Differing references are converted only with a magnetic variation you enter (unverified; there is no built-in value). Otherwise the advisory wind components are marked as calculated with unreconciled references. A METAR gust (not below the mean wind) is kept with the copied or used METAR wind, labelled retrieved and unverified, and compared with the stored gust limit only; a gust you type replaces it, and any change of wind clears it. Gusts never change performance. Obstacle gradient is geometry only and does not establish obstacle clearance.

Takeoff uses current valid M&B takeoff mass; landing uses the valid trip-arrival mass from fuel planning. Missing inputs can leave one phase unavailable. Review table distances and available corrections against the aircraft manual. Raw table distances are uncorrected. Corrections and runway comparisons depend on supported sources and inputs; a partial comparison cannot establish runway fit. Pilot-supplied corrections and weather-derived values need verification. Estimated gap-filled or extrapolated distances are marked **ESTIMATED**; manual values take precedence where supported. Extrapolation requires explicit acknowledgement for the current inputs and may be blocked outside supported limits. Acknowledgement is not an operational approval.

## 5. Warnings, units and briefing

Read and resolve input errors and critical warnings before relying on any result. Warnings identify conditions needing attention; acknowledgement does not make data correct or replace pilot judgement. Draft, expired or unattributed profile data and applicable external values may be marked unverified. The briefing marks affected values **[UNVERIFIED]** and estimated performance values **ESTIMATED**. Check the displayed provenance and assumptions, including any low-margin or incomplete-correction warning.

Choose units alongside the relevant entries and check the units shown with every result. Performance defaults include hPa for QNH, ft for pressure altitude and field elevation, and m for runway distance; supported selectors retain their explicit units. Wind speed accepts kt, km/h, mph and m/s; QNH accepts hPa, inHg and mmHg. Changing a unit converts the entered number, and the 950–1100 hPa warning applies to the value converted to hPa. Source-table units can differ from display units: review both before verification.

Open **Briefing Pack** when it is available. Review the current snapshot and warnings; acknowledge unverified data or low safety factor when prompted, or return to correct the inputs. Print with the browser or download the locally generated PDF. Changes to preparation invalidate an open snapshot: reopen and review it before printing or downloading. The pack is a record of the current preparation, not a flight release. An optional student handover label does not record instructor approval.

## 6. Offline and local data

Load the app online first so the production app is cached, and keep the aircraft on the device. Then cached preparation and briefing print/PDF can work offline. Weather retrieval needs connectivity; offline use cannot obtain a fresh remote safety-version check. Aircraft profiles, session data and preferences are stored in the browser on this device; clearing browser storage can remove them. Export backups before clearing data or moving devices. Cloud sync is not currently available.

## 7. Notification reference

Notifications show a code. The table lists every code the app can show, with its meaning, when it appears and what you can check. Severity is part of the code (CRIT critical, ERR error, WARN warning, INFO information). A notification does not make a result correct or approve it; compare with the aircraft's POH/AFM and official sources.

| Code | Meaning | When it appears | What you can check |
| --- | --- | --- | --- |
| `CRIT-MB-001` | CG outside the aircraft envelope | The calculated CG lies outside the envelope defined in the profile. | Loading, arms and the envelope in the profile against the POH/AFM. |
| `CRIT-MB-002` | Maximum takeoff mass exceeded | Total mass exceeds the profile's MTOM. | Occupant, baggage and fuel masses and units; the MTOM in the profile. |
| `CRIT-MB-003` | CG migration leaves the envelope during fuel burn | The CG trend line or burn-down region exits the envelope at any point. | Tank loads, the burn sequence and the envelope chart. |
| `CRIT-MB-004` | Maximum zero-fuel mass exceeded | The zero-fuel mass exceeds the profile's MZFM. | Non-fuel loading and the MZFM in the profile. |
| `CRIT-PF-002` | Runway insufficient for the required distance | The operational required distance exceeds the available distance (TORA or LDA). | Declared runway values, table distances, corrections and the safety factor. |
| `CRIT-SYS-001` | No valid weighing report | The aircraft profile has no weighing report that is valid today (UTC), or several share the latest valid-from date. A report entered in advance is not used before its valid-from date. | The aircraft's weighing reports in Fleet. |
| `CRIT-SYS-002` | Calculation failed unexpectedly | The mass and balance calculation raised an unexpected error. | Inputs and profile data; correct them and retry. |
| `CRIT-UI-001` | Unverified data present | Save or Export is used while the profile's verification is not current (draft, unattributed or expired), or the Briefing Pack contains values marked [UNVERIFIED]. These actions stay blocked until you acknowledge it. | The profile's verification state and any [UNVERIFIED] values; verify the profile after checking the data, or return and correct. In the Briefing Pack confirmation, **Review unverified data** lists each [UNVERIFIED] value with unit and source; reviewing does not acknowledge. |
| `CRIT-UI-002` | Low safety factor | Briefing Pack print or PDF export is used with a safety factor below the greater of the POH minimum and the baseline (takeoff 1.25, landing 1.43). These actions stay blocked until you acknowledge it. | The selected safety factor and the factor in the POH/AFM; or return and correct. |
| `CRIT-WX-001` | Wind or gust exceeds a stored limit | A wind or gust component exceeds a stored Limit value. | Wind inputs and reference direction; the limit and its source in the profile. |
| `ERR-SYS-001` | Input validation failed | An input fails validation. The message names the field or tank and the reason. | The named entry, its unit and valid range; fuel tank loads below unusable fuel. |
| `INFO-AC-001` | Aircraft profile skipped when loading | A stored profile could not be migrated or read and was skipped, not deleted. | The message detail; re-import the profile from a backup if needed. |
| `INFO-SYS-001` | Update available or saved session not restored | A new app version is detected and offers a reload, or saved preparation data was not restored (newer app build or corrupt data). | Reload when ready; re-enter the preparation data if it was not restored. |
| `WARN-AC-001` | Duplicate registration | The registration already exists in your fleet. | The registration of each profile. |
| `WARN-AC-002` | Draft profile in use | A calculation uses a draft, unverified profile. | The profile against the POH/AFM, then verify it in Fleet. |
| `WARN-FE-001` | Insufficient fuel for the planned flight | The planned flight time including reserve exceeds the calculated endurance. | Trip duration, consumption, reserve and available fuel. |
| `WARN-FE-003` | Electric energy below the reserve floor | The estimated remaining energy after the trip is below the aircraft profile reserve floor. | Available energy, average consumption and trip duration. |
| `WARN-FE-004` | Electric energy below the reserve floor after added reserve | The estimated remaining energy after the trip and your added reserve is below the reserve floor. | Added reserve duration and the trip inputs. |
| `WARN-FE-002` | Unknown fuel type | A tank's first permissible fuel type is missing or not recognised; a conservative fallback density is used. | The permissible fuel type in the profile and the resulting fuel mass. |
| `WARN-MB-005` | Station limit exceeded | A station's load exceeds its defined limit. | The named station's load and unit against the profile limit. |
| `WARN-PF-001` | Unverified obstacle data in use | A pilot-defined obstacle is active. | The obstacle's distance and height against official sources. |
| `WARN-PF-002` | Safety factor below the recommended minimum | The selected safety factor is below the greater of the POH-mandated factor and the baseline (takeoff 1.25, landing 1.43). | The selected safety factor and the factor in the POH/AFM. |
| `WARN-UI-001` | Input outside the standard range | QNH outside 950–1100 hPa, temperature outside −40–50 °C, or another input outside its standard operational range. The message names the input. | The entered value and its unit. In Performance, a QNH or temperature warning can be confirmed as intended; the confirmation covers that value and aircraft only, is not saved, and the warning stays active. |
| `WARN-UQ-001` | Occupant station has zero mass | A required occupant station has a mass of zero. The message names the station. | Whether the station is occupied; the entered mass. |
| `WARN-WX-001` | Wind or gust exceeds a demonstrated limit | A wind or gust component exceeds a stored Demonstrated limit value. | Wind inputs and reference direction; the limit and its source in the profile. |

Electric Flight Prep energy, power, trip and reserve entries are saved in the local aircraft draft and included in handover files. Restored entries must be checked; results and acknowledgements are not saved. Clearing the draft removes these entries.
