import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

export const CATEGORIES = ['Added', 'Changed', 'Fixed', 'Engineering'];

function parseFragment(name, text) {
  const lines = text.split(/\r?\n/).map((line) => line.trimEnd());
  const heading = /^### (Added|Changed|Fixed|Engineering)$/.exec(lines.find((line) => line.trim()) ?? '');
  const body = lines.slice(lines.findIndex((line) => line.trim()) + 1).filter((line) => line.trim());
  if (!heading) throw new Error(`${name}: first line must be one of ${CATEGORIES.map((c) => `"### ${c}"`).join(', ')}`);
  if (!body.length || !/^- \S/.test(body[0]) || body.some((line) => !/^(- \S|  \S)/.test(line))) {
    throw new Error(`${name}: expected "- " bullets after the heading`);
  }
  return { category: heading[1], bullets: body.join('\n').split(/\n(?=- )/) };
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

/** Moves the Unreleased text and the fragments into a dated section; returns the new changelog text. */
export function rollChangelog(changelog, sections, version, date) {
  const marker = '## [Unreleased]';
  const start = changelog.indexOf(marker);
  if (start < 0) throw new Error('CHANGELOG.md has no "## [Unreleased]" section');
  const bodyStart = start + marker.length;
  const next = changelog.slice(bodyStart).search(/^## \[/m);
  const end = next < 0 ? changelog.length : bodyStart + next;
  const existing = changelog.slice(bodyStart, end).trim();
  const parts = existing ? [existing] : [];
  for (const [category, bullets] of sections) {
    if (bullets.length) parts.push(`### ${category}\n\n${bullets.join('\n')}`);
  }
  const dated = `## [${version}] - ${date}\n\n${parts.join('\n\n')}\n\n`;
  return `${changelog.slice(0, start)}${marker}\n\n${dated}${changelog.slice(end)}`;
}

export function removeFragments(dir, files) {
  for (const file of files) rmSync(join(dir, file));
}
