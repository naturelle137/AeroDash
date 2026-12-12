# Pilot Advisory Group usability session kit

Kit for the v0.9.0-beta exit criteria "PAG feedback collected; critical and high usability defects resolved" and the deliverable "PAG feedback summary".
Sessions test usability, not aviation correctness.
All data is synthetic; nothing in a session is operational data.

## Kit

- Protocol, tasks and severity scale: this page.
- Feedback intake: GitHub issue form **Usability feedback (PAG)** ([`usability-feedback.yml`](../../../.github/ISSUE_TEMPLATE/usability-feedback.yml)).
- Summary: [`summary-template.md`](summary-template.md).

## Privacy

- Record no names, contact details, licence numbers, photos of people or personal flight data in issues or the summary.
- Refer to participants as P1, P2, … only.
- Screenshots show the app only and contain only the synthetic profile.

## Preparation

1. Create the synthetic profile on a desktop in **Fleet**, starting from the E2E fixture [`test-aircraft.ts`](../../../frontend/tests/e2e/fixtures/test-aircraft.ts) (registration `D-EBPN`); complete the remaining required fields with synthetic values.
   These values are software inputs, not POH data; tell participants so.
2. Export it as exchange JSON and transfer the file to the test phone.
3. On the phone, open the deployed app once online, select the **dark** theme and check that the app reloads in airplane mode.
4. Print the task table below and copy the [summary template](summary-template.md).

## Protocol

- One participant, one phone, 30–45 minutes.
- The facilitator reads each task, does not explain the UI and helps only after the participant has been stuck for 2 minutes (record as assisted).
- Participants think aloud.
- Run tasks 1–7 online, then switch to airplane mode and repeat tasks 2–7 with the stored profile.
- The success signal is met when the participant completes tasks 1–7 online and offline in dark mode without assistance.

## Tasks

| # | Task for the participant | Observable completion |
| :- | :- | :- |
| 1 | Import the provided aircraft file in **Fleet** and check it. | Profile `D-EBPN` is listed; the participant notices it is Draft or unverified. |
| 2 | In **Flight Preparation**, load pilot, passenger and fuel of your choice. | Mass and CG results and the envelope chart are shown; the participant states whether the loading is within limits. |
| 3 | Plan fuel for a 1 h trip with a reserve of your choice. | Trip arrival mass and remaining fuel are shown; the participant reads them correctly. |
| 4 | Enter the departure weather (manual entry, or retrieved data when online). | Weather values are shown with their source and verification state. |
| 5 | In **Performance**, enter and save a manual runway and the conditions. | The saved runway is shown; the participant explains the result or why it is unavailable. |
| 6 | Open the **Briefing Pack** and review it. | The preview opens; the participant finds unverified markers and warnings. |
| 7 | Print the Briefing Pack or download it as PDF. | The print view or PDF is produced. |

## Facilitator record

- Per task: completed, assisted or failed; time; observations; quotes without names.
- Per session: participant code, device model, OS and browser version, theme, network state per run.
- File each problem with the **Usability feedback (PAG)** form, one observation per issue.

## Severity scale

| Severity | Definition |
| :- | :- |
| Critical | A safety-relevant value (mass, CG, fuel, distance, limit, warning) is misread or missed, or a task cannot be completed. |
| High | The task is completed only with assistance or a workaround, or a warning or unverified marker is misunderstood. |
| Medium | Noticeable delay, confusion or repeated attempts; the task is completed without assistance. |
| Low | Cosmetic issue, wording or preference. |

Critical and high findings are resolved or explicitly accepted before v0.9.0-beta is released.

## Triage

- Assign each PAG issue to the v0.9.0-beta milestone; issue forms cannot set milestones.
- Confirm or correct the severity and add the issue to the summary.
