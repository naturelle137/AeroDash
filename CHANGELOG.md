# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.4.0-alpha.5] - 2026-12-04

### Added

- Briefing Pack preview, print and PDF add a non-kt wind-speed selection in brackets next to the printed wind components and wind-limit warning values (components rounded as in Performance, limits down); changing the selection invalidates an open preview.
- Briefing Pack preview, print and PDF show usable, trip, reserve, shortfall and remaining fuel volumes in brackets beside the mass in the selected volume unit; changing the selection invalidates an open preview.

### Fixed

- CRITICAL runway and wind notifications in Performance and Flight Prep flash like the Mass & Balance banner and are static under reduced motion.

### Engineering

- Correct the supported-unit input and storage status of REQ-SYS-004 and REQ-SYS-050.

## [0.4.0-alpha.4] - 2026-12-03

### Added

- Verify the saved manual runway against its entered source, from Runway or from "Mark all as Verified" in the Briefing Pack confirmation; any edit or the declared expiry ends it.
- Information icons with English and German help on Fleet BEM, Empty CG, envelope basis, MTOM, unusable fuel, usable energy, reserve floor and demonstrated-versus-limit wind fields.
- Derive a weighing report's empty CG from its entered empty moment and unit.
- Fuel & Endurance: choose L or US gal to show usable, trip, reserve, shortfall and remaining fuel volumes beside the fuel mass.
- Duration-based fuel and electric planning offer an optional trip time helper: distance (km, mi, nm) and ground speed (kt, km/h, mph, m/s) give the trip time rounded up to a whole minute, filled into the duration only when applied.
- Unit preferences gain a wind-speed unit (kt, km/h, mph, m/s; default kt). It sets the unit of an empty wind entry in Performance and Weather, and the Wind Limits summary shows the stored kt limit converted to it, rounded down to 0.1, next to the stored value. Stored limits and the comparison are unchanged.
- Unit preferences gain a trip distance unit (km, mi, nm; default nm) and a ground-speed unit (kt, km/h, mph, m/s; default kt) that set the unit of an empty trip time helper entry.

### Changed

- Invalid fuel or electric planning entries now raise one input-validation error naming the field path, failure code and `FuelEndurance.Validation` context in the shared notifications, without the entered value.
- Wind and manual runway: a rejected entry now raises one `ERR-SYS-001` per module in the shared notifications, naming the field and code (never the value); inline messages, results and saved declarations are unchanged.
- The session-restore and update-available notices now use the shared notification interface as INFO notices; banners and actions are unchanged.
- Fleet shows the unit of weighing-report BEM and Empty CG, the wizard weighing summary and the passenger standard weight; an unset source unit is stated as "unit missing". Display only.
- Fleet wizard, editor and Identity step buttons, inputs and selects keep a 44 px minimum hit target on narrow screens.
- Privacy buttons and the report link, and the Contribute GitHub links, are at least 44 px high on narrow screens.
- Briefing Pack: preview, print and PDF show the selected M&B result mass and arm unit (lb, in, ft) next to kg and m; verdict, chart and gate are unchanged.
- Flight Prep: Performance takeoff and landing mass and the fuel card takeoff, trip fuel, arrival mass and remaining fuel follow the selected result mass unit (kg, lb); masses round up, remaining fuel down; entries and lookup are unchanged.
- Performance manual wind: with a wind-speed preference other than kt, headwind, tailwind, crosswind, gust components and the limit in a wind-limit warning show in that unit, rounded from the unrounded value (headwind down, tailwind and crosswind up). kt keeps today's display; stored limits, entries and comparison are unchanged.
- The M&B CG envelope chart labels its axes, ticks and accessible name in the selected result mass and arm unit; geometry and verdict are unchanged.
- With runway distance set to ft, calculated take-off and landing distances, the declared available distance and the runway margin also show feet in Performance, Flight Prep and the Briefing Pack.
- Fleet notices (duplicate registration, draft profile, skipped profile) publish through the shared notification service; the Fleet banner looks the same and warning summary, export gate and print are unchanged.
- Aircraft wind limits keep the speed unit they were entered in (kt, km/h, mph or m/s); limits saved earlier stay kt.
- Fuel & Endurance shows the estimated arrival CG in the selected result arm unit; the Briefing Pack adds a differing unit in brackets next to the m value.
- An empty Performance obstacle entry starts its height in the saved field-elevation unit and its distance in the saved runway-distance unit; typed values keep their unit.
- Fuel & Endurance warnings render as labelled, separately dismissible alerts; a changed or recurring warning shows again, and a dismissed one stays in the notification summary and Briefing Pack.
- Show page logos and favicons with a transparent background; installed app icons stay opaque.

### Fixed

- Fleet: a cleared MTOM, envelope arm, moment or mass, or unusable fuel is flagged and blocks save and continue instead of becoming 0; new envelope points, categories and fuel tanks start empty. A typed 0 is still accepted and an emptied default quantity shows its default of 0.
- Fleet: the envelope points table fits 320 and 390 px without horizontal scrolling, and its inputs, selects, radios and buttons are at least 44 px high.
- Fleet: a load station or fuel tank with neither an arm nor an arm table flags Arm as missing; entering an arm or an arm table clears it.
- Weighing, Wind Limits and Battery Pack inputs, selects and buttons in the aircraft editor are at least 44 px high for touch use on narrow screens.
- Reloading or closing right after an edit no longer restores the previous mass, fuel or performance entry.
- Loading an aircraft, restoring a draft or discarding it keeps empty Performance obstacle entries in the saved field-elevation and runway-distance units.

## [0.4.0-alpha.3] - 2026-12-01

### Added

- Accept mph for wind speed and inHg or mmHg for QNH in Weather and Performance; a unit change converts the entered number and limits and the QNH range warning use the converted value.
- Save electric planning entries in aircraft drafts and handover files.
- Enter Fuel & Endurance trip fuel and average consumption in kg, lb, L or US gal; volume units use the tanks' fuel density (shown) and are unavailable without a single known density. Drafts, handover files and the Briefing Pack keep the entered unit.
- Accept the directly entered pressure altitude in ft or m; the Performance result and Briefing Pack name the entered value and unit, and the lookup uses the unrounded ft value. Drafts without a unit load as ft.
- Test that every Flight Prep input stays clear of the sticky strip, bottom navigation and Briefing Pack action when focused by keyboard at 390x844 and 375x667.
- Mass & Balance results list mass, arm and moment of every loaded station, with fuel tanks at usable load.
- Declare optional airport name, ASDA and runway slope with direction in the manual runway; Performance copies the slope only on request and withdraws it when the runway changes.
- Weather and the manual runway entry explain METAR, TAF, QNH source and validity time, true or magnetic direction, model QNH estimate, TORA, TODA, LDA and surface condition in English and German.
- Show M&B results and the load-station table in a selectable mass (kg/lb) and arm (m/in/ft) unit with the derived moment unit; calculation, limits, chart, print and PDF are unchanged.
- Unit preferences now include temperature (°C/°F) and pressure altitude (ft/m) as the unit of empty Performance entries; earlier saved preferences migrate, an unsupported choice falls back to °C or ft without discarding the others, and calculations are unchanged.
- Prove printed chart, notification section, removed chapters and action state in the integration gate.

### Changed

