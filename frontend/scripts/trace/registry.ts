import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export type TraceStatus = 'implemented' | 'partial' | 'not-implemented' | 'retired'

export interface TraceEntry {
  title: string
  file: string
  status: TraceStatus
  tests: string[]
}

export interface TraceModule {
  /** Lowercase requirement prefix, e.g. `pf`; also the YAML file name. */
  prefix: string
  title: string
  entries: Record<string, TraceEntry>
}

export interface ParsedRequirement {
  id: string
  title: string
  file: string
  /** Raw text after `**Status:**`, or null when the section has no status line. */
  statusLine: string | null
}

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
export const REQUIREMENTS_DIR = 'docs/requirements'
export const REGISTRY_DIR = 'trace/requirements'

const HEADING = /^### (REQ-([A-Z]+)-\d+[a-z]?)(?::\s*(.*))?$/
const TEST_PATH = /`([^`\s]+\/[^`\s]+\.(?:spec|test)\.[a-z]+|[^`\s]+\/[^`\s]+\.feature)`/g

export function repoRoot(): string {
  return REPO_ROOT
}

export function parseRequirements(markdown: string, file: string): ParsedRequirement[] {
  const result: ParsedRequirement[] = []
  let current: ParsedRequirement | null = null
  for (const line of markdown.split(/\r?\n/)) {
    const heading = HEADING.exec(line)
    if (heading) {
      current = { id: heading[1]!, title: (heading[3] ?? '').trim(), file, statusLine: null }
      result.push(current)
    } else if (current && current.statusLine === null && line.startsWith('**Status:**')) {
      current.statusLine = line.slice('**Status:**'.length).trim()
    }
  }
  return result
}

export function classifyStatus(statusLine: string | null): TraceStatus | null {
  if (!statusLine) return null
  if (/^Not implemented/i.test(statusLine)) return 'not-implemented'
  if (/^Implemented/i.test(statusLine)) return 'implemented'
  if (/^Partial/i.test(statusLine)) return 'partial'
  if (/^Retired/i.test(statusLine)) return 'retired'
  return null
}

export function extractTests(statusLine: string): string[] {
  const found = new Set<string>()
  for (const match of statusLine.matchAll(TEST_PATH)) found.add(match[1]!)
  return [...found]
}

export function moduleDocuments(root: string = REPO_ROOT): string[] {
  return readdirSync(join(root, REQUIREMENTS_DIR))
    .filter((name) => name.endsWith('.md') && name !== 'README.md')
    .sort()
}

export function documentTitle(markdown: string): string {
  const heading = /^# (.+)$/m.exec(markdown)?.[1] ?? ''
  return heading.replace(/^AeroDash Software Requirements\s*-\s*/, '').trim()
}

/** Builds every module registry straight from the requirement documents. */
export function buildRegistry(root: string = REPO_ROOT): TraceModule[] {
  const modules: TraceModule[] = []
  for (const name of moduleDocuments(root)) {
    const file = `${REQUIREMENTS_DIR}/${name}`
    const markdown = readFileSync(join(root, file), 'utf8')
    const entries: Record<string, TraceEntry> = {}
    let prefix = ''
    for (const req of parseRequirements(markdown, file)) {
      const status = classifyStatus(req.statusLine)
      if (!status) continue
      prefix = /^REQ-([A-Z]+)-/.exec(req.id)![1]!.toLowerCase()
      entries[req.id] = {
        title: req.title,
        file,
        status,
        tests: extractTests(req.statusLine ?? ''),
      }
    }
    if (prefix) modules.push({ prefix, title: documentTitle(markdown), entries })
  }
  return modules
}

const q = (value: string) => JSON.stringify(value)

export function serializeModule(module: TraceModule): string {
  const lines = [`${q(module.title)}:`]
  for (const [id, entry] of Object.entries(module.entries)) {
    lines.push(`  ${id}:`)
    lines.push(`    title: ${q(entry.title)}`)
    lines.push(`    file: ${entry.file}`)
    lines.push(`    status: ${entry.status}`)
    lines.push(
      entry.tests.length ? `    tests: [${entry.tests.map(q).join(', ')}]` : '    tests: []',
    )
  }
  return `${lines.join('\n')}\n`
}

/** Parses the fixed layout written by `serializeModule`; values are JSON scalars. */
export function parseModule(text: string, prefix: string): TraceModule {
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== '')
  const top = /^("(?:[^"\\]|\\.)*"|[^\s:][^:]*):$/.exec(lines[0] ?? '')
  if (!top) throw new Error(`${prefix}.yaml: missing module title`)
  const title = top[1]!.startsWith('"') ? (JSON.parse(top[1]!) as string) : top[1]!
  const entries: Record<string, TraceEntry> = {}
  let id = ''
  let fields: Record<string, string> = {}
  const flush = () => {
    if (!id) return
    entries[id] = {
      title: fields.title ? parseScalar(fields.title) : '',
      file: fields.file ?? '',
      status: (fields.status ?? '') as TraceStatus,
      tests: fields.tests ? (JSON.parse(fields.tests) as string[]) : [],
    }
  }
  for (const line of lines.slice(1)) {
    const idMatch = /^ {2}(REQ-[A-Z]+-\d+[a-z]?):$/.exec(line)
    if (idMatch) {
      flush()
      id = idMatch[1]!
      fields = {}
      continue
    }
    const field = /^ {4}([a-z]+): ?(.*)$/.exec(line)
    if (!field || !id) throw new Error(`${prefix}.yaml: unexpected line ${line}`)
    fields[field[1]!] = field[2]!
  }
  flush()
  return { prefix, title, entries }
}

function parseScalar(value: string): string {
  return value.startsWith('"') ? (JSON.parse(value) as string) : value
}

export function readRegistry(root: string = REPO_ROOT): TraceModule[] {
  const dir = join(root, REGISTRY_DIR)
  return readdirSync(dir)
    .filter((name) => name.endsWith('.yaml'))
    .sort()
    .map((name) => parseModule(readFileSync(join(dir, name), 'utf8'), name.replace(/\.yaml$/, '')))
}

export function checkRegistry(
  registry: TraceModule[],
  root: string = REPO_ROOT,
  documents: TraceModule[] = buildRegistry(root),
): string[] {
  const problems: string[] = []
  const registered = new Map<string, TraceEntry>()
  for (const module of registry) {
    for (const [id, entry] of Object.entries(module.entries)) {
      registered.set(id, entry)
      if (!['implemented', 'partial', 'not-implemented', 'retired'].includes(entry.status)) {
        problems.push(`${id}: missing or unknown status "${entry.status}"`)
      }
      for (const test of entry.tests) {
        if (!existsSync(join(root, test))) problems.push(`${id}: test path does not exist: ${test}`)
      }
    }
  }
  const documented = new Set<string>()
  for (const module of documents) {
    for (const id of Object.keys(module.entries)) {
      documented.add(id)
      if (!registered.has(id)) problems.push(`${id}: documented but not registered`)
    }
  }
  for (const id of registered.keys()) {
    if (!documented.has(id)) problems.push(`${id}: registered but has no document heading`)
  }
  return problems
}

export function writeRegistry(root: string = REPO_ROOT): void {
  const dir = join(root, REGISTRY_DIR)
  mkdirSync(dir, { recursive: true })
  for (const module of buildRegistry(root)) {
    writeFileSync(join(dir, `${module.prefix}.yaml`), serializeModule(module))
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeRegistry()
}
