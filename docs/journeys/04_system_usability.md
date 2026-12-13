# User Journeys - Phase D: System & Usability

Focus: UI resilience and environmental factors.

---

## <a name="UJ-D-001"></a>UJ-D-001: Cockpit Usability & Stress Test

**Persona:** Pilot (Night Flight)

**Context:** Setting up for a late-night cross-country flight in a dark cockpit with spotty cellular reception. The pilot copied the destination runway data earlier and has not verified it against the AIP; AeroDash downloads no airfield data. The entered field elevation is 1,250 ft.

**Goal:** Wants to plan a flight confidently from a dark cockpit with unreliable connectivity, and to feel certain that the briefing pack clearly flags any data the pilot hasn't personally verified.

**Journey:**

| Phase | User Action | Thoughts / Feelings | Observable System Reaction |
| :--- | :--- | :--- | :--- |
| **Cockpit Prep** | Switches to dark mode. | "Don't want to ruin my night vision with a bright white screen." | The application switches to a high-contrast dark theme and keeps it after a reload. |
| **Connection Drop** | Loses cellular signal and reopens the app. | "Cell service is dead out here. Hopefully the app still works." | The installed app opens from its cache with the locally stored aircraft. |
| **QNH Entry** | Saves the runway declaration, enters QNH 1008 hPa and copies the saved runway elevation. | "ATIS said 1008. Let me punch that in." | The system shows the derived pressure altitude, 1394 ft for 1,250 ft elevation (standard-atmosphere method, not the 30 ft/hPa rule of thumb). |
| **QNH Typo** | Enters "800" hPa. | "Oops, wrong number." | No pressure altitude is derived: 800 hPa is outside the supported 850–1100 hPa model range. |
| **Unusual QNH** | Enters 940 hPa and confirms the entry. | "A deep low tonight. I checked, it really is 940." | `WARN-UI-001` appears; after confirmation it is marked confirmed and stays active. |
| **Briefing Generation** | Downloads the Briefing Pack PDF. | "Let me save this to my kneeboard before takeoff." | `CRIT-UI-001` blocks the download until the pilot acknowledges the unverified data. |
| **Export Review** | Reviews the PDF. | "Ah, I never verified that destination runway." | Unverified values carry an `[UNVERIFIED]` marker and the PDF includes the unverified-data disclaimer. |
| **Notification in Export** | Scrolls through the PDF. | "The warnings I saw on screen are in the document too." | Active warnings appear beside the affected values, e.g. "Draft Profile Active" in the loading and M&B tables and the QNH warning under Performance. |

**Outcome:** The pilot uses the application under adverse conditions — dark cockpit, no connectivity. An implausible QNH is refused, an unusual one is flagged, and the exported PDF carries the unverified markers and active warnings.

Evidence: `night-briefing.feature`, UJ-D-001 (Chromium, 390 and 1440 px). Synthetic data verifies software wiring only.

### Variant: Advanced student (`P-STU-ADV`)

**Persona:** Advanced student (PPL phase 3+) preparing a supervised night cross-country for a new night endorsement.

**Context:** Same dark cockpit, connectivity and unverified destination runway as above. The student intends to take the briefing pack to the instructor before the sortie.

**Goal:** Prepare the demanding night sortie correctly and understand every flag well enough to explain it to the instructor.

**Differences from the base journey:** The student reads each warning and the `[UNVERIFIED]` marker as a learning point and keeps the exported PDF as the document to discuss with the instructor. The mechanics, thresholds and system reactions are identical to the base journey.

**Out of scope:** The application does not model instructor review, approval or authorisation. The student and instructor handle that outside the application.

## <a name="UJ-D-002"></a>UJ-D-002: Unverified Data Verification Flow

**Persona:** Pilot

**Context:** A pilot is preparing a flight to a destination and enters its runway as a manual declaration with a source reference. AeroDash downloads no airport data; the declaration (TORA, LDA, field elevation, surface) starts unverified. The aircraft profile is already verified.

**Goal:** Wants to verify the runway declaration against the official AIP before generating a final briefing, and to see which values are still unchecked.

**Journey:**

| Phase | User Action | Thoughts / Feelings | Observable System Reaction |
| :--- | :--- | :--- | :--- |
| **Initial State** | Saves the destination runway with its source reference. | "Let me check what I copied." | Each saved runway field shows an "Unverified" toggle. |
| **Manual Cross-Check** | Compares TORA with the AIP and verifies the field. | "The AIP value matches." | TORA shows "Verified"; the other fields stay unverified. |
| **Batch Verification** | Verifies LDA and field elevation, opens the Briefing Pack, requests the PDF and chooses "Mark all as Verified". | "The rest matches too." | `CRIT-UI-001` offers "Mark all as Verified" for the saved runway. It marks the declaration verified, closes the preview and acknowledges nothing. |
| **Export** | Reopens the Briefing Pack and downloads the PDF. | "Now the final copy." | The runway carries no `[UNVERIFIED]` marker and, with nothing else unverified, no warning blocks the download. |

