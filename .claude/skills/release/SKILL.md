---
name: release
description: Prepare and publish an AeroDash release through normal reviewed product PRs and functional gates.
---

# Release

Follow AGENTS.md, CONTRIBUTING and repository protection. Read the actual candidate diff, dated changelog and current checks.

1. Choose the version from the GitHub milestones and `docs/development/roadmap.md`:
   - A closed milestone `vX.Y.0-<pre>` releases as exactly that version. Release milestones in roadmap order; never skip an unreleased earlier milestone, never release or audit a later one first.
   - Between milestones release only as a patch of the last milestone release (`0.4.1-alpha`, `0.4.2-alpha`).
   - Never use numeric prerelease counters (`-alpha.N`); `pnpm release` rejects them.
2. Branch `release/v<version>` and run `pnpm release`. Then curate the dated section: one heading per category, one bullet per user-visible change, merge related bullets (one bullet for all pressure levels, not one per level), at most 200 characters each, no file paths, config names or test plumbing. Do not invent completed features or aviation data validation.
3. Write `.github/release-notes/v<version>.md` exactly per [release-notes.md](release-notes.md): title with the milestone theme, `What's Included`, `What This Release Means`, `Known Scope Limits`, `What's Next`, changelog link. Preserve bilingual README and legal terms.
4. Run applicable lint, unit, integration, P1, build, browser and security gates. Walk the candidate build through the milestone's flows at 390 and 1440 px in EN and DE, including exceeded limits and the Briefing Pack. Store data with the previous release tag and open it in the candidate on the same origin. Record actual results, excluded scenarios and unresolved blockers.
5. One independent review of the complete release change, one fix round at most, green required CI. The review blocks on a version violating rule 1, notes missing the theme or a template heading, and a changelog with repeated headings or developer prose. Publish only within the authorized release scope; never bypass protection or self-approve.
6. Tag the `main` merge commit and create the GitHub pre-release from the notes by hand (the publish workflow is disabled), then back-merge to develop through a PR, close the milestone and check the version served in production. If Netlify refuses the deploy, record it on the open deploy issue; never retrigger. Report the actual published version and limitations.
