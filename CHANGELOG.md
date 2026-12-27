# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.11.0] - 2026-12-27

### Added

- Cross-country flight: departure, destination and optional alternate with conditions entered once per aerodrome; pressure altitude, wind component and slope follow from them.
- Landing at destination and alternate with the arrival mass against LDA, for each saved runway direction or the runway in use.
- English/Deutsch switch for the whole app, its messages, the Briefing Pack and the CG chart, with decimal comma in German.
- Enter POH performance tables, wind, surface and slope corrections, climb table and climb speed once per aircraft.
- Obstacles are entered once per saved runway; the aircraft's ESTIMATED height at each obstacle is shown without a verdict.
- The aerodrome library keeps every saved aerodrome, grouped with its runway directions; add the opposite direction in one step.
- Load, Fuel and Takeoff & landing show their Summary answer next to the inputs.
- Plan return flight swaps the aerodromes, keeps the load and fills the tanks with the estimated arrival fuel for you to confirm.
- Get the weather of every aerodrome in one tap: proposals fit the planned time, TAF wind is marked as forecast, METAR values as observations, and replaced typed values are named.
- With several forecast winds, each runway direction uses the least favourable one, and wind limits are judged on all of them.
- Taxi and run-up fuel counts in the fuel need and lowers takeoff and landing mass; the mass before taxi is checked against an optional maximum ramp mass, else MTOM.
- Save all your data in one file and restore or add it on another device, with a choice per conflict; phones use the share sheet, and organization workspaces offer it too.
- Fleet and Privacy show whether the browser keeps the data, when the last copy was saved and whether data changed since; the app asks once for persistent storage.

### Changed

- Flight Prep follows the pilot's order and answers load, fuel and runways as value, limit and difference; the overall status card is gone and a complete flight opens on its answers.
- The Briefing Pack opens with the same three answers on page one; loading, derivations and sources follow in an appendix.
- Required and declared distances are shown even when headwind, downhill slope or a dry paved surface is not credited, and with pilot-entered corrections.
- A new preparation starts as a cross-country flight; a local flight is an explicit choice.
- Each value is shown once; derived values appear as text with overrides closed, and rarely used tools move to More tools.
- On phones the first input is on the first screen, Summary and Briefing Pack share one bar, and one aerodrome's conditions fit one screen.
- The point with all usable fuel burned is labelled "tanks empty" instead of landing; aircraft profiles accept an optional maximum landing mass.
- The geometric obstacle gradient and its warning are removed; an obstacle entered per flight is offered for saving with the runway.
- The forecast tool takes station and time from the flight; another aerodrome drops the values retrieved for the former one, typed values stay.

### Fixed

- An overloaded or out-of-CG flight opens on its answers and names the exceeded values instead of "missing".
- Takeoff and landing use each aerodrome's saved runway reference, variation and level slope; a missing value is named and linked.
- The fuel comparison includes the planned alternate fuel and no longer shows a second surplus without it.
- Direct trip fuel asks for a reserve before any fuel surplus; reserve and optional extra fuel count in both planning methods and in every fuel answer.
- A landing distance or ground roll that lacks a required correction is shown as missing instead of fitting the runway.
- The Briefing Pack appendix states the entered wind reference and slope and no longer calls shown comparisons unavailable.
- German words the surplus, runway conditions, wind, weather, dates and decimal numbers correctly.
- Verifying an aircraft keeps its stored preparation.
- A tank above its limit or a half-typed load no longer drops the saved loading on reload; the tank is shown against its limit.
- Long aircraft names no longer widen the Fleet page on phones, and verification dates follow the language.

### Engineering

- Update dependencies and GitHub Actions.

## [0.10.0] - 2026-12-16

### Added

- Offline-first fleet sync behind `VITE_SYNC_API_URL`: opt-in per workspace, field-level merge, organization-wins conflicts, revalidation of every record, visible conflict notices.
- Add OIDC sign-in (Authorization Code + PKCE) and a personal workspace behind `VITE_SYNC_API_URL`; public builds show no sign-in.
- Organizations with Admin, Fleet Admin and Member roles, isolated workspaces and a read-only organization fleet in the app, usable offline (sign-in required).
- Publish one aircraft by share code after a preview of the minimised payload, and import a code as an unverified draft; codes expire (default 7 days) and can be revoked (sign-in required).
- Fleet Admins and Admins can add, edit and delete organization aircraft in the app (sign-in required); refused or outdated changes leave the device copy unchanged. Members stay read-only.
- Create an organization and, as its Admin, manage members (add by email, change role, remove) in Settings; the last Admin is protected (sign-in required).
- Save, list, reopen, update and delete your own flight plans in an organization workspace; results are calculated again on opening (sync build, sign-in required).
- Aircraft exchange files can be signed by organization admins and fleet admins; imports check the signature against organization keys and refuse changed or untrusted files.
- Stored fleet records and the saved session carry an integrity seal; changed records are reset to Draft and a changed session is discarded.

### Fixed

- Serve updated aircraft profiles explicitly as JSON.

### Engineering

- Re-run the release audit on the v0.9.0-beta tag; v1.0.0 is not planned and needs CEO validation.
- Add the `backend/` workspace package (Fastify, PostgreSQL, SQL migrations), the shared `@aerodash/schema` package, a compose dev stack and a CI integration job.
- Document the backend/sync architecture (ADR-017), split the ADR-014 gate into development and operation, and add the processing/deployment record with hosting options.
- Pin all GitHub Actions to commit SHAs; CI fails on unpinned `uses:` references.
- Netlify deploys `develop` again after green CI, retries transient gate failures and an hourly watch opens an issue when a branch head is not published.

## [0.9.0-beta] - 2026-12-13

### Added