**Outcome:** The pilot takes responsibility for the runway values by verifying them individually or all at once against the entered source. Aircraft profiles, weather and other entries keep their own verification status; imported airport source records stay unverified.

Evidence: `runway-verification.feature`, UJ-D-002 (Chromium, 390 and 1440 px). Synthetic data verifies software wiring only.

## <a name="UJ-D-003"></a>UJ-D-003: Reporting a Defect, Suggesting a Feature, or Raising a Security Concern

**Persona:** Pilot (non-developer)

**Context:** During flight prep, the pilot notices that the Mass & Balance view displays an unexpected CG value after switching aircraft profiles. Later, on a different session, the pilot has an idea for a feature: showing wind correction directly on the runway diagram. On a third session, the pilot suspects an input field accepts a value that could be used to bypass a safety warning.

**Goal:** Wants to share each finding with the AeroDash team without leaving the app cold-handed, without learning a structured bug-report format from scratch, and without putting potentially-sensitive vulnerability detail into a public issue.

**Journey:**

| Phase | User Action | Thoughts / Feelings | Observable System Reaction |
| :--- | :--- | :--- | :--- |
| **Enter hub** | Opens the contribution hub from the sidebar footer link "Help / contribute", or from the Home card on a narrow screen. | "Where do I send this? I've never used GitHub." | The `/contribute` view loads with three labelled buttons — *Report a defect*, *Request a feature*, *Report a security vulnerability* — each with a one-sentence description and an info tooltip. |
| **Pick category — defect** | Opens the `(i)` tooltip on "Report a defect" to confirm it fits, then clicks the button. | "Yes — a wrong number shown by the app. That matches 'defect'." | The view replaces the three-button grid with the guided defect form. |
| **Fill the defect form** | Types a short title, fills in the description, reproduction steps, picks "Major" severity, leaves the safety hazard reference blank, and accepts the auto-detected environment string. | "It's basically asking me what happened and how to reproduce it. The environment is already filled in — nice." | Each required field reveals its inline help text above the input. The "Open GitHub to submit" button stays disabled until all required fields are filled. The "Advanced (optional)" disclosure conceals the rarely-needed hazard reference field. |
| **Hand off to GitHub** | Clicks "Open GitHub to submit ↗". | "Let's see what happens." | A new browser tab opens at GitHub's "new issue" page with the bug template preselected and the entries prefilled; the app clears the form. The pilot completes and submits the report on GitHub. A blocked popup keeps the report and shows a fallback link. |
| **Return to category — feature (later session)** | Returns to `/contribute`, hovers the tooltip on "Request a feature", clicks the button. | "Wind correction on the runway diagram would be useful." | The guided feature form replaces the category buttons. The DoD field pre-fills with "- [ ] " so the pilot just continues typing. |
| **Pick category — security (third session)** | Clicks "Report a security vulnerability". Reads the explanation. | "This shouldn't be public — good that the app says so." | The view replaces the category grid with a single card explaining that security reports are private, with a primary button "Open the private security form on GitHub ↗". No in-app input fields are shown. The pilot clicks the button and a new tab opens at GitHub's private advisory form. |
| **See contribution promotion** | Notices the "How else can you help?" panel below the buttons. | "Oh — I can also just report what worked badly, or fix a typo in the docs. That sounds doable." | The panel lists four ways to contribute and links to the public issue list and the GitHub repository, each opening in a new tab. |

**Outcome:** The pilot reports the defect with the existing GitHub bug template, prefilled and ready to submit. The feature suggestion lands in the correct GitHub template too. The suspected vulnerability goes through GitHub's private advisory workflow and never touches the public issue tracker. None of the three reports required learning a new format — the app translated plain-language prompts into the structured GitHub fields on handoff.

Evidence: `contribute.feature`, UJ-D-003 (Chromium, 390 and 1440 px).

## <a name="UJ-D-004"></a>UJ-D-004: Keep, Erase and Restore Local Aircraft Data

**Persona:** Private pilot maintaining aircraft profiles on a personal browser.

**Context:** Before clearing local preparation data, the pilot wants a recoverable fleet copy. This journey covers current single-user local preparation; there is no account, remote sync or consent-withdrawal consumer.

**Goal:** Deliberately keep or discard a backup, understand incomplete deletion, and restore aircraft without treating imported data as verified.

**Journey:**

