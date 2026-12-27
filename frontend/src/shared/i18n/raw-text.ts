import { parse } from 'vue/compiler-sfc'

const TEXT_NODE = 2
const ATTRIBUTE = 6
const DIRECTIVE = 7
const ELEMENT = 1
const INTERPOLATION = 5

const TEXT_ATTRIBUTES = new Set(['aria-label', 'title', 'placeholder', 'alt', 'aria-description', 'aria-roledescription', 'aria-placeholder'])

// Units and symbols are language-neutral and may stay literal.
const NEUTRAL_UNITS = new Set([
  'kg', 'lb', 'lbs', 'ft', 'm', 'km', 'NM', 'nm', 'kt', 'kts', 'hPa', 'inHg', 'L', 'l', 'gal', 'USG', 'h', 'min', 's', 'mm', 'cm', 'in',
  '°C', '°F', 'kW', 'kWh', 'Wh', 'W', 'V', 'A', 'rpm', 'RPM', 'fpm', 'mph', 'km/h', 'ISA', 'MSL', 'AGL', 'UTC', 'Z',
])

function isNeutral(text: string): boolean {
  const trimmed = text.trim()
  if (!/\p{L}/u.test(trimmed)) return true
  if (NEUTRAL_UNITS.has(trimmed)) return true
  // Pure upper-case aviation abbreviations and codes (QNH, TORA, METAR, MTOM, EDDF).
  return /^[\p{Lu}\d\s./%+\-:()]+$/u.test(trimmed) && trimmed.length <= 12
}

export interface RawTextFinding {
  readonly line: number
  readonly text: string
}

interface AstNode {
  type: number
  content?: string | AstNode
  tag?: string
  props?: AstNode[]
  children?: AstNode[]
  name?: string
  value?: { content: string }
  exp?: { content: string }
  arg?: { content: string; isStatic?: boolean }
  loc: { start: { line: number } }
  branches?: AstNode[]
}

const STRING_LITERAL = /(['"`])((?:\\.|(?!\1).)*)\1/g

// Catalogue lookups `t('key')` / `translate('key')` hold keys, not text.
const LOOKUP_CALL = /\b(?:t|translate)\(\s*(['"`])(?:\\.|(?!\1).)*\1/g

function literalsWithText(expression: string): string[] {
  const found: string[] = []
  for (const match of expression.replace(LOOKUP_CALL, '').matchAll(STRING_LITERAL)) {
    const body = match[2] ?? ''
    if (/\p{L}/u.test(body) && !isNeutral(body) && !/^[\w-]+$/.test(body)) found.push(body)
  }
  return found
}

function walk(node: AstNode, offset: number, out: RawTextFinding[]): void {
  if (node.type === TEXT_NODE && typeof node.content === 'string' && !isNeutral(node.content)) {
    out.push({ line: node.loc.start.line + offset, text: node.content.trim() })
  }
  if (node.type === ELEMENT) {
    for (const prop of node.props ?? []) {
      if (prop.type === ATTRIBUTE && prop.name && TEXT_ATTRIBUTES.has(prop.name) && prop.value && !isNeutral(prop.value.content)) {
        out.push({ line: prop.loc.start.line + offset, text: `${prop.name}="${prop.value.content}"` })
      }
      if (prop.type === DIRECTIVE && prop.name === 'bind' && prop.arg?.isStatic && TEXT_ATTRIBUTES.has(prop.arg.content) && prop.exp) {
        for (const lit of literalsWithText(prop.exp.content)) out.push({ line: prop.loc.start.line + offset, text: `:${prop.arg.content} ${lit}` })
      }
    }
  }
  if (node.type !== INTERPOLATION) {
    for (const child of node.children ?? []) walk(child, offset, out)
    for (const branch of node.branches ?? []) walk(branch, offset, out)
  }
}

/** Raw text nodes and literal text attributes in a single-file component's template. */
export function findRawText(source: string): RawTextFinding[] {
  const { descriptor } = parse(source)
  const ast = descriptor.template?.ast as unknown as AstNode | undefined
  if (!ast) return []
  const out: RawTextFinding[] = []
  walk(ast, 0, out)
  return out
}
