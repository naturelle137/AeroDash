import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findUnpinned, scanDir } from './pinned-actions.mjs';

const sha = 'a'.repeat(40);

test('flags tag and branch refs, accepts SHA and local actions', () => {
  const text = [
    `- uses: actions/checkout@v5`,
    `  uses: actions/setup-node@main`,
    `- uses: actions/cache@${sha.slice(1)}`,
    `- uses: actions/checkout@${sha} # v5`,
    `- uses: ./.github/workflows/mutation.yml`,
    `  run: echo "uses: foo@v1"`,
  ].join('\n');
  assert.deepEqual(findUnpinned(text).map((b) => b.line), [1, 2, 3]);
});

test('workflow tree has no unpinned actions', () => {
  assert.deepEqual(scanDir('.github/workflows'), []);
});
