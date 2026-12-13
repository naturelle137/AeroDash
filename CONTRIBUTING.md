# Contributing to AeroDash

Read [AGENTS.md](AGENTS.md), [ARCHITECTURE.md](ARCHITECTURE.md), the affected [requirements](docs/requirements/README.md) and [DISCLAIMER.md](DISCLAIMER.md).
Code and developer docs are English; keep the German README aligned.

## 1. Development

Use Node 22.22.2+, Node 24.15.0+, or Node 26+ and Corepack/pnpm; install with `pnpm install --frozen-lockfile`.
`pnpm dev` serves the app on port 5173. The local `web-dev` toolbox and the optional [.devcontainer](.devcontainer/README.md) provide development environments.

## 2. Branches and commits

Branch from fresh `origin/develop` into `feature/<description>`, `fix/<description>` or `docs/<description>` and open a PR to `develop`.
`main` holds production releases. Stabilize on `release/v<version>`; hotfixes start from `main`, and return to both `main` and `develop` through PRs. Never push directly to protected branches.
Use Conventional Commits: `type(scope): description`.

- Types: `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `chore`.
- Scopes: `ac`, `ap`, `ad`, `fe`, `mb`, `pf`, `wx`, `ui`, `uq`, `sys`, `doc`, `sc`, `repo`.
- Examples: `fix(mb): reject nonfinite station mass (refs #42, REQ-MB-002)`; `docs(doc): clarify profile verification`.

Keep Husky/commitlint/lint-staged hooks enabled; do not use `--no-verify`.

## 3. Requirements and decisions

Use [atomic EARS requirements](docs/requirements/README.md) and the [author/review checklist](.claude/commands/requirements.md). Keep original IDs and ordinary links; assign unused IDs for split obligations. Product requirements describe intended behavior, including future capabilities.
Put algorithm contracts and necessary design choices in `docs/architecture/`; use a short ADR for a consequential new decision. Do not create trace registries or mandatory tag chains.

## 4. Code and tests

Keep P1 math pure and isolated from Vue/Pinia and feature/shell code. Validate inputs before invoking calculations. Explain non-obvious reasons in comments; put issue/PR/audit references in commits and PR bodies.
Follow the [secrets policy](docs/security/secrets.md) before adding frontend configuration or future identity integrations.

Use deterministic fixtures, reject invalid inputs and test meaningful boundaries. Never call live aviation APIs in tests. Synthetic aircraft/vector success does not validate real POH/AFM data.

Run `pnpm lint && pnpm test:unit` for every change. Run build, integration and Chromium E2E for affected wiring or browser behavior. For P1 changes also run isolated P1 coverage and mutation checks. See [Testing](docs/testing/TESTING.md).

## 5. Pull requests and review

Use the PR template. State the problem, resulting behavior, actual checks and remaining limitations. Explain domain/source assumptions where relevant. Keep changes focused and preserve functional/security checks.
One independent fresh-session reviewer reviews the complete change. Only real defects block; allow at most one fix round, then integrate with green required CI. No mandatory repeated review of the final commit. Follow live branch protection; never bypass it or fabricate completed checks.

## 6. Changelog

Each PR adds one fragment `changelog.d/<issue-or-topic>.md` instead of editing `CHANGELOG.md`, so parallel PRs do not conflict. The fragment starts with `### Added`, `### Changed`, `### Fixed`, or `### Engineering` (non-user-facing work) followed by a concise bullet; see `changelog.d/README.md`. Describe the outcome; useful issue/requirement references are welcome but no trace attestation is required. On `release/v<semver>` or `hotfix/v<semver>`, run `pnpm release` to copy the branch version into the root and frontend `package.json` files and to move the existing Unreleased text and all fragments (ordered by file name) into the dated `CHANGELOG.md` section, deleting the fragments, before review; an empty or malformed fragment stops it with its file name. Version = GitHub milestone: a closed milestone `vX.Y.0-<pre>` releases as exactly that version, in roadmap order; releases between milestones bump the patch (`0.4.1-alpha`). Numeric prerelease counters (`-alpha.1`) and build metadata are rejected. Fragment bullets are at most 200 characters. Curate `.github/release-notes/v<version>.md` from the changelog for pilots. The existing main-branch publish workflow tags and creates the GitHub Release after the reviewed release PR merges. Verify the version and notes before publishing. Release notes follow the structure of v0.1.0–v0.3.0, carry no author credits or `by @user in #N` lines, and list one short line per change (no prose, no repeated section headers). Agents merge the release PR into `main`, tag, publish the pre-release and back-merge into `develop` without CEO approval; a release only waits on green CI and review.

Release strategy: branch-derived versions and manual curation reuse the existing publish workflow without commit-based inference. An explicit `release-it` increment would still depend on an operator choosing the version; its branch bumper, a replacement publisher, or changesets would add tooling without improving this workflow. The dormant `release-it` configuration is not used by `pnpm release`.

## 7. Issues and releases

Report reproducible bugs or concrete feature proposals with safety impact and observable acceptance conditions. Use the existing GitHub templates. Do not create new Task/sub-task structures; split large work into independent Feature/Bug issues and preserve existing work.
Close issues only when their actual scope is delivered; record unfinished acceptance conditions honestly. Release from a reviewed PR with green functional/security checks; verify source/data limitations and release notes. Publishing a version does not certify aviation suitability.

## 8. Dependency classification

| Tier | Paths | Allowed dependencies |
| :--- | :--- | :--- |
| P1 | `frontend/src/core/` | Standard library, Zod, other core modules |
| P2 | `frontend/src/modules/` | P1, Vue/Pinia, feature modules |
| P3 | `frontend/src/shared/`, `stores/`, `plugins/`, `router/` | P1, P2 and shell/framework code |

P2 must not import shell/shared/global-store implementations. Put shared contracts needed by P1 in `core/domain/`; upper layers import them. Return typed results rather than calling outward. Fix isolation violations by moving a pure contract or calculation to core, not by disabling ESLint. See [ADR-314](docs/architecture/adr/314-DEV-dependency-isolation.md).
