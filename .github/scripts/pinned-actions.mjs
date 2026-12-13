import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const USES = /^\s*(?:-\s+)?uses:\s*(\S+)/;
const PINNED = /@[0-9a-f]{40}$/;

export function findUnpinned(text) {
  const bad = [];
  text.split('\n').forEach((line, i) => {
    const ref = USES.exec(line)?.[1].replace(/^['"]|['"]$/g, '');
    if (ref && !ref.startsWith('./') && !PINNED.test(ref)) bad.push({ line: i + 1, ref });
  });
  return bad;
}

export function scanDir(dir) {
  return readdirSync(dir)
    .filter((f) => /\.ya?ml$/.test(f))
    .flatMap((f) => findUnpinned(readFileSync(join(dir, f), 'utf8')).map((b) => ({ file: f, ...b })));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const bad = scanDir(process.argv[2] ?? '.github/workflows');
  for (const b of bad) console.error(`${b.file}:${b.line} not pinned to a commit SHA: ${b.ref}`);
  process.exit(bad.length ? 1 : 0);
}
