import { babelParse } from 'vue/compiler-sfc'

/**
 * English literals in a `.ts` file that could reach the screen: any sentence (two words or more),
 * and a single capitalised word assigned to a property that is shown.
 */
const SENTENCE = /\p{L}{2,}[.,:;!?)"'’”]?\s+["'„“(]?\p{L}{2,}/u
const WORD = /^\p{Lu}\p{Ll}{2,}$/u
const SHOWN_PROPERTIES = new Set(['message', 'error', 'reason', 'label', 'title', 'text', 'hint', 'detail', 'warning', 'notice'])
/** Calls whose string arguments are never shown: logs, names and lookups. */
const SILENT_CALLS = /^(logger\.\w+|console\.\w+|createLogger|defineStore|translate|t|keyed|querySelector(All)?|\w+(\.\w+)*\.(querySelector(All)?|closest|matches|matchMedia))$/

interface Node {
  type: string
  loc?: { start: { line: number } }
  [key: string]: unknown
}

export interface RawTsFinding {
  readonly line: number
  /** Interpolations appear as `{}`. */
  readonly text: string
}

const isNode = (value: unknown): value is Node => typeof value === 'object' && value !== null && typeof (value as Node).type === 'string'

function calleeName(node: Node): string {
  if (node.type === 'Identifier') return String(node.name)
  if (node.type === 'MemberExpression' || node.type === 'OptionalMemberExpression') return `${calleeName(node.object as Node)}.${calleeName(node.property as Node)}`
  return ''
}

export function findRawTsText(source: string): RawTsFinding[] {
  const out: RawTsFinding[] = []
  const report = (node: Node, text: string, property: string) => {
    if (SENTENCE.test(text) || (SHOWN_PROPERTIES.has(property) && WORD.test(text))) out.push({ line: node.loc?.start.line ?? 0, text })
  }
  const walk = (node: Node, property: string): void => {
    if (node.type.startsWith('TS') && !('expression' in node) && node.type !== 'TSEnumDeclaration' && node.type !== 'TSEnumMember' && node.type !== 'TSModuleDeclaration' && node.type !== 'TSModuleBlock') return
    if (node.type === 'ImportDeclaration' || node.type === 'ExportAllDeclaration') return
    if (node.type === 'CallExpression' && SILENT_CALLS.test(calleeName(node.callee as Node))) return
    if (node.type === 'StringLiteral') return report(node, String(node.value), property)
    if (node.type === 'TemplateLiteral') {
      report(node, (node.quasis as { value: { cooked?: string; raw: string } }[]).map((q) => q.value.cooked ?? q.value.raw).join('{}'), property)
      for (const expression of node.expressions as Node[]) walk(expression, property)
      return
    }
    for (const [key, child] of Object.entries(node)) {
      if (key === 'loc' || key.endsWith('Comments') || (key === 'key' && !node.computed)) continue
      const name = node.type === 'ObjectProperty' && key === 'value' ? String((node.key as Node).name ?? (node.key as Node).value) : property
      for (const item of Array.isArray(child) ? child : [child]) if (isNode(item)) walk(item, name)
    }
  }
  walk(babelParse(source, { sourceType: 'module', plugins: ['typescript'] }).program as unknown as Node, '')
  return out
}
