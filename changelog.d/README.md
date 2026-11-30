# Changelog fragments

Each PR adds one `changelog.d/<issue-or-topic>.md` instead of editing `CHANGELOG.md`:

```markdown
### Fixed

- Describe the outcome in one bullet.
```

The first line is `### Added`, `### Changed`, `### Fixed` or `### Engineering`, followed by bullets.
`pnpm release` moves all fragments into the dated release section, ordered by file name, and deletes them.
An empty or malformed fragment stops the release and names the file.
