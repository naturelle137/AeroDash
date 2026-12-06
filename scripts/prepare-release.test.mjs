import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const script = resolve('scripts/prepare-release.mjs');
for (const [branch, expected] of [
  ['release/v0.5.0-alpha', '0.5.0-alpha'],
  ['hotfix/v0.4.1-alpha', '0.4.1-alpha'],
  ['hotfix/v1.2.3', '1.2.3'],
  ['release/v0.4.0-alpha.1', null],
  ['release/v0.4.0-rc.01', null],
  ['release/v1.2.3-01a.foo-bar', '1.2.3-01a.foo-bar'],
  [`release/v1.2.3-${'a'.repeat(200)}!`, null],
  ['release/v01.2.3', null],
  ['feature/v1.2.3', null],
]) {
  test(branch, () => {
    const cwd = mkdtempSync(join(tmpdir(), 'aerodash-release-'));
    try {
      execFileSync('git', ['init', '-q', '-b', branch], { cwd });
      writeFileSync(join(cwd, 'package.json'), '{"name":"test","version":"0.3.0-alpha"}\n');
      const result = spawnSync(process.execPath, [script], { cwd, encoding: 'utf8' });
      assert.equal(result.status, expected ? 0 : 1, result.stderr);
      assert.equal(JSON.parse(readFileSync(join(cwd, 'package.json'))).version, expected ?? '0.3.0-alpha');
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });
}

test('publisher requires curated notes before creating a tag', () => {
  const workflow = readFileSync('.github/workflows/publish-release.yml', 'utf8');
  const notesStep = workflow.match(/      - name: Resolve release notes\n[\s\S]*?        run: \|\n((?:          .*\n)+)/)?.[1];
  assert.ok(notesStep);
  assert.ok(workflow.indexOf('- name: Resolve release notes') < workflow.indexOf('- name: Create and push tag'));
  assert.doesNotMatch(workflow, /--generate-notes/);
  const command = notesStep.replaceAll('${{ steps.version.outputs.version }}', '1.2.3');
  const cwd = mkdtempSync(join(tmpdir(), 'aerodash-notes-'));
  try {
    const env = { ...process.env, GITHUB_OUTPUT: join(cwd, 'output') };
    assert.notEqual(spawnSync('bash', ['-e', '-c', command], { cwd, env }).status, 0);
    execFileSync('mkdir', ['-p', '.github/release-notes'], { cwd });
    writeFileSync(join(cwd, '.github/release-notes/v1.2.3.md'), 'Curated notes\n');
    assert.equal(spawnSync('bash', ['-e', '-c', command], { cwd, env }).status, 0);
    assert.match(readFileSync(join(cwd, 'output'), 'utf8'), /v1\.2\.3\.md/);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

function releaseRepo(fragments) {
  const cwd = mkdtempSync(join(tmpdir(), 'aerodash-fragments-'));
  execFileSync('git', ['init', '-q', '-b', 'release/v1.0.0'], { cwd });
  writeFileSync(join(cwd, 'package.json'), '{"name":"test","version":"0.9.0"}\n');
  writeFileSync(join(cwd, 'CHANGELOG.md'), '# Changelog\n\n## [Unreleased]\n\n- Existing bullet.\n\n## [0.9.0] - 2026-01-01\n\n- Old.\n');
  mkdirSync(join(cwd, 'changelog.d'));
  writeFileSync(join(cwd, 'changelog.d/README.md'), 'Docs, not a fragment\n');
  for (const [name, text] of Object.entries(fragments)) writeFileSync(join(cwd, 'changelog.d', name), text);
  return cwd;
}

test('release collects fragments in file order, keeps Unreleased text and removes fragments', () => {
  const cwd = releaseRepo({
    'b-fix.md': '### Fixed\n\n- Fix b.\n- Fix b2\n  continued.\n',
    'a-add.md': '### Added\n\n- Add a.\n',
    'c-eng.md': '### Engineering\n\n- Eng c.\n',
    'd-fix.md': '### Fixed\n\n- Fix d.\n',
  });
  try {
    const result = spawnSync(process.execPath, [script], { cwd, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const log = readFileSync(join(cwd, 'CHANGELOG.md'), 'utf8');
    assert.match(log, /## \[Unreleased\]\n\n## \[1\.0\.0\] - \d{4}-\d{2}-\d{2}\n\n- Existing bullet\.\n\n### Added\n\n- Add a\.\n\n### Fixed\n\n- Fix b\.\n- Fix b2\n {2}continued\.\n- Fix d\.\n\n### Engineering\n\n- Eng c\.\n\n## \[0\.9\.0\]/);
    assert.deepEqual(readdirSync(join(cwd, 'changelog.d')), ['README.md']);
    assert.equal(JSON.parse(readFileSync(join(cwd, 'package.json'))).version, '1.0.0');
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

for (const [name, text] of [
  ['empty.md', ''],
  ['no-heading.md', '- Bullet only.\n'],
  ['bad-category.md', '### Security\n\n- Bullet.\n'],
  ['no-bullet.md', '### Fixed\n\nPlain prose.\n'],
]) {
  test(`malformed fragment ${name} stops the release and changes nothing`, () => {
    const cwd = releaseRepo({ 'ok.md': '### Added\n\n- Fine.\n', [name]: text });
    try {
      const result = spawnSync(process.execPath, [script], { cwd, encoding: 'utf8' });
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, new RegExp(name.replace('.', '\\.')));
      assert.equal(JSON.parse(readFileSync(join(cwd, 'package.json'))).version, '0.9.0');
      assert.ok(readFileSync(join(cwd, 'CHANGELOG.md'), 'utf8').includes('- Existing bullet.\n\n## [0.9.0]'));
      assert.ok(readdirSync(join(cwd, 'changelog.d')).includes('ok.md'));
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });
}

test('release merges Unreleased headings with fragments into one heading per category', () => {
  const cwd = releaseRepo({ 'a.md': '### Fixed\n\n- Fix a.\n', 'b.md': '### Added\n\n- Add b.\n' });
  try {
    writeFileSync(join(cwd, 'CHANGELOG.md'), '# Changelog\n\n## [Unreleased]\n\n### Added\n\n- One.\n\n### Fixed\n\n- Two.\n\n### Added\n\n- Three.\n\n## [0.9.0] - 2026-01-01\n\n- Old.\n');
    const result = spawnSync(process.execPath, [script], { cwd, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const log = readFileSync(join(cwd, 'CHANGELOG.md'), 'utf8');
    assert.match(log, /## \[1\.0\.0\] - \d{4}-\d{2}-\d{2}\n\n### Added\n\n- One\.\n- Three\.\n- Add b\.\n\n### Fixed\n\n- Two\.\n- Fix a\.\n\n## \[0\.9\.0\]/);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test('release rejects a fragment bullet over the length limit and writes nothing', () => {
  const cwd = releaseRepo({ 'long.md': `### Added\n\n- ${'word '.repeat(45)}\n` });
  try {
    const result = spawnSync(process.execPath, [script], { cwd, encoding: 'utf8' });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /long\.md: bullet exceeds 200 characters/);
    assert.deepEqual(readdirSync(join(cwd, 'changelog.d')).sort(), ['README.md', 'long.md']);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

function run(cwd) {
  return spawnSync(process.execPath, [script], { cwd, encoding: 'utf8' });
}

test('invalid frontend manifest fails before changing release files', () => {
  const cwd = releaseRepo({ 'a.md': '### Added\n\n- Add a.\n' });
  try {
    mkdirSync(join(cwd, 'frontend'));
    writeFileSync(join(cwd, 'frontend/package.json'), '{invalid');
    assert.notEqual(run(cwd).status, 0);
    assert.equal(JSON.parse(readFileSync(join(cwd, 'package.json'))).version, '0.9.0');
    assert.ok(readdirSync(join(cwd, 'changelog.d')).includes('a.md'));
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test('rerun keeps one section, then merges a new fragment and keeps both manifests in step', () => {
  const cwd = releaseRepo({ 'a.md': '### Added\n\n- Add a.\n' });
  try {
    mkdirSync(join(cwd, 'frontend'));
    writeFileSync(join(cwd, 'frontend/package.json'), '{"name":"fe","version":"0.9.0"}\n');
    assert.equal(run(cwd).status, 0);
    const first = readFileSync(join(cwd, 'CHANGELOG.md'), 'utf8');

    const again = run(cwd);
    assert.equal(again.status, 0, again.stderr);
    assert.equal(readFileSync(join(cwd, 'CHANGELOG.md'), 'utf8'), first);

    writeFileSync(join(cwd, 'changelog.d/b.md'), '### Fixed\n\n- Fix b.\n');
    writeFileSync(join(cwd, 'changelog.d/c.md'), '### Added\n\n- Add c.\n');
    assert.equal(run(cwd).status, 0);
    const log = readFileSync(join(cwd, 'CHANGELOG.md'), 'utf8');
    assert.equal(log.match(/^## \[1\.0\.0\]/gm).length, 1);
    assert.match(log, /## \[Unreleased\]\n\n## \[1\.0\.0\] - \d{4}-\d{2}-\d{2}\n\n- Existing bullet\.\n\n### Added\n\n- Add a\.\n- Add c\.\n\n### Fixed\n\n- Fix b\.\n\n## \[0\.9\.0\]/);
    assert.equal(JSON.parse(readFileSync(join(cwd, 'package.json'))).version, '1.0.0');
    assert.equal(JSON.parse(readFileSync(join(cwd, 'frontend/package.json'))).version, '1.0.0');
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test('rerun with duplicate version sections fails and changes nothing', () => {
  const cwd = releaseRepo({ 'a.md': '### Added\n\n- Add a.\n' });
  try {
    const log = '# Changelog\n\n## [Unreleased]\n\n## [1.0.0] - 2026-02-01\n\n- A.\n\n## [1.0.0] - 2026-02-02\n\n- B.\n';
    writeFileSync(join(cwd, 'CHANGELOG.md'), log);
    const result = run(cwd);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /2 sections for 1\.0\.0/);
    assert.equal(readFileSync(join(cwd, 'CHANGELOG.md'), 'utf8'), log);
    assert.equal(JSON.parse(readFileSync(join(cwd, 'package.json'))).version, '0.9.0');
    assert.ok(readdirSync(join(cwd, 'changelog.d')).includes('a.md'));
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