- Show Fuel & Endurance results conservatively with one decimal in the card and Briefing Pack: usable, remaining fuel, margin and endurance round down; trip, reserve, required fuel, shortfall and arrival mass round up; positive sub-0.1 kg values show `<0.1`.
- Clarify per-aircraft fuel planning draft restoration and its limits.
- Accept a decimal comma in all Performance numeric entries and the shared Weather temperature and QNH; mixed or repeated separators and an ambiguous `1,200` in pressure altitude, elevation, mass, QNH in hPa and obstacle entries are rejected.
- Show Performance masses used and raw table distances rounded up to one decimal and the runway margin percentage rounded down (negative: away from zero, never `0.0 %` for an insufficient runway), in the card, Performance page, Briefing Pack preview and PDF.
- Show the Performance runway margin in metres rounded down (shortfall away from zero, never `0.0 m`) and declared TORA/TODA/LDA rounded down, in the card, Performance page, Briefing Pack preview and PDF.
- Accept Celsius and Fahrenheit pilot temperature entries in Weather and Performance.
- Removed the unused "coming soon" card state from Flight Prep and Home; the cards and sticky strips look the same.
- Requirements UI and UQ state status and test; homepage lists Fuel & Endurance before Performance.
- Weather requirements state their implementation status and test; forecast display, clock-change and QNH validity behaviour gained unit tests.
- Airport requirements state their implementation status with a test path; added tests for surface conditions, unreadable recent declarations, saved effective-date days and the source reference in Performance.
- State implementation status and test evidence for every aircraft management and aircraft data requirement.
- Contribute: the report is discarded once the GitHub tab opens, and channel help moves into an info control.
- Mass & Balance: a WARNING banner can be dismissed for the current view only, a CRITICAL banner flashes (static with reduced motion) and is not dismissible, and the INFO session-restore banner is tested.
- Performance input-validation errors now name the failing field, its code and the `Performance.Validation` context.
- Show the active unit at the loading slider bounds, weather gust speed, forecast wind speed and performance gust speed; cover unit display across all Flight Preparation inputs and the Fuel-before-Performance order with tests.
- State that a combined crew/passenger station takes one aggregate occupant mass, in the Fleet editor, M&B input and user guide.
- Flight Preparation reads M&B, fuel/electric, Performance and wind notifications from one shared interface; displayed warnings and the export gate are unchanged.
- Wind components, pressure altitude, obstacle gradient, trip envelope, POH distance, interpolation and S9 corrections reject missing, wrong-type, non-finite and out-of-range input before calculating; valid results are unchanged.
- Mass & Balance and Fuel & Endurance help texts say where the pilot finds each value (arm, moment, usable fuel, burn sequence, usable energy), in English and German.
- The Fleet editor and wizard show the unit of every envelope and load-station mass, arm and moment (for example lb·in or kg·m), as used by the calculation; a missing unit is stated.
- Sync and collaboration requirements state their implementation status and test; handover name and note non-storage and no upload on reconnect gained unit tests.
- Leaving the aircraft editor with unsaved changes by Cancel, back or navigation opens an in-app dialog (keep editing or discard) instead of a native prompt; reload and tab close keep the browser prompt.
- Weather forecast entries accept wind in km/h and mph and QNH in mmHg.

### Fixed

- Electric reserve shortfalls now appear in the active notification summary and Briefing Pack, and electric results round conservatively.
- Wind components round the displayed headwind down and tailwind and crosswind up to 0.1; limit comparison stays unrounded.
- Confirm an out-of-range QNH or temperature entry in Performance; the confirmation applies to that value and aircraft only, is never saved, and leaves the warning active.
- The displayed METAR and TAF age now advances every 30 s and on return to the page, rounding up.
- Fleet number fields keep an incomplete or malformed entry (`12.`, `-`, `1,2,3`, out of range), flag it with an accessible message and block save or the next wizard step instead of storing 0 or a hidden old value.
- Reject an ambiguous thousands comma such as `1,200` in Fleet mass, fuel quantity and moment fields and in M&B loading stations; the message names both readings, nothing is stored and M&B results stay blocked. Arm, CG and other length fields still accept `1,234`.
- Reject ambiguous three-digit commas in fuel and electric planning inputs.
- Reject ambiguous thousands commas in fleet operating costs.
- Reject an ambiguous thousands comma such as `1,200` in the additive wind, surface and slope corrections of Performance for take-off and landing; the corrected result becomes unavailable with a message naming both readings, and nothing is applied. Multipliers, safety factor, wind and slope still accept `1,150`.
- Mass & Balance: the ± steppers are disabled while a station entry is rejected or incomplete (for example an ambiguous `1,500`), so they no longer replace the rejected text with 0. Presets, passenger profiles and the slider still replace it.
- Weather forecast entries (latitude, longitude, temperature, QNH, wind direction and speed) accept only plain decimals; hexadecimal, binary and exponent text is rejected.
- Fleet: a cleared BEM, Empty CG, wind limit value, usable energy or reserve floor is flagged and blocks save instead of becoming 0; new weighing and wind limit rows start empty. A typed 0 is still accepted.
- Every modal dialog (confirmations, choice prompts, profile verification, app lock, unverified-export gate and the Privacy delete dialog) now keeps keyboard focus inside with Tab and Shift+Tab, starts on the safe control and returns focus to where you were; Escape cancels in the Privacy and export-gate dialogs and does nothing on the lock screen.

### Engineering

- Align the roadmap with per-aircraft electric planning draft restoration.
- Align the roadmap with delivered capabilities and link to current releases.
- Update cross-spawn to address a security advisory.

## [0.4.0-alpha.2] - 2026-11-30

- Offer the METAR gust for the wind limit comparison, labelled retrieved and unverified in notifications, Flight Prep and the Briefing Pack; a pilot-entered gust takes precedence and any wind change clears it.
- Round the loading chart's spoken takeoff mass up consistently with the visible result.
- Show the true or magnetic reference of wind direction and runway heading, convert only with a pilot-entered variation and mark unreconciled wind components in the panel and Briefing Pack.
- Never use a weighing report before its valid-from date: block M&B and sign-off while all reports are future-dated, mark them in the editor and recalculate across midnight UTC.
- Check each fuel burn sequence as its own CG path, with fixed-arm drains in arm graphs checked as curves and lookup tanks piecewise, so no path between two sequences raises `CRIT-MB-003` and no exit within a sequence is missed.
- Review every unverified Briefing Pack value with unit and source from the unverified-data confirmation, without acknowledging it.
- Update the roadmap to link GitHub milestones and releases and list delivered weather, theme and touch-target capabilities.
- Compute landing distances for electric aircraft from the unchanged takeoff mass when applicable landing tables exist.
- View, add, edit, reorder and delete aircraft checklists in the Fleet aircraft editor.
- Edit an aircraft's optional operating cost per flight hour and fuel-included flag in the Fleet editor.
- Estimate take-off ground roll on paved snow from FSM 3/75 when the pilot selects the snow type and enters a depth within its row limit (normal / moist up to 5 cm, powder up to 8 cm).
- Keep performance table ranges readable on narrow screens and check calculation layouts at mobile and desktop widths.
- Keep Briefing Pack actions, name fields and the manual METAR box at least 44 px tall and test touch targets on Fuel, Weather, Airport and Briefing Pack controls.
- Resolve duplicate weather requirement IDs and record trip burn path requirement status.
- Estimate take-off ground roll on wet grass from FSM 3/75 rows 5a and 5b only after the pilot explicitly confirms damp grass without standing water.
- Add bilingual contextual help for fuel, energy, wind, obstacle and landing CG estimates.

### Engineering

- Exercise cached offline preparation and briefing on mobile Chromium and opt-in WebKit emulation.
- Exercise rapid preparation changes, briefing invalidation and reload with synthetic browser journeys.
- Check computation layouts for horizontal overflow at 375, 768 and 1024 px.
- Document emitted notification requirements and check requirement IDs for duplicates.
- Add one changelog fragment per PR in `changelog.d/` so parallel PRs no longer conflict in `CHANGELOG.md`; `pnpm release` collects them into the dated section.
- Remove the unreachable "coming soon" navigation branch from the app shell.

### Added

- Shade a burn-down region and label each sequence on the loading chart, in print and PDF, for aircraft with several burn sequences; the region is a drawing aid and never decides `CRIT-MB-003`.

### Fixed

- METAR wind, temperature and QNH now come only from the observation, never from a trend; disagreeing Q and A pressure groups leave QNH unavailable.
- Fleet verification expiry and weighing-report validity re-evaluate after UTC midnight and when the page becomes visible again.
- Show the manual runway saved time as ISO date and time with a UTC label, independent of device locale and time zone.
- Pilot-entered forecast coordinates, temperature, QNH and wind accept one decimal comma or point and apply with a decimal point; repeated or mixed separators and `1,013` hPa are rejected.
- Manual runway TORA, LDA, TODA, field elevation and surface depth accept a decimal comma; a comma followed by exactly three digits (`1,200`) is rejected as ambiguous.

## [0.4.0-alpha.1] - 2026-11-29

- Link Fuel & Endurance to Flight Preparation and make Weather available in the navigation; hide unavailable Fuel and placeholder entries.

- Summarize active preparation notifications and unavailable assessments.
- Include current weather provenance and unavailable values in the Briefing Pack.
- Expose offline manual runway entry from Airport navigation.
- Add English and German guides to current flight preparation workflows and limitations.

