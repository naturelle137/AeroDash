# Flight Preparation Page — UX Pattern

This document describes the unified Flight Preparation page (`MassBalanceView.vue`),
its numbered prep-card section pattern, the aircraft-selection → M&B unlock flow, and
the mapping between UI state machine states and visual presentation.

See also: [`design_system.md §8`](design_system.md) for the prep card anatomy and
[`ADR-005`](../architecture/adr/005-flight-prep-unified-view.md) for the decision
record.

---

## 1. Concept: Numbered Section Progression

The Flight Preparation page presents a pilot's pre-flight workflow as a series of
numbered sections (01–07). Each section corresponds to a domain module:

| Step | Label | Module |
| --- | --- | --- |
| 01 | Flight | Flight plan: date, departure, destination, optional alternate, saved runways |
| 02 | Aircraft | Aircraft Management |
| 03 | Load | Mass & Balance |
| 04 | Fuel & Endurance (electric aircraft: Energy & Endurance) | Fuel & Endurance |
| 05 | Conditions | Weather per aerodrome |
| 06 | Takeoff & landing | Performance |
| 07 | Summary | Decision view |

A link row at the top reaches every section.

The numbering is a **suggested order**, not a strict wizard. A pilot who only needs
Mass & Balance can use section 03 without any obligation to visit the others.

This pattern was introduced because the previous design had a single, standalone M&B
view with no context for how additional modules would integrate. The numbered sections
give pilots an immediate mental model of the complete pre-flight workflow.

---

## 2. Aircraft Selection → M&B Unlock Flow

### 2.1 Flow Description

1. The page mounts with `store.uiState = 'INITIAL'`.
2. Section 01 (Aircraft) is always visible and interactive. The pilot selects an
   aircraft from the persisted fleet dropdown.
3. `onAircraftSelected` is called: the selected profile is validated against
   `AircraftContextSchema` (Zod). If validation fails, an inline `ERROR_CRITICAL`
   alert is shown inside the Aircraft section. If it passes, `store.loadProfile(profile)` is
   called.
4. The store transitions `INITIAL → LOADING → UNCONFIGURED`.
5. `viewModel.mbLocked` becomes `false` (it is `true` while state is `INITIAL` or
   `LOADING`).
6. Section 02 (M&B) removes its locked overlay and mounts the station input fields and
   CG envelope chart.

### 2.2 Visual Transition

| Step | Section 02 appearance |
| --- | --- |
| No aircraft selected (`INITIAL`) | `border-left: 3px solid --color-border`, `opacity: 0.7`, padlock icon overlay |
| Loading profile | Padlock overlay still shown; loading spinner inside the Aircraft section |
| Aircraft loaded (`UNCONFIGURED`) | `border-left: 3px solid --color-primary`, full M&B UI mounts |

The border-color transition uses `transition: border-color var(--transition-normal)` —
a 200 ms ease-out — to animate the colour change without layout shift.

### 2.3 Error Handling

If the selected aircraft profile fails Zod validation, an inline `role="alert"` error
banner appears inside the Aircraft section. The store state remains `INITIAL`; the Load section stays
locked. The pilot can select a different aircraft to retry.

---

## 3. Section 01 — Aircraft

Always visible. Contains:

- **Aircraft select dropdown:** Lists persisted fleet profiles, grouped by verification status.
- **Category dropdown:** Shown only when the selected aircraft has more than one
  certification category. Disabled while `viewModel.inputsDisabled` is true.
- **Selected aircraft label:** Displayed in the the Aircraft section header once an aircraft is
  loaded (`registration — manufacturer model`), styled with `--color-primary`.
- **Loading spinner:** `aria-busy="true"` row shown during profile load.

---

## 4. Section 02 — Mass & Balance

Locked until an aircraft is loaded (see §2). Once unlocked:

### 4.1 Header State Badge

The section header displays a contextual badge derived from `viewModel.bannerSeverity`:

| Badge | Condition | Visual |
| --- | --- | --- |
| Padlock + "Select aircraft to unlock" | `mbLocked = true` | Muted icon + text |
| `VERIFIED SAFE` | `state = VERIFIED_SAFE` | Green pill |
| `WARNING` | `state = WARNING` | Amber pill |
| `CRITICAL` | `state = ERROR_CRITICAL` | Red pill |
| (none) | `UNCONFIGURED` / `UNVERIFIED` | No badge |

### 4.2 Status Banner

