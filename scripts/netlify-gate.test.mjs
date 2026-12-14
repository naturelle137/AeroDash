import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { Pending, isPublishTarget, run, verifyCi, waitForCi } from './netlify-gate.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const REF = 'a'.repeat(40)
const HEAD = 'b'.repeat(40)
const green = { name: 'CI Required', app: { id: 15368 }, status: 'completed', conclusion: 'success' }
const red = { ...green, conclusion: 'failure' }
const pending = { ...green, status: 'in_progress', conclusion: null }

function fakeGithub({ own = [], head = [], prBase = 'develop', sameTree = true } = {}) {
  return async (path) => {
    if (path === `/commits/${REF}/check-runs?per_page=100`) return { check_runs: own }
    if (path === `/commits/${HEAD}/check-runs?per_page=100`) return { check_runs: head }
    if (path === `/commits/${REF}/pulls`) {
      return [{ merge_commit_sha: REF, merged_at: '2026-12-14T00:00:00Z', base: { ref: prBase }, head: { sha: HEAD } }]
    }
    if (path === `/commits/${REF}`) return { commit: { tree: { sha: 't1' } } }
    if (path === `/commits/${HEAD}`) return { commit: { tree: { sha: sameTree ? 't1' : 't2' } } }
    throw new Error(`GitHub API ${path} -> 404`)
  }
}

test('only production/main and branch-deploy/develop are publish targets', () => {
  assert.ok(isPublishTarget('production', 'main'))
  assert.ok(isPublishTarget('branch-deploy', 'develop'))
  for (const [context, branch] of [
    ['production', 'develop'],
    ['branch-deploy', 'main'],
    ['branch-deploy', 'feature/x'],
    ['deploy-preview', 'develop'],
    ['deploy-preview', 'main'],
    ['dev', 'develop'],
    ['', ''],
    [undefined, undefined],
    ['toString', 'develop'],
  ]) {
    assert.equal(isPublishTarget(context, branch), false, `${context}/${branch}`)
  }
})

test('netlify.toml delegates ignore and command to the gate', () => {
  const active = readFileSync(new URL('../netlify.toml', import.meta.url), 'utf8')
    .split('\n')
    .filter((line) => !line.trim().startsWith('#'))
    .join('\n')
  assert.match(active, /^  ignore = "node scripts\/netlify-gate\.mjs ignore"$/m)
  assert.match(active, /^  command = "node scripts\/netlify-gate\.mjs build && pnpm build"$/m)
})

test('ignore uses Netlify exit codes: 1 builds develop and main, 0 cancels the rest', () => {
  const cases = [
    ['production', 'main', 1],
    ['branch-deploy', 'develop', 1],
    ['deploy-preview', 'develop', 0],
    ['branch-deploy', 'feature/x', 0],
    ['production', 'develop', 0],
    ['', '', 0],
  ]
  for (const [CONTEXT, BRANCH, status] of cases) {
    const res = spawnSync('node', ['scripts/netlify-gate.mjs', 'ignore'], {
      cwd: root,
      env: { ...process.env, CONTEXT, BRANCH },
      encoding: 'utf8',
    })
    assert.equal(res.status, status, `${CONTEXT}/${BRANCH}: ${res.stderr}`)
  }
})

test('build refuses non-targets before any API call', async () => {
  const get = async () => assert.fail('no API call expected')
  assert.equal(await run('build', { CONTEXT: 'deploy-preview', BRANCH: 'develop', COMMIT_REF: REF }, get), 1)
  assert.equal(await run('build', {}, get), 1)
  assert.equal(await run('bogus', { CONTEXT: 'production', BRANCH: 'main' }, get), 1)
})

test('build allows a target with green CI and fails closed otherwise', async () => {
  const env = { CONTEXT: 'branch-deploy', BRANCH: 'develop', COMMIT_REF: REF }
  const fast = { attempts: 2, delayMs: 1 }
  assert.equal(await run('build', env, fakeGithub({ own: [green] }), fast), 0)
  assert.equal(await run('build', env, fakeGithub({ own: [red] }), fast), 1)
  assert.equal(await run('build', { ...env, COMMIT_REF: 'nope' }, fakeGithub({ own: [green] }), fast), 1)
  assert.equal(await run('build', env, async () => { throw new Pending('GitHub API -> 403 (rate limit)') }, fast), 1)
})

test('pending push CI falls back to the identical-tree head of a PR merged into the same branch', async () => {
  assert.match(await verifyCi(REF, 'develop', fakeGithub({ own: [pending], head: [green] })), /identical-tree/)
  await assert.rejects(verifyCi(REF, 'develop', fakeGithub({ own: [pending], head: [red] })), /failed on PR head/)
  await assert.rejects(verifyCi(REF, 'develop', fakeGithub({ own: [pending], head: [pending] })), Pending)
  await assert.rejects(verifyCi(REF, 'develop', fakeGithub({ own: [pending], head: [green], sameTree: false })), /different tree/)
  await assert.rejects(verifyCi(REF, 'main', fakeGithub({ own: [pending], head: [green], prBase: 'develop' })), /no PR merged into main/)
})

test('transient conditions are retried until they clear; definite failures are not', async () => {
  let calls = 0
  const flaky = async (path) => {
    if (calls++ < 2) throw new Pending('GitHub API -> 403 (rate limit)')
    return fakeGithub({ own: [green] })(path)
  }
  assert.match(await waitForCi(REF, 'develop', flaky, { attempts: 5, delayMs: 1 }), /green on/)

  let unindexed = true
  const lagging = async (path) => {
    if (path === `/commits/${REF}/pulls` && unindexed) {
      unindexed = false
      return []
    }
    return fakeGithub({ own: [pending], head: [green] })(path)
  }
  assert.match(await waitForCi(REF, 'develop', lagging, { attempts: 3, delayMs: 1 }), /identical-tree/)

  let attempts = 0
  const failing = async (path) => {
    attempts++
    return fakeGithub({ own: [red] })(path)
  }
  await assert.rejects(waitForCi(REF, 'develop', failing, { attempts: 5, delayMs: 1 }), /CI Required failed/)
  assert.equal(attempts, 1)
})
