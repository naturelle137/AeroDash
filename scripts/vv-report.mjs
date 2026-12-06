#!/usr/bin/env node
// V&V execution report: maps user journeys (docs/journeys/0*.md) to Playwright JSON results.
// Usage: node scripts/vv-report.mjs [--journeys DIR] [--features DIR] [--results FILE] [--out FILE] [--sha SHA]
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HEADING = /^#{2,4}\s+(?:<a name="[^"]*"><\/a>)?(UJ-[A-Z]+-\d+):\s*(.+?)\s*$/;
const EVIDENCE = /Evidence:\s*`([^`]+\.feature)`(?:,\s*(UJ-[A-Z]+-\d+))?/g;
const OUT_OF_SCOPE = /^\*{0,2}Status:\*{0,2}\s*not in scope\b/im;

export function parseJourneys(dir) {
  const journeys = [];
  for (const file of readdirSync(dir).filter((f) => /^0.*\.md$/.test(f)).sort()) {
    const lines = readFileSync(join(dir, file), 'utf8').split('\n');
    let current = null;
    for (const line of lines) {
      const heading = HEADING.exec(line);
      if (heading) {
        current = { id: heading[1], title: heading[2], doc: file, text: '' };
        journeys.push(current);
      } else if (/^#{1,4}\s/.test(line)) {
        current = null;
      } else if (current) {
        current.text += `${line}\n`;
      }
    }
  }
  return journeys.map((j) => ({
    id: j.id,
    title: j.title,
    doc: j.doc,
    outOfScope: OUT_OF_SCOPE.test(j.text),
    evidence: [...j.text.matchAll(EVIDENCE)].map((m) => ({ feature: m[1], scenarioId: m[2] ?? j.id })),
  }));
}

function findFeature(dir, name) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      const hit = findFeature(path, name);
      if (hit) return hit;
    } else if (entry.name === name) return path;
  }
  return null;
}

// Flatten nested suites into tests with their title path and file.
export function collectTests(report) {
  const tests = [];
  const walk = (suite, titles, file) => {
    const f = suite.file ?? file;
    const path = suite.title && suite.title !== f ? [...titles, suite.title] : titles;
    for (const spec of suite.specs ?? []) {
      for (const t of spec.tests ?? []) {
        tests.push({ titles: [...path, spec.title], file: spec.file ?? f ?? '', status: t.status, project: t.projectName });
      }
    }
    for (const child of suite.suites ?? []) walk(child, path, f);
  };
  for (const s of report.suites ?? []) walk(s, [], s.file);
  return tests;
}

const passed = (t) => t.status === 'expected' || t.status === 'flaky';

export function evaluate({ journeys, tests, featuresDir }) {
  return journeys.map((j) => {
    if (j.outOfScope) return { ...j, result: 'not in scope', scenarios: [], files: [] };
    if (j.evidence.length === 0) return { ...j, result: 'fail', reason: 'no evidence', scenarios: [], files: [] };
    const files = j.evidence.map((e) => e.feature);
    const missing = files.find((f) => !findFeature(featuresDir, f));
    if (missing) return { ...j, result: 'fail', reason: `missing feature file ${missing}`, scenarios: [], files };
    const matches = j.evidence.map((e) => tests.filter((t) =>
      basename(t.file).startsWith(`${e.feature}.`) && t.titles.some((title) => title === e.scenarioId || title.startsWith(`${e.scenarioId} `)),
    ));
    const matched = [...new Set(matches.flat())];
    const scenarios = matched.map((t) => ({ title: t.titles.at(-1), ok: passed(t), status: t.status }));
    if (matches.some((m) => m.length === 0)) return { ...j, result: 'fail', reason: 'no scenario executed', scenarios, files };
    const ok = scenarios.every((s) => s.ok);
    return { ...j, result: ok ? 'pass' : 'fail', reason: ok ? undefined : 'scenario did not pass', scenarios, files };
  });
}

export function renderMarkdown(rows, { sha, date }) {
  const cell = (s) => String(s ?? '').replaceAll('|', '\\|');
  const out = ['# V&V Execution Report', '', `- Commit: \`${sha}\``, `- Run date: ${date}`, ''];
  out.push('| Journey | Title | Evidence | Scenarios | Result |', '| --- | --- | --- | --- | --- |');
  for (const r of rows) {
    const scenarios = r.scenarios.length
      ? `${r.scenarios.filter((s) => s.ok).length}/${r.scenarios.length} passed`
      : '–';
    const result = r.result === 'fail' && r.reason ? `fail (${r.reason})` : r.result;
    out.push(`| ${r.id} | ${cell(r.title)} | ${r.files.map((f) => `\`${f}\``).join(', ') || '–'} | ${scenarios} | ${cell(result)} |`);
  }
  const count = (k) => rows.filter((r) => r.result === k).length;
  out.push('', `Pass: ${count('pass')}, fail: ${count('fail')}, not in scope: ${count('not in scope')}`, '');
  return out.join('\n');
}

function main(argv) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const opt = { journeys: join(root, 'docs/journeys'), features: join(root, 'frontend/tests/e2e/features'),
    results: join(root, 'frontend/test-results/playwright-results.json'), out: join(root, 'frontend/test-results/vv-report.md'), sha: undefined };
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i]?.replace(/^--/, '');
    if (!(key in opt) || argv[i + 1] === undefined) throw new Error(`Unknown or incomplete option ${argv[i]}`);
    opt[key] = argv[i + 1];
  }
  opt.sha ??= process.env.GITHUB_SHA ?? execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  if (!existsSync(opt.results)) throw new Error(`Playwright JSON report not found: ${opt.results}`);
  const rows = evaluate({
    journeys: parseJourneys(opt.journeys),
    tests: collectTests(JSON.parse(readFileSync(opt.results, 'utf8'))),
    featuresDir: opt.features,
  });
  mkdirSync(dirname(opt.out), { recursive: true });
  writeFileSync(opt.out, renderMarkdown(rows, { sha: opt.sha, date: new Date().toISOString() }));
  const failed = rows.filter((r) => r.result === 'fail');
  for (const r of failed) console.error(`${r.id}: ${r.reason}`);
  console.log(`V&V report written to ${opt.out}`);
  return failed.length ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
