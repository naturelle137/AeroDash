# User Journeys - Phase G: Onboarding & Sync

Focus: Cloud synchronization, collaboration, and offline resilience.

---

## <a name="UJ-G-001"></a>UJ-G-001: New Club Member Onboarding (Organization Sync)

**Status:** not in scope (deferred, not implemented; sync is gated by #285)

**Persona:** Student Pilot (New User)

**Context:** A student pilot has just joined a flying club and needs access to the club's trainer aircraft profiles for flight planning.

**Goal:** Wants to quickly access the club's aircraft profiles after joining, without needing to manually set up every aircraft.

**Journey:**

| Phase               | User Action                                                                                                       | Thoughts / Feelings                         | Observable System Reaction                                                                                                    |
| :------------------ | :---------------------------------------------------------------------------------------------------------------- | :------------------------------------------ | :---------------------------------------------------------------------------------------------------------------------------- |
| **Authentication**  | Logs in for the first time using their identity provider (e.g., Google or Apple).                                 | "Just creating my account."                 | The system provisions a new user profile with a default Personal Workspace.                                                   |
| **Club Invitation** | Receives a notification that the Club Admin has added them to the "AeroClub" Organization with the "Member" role. | "The admin said I was added to the system." | The system links the user to the Organization Workspace.                                                                      |
| **Automatic Sync**  | Switches to the "AeroClub" workspace.                                                                             | "Let's find the trainer."                   | All club aircraft profiles are automatically visible on the user's device.                                                    |
| **Data Protection** | Attempts to edit the empty weight of the club's Cessna 152.                                                       | "I wonder if I can change this…"            | The system blocks the edit. The profile is read-only based on the user's "Member" role.                                       |
| **Personal Use**    | Creates a new Flight Plan using the club aircraft and enters their own pilot mass.                                | "I'll enter my own weight for balancing."   | The system allows the pilot to create their own flight plan using the club aircraft profile without altering the shared data. |

**Outcome:** The student seamlessly inherits access to calibrated, read-only aircraft profiles simply by being added to the club's organization. No manual profile setup, no risk of accidental data corruption.

## <a name="UJ-G-002"></a>UJ-G-002: Ad-Hoc Aircraft Sharing (Share-Code)

**Status:** not in scope (deferred, not implemented; sync is gated by #285)

**Persona:** Independent Aircraft Owner

**Context:** An owner of a Cessna 172 wants to share their customized aircraft profile with a friend who occasionally rents the same tiedown.

**Goal:** Wants to share an aircraft setup with a friend without a complicated process or needing to create a formal organization.

**Journey:**

| Phase               | User Action                                               | Thoughts / Feelings                                     | Observable System Reaction                                                                                         |
| :------------------ | :-------------------------------------------------------- | :------------------------------------------------------ | :----------------------------------------------------------------------------------------------------------------- |
| **Code Generation** | Selects their Cessna profile and initiates sharing.       | "I'll just send him the config."                        | The system generates a short, unique Share-Code (e.g., `7B9N-Q2X4`).                                               |
| **Transmission**    | Sends the code to their friend via text message.          | "Sent."                                                 | —                                                                                                                  |
| **Import**          | The friend enters the Share-Code into the import dialog.  | "Let's load up his plane."                              | The system retrieves the shared profile and creates a copy in the friend's Personal Workspace.                     |
| **Independence**    | The friend edits the empty weight in their imported copy. | "I'll update the weight based on the latest W&B sheet." | The system saves the change locally. Because it is a cloned copy, the original owner's profile remains unaffected. |

**Outcome:** Two independent pilots efficiently share complex aircraft data using a simple alphanumeric code, without needing a formal organization. Each pilot maintains full independence over their own copy.

## <a name="UJ-G-003"></a>UJ-G-003: The "Offline" Fallback

Evidence: `offline-fallback.feature`, UJ-G-003

**Persona:** Pilot (Remote Strip)

**Context:** A pilot is at a remote farm strip with no cellular reception and needs departure performance. The app was loaded online before, and the aircraft profile is stored on the device.

**Goal:** Wants to plan a departure with no cellular signal, using the app and profiles already on the device.

**Journey:**

| Phase              | User Action                                             | Thoughts / Feelings                      | Observable System Reaction                                                                              |
| :----------------- | :------------------------------------------------------ | :--------------------------------------- | :------------------------------------------------------------------------------------------------------ |
| **Signal Loss**    | Loses cellular signal (or enables Airplane Mode).       | "No bars out here."                      | The system shows "Browser offline" and disables online weather retrieval.                               |
| **App Launch**     | Opens Flight Prep and selects their aircraft.           | "Need my aircraft data."                 | The cached app loads and offers the locally stored aircraft profiles.                                   |
| **Runway Data**    | Enters masses, fuel and runway data by hand.            | "I know this strip."                     | The system accepts the entries without retrieving airport data.                                         |
| **Manual Weather** | Enters pressure altitude, temperature and wind by hand. | "No METAR, so I'll type what I observe." | The system accepts the entries and shows advisory wind components.                                      |
| **Calculation**    | Reads the takeoff performance result.                   | "Is the strip long enough?"              | Takeoff base distances come from the stored performance tables, labelled uncorrected; no server needed. |
| **Briefing**       | Opens the Briefing Pack.                                | "I want it all in one place."            | The preview shows mass and balance, fuel, runway and performance results prepared offline.              |

**Outcome:** Takeoff preparation works without connectivity. Cloud synchronization does not exist; only data already on the device is available.
