# User Journeys - Phase H: Training & Supervision

Instructor demo ([UJ-H-002](#UJ-H-002)) is implemented. Counter-sign review
([UJ-H-001](#UJ-H-001)) is a future journey, not an implemented or tested feature.
AeroDash stores preparations locally. An unsigned handover file moves editable
entries between devices; AeroDash does not provide student/instructor roles or
counter-signature.
The briefing pack can be printed or saved locally as an explicitly unapproved
student handover copy for an instructor to review outside the app. It does not
record the review or establish either person's identity.

## <a name="UJ-H-001"></a>UJ-H-001: Instructor counter-sign review

**Status:** not in scope (deferred, not implemented)

**Personas:** Student pilot and flight instructor (FI).

**Goal:** The instructor reviews the student's prepared flight and either returns
it for changes or records an auditable approval of the reviewed plan.

| Phase | User action | Intended observable outcome |
| :--- | :--- | :--- |
| Preparation | The student prepares and submits a plan. | The plan is identified as submitted and unapproved. |
| Review | The instructor opens the submitted plan and reviews its M&B and performance, including warnings and sources. | The instructor can identify the plan and the state being reviewed. |
| Changes | The instructor requests changes. | The plan is returned without an approved state; the student can correct and resubmit it. |
| Approval | After review, the instructor counter-signs the plan. | An approval record identifies who approved which plan and when. An unreviewed or changed plan must not appear approved. |

**Dependency:** [Counter-sign and handover capability #335](https://github.com/naturelle137/AeroDash/issues/335), including its future requirements. [REQ-SC-004](../requirements/cloud_sync_collaboration.md#req-sc-004-role-based-access-control) is related role-model context; it does not define instructor approval. The shipped unapproved handover ([REQ-SC-023](../requirements/cloud_sync_collaboration.md#req-sc-023-unapproved-local-handover-copy), [REQ-SC-024](../requirements/cloud_sync_collaboration.md#req-sc-024-handover-names-and-review-block), [REQ-SC-025](../requirements/cloud_sync_collaboration.md#req-sc-025-handover-note), [REQ-SC-026](../requirements/cloud_sync_collaboration.md#req-sc-026-handover-file-export)) supports review outside the app and does not fulfil this journey. E2E coverage awaits the capability and its requirements.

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
