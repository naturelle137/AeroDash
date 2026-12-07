import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const script = resolve('scripts/vv-report.mjs');

function run({ journeys, features = ['a.feature'], specs }) {
  const dir = mkdtempSync(join(tmpdir(), 'aerodash-vv-'));
  try {
    mkdirSync(join(dir, 'j'));
    mkdirSync(join(dir, 'f/sub'), { recursive: true });
    writeFileSync(join(dir, 'j/01_x.md'), journeys);
    for (const f of features) writeFileSync(join(dir, 'f/sub', f), 'Feature: x\n');
    const report = { suites: [{ title: 'a.feature.spec.js', file: 'sub/a.feature.spec.js',
      specs: specs.map(([title, status]) => ({ title, tests: [{ status }] })) }] };
    writeFileSync(join(dir, 'r.json'), JSON.stringify(report));
    const args = ['--journeys', join(dir, 'j'), '--features', join(dir, 'f'), '--results', join(dir, 'r.json'),
      '--out', join(dir, 'out/vv.md'), '--sha', 'abc123'];
    const result = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
    let md = '';
    try { md = readFileSync(join(dir, 'out/vv.md'), 'utf8'); } catch { /* not written */ }
    return { ...result, md };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const ok = '## <a name="UJ-A-001"></a>UJ-A-001: First\n\nEvidence: `a.feature`, UJ-A-001\n';

test('all pass', () => {
  const r = run({ journeys: ok, specs: [['UJ-A-001 works', 'expected']] });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.md, /\| UJ-A-001 \| First \| `a.feature` \| 1\/1 passed \| pass \|/);
  assert.match(r.md, /abc123/);
});

test('missing evidence', () => {
  const r = run({ journeys: '## UJ-A-001: First\n\nNo evidence here.\n', specs: [] });
  assert.equal(r.status, 1);
  assert.match(r.md, /fail \(no evidence\)/);
});

test('missing feature file', () => {
  const r = run({ journeys: ok, features: [], specs: [] });
  assert.equal(r.status, 1);
  assert.match(r.md, /missing feature file a.feature/);
});

test('failed scenario', () => {
  const r = run({ journeys: ok, specs: [['UJ-A-001 one', 'expected'], ['UJ-A-001 two', 'unexpected']] });
  assert.equal(r.status, 1);
  assert.match(r.md, /1\/2 passed \| fail/);
});

test('scenario that did not run fails', () => {
  const r = run({ journeys: ok, specs: [['UJ-A-001 works', 'skipped']] });
  assert.equal(r.status, 1);
});

test('each evidence reference must match an executed scenario', () => {
  const journeys = `${ok}Evidence: \`a.feature\`, UJ-A-002\n`;
  const r = run({ journeys, specs: [['UJ-A-001 works', 'expected']] });
  assert.equal(r.status, 1);
  assert.match(r.md, /1\/1 passed \| fail \(no scenario executed\)/);
});

test('out-of-scope journey does not fail', () => {
  const r = run({ journeys: `${ok}\n## UJ-G-001: Sync\n\nStatus: not in scope\n`, specs: [['UJ-A-001 works', 'expected']] });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.md, /UJ-G-001 \| Sync \| – \| – \| not in scope/);
});
