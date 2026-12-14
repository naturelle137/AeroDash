#!/usr/bin/env node
// Netlify publication gate, called from netlify.toml.
//   node scripts/netlify-gate.mjs ignore  -> exit 1 = build, exit 0 = cancel (Netlify's inverted convention)
//   node scripts/netlify-gate.mjs build   -> exit 0 = may build, exit 1 = refuse
// `build` repeats the target check because build hooks bypass `ignore`, then
// requires a green "CI Required" check from GitHub Actions. Unset or unknown
// values and any persistent API error fail closed. Public GitHub API; an
// optional read-only GITHUB_TOKEN lifts the rate limit.
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Publish targets: Netlify context -> the only branch allowed in it.
// develop is the branch deploy at develop--<site>.netlify.app, main is production.
export const TARGETS = Object.freeze({ production: 'main', 'branch-deploy': 'develop' })

const API = 'https://api.github.com/repos/naturelle137/AeroDash'
const GITHUB_ACTIONS_APP_ID = 15368

export function isPublishTarget(context, branch) {
  return Object.hasOwn(TARGETS, context ?? '') && TARGETS[context] === branch
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// Retryable: the condition may clear while the build waits (CI still running,
// PR not yet indexed right after the merge, rate limit, GitHub outage).
export class Pending extends Error {}

// Unauthenticated calls share Netlify's build IPs and their 60/h limit; set
// GITHUB_TOKEN (read-only) in the Netlify UI to lift it.
async function githubGet(path) {
  const headers = { accept: 'application/vnd.github+json', 'user-agent': 'netlify-build' }
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`
  let res
  try {
    res = await fetch(API + path, { headers })
  } catch (e) {
    throw new Pending(`GitHub API ${path} unreachable: ${e.message}`)
  }
  if (res.ok) return res.json()
  const limited = res.headers.get('x-ratelimit-remaining') === '0'
  const message = `GitHub API ${path} -> ${res.status}${limited ? ` (rate limit, reset ${res.headers.get('x-ratelimit-reset')})` : ''}`
  if (limited || res.status === 429 || res.status >= 500) throw new Pending(message)
  throw new Error(message)
}

// Netlify builds on push, before the push CI finishes. Until then the same
// check on the merged PR's head counts if that head has an identical git tree
// (develop and main require up-to-date branches, so the trees match).
export async function verifyCi(ref, branch, get = githubGet) {
  if (!/^[0-9a-f]{40}$/.test(ref ?? '')) throw new Error('COMMIT_REF missing or invalid')
  const runs = async (sha) =>
    (await get(`/commits/${sha}/check-runs?per_page=100`)).check_runs.filter(
      (c) => c.name === 'CI Required' && c.app?.id === GITHUB_ACTIONS_APP_ID,
    )
  const failed = (r) => r.some((c) => c.status === 'completed' && c.conclusion !== 'success')
  const passed = (r) => r.some((c) => c.conclusion === 'success')

  const own = await runs(ref)
  if (failed(own)) throw new Error(`CI Required failed on ${ref}`)
  if (passed(own)) return `CI Required green on ${ref}`
  const pr = (await get(`/commits/${ref}/pulls`)).find(
    (p) => p.merge_commit_sha === ref && p.merged_at && p.base.ref === branch,
  )
  if (!pr) throw new Pending(`CI Required not green on ${ref} and no PR merged into ${branch} found`)
  const head = pr.head.sha
  const [merged, prHead] = await Promise.all([get(`/commits/${ref}`), get(`/commits/${head}`)])
  if (merged.commit.tree.sha !== prHead.commit.tree.sha) {
    throw new Error(`merged PR head ${head} has a different tree`)
  }
  const headRuns = await runs(head)
  if (failed(headRuns)) throw new Error(`CI Required failed on PR head ${head}`)
  if (!passed(headRuns)) throw new Pending(`CI Required not green yet on PR head ${head}`)
  return `CI Required green on identical-tree PR head ${head}`
}

// Netlify's default build timeout is 15 minutes; leave room for pnpm build.
export async function waitForCi(ref, branch, get = githubGet, { attempts = 16, delayMs = 30_000 } = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await verifyCi(ref, branch, get)
    } catch (e) {
      if (!(e instanceof Pending) || attempt >= attempts) throw e
      console.log(`waiting (${attempt}/${attempts}): ${e.message}`)
      await sleep(delayMs)
    }
  }
}

export async function run(mode, env, get = githubGet, wait = {}) {
  const { CONTEXT: context, BRANCH: branch, COMMIT_REF: ref } = env
  const target = isPublishTarget(context, branch)
  const label = `CONTEXT=${context ?? ''} BRANCH=${branch ?? ''}`
  if (mode === 'ignore') {
    console.log(`Netlify build ${target ? 'allowed' : 'cancelled'} for ${label}`)
    return target ? 1 : 0
  }
  if (mode !== 'build') {
    console.error(`usage: netlify-gate.mjs ignore|build (got ${mode})`)
    return 1
  }
  if (!target) {
    const allowed = Object.entries(TARGETS).map(([c, b]) => `${c}/${b}`).join(', ')
    console.error(`Netlify publishes only ${allowed} (got ${label})`)
    return 1
  }
  try {
    console.log(await waitForCi(ref, branch, get, wait))
    return 0
  } catch (e) {
    console.error(`Netlify publication blocked: ${e.message}`)
    return 1
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await run(process.argv[2], process.env)
}
