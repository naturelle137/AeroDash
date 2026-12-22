# User Journeys - Phase C: Performance & Safety (Edge Cases)

Focus: Behaviour at the limits of the performance envelope — extrapolation, overrides, and unknown airfields.

---

## <a name="UJ-C-001"></a>UJ-C-001: Hot & High + Controlled Extrapolation

**Persona:** Pilot

**Context:** A pilot is preparing a Tecnam P2008JC for departure from Luxor (HELX) during a severe summer heatwave, and later calculating for a high-altitude mountain lake departure.

**Goal:** Wants to know if the aircraft can safely take off in extreme heat or at high altitude — even when conditions go beyond the POH charts.

**Journey:**

| Phase                       | User Action                                                                       | Thoughts / Feelings                                                                | Observable System Reaction                                                                                                                           |
| :-------------------------- | :-------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Heat Envelope**           | Enters a temperature of 54 °C (above the 50 °C maximum of the aircraft’s table).  | "It's roasting out here. Is it even safe to take off?"                             | The system uses the table-boundary distance with a +20 % penalty and flags it as extrapolated. A temperature advisory (`WARN-UI-001`) is also shown. |
| **Extrapolation Awareness** | Notices the extrapolation flag on the result.                                     | "The app noticed we're off the standard charts. At least it's being conservative." | The system warns that the data is extrapolated beyond the table limits and withholds the distances until the PIC acknowledges.                       |
| **Temperature Breach**      | Enters 57 °C (beyond the 10 % extrapolation limit).                               | "What if we wait until the afternoon peak?"                                        | The system calculates no distance and states that the temperature exceeds the table maximum by more than the fixed 10 % extrapolation limit.         |
| **Altitude Breach**         | Enters a pressure altitude of 11,100 ft (11 % above the 10,000 ft table maximum). | "This lake is high up. Let's see if the numbers work."                             | The system calculates no distance and states that the pressure altitude exceeds the table maximum by more than the fixed 10 % extrapolation limit.   |

**Outcome:** The pilot avoids taking an uncalculated risk in extreme conditions. Within the 10% extrapolation band, the system provides a highly conservative estimate with a penalty and requires acknowledgment. Beyond that, it refuses to calculate entirely.

The temperatures and altitudes illustrate a table ending at 50 °C and 10,000 ft; they are not P2008JC AFM values. Evidence: `extrapolation-acknowledgment.feature`, UJ-C-001 (synthetic table).

### Variant: Advanced student (`P-STU-ADV`)

**Persona:** Advanced student (PPL phase 3+) preparing a supervised hot-and-high or mountain sortie for a new endorsement.

**Context:** Same aircraft, conditions and POH limits as above, in the pre-solo authorisation context. The student plans to discuss the result with the instructor.

**Goal:** Recognise the edge of the envelope: extrapolated results carry a penalty and need acknowledgment, and conditions beyond the 10% band are refused.

**Differences from the base journey:** The student treats the penalised extrapolation at 54 °C, its flag and acknowledgment gate, and the refusals at 57 °C and 11,100 ft as learning points, and does not read an extrapolated result as a comfortable margin. Extrapolation, acknowledgment and pressure-altitude behaviour are unchanged.

**Out of scope:** The application does not model instructor review, approval or authorisation. The student and instructor handle that outside the application.

## <a name="UJ-C-002"></a>UJ-C-002: The "Unknown Airfield" (Manual Override)

**Persona:** Pilot

**Context:** Flying into an unregistered private grass strip to visit family.

**Goal:** Wants to plan a safe arrival at an unlisted private strip using personal knowledge of the runway.

**Journey:**

