# Raising the minimum safe version

Overview of hosting, release flow and rollback: [deployment concept](../release/deployment.md).

`frontend/public/version.json` holds `minSafeVersion`, the oldest build allowed to run calculations (REQ-SYS-006, H-019). The build also bakes the same value into the bundle, so there is no second place to edit.

## When to raise it

Raise the floor in the release that fixes a defect which can make M&B, performance or fuel results wrong. Cosmetic and non-calculation releases leave it unchanged.

## Procedure

1. Set `minSafeVersion` in `frontend/public/version.json` to the first fixed version (SemVer, pre-releases order below their release).
2. Release and deploy that version. The floor must never exceed the version being released; a unit test enforces this.
3. Online clients fetch `/version.json`, persist the higher floor locally and show the "Application Update Required" screen until they run a build at or above it. Offline clients enforce the last floor they saw.

## Update prompt

A waiting update shows a banner that cannot be dismissed. Applying it is never silent during a session, so an in-flight calculation is not discarded; the pilot reloads when ready. The version block is the enforcement for safety-relevant fixes.

## Known limit

A first install that has never been online enforces only the floor baked into its own bundle.
