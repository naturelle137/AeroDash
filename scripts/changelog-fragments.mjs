import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

export const CATEGORIES = ['Added', 'Changed', 'Fixed', 'Engineering'];

export const MAX_BULLET = 200;
const ORDER = ['Added', 'Changed', 'Deprecated', 'Removed', 'Fixed', 'Security', 'Engineering'];

function parseFragment(name, text) {
  const lines = text.split(/\r?\n/).map((line) => line.trimEnd());
  const heading = /^### (Added|Changed|Fixed|Engineering)$/.exec(lines.find((line) => line.trim()) ?? '');
  const body = lines.slice(lines.findIndex((line) => line.trim()) + 1).filter((line) => line.trim());
  if (!heading) throw new Error(`${name}: first line must be one of ${CATEGORIES.map((c) => `"### ${c}"`).join(', ')}`);
  if (!body.length || !/^- \S/.test(body[0]) || body.some((line) => !/^(- \S|  \S)/.test(line))) {
    throw new Error(`${name}: expected "- " bullets after the heading`);
  }
  const bullets = body.join('\n').split(/\n(?=- )/);
  const long = bullets.find((bullet) => bullet.replace(/\n\s+/g, ' ').length > MAX_BULLET);
  if (long) throw new Error(`${name}: bullet exceeds ${MAX_BULLET} characters; state the user-visible outcome only`);
  return { category: heading[1], bullets };
}

/** Splits changelog section text into loose text and one item list per `### ` category. */
function parseSections(text) {
  const preamble = [];
  const sections = new Map();
  let current = preamble;
  for (const line of text.split(/\r?\n/)) {
    const heading = /^### (.+)$/.exec(line);
    if (heading) {
      const name = heading[1].trim();
      if (!sections.has(name)) sections.set(name, []);
      current = sections.get(name);
    } else if (line.trim()) {
      if (/^- /.test(line) || !current.length) current.push(line.trimEnd());
      else current[current.length - 1] += `\n${line.trimEnd()}`;
    }
  }
  return { preamble, sections };
}

/** Returns section text with one heading per category in Keep a Changelog order plus the extra items. */
export function groupSections(text, extra = new Map()) {
  const { preamble, sections } = parseSections(text);
  for (const [category, items] of extra) {
    if (!items.length) continue;
    if (!sections.has(category)) sections.set(category, []);
    sections.get(category).push(...items);
  }
  const names = [...ORDER.filter((name) => sections.has(name)), ...[...sections.keys()].filter((name) => !ORDER.includes(name))];
  const parts = preamble.length ? [preamble.join('\n')] : [];
  for (const name of names) if (sections.get(name).length) parts.push(`### ${name}\n\n${sections.get(name).join('\n')}`);
  return parts.join('\n\n');
}

/** Reads `<dir>/*.md` (except README.md) in file-name order; throws on the first malformed file. */
export function collectFragments(dir) {
  if (!existsSync(dir)) return { files: [], sections: new Map() };
  const files = readdirSync(dir).filter((f) => f.endsWith('.md') && f !== 'README.md').sort();
  const sections = new Map(CATEGORIES.map((category) => [category, []]));
  for (const file of files) {
    const { category, bullets } = parseFragment(file, readFileSync(join(dir, file), 'utf8'));
    sections.get(category).push(...bullets);
  }
  return { files, sections };
}

/** Moves the Unreleased text and the fragments into the dated section for `version`, merging into it when a rerun finds it; returns the new changelog text. */
export function rollChangelog(changelog, sections, version, date) {
  const marker = '## [Unreleased]';
  const start = changelog.indexOf(marker);
  if (start < 0) throw new Error('CHANGELOG.md has no "## [Unreleased]" section');
  const bodyStart = start + marker.length;
  const next = changelog.slice(bodyStart).search(/^## \[/m);
  const end = next < 0 ? changelog.length : bodyStart + next;
  const unreleased = changelog.slice(bodyStart, end);
  const rest = changelog.slice(end);

  const heading = new RegExp(`^## \\[${version.replace(/[.+*?^${}()|[\]\\]/g, '\\$&')}\\].*$`, 'gm');
  const found = [...rest.matchAll(heading)];
  if (found.length > 1) throw new Error(`CHANGELOG.md has ${found.length} sections for ${version}; merge them manually`);
  if (!found.length) {
    const body = groupSections(unreleased, sections);
    return `${changelog.slice(0, start)}${marker}\n\n## [${version}] - ${date}\n\n${body}\n\n${rest}`;
  }
  const [existing] = found;
  const afterHeading = existing.index + existing[0].length;
  const tail = rest.slice(afterHeading).search(/^## \[/m);
  const sectionEnd = tail < 0 ? rest.length : afterHeading + tail;
  const body = groupSections(`${rest.slice(afterHeading, sectionEnd)}\n${unreleased}`, sections);
  return `${changelog.slice(0, start)}${marker}\n\n${rest.slice(0, existing.index)}${existing[0]}\n\n${body}\n\n${rest.slice(sectionEnd)}`;
}

export function removeFragments(dir, files) {
  for (const file of files) rmSync(join(dir, file));
}