| Phase                   | User Action                                                                                          | Thoughts / Feelings                                                               | Observable System Reaction                                                                                                                                                                                                                                                                   |
| :---------------------- | :--------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Unlisted Strip**      | Opens the manual runway form, chooses “No ICAO indicator” and names the strip.                       | "Not surprised this farm strip has no code."                                      | The system accepts the name in place of an ICAO location indicator. There is no airport database or search.                                                                                                                                                                                  |
| **Manual Entry**        | Enters designator, bearing, TORA, LDA, field elevation and surface, then takeoff headwind and slope. | "600 m for takeoff, but the trees leave me 550 m to land."                        | The system labels the runway “User-entered, not airport-validated” and compares the required takeoff distance with it.                                                                                                                                                                       |
| **Arrival Check**       | Loads the aircraft, plans the trip fuel and enters landing headwind and slope.                       | "Taking off fits. Can I land there as well?"                                      | The system takes the estimated trip-arrival mass, compares the landing distance over 50 ft with the entered LDA and reports “Insufficient runway” (`CRIT-PF-002`). It states that wind, surface and slope were not corrected and that the comparison must not be used for runway assessment. |
| **Obstacle Definition** | Saves a 50 ft tree and its distance beyond the end of TODA with the runway.                                                | "There's that big oak near the fence line."                                       | The decision view shows the aircraft's estimated height at the tree from the aircraft's POH climb table, marked ESTIMATED, or names the missing climb table; it forms no verdict.                                                                                                                        |
| **Awareness**           | Opens the Briefing Pack.                                                                             | "Makes sense. It's relying entirely on my own inputs. I bear the responsibility." | The Briefing Pack carries the pilot-entered runway label, the insufficient-LDA result, the obstacle row with its estimated height or missing climb table.                                                                                                                                            |

**Outcome:** The pilot maintains full PIC authority to calculate performance for unlisted airfields. The system shows that the arrival does not fit the declared LDA and that the results depend on unverified, pilot-provided data.

Evidence: `manual-runway-entry.feature`, UJ-C-002 (synthetic aircraft and strip).

## <a name="UJ-C-003"></a>UJ-C-003: Estimation Transparency (Missing Distance Type)

**Persona:** Pilot

**Context:** A pilot is calculating takeoff performance for an older aircraft whose POH only provides Takeoff Roll (TOR) distances — no 50ft obstacle clearance (Takeoff Distance) data is published.

**Goal:** Wants to get a usable takeoff distance figure even when the POH doesn't provide one, and wants to understand the origin and reliability of the number.

**Journey:**

| Phase             | User Action                                                                                  | Thoughts / Feelings                                                                                                                                                                                                | Observable System Reaction                                                                                                                                                           |
| :---------------- | :------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Setup**         | Selects the aircraft profile and enters the flight conditions (mass, altitude, temperature). | "Let's see the takeoff distance for this short runway."                                                                                                                                                            | The system calculates the Takeoff Roll from the POH data via interpolation.                                                                                                          |
| **Result Review** | Reviews the calculated Takeoff Distance.                                                     | "There's a distance figure, but it has a flag on it. What does that mean?"                                                                                                                                         | The system displays the Takeoff Distance, derived from the Takeoff Roll using the CAA SSL 07 conversion ($TOD = TOR \times 1.9$). The result is flagged as "ESTIMATED (CAA SSL 07)." |
| **Understanding** | Reads the estimation flag.                                                                   | "So the POH only gives me a roll distance, and the system is using a standard industry factor to estimate the obstacle clearance distance. That's conservative but generic — not tested for my specific airframe." | The "ESTIMATED" flag is clearly visible, distinguishing this value from POH-backed calculations.                                                                                     |
| **Export**        | Generates a PDF briefing pack.                                                               | "Let me print this for my kneeboard."                                                                                                                                                                              | The exported PDF carries the "ESTIMATED (CAA SSL 07)" flag on the derived distance value, ensuring the paper copy reflects the same data provenance the pilot saw on screen.         |

**Outcome:** The pilot receives a usable — but clearly flagged — takeoff distance even when the POH lacks the data. The "ESTIMATED" flag ensures full transparency: the pilot knows the obstacle clearance distance is a conservative generic factor ($\times 1.9$), not a certified airframe-specific value.

Evidence: `corrected-distances.feature`, UJ-C-003 (synthetic table).

### UJ-STRESS-001: Rapid preparation changes

A pilot alternates synthetic aircraft, runway and wind entries. Performance and the Briefing Pack show only the current preparation; unavailable results are withheld. Evidence: `stress-invalidation.feature`, UJ-STRESS-001 (Chromium, desktop and mobile). Synthetic data verifies software wiring only.

### UJ-STRESS-005: Hot and high takeoff

A pilot enters a high temperature on a synthetic hot-and-high table. The persistent WARN-PF-003 high density altitude warning appears and cannot be dismissed. Evidence: `stress-journeys.feature`, UJ-STRESS-005 (Chromium, 390 and 1440 px). Synthetic data verifies software wiring only.

### UJ-STRESS-006: Upper-axis extrapolation

A pilot enters a mass beyond the synthetic table. Distances stay withheld until the extrapolated data is acknowledged, then show with the penalty note. Evidence: `stress-journeys.feature`, UJ-STRESS-006 (Chromium, 390 and 1440 px). Synthetic data verifies software wiring only.
