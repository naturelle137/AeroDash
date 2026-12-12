# User Journeys - Phase H: Training & Supervision

Instructor counter-sign ([UJ-H-001](#UJ-H-001)) and instructor demo
([UJ-H-002](#UJ-H-002)) are implemented. AeroDash stores preparations locally. A
student and an instructor exchange files offline for review; roles and names are
self-declared and no journey here establishes either person's identity. The
unsigned handover file and the unapproved printed copy remain separate and carry
no approval.

## <a name="UJ-H-001"></a>UJ-H-001: Instructor counter-sign review

**Status:** implemented

**Personas:** Student pilot and flight instructor (FI).

**Goal:** The instructor reviews the student's prepared flight and either returns
it for changes or records an auditable approval of the reviewed plan.

| Phase | User action | Intended observable outcome |
| :--- | :--- | :--- |
| Preparation | The student prepares and submits a plan. | The plan is identified as submitted and unapproved. |
| Review | The instructor opens the submitted plan and reviews its M&B and performance, including warnings and sources. | The instructor can identify the plan and the state being reviewed. |
| Changes | The instructor requests changes. | The plan is returned without an approved state; the student can correct and resubmit it. |
| Approval | After review, the instructor counter-signs the plan. | An approval record identifies who approved which plan and when. An unreviewed or changed plan must not appear approved. |

**Requirements:** [REQ-SC-029](../requirements/cloud_sync_collaboration.md#req-sc-029-training-role), [REQ-SC-030](../requirements/cloud_sync_collaboration.md#req-sc-030-review-submission), [REQ-SC-031](../requirements/cloud_sync_collaboration.md#req-sc-031-submission-review), [REQ-SC-032](../requirements/cloud_sync_collaboration.md#req-sc-032-counter-signature-and-return), [REQ-SC-033](../requirements/cloud_sync_collaboration.md#req-sc-033-approval-display), [REQ-SC-034](../requirements/cloud_sync_collaboration.md#req-sc-034-decision-refusal), [REQ-SC-035](../requirements/cloud_sync_collaboration.md#req-sc-035-review-record). Offline slice only; authenticated roles and remote sharing remain future scope.

Evidence: `instructor-counter-sign.feature`, UJ-H-001 (Chromium).

## <a name="UJ-H-002"></a>UJ-H-002: Instructor demo / what-if

**Status:** implemented (local demo)

**Personas:** Student pilot and FI or class rating instructor (CRI).

**Goal:** Demonstrate an alternative without changing the student's saved plan.

| Phase | User action | Intended observable outcome |
| :--- | :--- | :--- |
| Start | The instructor opens a demo from the student's saved plan. | A clearly identified scratch copy starts from the student's plan. |
| Explore | The instructor changes a passenger load or fuel burn order. | Results are recalculated in the demo; the saved plan is not changed. |
| Discard | The instructor discards the demo. | The original saved plan and its results remain unchanged. |

**Requirements:** [REQ-UI-048](../requirements/user_interface.md#req-ui-048-demo-start), [REQ-UI-049](../requirements/user_interface.md#req-ui-049-demo-isolation), [REQ-UI-050](../requirements/user_interface.md#req-ui-050-demo-discard), [REQ-UI-051](../requirements/user_interface.md#req-ui-051-demo-session-inputs), [REQ-UI-052](../requirements/user_interface.md#req-ui-052-demo-unit-preferences). The offline-local demo covers Mass & Balance loads, fuel planning inputs, Performance inputs and unit preferences; the saved manual runway cannot be changed during the demo. It involves no instructor identity or approval.

Evidence: `demo-what-if.feature`, UJ-H-002 (Chromium).

These journeys do not establish operational validation. Pilots must verify
calculations against the aircraft's official documentation as described in the
[disclaimer](../../DISCLAIMER.md).
