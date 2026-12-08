# User Journeys - Phase A: Fleet Management & Setup

Focus: Creating, validating, and managing aircraft profiles.

---

## <a name="UJ-A-001"></a>UJ-A-001: The "Fleet Admin" Workflow (Complex Profile)

**Persona:** Fleet Admin / Owner

**Context:** The admin of a flying club needs to set up a Beechcraft Bonanza A36 — an aircraft with a complex CG envelope (forward limit varies from 74" at 3100 lbs to 80" at 3600 lbs) and a fuel moment lookup table (Volume/Weight to Moment as printed in the POH). They have the Pilot Operating Handbook open at the loading and envelope pages.

**Goal:** Wants to feel confident that every aircraft in the fleet is set up exactly like the book, and that no pilot can accidentally use an incomplete profile.

**Journey:**

| Phase                 | User Action                                                                                    | Thoughts / Feelings                                                                                                                 | Observable System Reaction                                                                                                                                                                                            |
| :-------------------- | :--------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Profile Creation**  | Initiates the creation of a new aircraft profile for a Bonanza A36.                            | "I have the POH here, let's get this new bird into the system."                                                                     | A new, empty profile appears. The system identifies it as `Draft` (not yet verified for flight use).                                                                                                                  |
| **Envelope Entry**    | Declares the POH units, then enters the CG envelope polygon points from the POH.               | "This envelope isn't a simple box — the forward limit shifts with weight. I'll enter each vertex exactly as it's drawn in the POH." | The system stores the envelope as a polygon of 4 to 20 points. The declared units (e.g. `lb`, `in`) are shown on the envelope columns.                                                                                |
| **Fuel Moment Table** | Looks for a way to enter the POH fuel moment table row by row.                                 | "The POH gives me a table for fuel moment, not a simple arm."                                                                       | The wizard and editor offer no row entry for lookup tables. A station whose profile already carries a table (imported exchange file) shows the row count and a disabled fixed-arm field.                              |
| **Safety Gate**       | Attempts to use the `Draft` profile to perform a flight calculation.                           | "Let me see if it's ready for a quick flight plan."                                                                                 | Selecting the profile requires an unverified-data acknowledgement. The warning `WARN-AC-002` `"Draft Profile Active"` stays listed in the preparation notifications.                                                  |
| **Approval**          | Reviews all entered data against the POH, then signs off with initials, POH revision and date. | "Double-checked every number against the POH — envelope, moments, MTOM. They match."                                                | The profile status changes to `Verified`.                                                                                                                                                                             |
| **Lock Enforcement**  | Opens the Verified profile and changes the MTOM.                                               | "Wait, was it really 3600 lbs? …Yes, it was."                                                                                       | The editor states that saving returns the profile to `Draft`. Fields are editable; the Verified record is never changed while it stays `Verified`. Saving drops the sign-off, and the profile must be verified again. |

**Outcome:** The admin feels assured the Bonanza A36 is set up exactly per the POH — including its non-linear CG envelope. Draft profiles stay flagged, and any edit to a Verified profile revokes its sign-off.

Evidence: `aircraft-wizard-creation.feature`, UJ-A-001

## <a name="UJ-A-002"></a>UJ-A-002: Unit-Safety Across a Mixed Fleet

**Persona:** Pilot

**Context:** A pilot who usually flies a Cessna 172 (Imperial) is taking out a Piper PA-28 (Metric) today. The two aircraft use fundamentally different measurement systems.

**Goal:** Wants to avoid a dangerous unit mix-up when switching between aircraft, and to feel certain that every number on screen is in the right system.

**Journey:**

