import { describe, expect, it } from 'vitest'
import config from '../../../../.github/dependabot.yml?raw'

// GitHub rejects the whole file for one unsupported key and silently keeps
// running the last accepted version.
const DEFAULT_DAYS_ONLY = ['docker', 'docker-compose', 'github-actions', 'gitsubmodule']

const entries = config.split(/^ {2}- package-ecosystem: */m).slice(1)

describe('dependabot.yml', () => {
  it('gives semver cooldown keys only to ecosystems that support them', () => {
    expect(entries.length).toBeGreaterThan(0)

    const invalid = entries
      .map((entry) => ({ ecosystem: entry.split('\n')[0]!.replace(/['"\r]/g, '').trim(), entry }))
      .filter(({ ecosystem }) => DEFAULT_DAYS_ONLY.includes(ecosystem))
      .filter(({ entry }) => /^\s+semver-(major|minor|patch)-days:/m.test(entry))
      .map(({ ecosystem }) => ecosystem)

    expect(invalid).toEqual([])
  })
})