A full-width alert banner appears when `bannerSeverity` is non-null. It renders all
active store notifications as individual lines. The `role="alert"` attribute is always
set; `aria-live="assertive"` is used for `ERROR_CRITICAL` and `aria-live="polite"` for
other states.

When the loaded aircraft context carries fleet status `draft` (unverified profile),
the Mass & Balance store prepends notification **`WARN-AC-002`** (“Draft Profile Active”,
persistent WARNING per the notification register) on every computation pass, so the banner
shows the advisory alongside any limit violations (REQ-AC-005 / H-011). Catalogue
fixtures omit `status` and default to `verified` at validation time.

### 4.3 Two-Column Desktop Layout

On viewports ≥ 900 px, the M&B content splits into:

- **Left (42%):** Station input list (`MassStationInput` components inside
  `InputGroupCard`), with a "Reset Payload" button below. The column is independently
  scrollable with `max-height: calc(100vh - 16rem)`.
- **Right (58%):** CG Envelope Chart + Result Summary, `position: sticky` to the
  header so it remains in view as the pilot scrolls through stations.

On narrower viewports the layout stacks vertically, with the Result Summary using
`position: sticky; bottom: var(--nav-bottom-height)` so it stays at the viewport
bottom above the mobile tab bar.

---

## 5. Sections 04–07

- **04 Fuel & Endurance:** usable fuel summary, burn path, manual fuel plan and its
  results. For electric aircraft the section is titled **Energy & Endurance** and shows
  a manual energy budget instead.
- **05 Conditions:** temperature, wind and QNH once per aerodrome, METAR/TAF retrieval.
  Manual inputs work offline.
- **06 Takeoff & landing:** takeoff and landing lookup from the loaded aircraft's tables,
  corrections, runway wind components and units. Elevation, heading and distances come
  from the saved runway; the wind override and the references stay in folds.
- **07 Summary:** the decision view, with no overall status. The manual runway form sits
  in **01 Flight**, closed while the saved runways are selectable.

### 5.1 Optional Folds

Optional inputs and supporting detail sit in folds that are closed by default. A fold
opens, and stays open, while it holds an active entry, including a restored draft.
**Uncorrected table distances** also starts open while no corrected distance exists.

`WARN-`, `CRIT-` and `ERR-` notifications are never hidden in a closed fold: they
render outside the folds, or in a fold that their triggering entry holds open.

### 5.2 Section Budgets

Visible fields and words per section are limited by `SECTION_BUDGETS` in
[`cockpit-ux.steps.ts`](../../frontend/tests/e2e/steps/cockpit-ux.steps.ts).

---

## 6. State Machine → UI Mapping

The `viewModel` computed property in `MassBalanceView.vue` is the **single source of
truth** for all rendering decisions. It maps the Pinia store `uiState` to presentational
flags. The full state machine is defined in
[`docs/architecture/frontend_state_machine.md`](../architecture/frontend_state_machine.md).

| `uiState` | `mbLocked` | `inputsDisabled` | `bannerSeverity` | `canExport` |
| --- | --- | --- | --- | --- |
| `INITIAL` | `true` | `true` | `null` | `false` |
| `LOADING` | `true` | `true` | `null` | `false` |
| `UNCONFIGURED` | `false` | `false` | `null` | `false` |
| `UNVERIFIED` | `false` | `false` | `null` | `false`\* |
| `VERIFIED_SAFE` | `false` | `false` | `success` | `true` |
| `WARNING` | `false` | `false` | `warning` | `true` |
| `ERROR_CRITICAL` | `false` | `false` | `critical` | `false` |

\* Export is blocked in `UNVERIFIED`; a confirmation modal is required
(`exportRequiresConfirmation: true`).

---

## 7. Operational Disclaimer

A non-blocking advisory notice is rendered at the bottom of the page (`role="note"`):

> **Advisory only** — verify all results against the official POH/AFM before flight.
> This tool is not a certified aviation device.

It uses `--color-warning-bg` and `--color-warning` border to draw attention without
triggering the `ERROR_CRITICAL` visual treatment. It is always visible, regardless of
state, to reinforce that AeroDash is an advisory tool only.

---

## 8. Page Header

The top of the view renders a page title ("Flight Preparation") and a subtitle listing
the module sequence ("Mass & Balance · Performance · Weather · Fuel") as an orientation
aid. This is distinct from the app shell header and scrolls with the page content.