| Step | User action and intent | Observable system reaction |
| :--- | :--- | :--- |
| **1. Check before exporting** | Opens `/privacy` to keep a fleet copy before deletion. | The view shows the available profile count. A failed fleet read makes it unavailable and disables both downloads; the alert advises reload. Unreadable records have a separate warning: they will be omitted from export but permanently erased by deletion. |
| **2. Save deliberately** | Clicks “Download fleet backup for restore”, checks that the browser saved the download, and chooses a protected location or deliberately discards it. Stops before deletion if an omitted-record warning means needed data is missing; updates AeroDash to recover those records first. | A timestamped fleet JSON download starts; the view reports generation and warns of any omitted records. Generation is not proof that the file was retained. The unencrypted file contains readable aircraft data, including any personal or cost data in the profiles. |
| **3. Reconsider deletion** | Clicks “Delete all local data…”, reads the irreversible-loss warning, then chooses “Cancel” if unsure. | The confirmation dialog closes without deleting data. “Delete everything” is enabled only when the confirmation field contains `DELETE ALL DATA` (surrounding whitespace is ignored). |
| **4. Confirm deletion** | Reopens the dialog, types `DELETE ALL DATA`, then clicks “Delete everything”. | Deletion attempts the fleet and AeroDash Web Storage keys, including saved working-session, preferences and manual-runway data. A complete report shows “Local data cleared” with a timestamp. Downloaded backups remain outside the wipe; the running tab's in-memory M&B state is not cleared, so the pilot reloads before starting fresh. |
| **5. Recover from incomplete erasure** | If the critical alert says “Erasure incomplete”, restores storage access and repeats the deletion with the same explicit confirmation. Follows the alert's browser “Clear site data” advice if deletion still fails. | Reachable stores are still cleared, but no success notice appears while failures remain. Data may remain in inaccessible storage. A successful retry replaces the incomplete result with the completion notice. |
| **6. Preview a recovery copy** | Opens `/fleet`, chooses the saved JSON under “Restore fleet backup”, and reviews the listed registrations. Chooses “Cancel restore” to reconsider. | A valid backup produces “Review … aircraft” and says all will be Draft. Preview writes nothing; cancellation removes it and preserves the existing fleet and preparation. |
| **7. Confirm or correct** | Chooses “Confirm restore”, or corrects the file after a refusal. | Invalid JSON, unsupported versions, invalid records/counts, files over 5 MB, more than 100 profiles, or registration conflicts are refused with an alert. A successful restore adds new Drafts with new identities; existing aircraft and preparation stay in place. A storage abort preserves existing data and leaves the preview available for retry. |
| **8. Recheck before use** | Reviews each restored aircraft against its applicable POH/AFM, weighing report and other original sources, including imported performance tables, units and provenance. | Restored aircraft remain unverified Drafts; selecting one exposes the draft warning. A successful restore does not validate aircraft data or flight suitability. |

**Boundaries:** Export and restore cover the fleet, excluding the working session, preferences and manual runway. Restoring a backup does not undo a wipe of those excluded items. The pilot handles retained downloads separately; local erasure is not account closure or remote deletion.

An unlocked shared browser has no confidentiality protection. The optional app lock on `/privacy` hides the app behind a passcode in each new or reloaded tab, also offline, and "Lock now" locks all open tabs. It is not encryption: data and exports stay readable. Export before locking; export and restore need an unlocked app. A forgotten passcode cannot be recovered, and deleting all local data from the lock screen is the only in-app way back ([ADR-016](../architecture/adr/016-app-lock-access-boundary.md), [ADR-015](../architecture/adr/015-local-at-rest-risk.md)). The app lock is covered by the [app lock scenarios](../../frontend/tests/e2e/features/phase-sys-pwa/app-lock.feature). A privacy opt-in store remains held until a real sync/analytics consumer and accepted [#285 processing scope](https://github.com/naturelle137/AeroDash/issues/285) exist; this journey adds no flag or store.

**Verification scope and sources:** This is a behavior/verification specification, not an executed test result. [Privacy UI](../../frontend/src/views/PrivacyView.vue), [Fleet UI](../../frontend/src/modules/aircraft/views/FleetManagementView.vue), [restore validation](../../frontend/src/modules/aircraft/services/fleet.import.ts) and the [data-rights contract](../architecture/data-rights.md) define the current interactions and limits related to [REQ-SYS-014](../requirements/system.md#req-sys-014-erasure-of-all-personal-data) and [REQ-SYS-015](../requirements/system.md#req-sys-015-export-of-all-personal-data). The [erasure scenarios](../../frontend/tests/e2e/features/phase-sys-pwa/privacy-erasure.feature) specify inaccessible-storage reporting and retry. The [production restore tests](../../frontend/tests/offline-production/fleet-restore.spec.ts) cover synthetic export/erase/restore, cancellation, refusal, storage abort and retry, plus cached service-worker reload and restore while offline. That cached/offline scope is neither a physical-device guarantee nor security or operational validation; executing those scenarios supplies separate evidence.

Evidence: `privacy-erasure.feature`, UJ-D-004 (Chromium, 390 and 1440 px). Synthetic data verifies software wiring only.

### UJ-STRESS-007: Offline reopen during preparation

A pilot enters a payload, loses connectivity and reopens Flight Prep from the cached app. The entry is still present. Evidence: `stress-journeys.feature`, UJ-STRESS-007 (Chromium, 390 and 1440 px). Synthetic data verifies software wiring only.