- Estimate take-off ground roll on paved standing water or slush from FSM 3/75 when the pilot enters a depth of at most 1 cm.

- Estimate take-off ground roll on long grass and damaged turf from FSM 3/75 when the manual has no surface correction.

- Correct TAF guidance for explicitly copying eligible forecast wind.

- Require confirmation before replacing stored airport source records.

- Clear pilot-entered gusts when effective wind or its source changes.

- Use eligible current METAR temperature and QNH as unverified Flight Prep fallbacks.

### Added

- Use current unverified METAR wind for saved-runway components when no wind is entered.

- Hide fuel-tank controls in the aircraft editor for electric profiles.
- Require CRIT-UI-001 acknowledgment before saving a handover file or exporting preparation JSON with unverified data.
- Verify the envelope chart and results stay fully visible at 320 px without horizontal scrolling.
- Warn before printing or downloading a Briefing Pack with a low safety factor, with options to continue or revise.
- Allow a manually pasted current METAR to suggest an unverified runway surface.
- Show browser connectivity and disable weather retrieval while offline.

### Engineering

- Drop the signed-commit requirement from contributor rules, PR template and ADR-319/321.
- Record disclaimer acknowledgement gate status and verify its blocked shell.
- Link fuel and endurance requirements to their existing architecture.
- Document the sourced limits of the existing FSM 3/75 fallback and remaining correction gaps.
- Reconcile wind requirement statuses and verify briefing PDF wind inputs.
- Persist airport source exchanges and show their recomputed freshness, always unverified, in the manual runway panel without changing manual runway data.
- Validate versioned synthetic airport source exchanges and reassess restored records.
- Display advisory wind components for pilot-entered gusts.
- Link manual wind components to an optional pilot-entered runway bearing saved with the manual runway; the bearing is never derived from the designator.
- Add a versioned provenance envelope for synthetic airport source records that recomputes temporal and verification state on restore.
- Limit recent airports to the five most recently used distinct aerodromes, keeping each saved runway direction.

- Clear the fuel shortfall notification when leaving Flight Preparation and document its tested lifecycle.
- Compare supplied airport source snapshots across dates, including temporal transitions.
- Detect temporal state changes in supplied synthetic airport source records without asserting source currency.
- Compare synthetic airport source batches for added, removed and changed records.
- Select synthetic airport source records by exact runway identity, rejecting ambiguous or invalid batches.
- Compare synthetic airport source record updates by identity and changed fields, retaining unverified status.
- Retain the fuel shortfall warning during unrelated mass and balance recalculations.
- Scan synthetic airport source records individually, retaining invalid and unknown outcomes.
- Add a synthetic-only airport source ingestion and temporal classification contract; no operational dataset is integrated.
- Reconcile weather requirements with synthetic software tests and document remaining implementation gaps.
- Connect synthetic trip-burn and arrival-mass test evidence and clarify fuel endurance coverage.
- Reconcile export and briefing pack requirements REQ-DOC-001..005 with tests: add a PDF test for the low-safety-margin disclaimer and cite requirement IDs in test names; synthetic evidence only, nothing validated for flight use. PDF export itself unchanged.

- Reconcile fuel endurance requirements with synthetic tests and record the missing REQ-FE-003 notification contract.
- Cite test evidence for performance requirements REQ-PF-003 to REQ-PF-007; synthetic data only, REQ-PF-003 remains Partial.
- Test takeoff distance estimation through the safety-factor calculation and clarify remaining correction coverage.
- Reconcile remaining UI, usability and system requirement statuses with tests and concrete gaps.

- Reconcile aircraft data requirements REQ-AD-004..022 with cited schema and store tests; synthetic evidence only, nothing validated for flight use.
- Cite software tests for performance notifications, estimated values and the CG envelope polygon.

- Reconcile performance requirements REQ-PF-008..013 with their software tests: requirement IDs now appear in the test names; synthetic evidence only, nothing validated for flight use.

- Add a Playwright screenshot audit (`pnpm --filter frontend test:theme-audit`) of Fleet, Weather, Flight Prep (M&B, Fuel, Performance) and Briefing Pack in light and dark at 390 and 1440 px.
- Cite test evidence for category change, CG migration, dark mode, envelope polygon and touch-target requirements; enlarge Mass & Balance preset chips to 44 px.

- Reconcile requirement statuses (fleet restore, display rounding, shared weather in Flight Prep) with cited software tests; synthetic evidence only, nothing validated for flight use.

- Cite test evidence for aircraft selection and shared-weather requirements.

- Exercise a cached offline Flight Prep journey at mobile and desktop widths.

- Show unknown AIRAC age when the selected date precedes the runway save date within the same cycle.

- Repair WCAG AA contrast in light and dark themes: solid status buttons, warning text and muted labels use dedicated on-colour tokens; a unit test checks token pairs.

- Enter temperature, wind and QNH once in Weather: Performance and the wind comparison reuse them, manual Performance fields remain labelled overrides, and METAR/TAF/forecast copies stay explicit and unverified.

- Reconcile roadmap milestone and release status with GitHub and retain open airport and sync prerequisites.

- Add keyboard- and touch-accessible information pop-overs (EN/DE, generic definitions only) for pressure altitude, safety factor, ground roll vs. 50 ft distance and unverified data in Flight Prep performance.

- Explain Mass & Balance and fuel result terms in English and German information pop-overs.

- Verify offline Flight Prep and Briefing Pack layout at 320 px.

- Show the AIRAC-cycle age of a saved runway declaration in the panel, briefing pack and JSON export; unknown stays unknown and no expiry is inferred.

- Cover the AIRAC-age line with offline browser checks at 390 and 1440 px.

- Show unsaved runway date checks beside the save action.

- Show declared date checks before selecting a recent runway declaration.

- Filter recent runway declarations by a pilot-selected inclusive expiry deadline.

- Highlight differing date checks beside each recent runway declaration.

- Highlight differing selected and device runway date checks in the panel and briefing.

- Show unknown runway date status for unsaved distance, elevation and surface entries.

- Show unknown date checks for runway drafts containing only a source reference.

- Filter incomplete recent runway declarations by the specific missing source detail.

- Filter recent runway declarations with incomplete source details offline.

- Show unsaved runway date offsets from the device date when using a fixed check date.

- Show saved runway date offsets from the device date when using a fixed check date.

- Show an unknown expiry interval for saved runway declarations when unavailable.

- Show recent runway date offsets from the device date when using a fixed check date.

- Explain invalid unsaved runway dates in the briefing.

- Show unknown date checks for identified unsaved runways in the briefing.

- Show the unknown date-check state for runway drafts without declared dates.

- Order recent runway declarations by their declared effective date offline.

- Assign unique IDs to airport date-check requirements.

- Search recent runway declarations by their user-declared source reference offline.

- Report unreadable recent runway declarations while preserving their stored data.

- Preserve unreadable current runway declarations when selecting recent history.

- Preserve unreadable recent runway declarations when saving a runway.

- Search recent runway declarations by aerodrome or runway while offline.

- Show unsaved runway source and declared dates in the briefing without treating the runway as current.

- Filter recent runway declarations whose selected and device date checks differ.

- Filter recent runway declarations by their device-date check while offline.

- Compare recent runway date-check totals with the device date when using a fixed date.
- Summarize recent runway declarations by their selected-date check.

- Filter recent runway declarations by their selected-date check while offline.

### Added

- Order recent runway declarations by their declared expiry date offline.
- Run local Chromium BDD workflows against the production service worker.

- Offer an explicitly selected ISA-derived DWD model altimeter-setting estimate for the forecast hour.
- Show a pilot-entered electric reserve duration and energy budget alongside the profile reserve floor.

- Remove individual outdated runway declarations from recent airports offline.
- Assess lookup-tank and mixed-tank trip burn paths against the envelope.
- Show the global model snow depth for the selected hour.
- Show the global model daylight flag for the selected hour.
- Show the model temperature–dew point spread for the selected hour.
- Show the global model wind aloft, temperature and height at 850 hPa for the selected hour.
- Show the global model wind aloft and height at 700 hPa for the selected hour.
- Show the global model wind aloft and height at 500 hPa for the selected hour.
- Show the global model wind aloft and height at 600 hPa for the selected hour.
- Show the global model wind aloft and height at 925 hPa for the selected hour.
- Show the global model wind aloft and height at 800 hPa for the selected hour.
- Show the global model convective inhibition for the selected hour.
- Show the global model wind at 80 m above ground for the selected hour.
- Show the global model lifted index for the selected hour.
- Show the global model 2 m relative humidity for the selected hour.
- Show the global model boundary layer height for the selected hour.
- Show global model low, mid and high cloud cover for the selected hour.