| Phase               | User Action                                                        | Thoughts / Feelings                                                  | Observable System Reaction                                                                                                                                                                                                                                                                                  |
| :------------------ | :----------------------------------------------------------------- | :------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Metric Aircraft** | Selects the PA-28 profile and enters a bag mass of `15`.           | "Okay, bag is 15 kilos. Easy."                                       | The system displays the active unit `kg` adjacent to the mass field and `L` adjacent to all fuel fields. The entered value is shown as `15 kg`.                                                                                                                                                             |
| **Aircraft Switch** | Switches to the Cessna 172 profile.                                | "Actually, let's take the Cessna today."                             | The system reloads the profile. Station units follow the Cessna's declared units (`lb`, `USG`).                                                                                                                                                                                                             |
| **Unit Awareness**  | Notices that every station now displays `lb` or `USG` as its unit. | "Good — I can see right away that we're in pounds now. No guessing." | Every station input and result value displays its unit adjacent to it.                                                                                                                                                                                                                                      |
| **Fuel Entry**      | Enters `50` into the fuel field.                                   | "50 gallons should be plenty for this flight."                       | The system accepts `50` as `USG` (the station's declared unit) and normalizes it internally to SI for calculation.                                                                                                                                                                                          |
| **Result Review**   | Reviews the results and selects `lb` and `in` as result units.     | "Let me see the final weight and CG."                                | Results use the pilot's selected result units (default `kg`, `m`), independent of the aircraft, with the unit adjacent to every value. The CG envelope chart labels its axes, ticks and accessible name in the same units. The Briefing Pack keeps `kg` and `m` and adds a differing selection in brackets. |

**Outcome:** The pilot notices the station unit labels change the moment aircraft are switched, feels confident every value is correctly labelled, and never needs to perform a manual conversion. The system handles all SI normalization internally and transparently.

Evidence: `mixed-fleet-units.feature`, UJ-A-002

## <a name="UJ-A-003"></a>UJ-A-003: Certification Category Switch

**Persona:** Pilot

**Context:** A pilot is preparing a Klemm KL 107B for an aerobatic training flight. The aircraft is certified in both "Normal" and "Utility" categories, each with different MTOM limits and CG envelopes.

**Goal:** Wants to understand how switching categories affects the loading limits, and to feel confident that the system enforces the correct rules for the selected category.

**Journey:**

| Phase                  | User Action                                                                                                                                | Thoughts / Feelings                                                               | Observable System Reaction                                                                                                                                                                                           |
| :--------------------- | :----------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Normal Category**    | Loads the Klemm 107B profile and begins entering the load for a dual flight with instructor in the rear seat. Category is set to "Normal." | "Let me plan this as a normal flight first."                                      | The system displays the Normal category MTOM and CG envelope. All four loading stations (front, rear, baggage, fuel) are available.                                                                                  |
| **Category Switch**    | Switches the certification category from "Normal" to "Utility."                                                                            | "Today is aerobatics — I need to be in Utility category."                         | The system updates the MTOM and the CG envelope to the Utility values. A station that the profile restricts to Normal (rear seat) is no longer available. The CG Envelope Chart redraws with the Utility boundaries. |
| **Load Impact**        | Notices the rear seat station has disappeared from the loading screen.                                                                     | "Right — no passengers in the back for Utility. It's just me and fuel."           | The rear seat input is removed and its mass is excluded; total mass and CG recalculate. Switching back to Normal restores the entered rear seat mass.                                                                |
| **Envelope Awareness** | Reviews the updated CG Envelope Chart.                                                                                                     | "The Utility envelope is much tighter. Let me make sure my fuel load still fits." | The chart plots the recalculated CG point against the Utility envelope only. The pilot compares categories by switching between them.                                                                                |

**Outcome:** The pilot understands that switching certification category fundamentally changes the aircraft's operational limits. The system enforces category-specific rules automatically — different MTOM, different envelope, and restricted loading stations — preventing the pilot from accidentally planning an aerobatic flight with Normal-category limits.

**CRI familiarisation variant (P-CRI):** A Class Rating Instructor walks a newly type-rated pilot through the same category switch, comparing the Normal and tighter Utility envelopes and the changed station availability. The teaching goal is to recognise this aircraft-specific trap, not just reach a Go/No-Go decision. The instructor discusses the result with the pilot; no in-app instructor annotations are assumed.

Evidence: `certification-category-switch.feature`, UJ-A-003

## <a name="UJ-A-004"></a>UJ-A-004: Adding a Battery-Electric Aircraft (Pipistrel Velis Electro)

**Persona:** Pilot / Flight-School Instructor

**Context:** A flying school has just bought a Pipistrel Velis Electro (ICAO `PIVE`) for ab-initio training. The instructor wants to add it to AeroDash alongside the school's Tecnam P2008 JC and Klemm KL 107B. The Velis has no fuel tanks and no engine oil — it has a 24.8 kWh battery pack with a 20% reserve floor and is recharged between sorties.

**Goal:** Set up the Velis profile in minutes, without being asked to enter fuel types, burn sequences, or any other combustion concept that does not apply to a battery aircraft.

**Journey:**

| Phase                    | User Action                                                                                                      | Thoughts / Feelings                                              | Observable System Reaction                                                                                                                                                                                                                           |
| :----------------------- | :--------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Profile Creation**     | Opens the aircraft wizard at `/fleet/new`.                                                                       | "Let's get the Velis in. Hope I don't have to fake a fuel tank." | The wizard opens on step 1 (Identity). A `Powertrain` selector is visible with options `Combustion` (active) and `Electric`.                                                                                                                         |
| **Model Selection**      | Selects `Pipistrel` → `Velis Electro` from the manufacturer / model dropdown.                                    | "Good, it's in the catalogue."                                   | The system auto-fills ICAO `PIVE` and flips the Powertrain selector to `Electric`.                                                                                                                                                                   |
| **Envelope & Weighing**  | Enters the POH CG envelope polygon and basic empty mass (including the battery pack as fixed BEM).               | "Battery mass is just part of the empty weight. That's fine."    | The system accepts the envelope and weighing report exactly as it does for combustion aircraft — no special treatment at this layer.                                                                                                                 |
| **Load Stations**        | Adds the pilot and passenger load stations.                                                                      | "No fuel tank to add, which is exactly what I want."             | The Load Stations step shows only the standard name / arm / limit / unit controls. The `+ Add Fuel Tank` button is absent. The per-station "This station is a fuel tank" toggle is absent. A short note explains that fuel tanks are not applicable. |
| **Battery Pack**         | Enters usable energy `24.8 kWh`, reserve floor `5.0 kWh`, optional nominal voltage `345 V`, chemistry `LiFePO4`. | "The POH numbers map 1:1. No more pretending."                   | A dedicated Battery Pack step appears before Review, only because the powertrain is `Electric`. Inline validation rejects reserve ≥ usable energy.                                                                                                   |
| **Review & Save**        | Reviews the summary page and saves as Draft.                                                                     | "Looks right. No fuel fields, battery numbers are there."        | The review shows `Powertrain: Electric` and the battery pack nameplate. On save the profile is persisted with `powertrain: 'electric'` and `batteryPack: {…}`. No fuel tank fields are present in the saved document.                                |
| **Mass & Balance Use**   | Switches to the Velis profile and opens Mass & Balance.                                                          | "Let me see if the view adapts."                                 | The energy card is titled `Energy & Endurance`. No fuel type or burn-sequence controls are shown.                                                                                                                                                    |
| **Combustion Untouched** | Selects the school's P2008 JC, and later starts a new combustion profile.                                        | "And the combustion aircraft should still look the same."        | The P2008 shows the `Fuel & Endurance` card; the wizard offers `+ Add Fuel Tank` for combustion aircraft.                                                                                                                                            |
| **Later Correction**     | A month later opens the saved Velis profile in the editor to tighten the reserve floor to `4.0 kWh`.             | "Just tweaking the reserve — nothing structural."                | The editor shows `Powertrain: Electric` as read-only. Selecting a combustion model (e.g. Tecnam `P2008 JC`) does not change the powertrain, and the reserve-floor change saves.                                                                      |

**Outcome:** The instructor adds the Velis Electro without encountering a single combustion-only concept. The system represents the aircraft on its own terms: battery pack, reserve floor, energy-based endurance. Combustion profiles behave identically to before — no regression, no mixed UI. The shoehorn defect called out in issue #225 is gone. Once the profile is saved, its propulsion type is frozen: the pilot cannot accidentally flip `Powertrain` through the editor, eliminating the orphaned-topology failure mode called out in issue #231.

Evidence: `electric-aircraft-wizard.feature`, UJ-A-004