- Contextual help (EN/DE) for the Fleet wizard model selector, profile status, backup restore and performance table import.
- Contextual help (EN/DE) for the unverified-data dialog and for saving and opening a handover file.
- Contextual help (EN/DE) for Performance POH wind, surface, slope and correction-order inputs.
- Contextual help (EN/DE) for Mass & Balance result columns, unit selects and correction-source verdicts.
- Contextual help (EN/DE) for Weather temperature, wind, QNH and forecast location inputs.
- Device test checklist with results tables and a PAG feedback summary for the v0.9.0-beta device run.
- English/German switch on the disclaimer gate and a disclaimer section on the About page; the choice is stored locally.

### Engineering

- Document the v1.0.0 deployment, update, floor and rollback concept.
- Document the UX density reference and agent-owned release flow.
- Journey evidence: UJ-STRESS-004..007 scenarios for aft-CG load, hot-and-high warning, upper-axis extrapolation and offline reopen; V&V report lists no failing in-scope journey.

## [0.7.8-alpha] - 2026-12-13

### Added

- Contextual help (EN/DE) for the Performance base distances and the manual wind component and gust results.
- Briefing Pack dialog explains print vs. PDF, unverified marking, the handover copy and the disabled button in folded EN/DE help.
- Contextual help (EN/DE) for the instructor counter-sign panel (role, name, decision file, in-person key comparison) and the instructor notes form (result, author, note).
- Mass & Balance aircraft and certification category selects have contextual help in English and German.
- Manual wind component references, magnetic variation, variation direction and gust speed have contextual help in English and German.

### Changed

- Touch reachability audit covers the Performance card and page with folds opened; the Weather forecast wind unit select no longer crowds the wind speed input.
- Fleet editor Operating Cost section has information icons (EN/DE) for the hourly cost and fuel included; the visible hint is shortened.

### Fixed

- Fleet wizard and editor controls meet the 44 px touch target on phones, and the sticky wizard step indicator no longer covers fields.
- Component-level 44 px touch-target checks cover Trip Time helper, Correction source, Unit preferences, Result summary, Mass & Balance view, Training review, Annotation panel and Weather verify; session banner buttons now meet 44 px.

### Engineering

- Run the dark-mode theme audit in CI on iPhone 13 WebKit and Pixel 7 emulation.
- Extend responsive and dark-mode coverage for electric energy, performance results, and training panels.

## [0.7.7-alpha] - 2026-12-12

### Added

- Contextual help (EN/DE) for the trip time helper, the unit preferences and the manual configuration select.
- Add contextual help for the Performance profile select, lookup mass, table ranges and weather verification.
- Contextual help for reviewing imported Fleet performance tables in English and German.

### Changed

- Interactive controls on computation screens keep at least 8 px apart (steppers, info buttons, links); the touch audit now fails on closer pairs.

### Fixed

- CG envelope chart and unverified-export gate now use theme tokens, so both follow light/dark mode.
- Error, info, muted and undo-toast colours now follow the dark theme; a unit test rejects `var()` references to undefined tokens.
- Preserve the chosen theme before first paint when reopening the app online or offline.

### Engineering

- Verify contextual help does not overlap controls at supported screen widths.
- Touch reachability audit now covers Mass & Balance loading, Fuel & Endurance, Weather and the Briefing Pack at 390 px and 1440 px.
- The adjacent-spacing audit now also covers controls in fixed dialogs (Briefing Pack) and pairs of fixed bars with scrolled content.
- Touch reachability audit also runs in WebKit (iPhone 13) in CI.
- Touch reachability audit also runs with the Pixel 7 Android Chrome profile in CI.
- Dark-mode theme audit now fails on axe colour-contrast violations and CG chart marks below 3:1 on the main screens.
- Detect clipped text in flight preparation and briefing layouts at narrow and desktop widths.
- Theme audit covers the unverified-data dialog, info popover, undo toast and Briefing Pack No-Go status in both themes.
- Pilot Advisory Group session kit: protocol, severity scale, usability feedback form and summary template for v0.9.0-beta.

## [0.7.6-alpha] - 2026-12-12

### Added

- Fleet profiles explain source units, reference datum, station arm, passenger weights and sign-off with contextual help.
- The EN/DE user guide covers New preparation with undo, theme, language and the error screen.

### Fixed

- Weighing report fields stack on narrow screens so date values are no longer clipped; Fleet list, wizard and editor are checked at 320–1024 px.
- The header connectivity popover stays inside the screen at 320 px; Help, Home, About, Privacy and Contribute no longer scroll sideways at 320–1024 px.

### Engineering

- User journey UJ-H-001 links to its browser evidence.

## [0.7.5-alpha] - 2026-12-11

### Added