- Show the global model weather classification for the selected hour.
- Show the global model mean sea-level pressure labelled as not QNH.
- Show the global model snowfall for the preceding hour.
- Show the global model CAPE for the selected hour.

- Cover global forecast probability, cloud cover, visibility and gust in the desktop and mobile forecast E2E.
- Show the global model freezing level for the selected hour.
- Keep global forecast values usable when the freezing-level unit is missing.

- Show global model total precipitation for the preceding hour.

- Show the global model dew point for the selected hour.

- Show the global model total cloud cover and visibility for the selected hour.

- Show the global model precipitation probability for the preceding hour.

- Show the global model forecast maximum gust for the preceding hour.

- Cover malformed, failed, outdated and offline forecast retrieval with component and Chromium tests.

### Documentation

- Record the forecast QNH source recheck: no eligible browser-accessible source exists (rechecked 26 November 2026).

### Fixed

- Check US forecast hours in UTC in every device time zone.
- Reject ambiguous duplicate forecast times and invalid global calendar dates.
- Keep concurrent US and global forecast requests independent.

### Fixed

- Match TAF and model forecasts to the selected flight time and location before identifying METAR fallbacks.

- Let pilots choose whether manual wind corrections apply before or after manual surface and slope corrections.
- Require confirmation of repeated local flight times before forecast retrieval or application.
- Return an unknown runway date check for invalid or contradictory declared dates.

### Added

- Show device-date runway intervals in the briefing when a fixed check date is selected.

- Offer DWD ICON model forecasts via Open-Meteo alongside the global model.

- Offer the applicable TAF wind for Flight Prep and label METAR values without a forecast as observations.

- Export declared runway date intervals for selected and device dates.

- Show unsaved runway date checks and their source limitations in the briefing.
- Include separate unsaved runway date checks in flight preparation JSON exports.
- Include manual runway date checks and their limitations in flight preparation JSON exports.

### Changed

- Retain the US forecast source fetch time with applied weather values.

- Show requested and model grid coordinates for global forecasts and retain both in applied provenance.
- Allow UTC flight-time entry for forecast selection.
- Copy pilot-declared UTC QNH source and validity times into local time fields.

- Explain why a declared forecast QNH validity interval cannot be applied.
- Show the current Flight Prep QNH beside a manual forecast QNH entry before replacement.
- Clarify requirements guidance and delivery checks against current project directives.

- Support pilot-entered additive surface corrections to ground roll.
- Allow pilot-entered surface and slope corrections in either order.

- Compare unsaved and recent runway dates with the device date when using a fixed check date.

- Compare saved runway dates with the device date alongside a fixed flight date.
- Explain invalid source dates before a manual runway declaration is complete.
- Show declared date intervals in incomplete manual runway drafts.
- Support pilot-entered takeoff slope corrections to ground roll.
- Distinguish pilot-declared QNH issue and retrieval times in applied provenance.

- Reject non-decimal manual forecast QNH entries before application.

- Support pilot-entered additive landing slope corrections to ground roll.

- Check entered runway dates before the remaining declaration is complete.

- Require confirmation of repeated local QNH times and retain the selected UTC time.

- Reject nonexistent local forecast and QNH times during clock changes.
- Provide direct access to manual forecast QNH entry when automated QNH is unavailable.
- Show and retain UTC interpretations of manually entered forecast QNH source and validity times.

- Show the selected forecast QNH time in UTC for comparison with source validity.

- Retain the pilot-entered forecast QNH and its unit in applied provenance.
- Show missing forecast QNH source details and the elapsed age of a pilot-declared source time.
- Show the declared date check for valid unsaved manual runway entries.
- Describe automatic and fixed runway check dates accurately in the briefing.
- Show separate forecast QNH drafts and allow clearing either unit independently.
- Run Playwright tests headless by default locally and in CI.

- Omit internal identifiers from briefing warning text in preview, print and PDF.
- Show days to declared runway effect in the offline workflow and briefing.

- Show days to declared expiry for each recent runway direction offline.
- Show days to the pilot-declared runway expiry in the offline workflow and briefing.
- Preserve separate manual forecast QNH drafts and source details when switching units.
- Support pilot-entered additive wind corrections for both performance distances.
- Allow a pilot-entered, unverified POH wind multiplier for each operation while retaining incomplete-result disclosures.
- Include saved flight preparations, runway records, notes, units and omission reports in the Privacy data copy.
- Assess fixed-arm trip fuel burn paths against the current M&B envelope.
- Update jsdom and align Vitest and Stryker test dependencies.

- Show source references and declared date boundaries for recent runway directions offline.
- Hide internal Performance and wind warning identifiers in briefing output while retaining warning details.
- Export current Flight Preparation entries as a local versioned JSON snapshot.
- Show manual electric endurance estimates to depletion and reserve floor in Flight Prep and the briefing.
- Apply an unverified pilot-entered landing slope multiplier to ground roll while retaining incomplete-result disclosures.

- Check an optional pilot-declared forecast QNH validity interval before application.
- Retain separate recent runway directions and their source date checks for the same aerodrome.
- Verify pilot-defined obstacle briefing and draft restoration offline on desktop and mobile.

- Attach M&B, fuel, condition, safety-factor, wind-limit, obstacle, extrapolation and energy-reserve warnings to affected briefing pack values without internal UI warning identifiers.
- Show manual forecast QNH selection context and allow clearing its entry and source.
- Match the enabled Briefing Pack action to the homepage CTA, including hover treatment.
- Preserve optional source references when recovering version 2 manual runway declarations.
- Apply the selected performance safety factor even when runway correction sources are unavailable, while identifying the incomplete result.
- Preview the converted manual forecast QNH and explain invalid entries before replacing Flight Prep QNH.
- Verify unavailable arrival CG, runway and performance reasons in briefing preview and PDF.
- Verify independent fuel sequences and electric planning controls in integrated and browser tests.
- Identify missing wind and slope inputs together for each performance phase.
- Preserve an optional pilot-declared source time for manually entered forecast QNH.

- Support pilot-sourced forecast QNH in hPa or inHg with explicit unavailability guidance.
- Apply available FSM take-off estimates independently and identify missing corrections.
- Apply available manual wind and slope corrections when another correction is missing, and mark the result incomplete.
- Retrieve a global hourly model temperature and wind forecast by coordinates, with explicit QNH unavailability.
- Verify read-only inspection of every imported performance point before pilot sign-off.
- Identify unavailable correction sources and manual corrections withheld when a complete set is unavailable.
- Show missing and expired pilot forecast entries and update forecast freshness while Flight Prep stays open.

- Suppress runway fit and margin claims when wind or slope inputs were not applied.

- Add US hourly temperature and wind forecasts with source and freshness; forecast QNH remains unavailable.

### Added

- Allow date checks for recent runway declarations while editing the current runway.

- Suggest soft ground for grass from applicable heavy METAR rain or prolonged TAF precipitation, with pilot override.
- Show declared date checks for recent manual runway declarations before selection.
- Show the running version and its release date in an offline About view.
- Recall five recently used manual airports offline with their original runway declarations.
- Compare pilot-entered gust components with stored aircraft wind limits in Flight Prep and briefing.

- Manage passenger standard-weight profiles in aircraft creation and editing.
- Apply pilot-entered time-specific forecast values to Flight Prep with manual provenance.
- Select an active aircraft passenger profile to copy its mass into an occupant station.
- Retrieve read-only TAF forecasts with source, UTC validity and expiry warnings.
- Suggest a wet runway condition from a fresh matching METAR, with pilot override.
- Allow pilots to explicitly apply valid current METAR wind, temperature and QNH to Flight Prep with provenance.
- Retrieve read-only METAR observations with source, observation time and availability warnings.

### Fixed

- Omit internal fuel warning identifiers from Briefing Pack output.

