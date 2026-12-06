import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { collectFragments, removeFragments, rollChangelog } from './changelog-fragments.mjs';

const branch = execFileSync('git', ['branch', '--show-current'], { encoding: 'utf8' }).trim();
const match = /^(?:release|hotfix)\/v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/.exec(branch);
if (!match || match[4]?.split('.').some((part) => /^\d+$/.test(part))) {
  throw new Error('Expected release/v<X.Y.Z>[-<pre>] or hotfix/v<X.Y.Z>[-<pre>]: no numeric prerelease counter (-alpha.N), no build metadata');
}
const version = branch.slice(branch.indexOf('/v') + 2);
const manifests = ['package.json', 'frontend/package.json'].map((path) => ({
  path, value: JSON.parse(readFileSync(path, 'utf8')),
}));
for (const manifest of manifests) manifest.value.version = version;
// Validate every fragment before any file is written.
const fragments = collectFragments('changelog.d');
let changelog = null;
try {
  changelog = readFileSync('CHANGELOG.md', 'utf8');
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const rolled = changelog === null
  ? null
  : rollChangelog(changelog, fragments.sections, version, new Date().toISOString().slice(0, 10));
if (rolled) writeFileSync('CHANGELOG.md', rolled);
removeFragments('changelog.d', fragments.files);
for (const { path, value } of manifests) writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
console.log(`Prepared root and frontend package versions and CHANGELOG.md for v${version}`);
