# User journeys

For current pilot instructions, see the [user guide](../user-guide/README.md) ([Deutsch](../user-guide/README-DE.md)).

Journeys describe intended pilot workflows and their observable outcomes. They help select browser acceptance tests; a written journey is not proof that the feature is implemented or tested. See the [roadmap](../development/roadmap.md) and [testing guide](../testing/TESTING.md).

- [Fleet management](01_fleet_management.md)
- [Flight preparation](02_flight_preparation.md)
- [Performance and safety](03_performance_safety.md)
- [System and usability](04_system_usability.md)
- [Weather and environment](05_weather_environment.md)
- [Fuel and endurance](06_fuel_endurance.md)
- [Onboarding and sync](07_onboarding_sync.md)
- [Training and supervision](08_training_supervision.md)

Extend a focused existing journey when possible. Include a happy path and relevant warning/recovery paths. Keep ordinary UJ/REQ references useful for discussion; no registry or mandatory tag chain. Preserve real Playwright scenario tags in tests.

Use labelled synthetic aircraft/conditions for software tests. Real-aircraft examples do not establish validated POH data. [Flight-training personas](discovery/230-training-personas.md) remain discovery recommendations.

## V&V evidence format

`node scripts/vv-report.mjs` maps each `UJ-<area>-<nn>` heading (`##`–`####`) to Playwright results after the E2E run. A journey names its evidence with ``Evidence: `<file>.feature`, <UJ-ID>``; each evidence reference must match an executed scenario whose title in that feature starts with the UJ ID. Deferred journeys carry `**Status:** not in scope` and are listed without failing. A journey without evidence, with a missing feature file or with a scenario that did not pass fails the script; it blocks CI on `release/*` and `main` from v1.0.0 and is advisory for 0.x versions and elsewhere. The report is `frontend/test-results/vv-report.md`, uploaded as the `vv-report` artifact.