- Compare pilot-entered gust speed with stored maximum gust limits.
- Applicable TAF rain/drizzle now suggests Wet in Flight Prep with saved forecast provenance, expiry handling and preserved pilot overrides (#742).
- Refresh the automatic runway check date while the app remains open; preserve explicitly selected dates.

- Warn against runway assessment when a comparison omits entered corrections.
- Applicable TAF rain/drizzle now suggests Wet in Flight Prep with saved forecast provenance, expiry handling and preserved pilot overrides (#742).

- Clarify that uncorrected performance distances cannot be used for runway assessment when corrections are unavailable.
- Identify zero and invalid wind and slope entries when corrections are unavailable.
- Prevent applying METAR wind when a variable directional range is reported.
- Identify partially corrected distances beside runway comparisons.
- Direct pilots to the aircraft manual when landing or tailwind corrections are unavailable.
- Keep Flight Prep inputs and obstacle warnings accessible around fixed mobile navigation.
- Explain unavailable landing corrections and capture desktop and mobile evidence at their stated widths.

### Changed

- Explain the selected runway check date limitation in Performance and the briefing.
- Allow the manual runway check date to be reset to the current local date offline.
- Show saved runway date boundaries and unknown restriction coverage in the offline workflow.
- Carry the manual runway date check into the briefing and invalidate it when the check date changes.
- Cap below-minimum pressure altitude and temperature at supported conservative table boundaries and mark affected values as estimates.
- Associate briefing CG warnings with supported points or the shared trajectory.
- Disclose when the saved runway surface is not applied to uncorrected performance distances.
- Clarify that base performance distances exclude operational factors and runway assessment.

- Identify corresponding source and normalized performance points during Fleet review.

- Disclose when the selected safety factor is not applied to uncorrected performance distances.
- Identify missing correction-source provenance and verify candidate details in the assessment.
- Show the geometric gradient for pilot-defined obstacles and state when clearance cannot be determined.

- Estimate missing takeoff distance from ground roll and retain its provenance.

- Preserve extrapolation and CAA estimate markers alongside FSM correction estimates.

- Include available manual wind components in the Briefing Pack.

### Added

- Compare manual wind with stored aircraft limits in Flight Prep and the briefing.
- Retain a pilot-declared runway source reference in Performance and briefing.
- Allow local flight phase, location and time selection with an explicit forecast-unavailable or offline state.

- Add a manual electric energy and reserve budget to Flight Preparation and briefing.
- Show the METAR retrieval availability and ICAO entry in Flight Prep.

- Anchor local instructor notes to individual result warnings and include them in the Briefing Pack.

- Extend local instructor notes to takeoff and landing distances in Performance and the Briefing Pack.

### Engineering

- Reconcile selected requirement statuses with software test evidence.

- Verify legacy performance table units independently of imperial M&B units through import and lookup.

- Verify obstacle persistence, warning and briefing output across reloads.
- Verify manual wind, slope and safety-factor changes in Flight Prep and the Briefing Pack.
- Assess LVNL and ENAIRE airport data against the runway source contract.
- Qualify OurAirports against the runway consumer and document the unmet source and delivery conditions.
- Verify supported performance-table display precision and unrounded lookup boundaries with synthetic data.
- Capture browser evidence for extrapolation acknowledgment, revocation, blocking and the benefit cap at desktop and mobile widths.
- Cover signed Performance keyboard entry in both phases.
- Verify landing-distance estimation and published-value precedence through unit and browser tests.

### Fixed

- Keep keyboard-focused Flight Prep wind inputs above mobile controls.

- Mark unverified corrected performance distances in briefing print and PDF.

- Restore marked FSM uphill and short-grass estimates and disclose their source limitation.

- Reject handover files with mismatched station units or unknown nested fields.
- Preserve extrapolation provenance on corrected distances and runway comparisons.
- Restore Mass & Balance entries of an aircraft when switching back to it, instead of discarding them.
- Keep demo unit preferences and obstacle inputs separate from the student's plan.
- Leave the saved flight plan byte-for-byte unchanged when a demo is entered and discarded.
- Identify unapplied wind and slope inputs in performance results and briefing packs.
- Use a keyboard with a minus key on mobile for signed Performance fields (headwind, slope, temperature, pressure altitude, elevation) so tailwind, downhill and negative values can be entered.
- Show corrected performance distances before explicitly labelled uncorrected base distances.

### Changed

- Give every documentation/export, performance and fuel/endurance requirement an evidence-backed status or a stated gap, renumber the duplicate REQ-DOC-034 to REQ-DOC-037 and update roadmap limits.
- Align roadmap and README text with the delivered briefing-pack PDF download.
- Limit the AIRAC calendar display to published dates and indicate when a date is unsupported.

- Carry the extrapolation warning, details and acknowledgment state into the Briefing Pack preview, print and PDF.
- Enable bounded performance estimates for applicable tables, respecting declared source prohibitions.
- Estimate take-off slope and dry-grass surface from FSM 3/75 on the ground roll when no aircraft manual supplies them, marked ESTIMATED; wind, landing and other surfaces stay uncorrected and disclosed.

### Added

- Save and open an unreviewed, unsigned handover file with the entered Mass & Balance, fuel and performance values; an opened file is applied only to the matching loaded aircraft, as unverified edits, and never as approved.
- Add local instructor notes anchored to Mass & Balance results (takeoff, zero fuel, fuel burned): attributed by self-declared author, editable, stored on this device, listed in the Briefing Pack and unable to alter system warnings.
- Persist and restore fuel and performance entries per aircraft after reload or offline restart, with a restored-draft notice and a confirmed clear; acknowledgements are never restored.
- Allow an optional unverified note on the local unapproved handover copy.
- Add a local, non-persisted demo / what-if copy for Mass & Balance loads; discarding restores the saved plan unchanged. It carries no instructor approval.
- Extend the demo to the fuel burn sequence, fuel planning inputs and Performance inputs; discarding restores them exactly.
- Add browser tests for bounded extrapolation: acknowledgment, revocation on input change, beyond-limit block and below-minimum floor at 1440 and 390 px.
- Label a locally printed or downloaded briefing pack as an unapproved student handover copy.
- Add optional self-declared student and instructor names and a blank review block to the unapproved handover copy; names are not stored.
- Record an optional obstacle height and distance in Flight Prep Performance with persistent unverified-obstacle warning; clearance is not calculated.
- Add an offline manual wind-component aid in Flight Prep from pilot-entered runway heading, wind direction and speed; advisory only.
- Extrapolate Performance lookups up to 10 % above a table maximum with the fixed 20 % penalty, withheld until the pilot acknowledges; block beyond that.
- Check pilot-declared runway source dates and display the AIRAC calendar cycle.
- Verify estimated briefing-pack results after offline reload at desktop and mobile widths.
- Show WARNING WARN-UI-001 in Flight Preparation when the entered temperature is outside −40 to 50 °C, without blocking or clamping.
- Evaluate OurAirports for the runway consumer and document the source-contract gaps.
- Evaluate openAIP as a second airport source and document why it fails the source gate.
- Add an optional offline app lock with multi-tab locking and forgotten-passcode erasure; it hides the app but does not encrypt data.
- Calculate trip-arrival CG for one lookup tank with unusable fuel.
- Estimate trip arrival CG for explicit burn sequences that mix fixed-arm and zero-unusable lookup tanks.
- Estimate trip arrival CG for explicit burn sequences with lookup tanks that hold unusable fuel.
- Add a client-side PDF download of the current briefing pack next to print, with the same invalidation and CRIT-UI-001 gate.
- Add accessible contextual help for performance pressure altitude, QNH, wind and slope inputs.

- Gate briefing-pack printing behind an explicit CRIT-UI-001 acknowledgment when unverified data is present.

- Verify in the browser that the briefing pack shows the low-safety-margin disclaimer after the combined Flight Prep performance flow.

- Add the low-safety-margin disclaimer and the legal disclaimer to the briefing pack and verify unverified markers and disclaimers in the browser.

- Document the source-limited manual runway comparison and test surface-change invalidation.

- Block stale runway comparisons, show current performance notifications in Flight Prep and briefing packs, and align comparison notices with displayed results.

- Verify sourced landing corrections in desktop and mobile browser flows and align the performance documentation.

- Estimate a missing performance base distance with per-value provenance in performance results and the briefing pack.

### Fixed

- Keep Flight Preparation navigation strips current for tall cards and jumps back to the top on mobile and desktop.

### Added

- Select environmental corrections from the supplied P2008 JC manuals only after choosing the applicable configuration, with visible source references.

- Select the operational safety factor per operation (manual factor, EASA, short field, custom) with advisory WARN-PF-002 below the recommended minimum (refs #305).
- Declare an optional TODA on the manual runway; take-off distance over 50 ft is compared with TODA and the ground roll with TORA (refs #305).
- Compare the S9-corrected distance over 50 ft with the declared TORA/LDA, with metre and percentage margin and an insufficient-runway alert (refs #300, #302, #305).

### Engineering

- Remove the Cursor-specific artifact path and acknowledge the disclaimer in the manual strip-stack test.

- Add CRI type-familiarisation framing to the category-switch and multi-tank CG migration journeys (refs #333).
- Document the future training review and non-destructive demo journeys (refs #334).

- Add an advanced-student variant to the night (UJ-D-001) and hot-and-high (UJ-C-001) journeys without assuming an instructor-review capability (refs #332).

- Document the ab-initio student variant of the flight-preparation journey (closes #331).
- Prepare release versions from explicit Gitflow branch names while retaining curated changelogs.

- Document the local fleet export, erasure/retry and Draft restore journey with download, offline and shared-browser limits (refs #289).

- Record the local at-rest threat model and bounded CTO acceptance of plaintext persistence, with encryption alternatives and reopening conditions (refs #287).

- Keep new local profile owners null with lossless v3 migration and document the pre-OIDC secrets policy (refs #288).

- Apply the existing picomatch CVE exception to pnpm audit until the same 2026-11-24 UTC deadline, preserving other audit failures (refs #581).

- Clarify the manual runway save-time boundary and source prerequisite for airport freshness; #284 remains open pending an accepted source and consumer.

- Propose an advisory-specific picomatch tooling-risk exception expiring 2026-11-24 UTC, with reachability evidence and CTO acceptance required (#581).

- Replace unsupported missing-distance formulas and fixed CAA attribution with source eligibility and per-value provenance requirements (#301).

- Add a complete German privacy notice and align the English technical inventory and erasure caveats with current local storage (#290).

- Install the PDF text extractor in CI so cached-offline PDF content assertions run at both viewport widths.
- Align the roadmap with delivered Flight Preparation, briefing print and bounded fuel-unit recovery (#565).

### Added

- Show takeoff and landing distances corrected for wind, runway surface and slope from the accepted Tecnam P2008 JC S9 manual rules (D-EBPN only), with visible source, wind and slope entered per operation, and explicit refusal elsewhere (refs #305).

- Calculate Flight Preparation distances live after Fuel/Endurance and retain value-specific warnings and M&B color/hatching in native Briefing Pack print (#568).

- Complete current Flight Preparation briefing pack with printed load chart, current fuel/runway/Performance states and a persistent mobile action (#517).
- Activate shared Flight Prep raw Performance with current takeoff/trip-arrival masses, bounded mass benefit capping (documented best-case distance, no cap notice per #569) and persisted hPa/ft/m unit defaults with length conversion (#300, #420, #302).
- Estimate trip arrival CG for exactly one lookup-table tank with zero unusable fuel from table moments at takeoff and remaining load; nonzero unusable fuel remains unsupported for trip arrival CG (#529).

### Fixed

- Report inaccessible Web Storage and enumeration errors as incomplete erasure while continuing other deletions (refs #289).

- Show raw fuel input errors alongside a missing weighing report and clear each blocker independently (#534).

- Retain independent occupant and station-limit warnings when the weighing report is missing or calculation throws (#534).

- Preserve independent occupant and station-limit warnings when adapter validation blocks M&B calculation (#534).

- Correct QNH-derived pressure altitude before table lookup and round its displayed whole feet toward positive infinity (#572).
- Hide internal warning identifiers in the Briefing Pack while retaining warning details (#573).

- Share the homepage CTA style with Briefing Pack, disable unavailable export without helper text, restore the homepage Performance icon and remove the separate Performance menu entry (refs #568).
- Retain legacy lookup fuel profiles with an explicit missing unit for source-based editor correction; M&B stays blocked until corrected (Refs #535).
- Preserve required-occupant zero-mass warnings while invalid raw fuel inputs block calculation (#534).

- Block fixed-arm fuel loads below unusable fuel with tank-specific correction and stale result/print protection (REQ-MB-033/035/036).
- Round printed MTOM/MZFM limits down while retaining kg and verification markers; keep actual masses rounded up (#556).

- Keep Fleet verification open until persistence completes; protect pending sign-offs and allow retry after failure.

- Add lookup fuel tanks to M&B as F(q) − F(u) of their total-load moment table and block invalid tables, uncovered loads or loads below unusable fuel visibly (#530).
- Remove the unsourced 98 % "approaching limit" cue and green within-limit styling in M&B; show one raw exact-MTOM/MZFM cross-check prompt (#527).
- Convert lb·in/lb·ft envelope and arm-table moments of lb-based profiles to kg·m with the mass factor in calculation, chart and print; kg-based and arm-graph profiles are unchanged (#523, #524).
- Plot source-unit (e.g. lb-in) envelopes in SI with the calculated CG points, label chart axis units and floor unit-labelled MTOM/MZFM limits (#523).

### Added

- Show current takeoff/zero-fuel mass differences to entered limits in Flight Preparation with a scope statement and neutral chart wording (#521).
- Restore Privacy fleet backups offline with explicit preview, fresh drafts and atomic conflict-safe persistence (#519).

### Added

- Optional current manual fuel plan and estimated trip arrival in offline M&B printing, with current-input guards and preserved warnings (#517).

### Added

- Preview and print a current offline M&B summary with warnings, source-status markers and stale-result blocking (#515); no downloadable PDF or Performance export.

- Estimate fixed-arm multi-tank arrival CG with an explicit complete named burn sequence; invalid schedules retain valid arrival mass (#513).

- Add estimated trip arrival CG for one category-available fixed-arm fuel tank in both manual planning modes, with explicit unsupported reasons and cached-offline coverage.

### Added

- Choose direct Trip Fuel (kg) in Flight Preparation for estimated arrival mass and remaining usable fuel without duration or consumption inputs (#509).

### Added

- Fuel & Endurance estimates trip arrival mass from validated M&B takeoff mass, retains reserve and blocks impossible trips (#507).

### Added

- Flight Preparation fuel endurance and reserve arithmetic from usable tank loads and explicit manual planning inputs, including shortage warnings and cached offline use (#505).

### Fixed

- Normalize registration while typing, explain blocked wizard progression, focus incomplete M&B inputs on request, respect tablet navigation expansion and describe M&B results as within entered limits (refs #291).

- Enlarge Fleet import/review, workflow links and pressure-altitude radio labels for the measured 44 CSS-pixel software target; add mobile touch and desktop browser regression with screenshots and traces (refs #292, #501). Dimensions do not establish glove/turbulence suitability or certification.

### Added

- Show browser connectivity with explicit limits and verify cached offline reopening of persisted Fleet, M&B, raw Performance and manual runway inputs at mobile and desktop widths (refs #283).

- Assess wind, surface and slope correction sources in Performance for the selected profile and saved runway, with document provenance and specific unsupported reasons; no correction is applied (refs #305).
- Choose direct pressure-altitude entry or derive it from entered QNH (hPa) and field elevation (ft/m) using the NWS standard-atmosphere relationship, with visible provenance and limits; inputs are not stored (refs #304).
- Enter, edit, save and reload an offline user-entered runway in Performance (distinct TORA/LDA, field elevation, explicit m/ft, required surface condition) with versioned recovery; no runway assessment is given (refs #302).
- Preserve and review per-axis POH source units, normalize supported mixed units for raw-distance lookup, and reject incomplete or conflicting declarations (#492).

### Added

- Use the original AeroDash logos in the app shell, browser favicon, iPhone Home Screen icon and PWA icons; installed icons may need removing and re-adding the Home Screen shortcut to refresh.
- Inspect four raw POH distances through Fleet import, explicit table review and Performance lookup; invalid or out-of-envelope points stay blocked (refs #311).

### Engineering

- Ignore local `.worktrees/` directories to keep working copies out of version control.

- Simplify requirements into atomic EARS obligations, consolidate contributor/docs guidance and remove mandatory trace tags, registries and trace-only gates while retaining functional, security and calculation safeguards (refs #488, #360).


### Added

- CI: `CI Required` fail-closed aggregate on every PR to `develop`/`main` and on push to both; adds `lint-markdown` compatibility job, `Integration Tests`, explicit mutation-applicability detector, and reuses security scanning via the same run. Post-merge `playwright.yml` removed (push now covered by `ci.yml`) (refs #449)
- Aircraft-profile verification provenance & expiry: verifying a profile now requires a sign-off (date, initials, POH revision) bound to the source weighing report and shown as "Verified by … on … against POH …"; the sign-off expires after 90 days or when its source weighing report changes, the fleet badge flips to **Expired**, and an expired profile can be re-verified in place (REQ-AC-007, H-011, closes #276)
- Draft-aware Mass & Balance aircraft picker: Verified / Draft / Last-used `<optgroup>`s, a destructive `[Draft]` marker, and an inline `WARN-AC-002` acknowledgement before a draft envelope is loaded for computation; an expired/source-changed Verified profile is treated as unverified at this Go/No-Go entry point — marked `[Expired]` and gated behind the same acknowledgement (including the on-mount auto-load / session-restore path) so it can never load silently (REQ-AC-005/REQ-AC-007, H-011, closes #276)
- Post-save action chooser in the aircraft wizard: after saving a draft the pilot can jump straight into flight prep (sets the new draft as the active aircraft and routes to Mass & Balance, emitting `WARN-AC-002`), go verify it, or return to the fleet — replacing the unconditional bounce back to the fleet list (UX-012, REQ-AC-001/REQ-AC-005, closes #279)
- Larger Mass & Balance result numerics: the primary Takeoff/Zero-Fuel/CG values are enlarged to ≥1.5rem with tabular figures, and Takeoff & Zero-Fuel mass gain a limit-proximity highlight (amber within 2% of the limit, red at/over) backed by colour-independent screen-reader status text; the authoritative limit check remains the math-core notifications (UX-013, REQ-UQ-003/REQ-UI-018, closes #279)
- Fleet-load timeout escalation on the Flight Preparation aircraft card: a fleet load that stalls past 10s now swaps its spinner for an actionable error offering **Retry** or **Go to Fleet**, instead of an indefinite spinner (UX-014, REQ-AC-001/REQ-MB-002, closes #279)
- In-app aircraft-wizard exit modal (Save draft / Discard / Keep editing) replacing the native `confirm()` that the iOS back-gesture could dismiss out from under an in-progress build; focus defaults to the non-destructive Keep editing action (UX-015, REQ-AC-001/REQ-UI-011, closes #279)
- In-app first-launch disclaimer acknowledgement gate: a blocking modal asserts Pilot-in-Command responsibility and POH precedence before any safety-critical surface is reachable; acceptance is persisted to `localStorage` keyed against the disclaimer baseline (`MAJOR.MINOR` of the running build), and the gate is re-shown only after a milestone-level baseline change (REQ-SYS-016, closes #280)

### Fixed

- Serve the app shell for hosted Fleet/Performance deep links and reloads while preserving static assets (refs #493).
- Suppress the Referer header on the minimum-safe-version request (fixes #377).

- `WARN-UQ-001` now fires only for occupant stations (seats) at 0 kg, not for empty baggage: load points gain an optional `kind` (`occupant`/`baggage`/`fuel`), set for all catalogue stations and selectable in the aircraft editor; unclassified non-fuel stations still warn (conservative default) (REQ-UQ-006, H-010, H-011, closes #482)
- Single `main` landmark: Fleet, wizard, editor, contribute and privacy views no longer nest a second `<main>` inside the app shell's `#main-content` (refs #294)
- E2E: seven M&B journeys (E2E-B-001..007) and wizard journeys (E2E-A-002/003/004/007/008, E2E-B-009/011) now run in blocking CI against a deterministic synthetic Draft fleet and the current six-step wizard with post-save chooser; seed values are unchanged MVP-catalogue test data, not POH/AFM data (refs #294)
- E2E: decimal precision (E2E-A-005/006) now asserts comma text stays as typed and numbers persist after save/reload; category switch (E2E-A-001) asserts catalogue MTOM, rear-seat removal and recalculated mass on the synthetic Draft seed; all three un-`@wip` (REQ-MB-001, REQ-UQ-001, refs #294)
- Wizard post-save **Verify now** now opens the sign-off dialog on arrival at the fleet list (handed off via a `?verify=<id>` query that is consumed and stripped on mount) instead of leaving the new aircraft unverified next to its shield icon (UX-012, REQ-AC-001/REQ-AC-007, refs #279)
- Route navigations now reset the scroll position to the top by default while still restoring `savedPosition` on browser back/forward, so jumping into Mass & Balance from a scrolled wizard no longer drops the pilot mid-page (refs #279)
- Mass & Balance aircraft picker now mirrors the pending draft profile while its WARN-AC-002 acknowledgement is awaiting, so the registration just saved in the wizard appears in the dropdown immediately instead of after the pilot confirms (UX-012, REQ-AC-001/REQ-AC-005, refs #279)
- Minimum-safe-version kill-switch now enforces **offline** (REQ-SYS-006 / H-019; fixes audit gap CS-011 / TECH-023). The gate previously returned early when offline, letting an explicitly kill-switched bundle keep running on an unreliable cockpit network. The store now caches the highest-seen `minSafeVersion` in IndexedDB and enforces `effectiveMin = max(build-time, cached, online /version.json)` even offline, refreshing on reconnect. SemVer comparison follows §11 (pre-release ordering, `+build` ignored); a structurally-invalid build-time floor fails closed without polluting the cache; and the shipped `/version.json` is validated against the app version so a deploy cannot self-brick. Privacy of the cold-start `/version.json` fetch is tracked in #274. (closes #271)
- Fleet list **Delete** control no longer silently no-ops after the iOS Safari swipe-back gesture (or any other path that restores the Fleet page from the browser back/forward cache). `App.vue` now listens for `pageshow` with `event.persisted === true` (the bfcache restore signal) and re-keys the active `<RouterView>` — scoped via an explicit allowlist (currently `/fleet` only) so multi-step wizards and entry forms keep their partial pilot input on an iOS app-switch — forcing the restored route component to remount cleanly so reactive bindings and template `@click` handlers are re-bound. Standard Chromium SPA back (which does not bfcache the active document) already worked via vue-router's default remount-on-route-change; only the bfcache code path is changed by this fix (refs #232)

### Engineering

- Align agent governance with independent review and verified, exact-head integration (ADR-319, #447).
- Flight Preparation sticky-strip stack uses `IntersectionObserver` per card; eliminates low-end-iPad flicker at strip boundary (TECH-016 / UX-009, refs #282)
- `fleet.repository.ts` caches the `IDBDatabase` handle module-scoped; preflight no longer reopens IndexedDB 3× before the first weight (TECH-017, refs #282)
- `MigrationPoint` carries `moment` alongside `arm`; moment-mode envelope chart plots the burn-down path without recomputing `arm × mass` downstream (TECH-012, refs #282)
- Unit-conversion constants (`US_GAL_TO_L`, `IMP_GAL_TO_L`, `LB_TO_KG`, `IN_TO_M`, `FT_TO_M`) unified in `unit-conversion-constants.ts`; duplicates in `fuel-mass.ts` and `unit-normalization.ts` removed (TECH-014, REQ-SYS-003, refs #282)
- `Violation` gains `path: readonly (string | number)[]` from `mapZodErrorToViolations`; M&B store replaces legacy `STATIONS[…]` regex with structured path index (TECH-015, refs #282)
- `seedRaw` in fleet-repository / data-rights integration suites accepts `object`; drops 14 `as unknown as Record<string, unknown>` casts (TECH-020, refs #282)
- `oxlint` and `eslint-plugin-oxlint` pinned to exact `1.66.0`; `.oxlintrc.json` promotes `no-await-in-loop`, `no-self-compare`, `no-unreachable-loop` to explicit warn-level rules (TECH-021, refs #282)
- Reset-Payload button gains hover `title` and `aria-describedby` hint clarifying station-weights-only scope (TECH-026, refs #282)
- `deep: true` removed from session-persistence watcher; fresh-array projection already triggers on every relevant change (TECH-027, refs #282)
- Code-comment discipline rule hardened: `CLAUDE.md § Code comments` + `CONTRIBUTING.md §4.x Code Comments` make the why-only / trace-tag-preferred / no-forbidden-identifier rule the project-wide default, and `/implement-issue` carries the same rule inline so future Claude runs cannot drift; mechanical enforcement via a new `comment-discipline` scanner (`frontend/scripts/comment-discipline/`) wrapped in a vitest gate (`repo-comment-discipline-gate.spec.ts`) and the `pnpm --filter frontend comment:check` / `comment:baseline` scripts — baseline-ratcheted so pre-existing matches are grandfathered and only new regressions hard-fail
- On-demand `@claude` mention bot (`.github/workflows/claude.yml`): typing `@claude` in a new issue, an issue/PR comment, or a PR review now spawns `anthropics/claude-code-action@v1` so Claude can answer questions, draft changes, or open PRs from the thread. Uses `secrets.CLAUDE_CODE_OAUTH_TOKEN`, defaults to `sonnet` + `high` effort (matching `pr-review-bot.yml` / `overnight-implementation.yml`), guards on a missing-secret skip step, serialises per issue/PR via a `claude-mention-${{ issue|pr number }}` concurrency group, and whitelists only `claude[bot]` as a permitted initiating bot
- `@claude` mention bot (`.github/workflows/claude.yml`) now passes `allowed_tools: 'Edit(.claude/**),Write(.claude/**),Edit(.github/workflows/**),Write(.github/workflows/**)'` to `claude-code-action@v1` so an @claude sweep can land bot-config tweaks under `.claude/**` (skills/agents/commands) and `.github/workflows/**` directly, instead of failing the write step and forcing a manual branch. Pushing workflow-file changes still requires the underlying GitHub App to hold the `workflows` permission — the tool allow-list does not bypass that scope check
- Overnight implementation bot (`.github/workflows/overnight-implementation.yml`) gains a `max_turns` `workflow_dispatch` input so a one-off manual run can raise or lower `--max-turns` without editing `env.MAX_TURNS`; leaving the field blank falls back to the workflow default
- Hazard log gains a Status + Mitigated-By line per `H-xxx` entry, a machine-readable `trace/hazards/hazards.yaml` index, and a hard-fail CI assertion (`frontend/scripts/trace/__tests__/hazard-mitigation.spec.ts`) that scans every requirement's `**Status:**` and fails the unit-test suite whenever a hazard's set of non-deprecated mitigating REQs is empty — closing the v0.3.0-alpha release-audit PR-009 gap where a `Deprecated` REQ could silently un-mitigate a hazard. `pnpm trace check` reports the same gap in its long-form report; the structural-only gate is unchanged. The YAML index is mirror-checked against the scanned REQ→H inversion so a curator cannot quietly drop a mitigator from `mitigated_by:` without the assertion catching it (closes #267)
- Logger PII redaction (issue #263 — DP-004 / CS-012). `redactPayload` now narrows generic allow-list keys (`name` / `type` / `status` / `reason` / `fallback` → `errorName` / `errorType` / `httpStatus` / `advisoryReason` / `fallbackPath`) and removes envelope keys (`message`, `timestamp`, `level`, `context`) from the data allow-list, so a caller passing `{ message: err.message }` can no longer smuggle pilot input into log output via the envelope key name. `redactPayload` gained its own `MAX_DEPTH` guard. Vite env flags `VITE_LOG_DEBUG` and `VITE_LOG_TELEMETRY` (both OFF by default everywhere) gate `logger.debug()` and `logger.telemetryTrace()` respectively; the truthy parser now accepts `true` / `1` / `yes` / `on` (case-insensitive). New `frontend/.env.example` documents both flags (placed in `frontend/` because Vite reads `.env*` from `envDir`, which defaults to the directory holding `vite.config.ts`). `frontend/vite.config.ts` additionally aborts any `pnpm build` whose merged Vite env (`loadEnv('production', envDir, 'VITE_')`, so the guard sees the same values the bundler will inject into `import.meta.env` — including `.env.production` / `.env.local`, not just shell env) carries a truthy `VITE_LOG_TELEMETRY`, so a misconfigured production bundle (which would otherwise bypass the PII redactor by design) cannot ship.
- Document-level traceability registries restored per STC §4.2: `trace/requirements/{module}.yaml` (12 files, 130 REQ entries with titles harvested from the markdown headings and the hazard list propagated from each REQ's `FROM @H-…@` annotation) and `trace/journeys/{phase}.yaml` (7 files, 23 UJ entries with the upstream `REQ` list). The trace CLI parser now distinguishes a tag *declaration* (bare `@TAG@`) from a downstream *citation* inside `(FROM: …)`, so `trace check` no longer reports file-list mismatches for REQs that are cross-referenced from other REQ documents and `findDuplicates` no longer flags citations as INV-008 violations. Registry presence is enforced in two places: `pnpm trace check` exits non-zero when any module/phase lacks its YAML, and a new vitest spec (`frontend/scripts/trace/__tests__/presence.spec.ts`) keeps the unit-test CI gate honest even when `trace check` isn't part of a particular workflow. Resolves PR-002 deferred from the v0.3.0-alpha release audit (closes #264)
- P1 Safety Core coverage gate now enforced **per file** instead of as a global aggregate — `frontend/vitest.config.p1.ts` sets `thresholds.perFile: true`, so a single well-covered P1 file can no longer mask uncovered branches in another P1 file. Defensive branches in `profile-migrations.ts` / `session-migrations.ts` (missing up-function for an intermediate version; throwing up-function) are now reachable from tests via a pure injectable walker, and the legacy Title-Case `Draft → draft` schema arm is covered alongside the already-tested `Verified` arm (closes #262, TECH-019)
- Stryker mutation testing scoped to `frontend/src/core/**` (P1 Safety Core), driven by `vitest.config.p1.ts` for framework-free runs. The gate is a binary pass/fail contract — `thresholds.high`, `thresholds.low` and `thresholds.break` are collapsed onto a single value (`70`) so the score renders as pure green-or-red with no "amber" tier. New `pnpm --filter frontend test:mutation` script and TESTING.md §7 document the runner, exclusions, threshold, and local workflow. CI gate wired up as `.github/workflows/mutation.yml` (P1 Mutation Score check, no `continue-on-error`, HTML report uploaded as artifact): always runs on PRs to `main`, runs on PRs to `develop` only when the diff touches P1 source, the Stryker / Vitest-P1 configs, the lockfile, or the workflow itself. CI invocation uses `--reporters dots,clear-text,html` (quiet logs + survivor summary + uploaded artefact); worker concurrency left at Stryker's `os.cpus().length - 1` default. A score below `thresholds.break` hard-fails the PR (closes #260, TECH-007/PR-015)
- `publish-release.yml` now marks SemVer pre-release tags (`-alpha` / `-beta` / `-rc`) as GitHub pre-releases and stable tags as `latest`, instead of always publishing a stable "latest" release (`gh release create` does not infer this from the tag)
- `pnpm` overrides force patched transitive dev dependencies (`fast-uri` ≥3.1.2, `@babel/plugin-transform-modules-systemjs` ≥7.29.4, `js-cookie` ≥3.0.7), clearing the four high-severity advisories that failed the `pnpm audit --audit-level high` CI gate
- `/issue` command now sets GitHub's native parent/child (sub-issue) relationship for Tasks via the sub-issues API, instead of recording the parent only as body text

- Hide internal Performance and wind warning identifiers in briefing output while retaining warning details.
- Accept unverified pilot-sourced ground-roll surface multipliers for takeoff and landing.

- Release TAF retry controls immediately when retrieval is interrupted offline.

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

[0.3.0-alpha]: https://github.com/naturelle137/AeroDash/releases/tag/v0.3.0-alpha
[0.2.0-alpha]: https://github.com/naturelle137/AeroDash/releases/tag/v0.2.0-alpha
[0.1.0-pre-alpha.1]: https://github.com/naturelle137/AeroDash/releases/tag/v0.1.0-pre-alpha.1
[0.1.0-pre-alpha]: https://github.com/naturelle137/AeroDash/releases/tag/v0.1.0-pre-alpha