- The Briefing Pack shows the retrieved METAR and TAF text with station and time, marked unverified and labelled stale when outdated.
- Flight Preparation offers "New preparation": one confirmed action clears loads, fuel or energy, weather, performance and wind entries for the loaded aircraft, with a short undo (#1597).
- The EN/DE user guide and notification reference open in the app, offline, from Home and About (#1601).
- The Briefing Pack shows the overall advisory status (No-Go or Caution), unavailable assessments and the not-flight-approval text, with German help for the summary.
- English and German help for pressure altitude and density altitude on the Performance calculation basis.
- Loading envelope chart and burn-down region: EN/DE help on the chart, excluded from print and PDF.
- Flight Preparation explains demonstrated versus limit wind next to the wind-limits summary, in English and German (#1618).
- Student and instructor can submit, counter-sign or return a flight preparation by exchanging files offline; any later change shows it as not approved.

### Changed

- Weather now checks temperature, wind, gust and QNH at the field where they are typed.
- Performance and Briefing Pack show temperature, density altitude and performance masses in the selected units.
- Weather help texts are now available in German as well as English.
- Opened weather-input help is no longer crossed by the form border.
- Runway source, ASDA, field elevation, pressure-altitude and fuel-planning help is available in German as well as English.
- The Fuel & Endurance card shows each fuel warning once, in the warnings block below the results; affected rows keep their warning marker (#1627).

### Fixed

- A rendering error shows an Application Error screen with Restart instead of a blank page; no earlier result stays visible and saved data is kept.
- Spoken names of home cards, connectivity status, help link and pinned Flight Prep headers now include their visible text, so voice control and screen readers match the screen.

### Engineering

- The data-constants registry drift-checks the Performance safety factors, extrapolation limits, FSM 3/75 rows, density altitude and distance estimation; values unchanged.
- CI scans the main screens with axe in light and dark at 390 and 1440 px and fails on serious or critical violations.

## [0.7.4-alpha] - 2026-12-11

### Changed

- Performance puts the aircraft profile selection first with a one-line introduction, so it is reachable without scrolling on a phone.
- Performance folds the supported table ranges, opening them for an out-of-range entry; identical ranges show once as "All four tables" there and in Flight Prep.
- Pressure altitude from QNH and field elevation asks once for missing values, and offers to copy the runway elevation only when a saved runway exists.
- Flight Prep Performance names a missing takeoff or landing table, and both accepted phases when a profile has neither.
- Flight Prep Performance keeps "Uncorrected table distances" closed until a distance is computed; the pressure-altitude source prompt is shorter.
- Fleet shows the POH performance-table help as a closed fold, opened for a selected or only aircraft without tables.
- Fleet performance-table review states identical unit contract, extrapolation rule and source reference once, with a shorter introduction.
- Instructor notes show the entry form and its explanation only after "Add instructor note" (or "Edit") is pressed.
- Flight Prep Weather shows "Clear weather inputs" only while there is something to clear, and no station hint before the first request.
- Number input, calculation-block and tank messages use plain pilot language, without the word "finite" or internal codes.

### Fixed

- Flight Prep states the unavailable takeoff mass reason and an invalid tank-load reason once instead of repeating them.
- Help toggles in Flight Prep Performance and Fuel sit beside their line, legend or field label instead of on a row of their own.
- Help toggles draw the info icon themselves, so it no longer shows as an empty box on devices lacking the font glyph.
- Mass & Balance station stepper borders end at the last button instead of enclosing empty space.

## [0.7.3-alpha] - 2026-12-10

### Added

- Choose litres or US gallons as fuel volume preference: it sets the unit of an empty fuel entry and adds bracketed volumes in the Fuel card and Briefing Pack.

### Changed

- Performance asks for wind and slope in one block and states the values used once while takeoff and landing match.
- Performance combines takeoff and landing corrections and safety factors in one fold; wind-limit alerts now appear before the rounding guidance.
- Performance states the Mass & Balance, temperature and wind gaps once each, folds table ranges, and drops repeated aircraft and pressure-altitude lines; a Draft profile stays marked.
- The Manual runway card no longer lists stored airport source records; they remain on the Airport page.
- Weather takes the station once for METAR and TAF, shows one station row and one empty-state line, and places temperature, wind speed and QNH units beside their fields.
- Weather folds the optional forecast for flight time and the manual wind components; they open when you have entries or a wind-limit notice applies.
- The Fuel card shows usable fuel, unusable fuel and density in one line and folds the trip time helper and a single, shorter help text.
- Folded instructor notes in Mass & Balance and battery assumptions in Energy, and shortened unit labels, help toggles, correction sources and wind-limit texts across Flight Prep.

### Fixed

- Keep the pasted-METAR field clear of the bottom bar when it gets keyboard focus on a phone.

## [0.7.2-alpha] - 2026-12-09

### Added

- Estimate the takeoff ground roll for snow on grass (FSM 3/75) once you state snow rather than ice and enter its type and depth.
- Explain runway and performance estimates with English and German contextual help.

### Fixed

- The Briefing Pack marks typed performance and wind inputs, and results derived from imported loading, `[UNVERIFIED]` inline even with a verified profile (#1453).
- A typed wind-panel runway heading or applied magnetic variation now asks for the unverified-data acknowledgement before save, export and print (#1453).
- Flight Prep summary now lists Performance out-of-range (`WARN-UI-001`) and extrapolated-data (`WARN-PF-004`) warnings while they apply.
- Show Performance input validation failures on the Performance screen.

## [0.7.1-alpha] - 2026-12-07

### Fixed

- JSON export, handover save and Briefing Pack require acknowledgment of unverified runway, weather, energy, fuel-plan and pilot-typed values and imported loading, even with a verified profile.
- The Briefing Pack PDF keeps €, œ and the other Windows-1252 characters instead of printing `?`.

### Engineering

- Update release-it to version 21.

## [0.7.0-alpha] - 2026-12-07

### Changed

- Milestone release for the Digital Briefing Pack, delivered in earlier alphas; it adds no new features since 0.6.0-alpha.

### Fixed

- Briefing Pack: unverified energy values and pilot-entered corrections now need acknowledgment, and any unverified value adds the unverified-data disclaimer.

## [0.6.0-alpha] - 2026-12-07

### Added

- **Verify per field:** confirm saved manual runway fields and copied weather values one by one; drafts keep the status and the Briefing Pack shows the runway fields' status.
- **Density altitude:** Performance shows it and raises a persistent warning from 5000 ft, also listed in the Briefing Pack.

### Changed

- **ICAO indicator:** manual runways need a valid location indicator or an explicit "No ICAO" choice with airport name; saved records are migrated and weather matches by ICAO only.
- **Wind limits:** a "Wind limits not checked" advisory appears in Wind and the Briefing Pack when stored limits cannot be compared.
- **Shorter Performance card:** runway details, manual runway entry and safety factor stay folded until they hold a value.
- **Updates:** the update notice can no longer be dismissed, and builds older than 0.6.0-alpha are blocked once they see the new minimum version.

### Fixed

- Fuel entered by volume is no longer converted with the first fuel type when a tank permits fuels of different density; Mass & Balance and fuel results are unavailable and name the tank.
- Aircraft with unsupported source units are rejected on import and save; stored ones are flagged unusable instead of being read as kg or m.
- Weather retrievals stop after 15 s or above 2 MB and report that retrieval failed.

### Security

- The hosted app sends stricter browser security headers and no longer answers data-file addresses with the app page.

### Engineering

- Add a journey evidence report, blocking releases from v1.0.0, and a v1.0.0 production-build audit with its open findings.

## [0.5.2-alpha] - 2026-12-06

### Engineering

- Update the affected build-time matcher dependency to its patched version.

## [0.5.1-alpha] - 2026-12-06

### Changed

- Allow pilots to dismiss update notices and verify INFO banner rendering.
- Flight Prep takes temperature and wind once in Weather; Performance shows the used values and source, with optional overrides that stay open while active (#1386).
- Flight Prep Weather, TAF and Fuel show fewer fields and less text: optional inputs and report details are collapsed, explanations moved into help (#1387).
- Flight Prep shows Weather before Performance, keeps export, handover and optional runway distances collapsed, and pins scrolled-past sections in one compact row.
- Performance and manual runway keep correction factors, obstacle, raw distances, units, sources and notes collapsed until needed; a section with an entry opens itself.

### Fixed

- Load station mass fields on phones are styled again and keep the + and +5 steppers on screen.

## [0.5.0-alpha] - 2026-12-04

### Added

- **Overall status:** Flight Preparation shows No-Go for critical and Caution for warning-only notifications, including wind limits; it never shows Go and is no flight approval.
- **Arrival CG:** the estimated trip arrival is marked separately on the CG envelope chart and in the Briefing Pack.
- **Arm unit:** declare the POH arm unit (m, in, ft) in Fleet; changing the mass or arm unit on entered values needs confirmation and converts nothing.
- **Rejected entries:** invalid Performance entries, including the wind gust, appear as errors in the shared notifications.

### Changed

- Obstacle warnings stay at the obstacle entry; safety-factor and wind-limit alerts can be dismissed until they change and remain in the Briefing Pack.

### Fixed

- Briefing Pack loading quantities, arrival CG in metres and an Empty CG derived from moment show consistent decimal places.
- The fuel card and Briefing Pack show trip fuel burned and trip plus reserve fuel in the selected fuel volume unit.

## [0.4.0-alpha] - 2026-12-04

### Added

- **Performance tables:** import POH takeoff and landing tables in Fleet, review every point and look up ground roll and distance over 50 ft from mass, pressure altitude and temperature.
- **Pressure altitude:** enter it directly in ft or m, or derive it from QNH and field elevation.
- **Corrections:** wind, surface and slope from the supplied manual; otherwise FSM 3/75 estimates or pilot-entered multipliers, always marked ESTIMATED or unverified.
- **Safety factor** per operation (manual, EASA, short field, custom) with a warning below the recommended minimum.
- **Bounded extrapolation:** up to 10 % beyond a table with a 20 % penalty after acknowledgment, blocked beyond; a missing distance over 50 ft is estimated from ground roll.
- **Runway comparison:** offline manual runway (TORA, TODA, LDA, ASDA, surface, slope, source dates) compared with corrected distances, margin in m and %, insufficient-runway alert.
- **Recent airports:** the five last manual aerodromes with their declarations, search, filters and date checks, offline; AIRAC cycle age of each declaration.
- **Obstacles:** optional height and distance with geometric gradient and a persistent unverified warning; clearance is not calculated.
- **Wind:** component aid, gust components and comparison with the aircraft's demonstrated and limit wind values.
- **Fuel & Endurance:** endurance and reserve from usable tank loads; trip by time and consumption or direct trip fuel in kg, lb, L or US gal; trip-time helper.
- **Arrival mass and CG:** landing mass through Mass & Balance, arrival CG for fixed-arm and lookup tanks and named burn sequences, burn path checked against the envelope.
- **Electric aircraft:** manual energy and reserve budget with endurance to depletion and to the reserve floor.
- **Go/No-Go summary:** all active warnings and unavailable assessments in one Flight Preparation summary.
- **METAR and TAF:** retrieval with source, time and expiry; explicit copy of wind, temperature, QNH and gust as unverified; wet or soft-ground suggestions with pilot override.
- **Model forecasts:** global, DWD ICON and US hourly forecasts for time and place, from surface wind to winds aloft, clouds, precipitation and freezing level.
- **Weather once:** weather entered or copied in Weather is reused by Performance; manual forecast entries keep their source and validity times.
- **Briefing Pack:** preview, print and PDF of M&B, load chart, fuel, weather, runway and performance with warnings, unverified markers and disclaimers.
- **Handover and notes:** unsigned local handover file, unapproved student copy with review block, local instructor notes on results, JSON export of the preparation.
- **Demo copy:** what-if changes to loads, fuel and performance inputs that restore the saved plan unchanged.
- **Profile sign-off:** verification with date, initials and POH revision, expiring after 90 days or a weighing-report change; draft and expired profiles need acknowledgment.
- **Fleet editor:** checklists, operating cost, passenger profiles, wind limits with unit, units on every mass, arm and moment, empty CG from moment, help in English and German.
- **Unit preferences:** mass, arm, temperature, pressure, pressure altitude, wind speed, fuel volume, distance and runway distance; calculations are unchanged.
- **Privacy:** optional app lock (hides, does not encrypt), fleet backup restore, data copy and erasure, German privacy notice.
- **App:** first-launch disclaimer, About view with version and release date, fuel and performance drafts restored per aircraft after reload.

### Changed

- Results round conservatively: required values up, available values, margins and remaining fuel down, one decimal.
- All numeric entries accept a decimal comma; an ambiguous `1,200` is rejected and both readings are named.
- One notification service: WARNING dismissible for the current view, CRITICAL flashing (static with reduced motion) and not dismissible.
- Briefing Pack output hides internal warning identifiers.
- Touch targets are at least 44 px on narrow screens in Fleet, Flight Prep, Briefing Pack, Privacy and Contribute.
- Leaving the aircraft wizard or editor with unsaved changes opens an in-app dialog.
- New AeroDash logos; page logos transparent, installed app icons opaque.
- The unsourced 98 % "approaching limit" cue in Mass & Balance is removed.

### Fixed

- Imperial envelopes and arm tables (lb·in, lb·ft) are converted correctly in calculation, chart and print.
- Lookup fuel tanks are calculated from their moment tables; loads below unusable fuel are blocked visibly.
- Cleared or malformed Fleet entries are flagged and block saving instead of becoming 0.
- Weighing reports are not used before their valid-from date; validity is re-checked after UTC midnight.
- METAR values come only from the observation, never from a trend; variable wind is not applied.
- The minimum safe version is enforced offline.
- Mass & Balance entries survive switching aircraft and reloading.
- Dialogs keep keyboard focus, deep links reload, Fleet delete works after the iOS swipe-back.
- The empty-seat warning no longer fires for empty baggage stations.

### Security

- The minimum-safe-version request sends no Referer header.
- Logs cannot carry pilot input; production builds refuse telemetry logging.
- Patched vulnerable transitive dependencies.

### Engineering

- CI: one required gate, per-file P1 coverage, mutation score gate of 70, offline, mobile and light/dark browser checks.
- Requirements rewritten as atomic EARS obligations with test evidence; trace registries and trace-only gates removed.
- Airport source contract with synthetic data only; OurAirports, openAIP, LVNL and ENAIRE assessed, no operational dataset integrated.
- Changelog fragments in `changelog.d/`; release versions from release branch names.

## [0.3.0-alpha] - 2026-05-24

### Added

- Aircraft fleet CRUD persisted in IndexedDB with ICAO registration validation and duplicate detection (REQ-AC-001..003, closes #144, #156)
- Draft / Verified profile FSM with immutable versioned snapshots; selecting a Draft profile prepends `WARN-AC-002` to Mass & Balance results (safety-critical, REQ-AC-005, H-011, closes #145, #157)
- Manufacturer / model / ICAO catalogue selector with manufacturer-filtered model dropdown, ICAO auto-fill, and reverse lookup; versioned `aircraft-model-catalogue.json` with stable row IDs (REQ-UI-001..004, closes #146, #158)
- Passenger profiles with standard weights wired into load inputs (REQ-AC-006, REQ-UI-006, closes #147, #159)
- Aircraft profile import from `.aerodash.json` exchange file and download from fleet list as round-trip-safe export; canonical exchange-file format spec (REQ-AC-004, closes #148, #160)
- Supplementary aircraft profile fields: `costPerHour`, `fuelCostIncluded`, reference datum, checklist scaffold; fully-typed `performanceProfiles` with `flightPhase` enum and up to 1000 `PerformanceDataPoint` entries (REQ-AD-006/007/008/009/010, closes #149, #161)
- Native battery-electric aircraft support: `powertrain` discriminator, `batteryPack` sub-entity (usable energy, reserve floor, optional voltage / chemistry) with Zod cross-field guards, dedicated wizard step, "Energy & Endurance" labelling on M&B view, Pipistrel Velis Electro shipped in catalogue; powertrain locked in editor; Battery Pack accordion section in editor (REQ-AD-020/021/022, ADR-009, closes #225)
- 5-step aircraft creation wizard at `/fleet/new`: Identity → Certification & Envelope → Weighing Reports → Load Stations → Review & Save; forward-lock validation, dirty-route guard, Draft save (REQ-AC-001, REQ-UQ-003)
- Accordion-style aircraft profile editor at `/fleet/:id/edit` with Identity, Certification & Envelope, Weighing Reports, Load Stations sections; sticky Save footer; saving a Verified profile creates a new Draft snapshot via `editVerifiedProfile()` (REQ-AC-001, REQ-AC-005, REQ-AD-001..014, REQ-AD-018, REQ-AD-019)
- Per-load-station allowable-categories selector and burn-sequence editor on fuel tanks (REQ-AD-005, REQ-AD-012)
- Reusable `DecimalInput` component (`type="text" inputmode="decimal"`, accepts `.` and `,`) applied to BEM, Empty CG, Arm, Operational Limit, Default Quantity, Unusable Fuel — resolves iOS Safari decimal-entry defect
- Mass & Balance fuel slider per station: capped at unusable (min) and operational limit (max); fuel density applied when tank unit is volume (P1 — 100 L AvGas now = 72 kg, not 100 kg)
- PWA Service Worker app-shell caching via `vite-plugin-pwa` and Workbox; full app shell loads and M&B completes with no network (REQ-SYS-001/002, closes #150, #162)
- `INFO-SYS-001` PWA update notification (in-session updates require pilot confirmation; cold-start updates apply silently, classified via `sessionStorage`) and minimum safe version gate that replaces `<RouterView>` with a full-screen blocked screen below `minSafeVersion` (REQ-SYS-005/006, H-019, ADR-007, ADR-316, closes #151, #163)
- SemVer + build date displayed in sidebar footer (`AppVersion.vue`); injected at build time (REQ-UI-013)
- `AircraftContext.schemaVersion` field for structured IndexedDB migration safety; ADR-008 defines forward-only migration contract (REQ-SYS-002, closes #154, #166)
- Active aircraft hot-swap mid-session without full page reload; M&B store fully detaches stale prior-aircraft data via `clearProfile()` on switch (REQ-AC-005, closes #153, #165)
- Session payload auto-save / restore: debounced `localStorage` persistence of M&B pilot inputs validated by `SessionPayloadSchema`; restored on page reload after fleet hydration; stale payloads (aircraft removed from fleet) discarded; `startWatching()` idempotent across remounts (REQ-SYS-013, closes #152, #164)
- Bilinear interpolation engine in P1 Safety Core for 2-D POH performance table lookups (mass × pressure altitude → distance) covering TOR / TOD / LR / LD with conservative boundary clamping; canonical algorithm contract document (closes #155, #169)
- Fleet-list row actions (Select / Verify / Download / Edit / Delete) as 44 × 44 px (≥48 × 48 px on mobile) icon buttons with distinct colour families and `aria-label` / `aria-pressed` / `sr-only` labels — meets WCAG 2.2 SC 2.5.8 AAA target size (REQ-UQ-003)
- Stacking compressed prep-card headers with smooth tap-to-open and sticky title pinned to top during scroll
- Teal palette, logo / favicon alignment, light / dark design system (closes #173)

### Changed

- Flight Preparation page reads aircraft from IndexedDB fleet (`useFleetStore` + `useActiveAircraftStore`) instead of hardcoded `AIRCRAFT_CATALOGUE`; empty-fleet "Add Aircraft" CTA, `[Draft]` suffix in dropdown, fleet-load Retry button; `<select>` constrained to its parent on narrow viewports (UJ-F-002, REQ-AC-001, REQ-MB-002)
- `FleetManagementView`: inline "Add New Aircraft" form replaced by a single "+ Add New Aircraft" button launching the wizard — the prior form silently created aircraft with unit-square envelope and `mtom: 1`
- `EnvelopeSection` component: certification-category editor with MTOM / MZFM / graph-type and 4–20-point envelope-polygon table; pilots can now enter real POH envelope data (was stubbed unit-square at creation) (REQ-AD-011, REQ-MB-001, H-005, H-006)
- `sourceUnit` field constrained to `kg` | `lb` dropdown (was free-text); `ownerId` removed from forms and system-generated via `uuidv4()` (REQ-AD-019); engineering-only requirement IDs removed from user-facing labels
- `fleetStore.editVerifiedProfile()` replaces the Verified record in place with the new Draft (same `id`) instead of inserting a duplicate row; REQ-AC-005 store-layer immutability still enforced via `VerifiedMutationError`
- CG Envelope Chart: migration-path arrowhead suppressed independently of the line (drawn whenever migration exists; arrowhead only when path ≥ 3× arrow length / 24 px); TOM label staggered above ZFM when within 12 px (electric aircraft frequently have ZFM = TOM = LM)
- M&B station controls: unit label above the field (no longer overlaying the input); fuel stations show unusable quantity and clamp min load; reset payload respects unusable-fuel floor and profile `defaultQuantity`; tank `defaultQuantity` promoted to `unusableFuel` on save
- Mobile portrait: chart + result summary flow below inputs (was sticky footer); station label stacks above stepper under 480 px so `+` is not clipped; iOS double-tap-to-zoom on buttons suppressed via `touch-action: manipulation`
- PWA update banner pinned to top; in-flow card header mirrored on pinned strips
- C182T Skylane ICAO type designator corrected: `C82T` → `C182` (aviation safety data correction)
- ADR-007 enhanced with versioning, update-path, and notification sections documenting the PWA update lifecycle
- Mass & Balance station input gains a coarse step and one-tap weight presets with a wider value field for gloved / turbulence use; destructive actions (delete aircraft, Reset Payload) now require in-app confirmation and offer a 5–10 s undo, with delete disabled for the active aircraft — replaces native `confirm()` via new shared `ConfirmDialog` / `UndoToast` components (release-audit UX-001/002/004, #293)
- `PRIVACY.md` "Current State" rewritten to describe the actual shipped storage surface — IndexedDB `aerodash-fleet`, `localStorage` session payload, `sessionStorage` cold-start flag; data is local-only and unencrypted (previously and incorrectly stated as "no persistent storage") (release-audit DP-001, #293)

### Fixed

- CG migration leaving the envelope during fuel burn-down now triggers the missing out-of-envelope warning (closes #120, REQ-MB-011, H-006)
- Input validation errors now highlight the affected input field (closes #119, REQ-UQ-003)
- CG-out-of-envelope vs MTOM-exceeded notification mismatch resolved (closes #118)
- Mass & Balance now normalizes arm, empty CG, moments, and the CG envelope to SI from each profile's declared units instead of assuming metres — corrects CG position and envelope membership for imperial-unit (in / lb) profiles (safety-critical, release-audit TECH-001/002, #293)
- Math core rejects non-finite (`Infinity` / `NaN`) inputs as invalid instead of returning a successful result containing `NaN`; a failed computation no longer renders "NaN" to the pilot (safety-critical, release-audit TECH-003/004, CS-002, #293)
- Unknown / unrecognized fuel types now fail closed with a warning instead of silently substituting a default density; fuel-type enum unified across profile schema, runtime context, and catalogue (`MOGAS` / `AVGAS` → canonical `MoGas` / `AvGas 100LL`) (safety-critical, release-audit TECH-010/011/013, CS-008/009/010, #293)

### Security

- Strict `Content-Security-Policy` meta tag added (`default-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`; `style-src` permits inline for Vue scoped styles) (release-audit CS-005, #293)
- Aircraft-profile import guarded by a 256 KB file-size cap plus MIME / extension checks before the file is read or parsed (release-audit CS-003, #293)
- Numeric profile fields constrained with finite + physical-range validation, blocking absurd magnitudes from reaching the math core (release-audit CS-002, #293)
- `vue-devtools` excluded from production builds and `DEBUG` / `INFO` console output suppressed in production builds (release-audit DP-016 / DP-011, #293)
- `serve` moved from runtime `dependencies` to `devDependencies` to shrink the install surface (release-audit CS-013, #293)

### Engineering

- `trace/` YAML registries populated for REQ-AC, REQ-AD, REQ-SYS, REQ-UI modules (91 milestone REQ refs across 5 implementation registries); CI Traceability Gate workflow (warn-only before v1.0.0); gate documentation in `TESTING.md` and `CONTRIBUTING.md` (closes #71, #170)
- Aircraft profile `status` canonical values lowercased to `draft` / `verified` with Zod normalization of legacy Title Case and IndexedDB v2 migration (ADR-010, closes #157)
- 40 canonical bilinear interpolation unit tests (VEC-TOR-001..015, VEC-TOD-001..004, VEC-LR-001..006, VEC-LD-001..005, VEC-EDGE-001..010) passing in CI P1 isolation
- Unit + integration tests: `fleet.repository.spec.ts` (UT-AC-STORE-034..047), `fleet.store.spec.ts` (UT-AC-STORE-048..067, 080..082), `active-aircraft.store.spec.ts` (UT-AC-STORE-068..083), `useSessionPersistenceStore` (16 tests), `app-version-blocked.spec.ts`, 11 AD core tests (UT-AD-CORE-050..060), editor component tests (UT-AC-VIEW-093, 100..164), `AircraftModelSelector` / `aircraft-model-catalogue` / `FleetList` / `ProfileStatusBadge` tests; offline E2E smoke (`offline-smoke.feature`); `fleet.store.ts` branch coverage 96.66% — all P2 modules ≥ 80% threshold
- Trace ID collisions resolved in `trace/unit_test/ac.yaml`; in-code `@UT-AC-STORE-NNN@` annotations aligned to YAML registry
- Vite upgraded `^7.3.2` → `^8.0.8`; `build.target` pinned to `['chrome107', 'edge107', 'firefox104', 'safari16.0']` to preserve the prior browser-compatibility envelope (continuity for pilots on older iPads / Chromebooks)
- GitHub Actions runners bumped to Node.js 24 (`actions/checkout@v5`, `actions/upload-artifact@v5`, `actions/upload-pages-artifact@v5`, `github/codeql-action@v4`) ahead of the June 2 2026 Node.js 20 cutover
- Transitive dev-dep vulnerability patches via `pnpm.overrides`: `basic-ftp >=5.3.1` (GHSA-rpmf-866q-6p89), `ip-address >=10.1.1` (GHSA-v2v4-37r5-5v8g), `uuid >=11.1.1` (GHSA-w5hq-g745-h8pq) — all dev-only paths, runtime unaffected
- ADRs: 006 (IndexedDB fleet persistence), 007 (aircraft data update pipeline, closes #167), 008 (IndexedDB migration strategy), 009 (powertrain discriminator), 010 (canonical status values), 316 (PWA update lifecycle); `docs/architecture/aircraft-exchange-file-format.md`
- `ASSUMPTIONS.md`: device capabilities, user competence boundaries, catalogue data scope (closes #168)
- `.cursor/` developer tooling migrated to Claude Code primitives under `.claude/`: 5 audit subagents, `/audit.full` orchestrator, skill bundles for `milestone` / `e2e` / `gherkin` / `traceability` / `implement-issue`; `/issue` and `/pr.create` commands; CLAUDE.md trimmed 440 → 173 lines
- `frontend/.stryker-tmp/` excluded from `.gitignore` and `markdownlint-cli2` ignore list
- Milestone 3 issue recovery: backfilled `Closes #` keywords for tasks #71, #156, #157, #158, #159, #160, #161, #162, #163, #165, #166, #167, #170 whose source PRs merged without auto-close
- `Deploy CI Reports to GitHub Pages` workflow repaired so Vitest, coverage, Stryker and Playwright pages stop 404'ing or returning empty reports: `pnpm --filter frontend exec vitest …` (was a missing-script lookup → ERR_PNPM_RECURSIVE_RUN_NO_SCRIPT), `pnpm test:e2e` so `bddgen` compiles `.feature` files before Playwright (was "No tests found"), and rename Stryker `mutation.html` → `index.html` (was no directory index under `/stryker/`)
- Release-audit remediation: 5-domain audit (`.logs/audit.*-2026-05-08.md`) triaged against milestones; 13 blocker bundles fixed for this release and 35 deferred findings filed as milestone-scoped issues #259–#292 / #294 (tracked under #293, closes #293)
- E2E traceability corrected: `@E2E-` tags moved from `.ts` step definitions into `.feature` files, E2E IDs renumbered to the phase namespace (A / B / D), dangling `@UJ-SYS-001` / `@UJ-F-002` references resolved, and the passing fleet-selection + offline-smoke flows un-`@wip` (release-audit PR-001/003/004; TECH-006 partial — remaining M&B-math E2E flows tracked in #294)
- Write-capable remediation subagents `fix-{tech,cybersecurity,dp,process,ux}`, the `release-audit` skill, and the `/release-audit` command added under `.claude/` to process future release audits end-to-end
- `release` skill and `/release` command added under `.claude/` to author the pilot-facing GitHub release description from the changelog + milestone and run the full Gitflow publish end-to-end (PR release→main, signed tag, GitHub Release, back-merge to develop)

## [0.2.0-alpha] - 2026-04-03

### Added

- Root `ARCHITECTURE.md` establishing the high-level PWA design, data flow, and safety constraints
- Standardized API documentation in `docs/api/API.md` detailing offline-first fallback and error schemas
- Online/Offline state detection and feature gating requirements
- Canonical `AircraftProfileSchema` Zod schema as the validation entry gate for the Aircraft Profile aggregate-root, M&B, and future modules
- Vue 3 frontend application shell and modular feature scaffolding for aircraft, mass-balance, weather, performance, export, and sync domains
- End-to-end Mass & Balance user workflow with station inputs, CG envelope charting, and result summary presentation
- Core mass-balance domain logic, aircraft-data adapters, and notification schema validation with comprehensive test coverage

### Fixed

- Mass & balance error handling in the store and UI module

### Engineering

- Dual licensing: EUPL-1.2 for source code (root `LICENSE`) and CC BY-SA 4.0 for documentation (`LICENSE-DOCUMENTATION`); README, DISCLAIMER, and dependency policy updated accordingly
- Added unified `ci.yml` workflow as the required PR gate for `develop`: runs unit tests, type-check, lint (oxlint + ESLint), and build in parallel; merges blocked when any check fails (refs #23)
- Fixed `test` script in `frontend/package.json` to invoke Vitest directly instead of echoing a placeholder notice (refs #23)
- Added `CI / Unit Tests`, `CI / Type Check`, `CI / Lint`, and `CI / Build` as required status checks on `develop` branch protection (refs #23)
- SemVer changelog automation: `release-it` + `@release-it/conventional-changelog` installed; `pnpm run release` script added; `release.yml` CI pipeline triggers on `release/**` and `hotfix/**` branches (refs #22)
- Integrated CodeQL SAST, `pnpm audit` dependency scanning, and Dependabot automated upgrade PRs to protect against vulnerable or malicious third-party packages (refs #29)
- Unified GitHub Pages deployment into a single `deploy-reports.yml` workflow: traceability matrix, Vitest HTML test results, coverage report, Stryker mutation report (gracefully skipped when unavailable), and Playwright E2E report (gracefully skipped when unavailable) are all deployed to organized sub-directories under a landing index page on every push to `main` (refs #107)
- Added CI pipeline for Playwright E2E tests: build frontend, run BDD scenarios on Chromium, upload HTML report and traces as artifacts on failure (refs #106)
- Canonical math test vector framework: Zod-validated JSON vectors for DA40 and P2008 with automated CG algorithm verification against POH-derived values
- Fixed Markdown linting hook to run efficiently on staged files via `lint-staged`
- Implemented P1/P2/P3 architectural dependency isolation with ESLint `no-restricted-imports`, dedicated `vitest.config.p1.ts`, and CONTRIBUTING.md classification guide
- Defined and setup src and testing file structure
- Defined frontend framework (Vue 3) and testing framework (Vitest, Playwright, Playwright-BDD) and initialized them
- Migrated repository dependency management to pnpm workspaces with updated root and frontend tooling configuration
- Added CI pipelines for linting, Vitest execution, and devcontainer build/publish workflows
- Expanded traceability artifacts for unit, integration, and e2e mappings aligned to implemented requirements
- Cursor agent workflow: milestone check command with configurable milestone input; command create/update/optimize helpers and authoring rules for `.cursor` assets
- Implementation roadmap and trace matrices updated for fleet management and mass-balance domains (e2e, unit, and implementation YAML)
- Router unit tests added; unused Vue counter scaffold removed; minor mass-balance UI and aircraft adapter adjustments
- Playwright BDD: certification category switch scenario and consolidated fleet-management step definitions
- Privacy and data protection summary in `PRIVACY.md`
- Root `serve` script to preview production builds locally
- Release-it configuration and Markdown lint rules adjusted so release branches avoid conflicting generated changelogs
- GitHub PR Cursor rules updated to match the repository pull request template
- Implementation roadmap refreshed with audit findings

### Architecture Decision Records

- ADR 002: Frontend framework (Vue 3)
- ADR 309 DEV: Frontend tooling and testing framework (Vitest, Playwright)
- ADR 310 DEV: Vue/Vite plugins (`vite-plugin-pwa`, `vue-chartjs`, `@vite-pwa/assets-generator`)
- ADR 311 DEV: Project directory structure (Modules pattern)
- ADR 312 DEV: End-to-End BDD framework (`playwright-bdd`)

### Action items

- Ref #114 Partial implemented requirements, full implementation deferred to v0.3.0
- Ref #115 Missing implementation, deferred to v0.3.0
- Ref #116 Missing implementation / traceability of designs, deferred to v0.3.0

## [0.1.0-pre-alpha.1] - 2026-02-28

This hotfix resolves a deployment issue with the traceability engine.

### Engineering

- Fixed defective `shtracer` Git submodule with directly tracked repository files to enable successful GitHub Pages deployment in CI.

## [0.1.0-pre-alpha] - 2026-02-27

Initial project foundation. This milestone establishes governance,
developer experience tooling, and the complete product documentation suite.
**No runtime code is included in this release.**

### Added

- Bilingual README and Disclaimer with intended use, system boundaries, PIC authority, and POH primacy clause

### Engineering

- Added full requirements suite (115 REQs across 12 modules), hazard analysis (19 hazards), and user journeys (22 UJs across 7 phases) as developer blueprints
- Added notification system design and domain glossary
- Added bilingual Code of Conduct with aviation Just Culture, contributing guidelines, dependency and licensing policy, and security vulnerability reporting
- Added Gitflow strategy with protected branch rules, PR template with safety and quality checklists, and issue templates (feature, bug, sub-task)
- Added Markdown linting (markdownlint-cli2 in CI), conventional commit enforcement (commitlint + husky hooks), and code ownership rules
- Added shtracer engine integration, automated HTML/JSON matrix generation, and GitHub Pages deployment on release

### Architecture Decision Records

- ADR 001: Notification System
- ADR 300–308 DEV: Documentation as Code, Branching Strategy, Contributing Guidelines, Ticket Workflow, Testing Guidelines, Linting Strategy, Local Hooks, Master Traceability Structure, Traceability Engine

[0.4.0-alpha]: https://github.com/naturelle137/AeroDash/releases/tag/v0.4.0-alpha
[0.3.0-alpha]: https://github.com/naturelle137/AeroDash/releases/tag/v0.3.0-alpha
[0.2.0-alpha]: https://github.com/naturelle137/AeroDash/releases/tag/v0.2.0-alpha
[0.1.0-pre-alpha.1]: https://github.com/naturelle137/AeroDash/releases/tag/v0.1.0-pre-alpha.1
[0.1.0-pre-alpha]: https://github.com/naturelle137/AeroDash/releases/tag/v0.1.0-pre-alpha
