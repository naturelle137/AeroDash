// Renders the subset of Markdown used by docs/user-guide into data, so the view
// needs no HTML injection: headings, paragraphs, pipe tables, bold, code, links.

export interface Inline {
  readonly kind: 'text' | 'strong' | 'code' | 'link'
  readonly text: string
  readonly href?: string
}

export type Block =
  | { readonly kind: 'heading'; readonly level: 1 | 2; readonly id?: string; readonly inline: Inline[] }
  | { readonly kind: 'paragraph'; readonly inline: Inline[] }
  | { readonly kind: 'table'; readonly head: string[]; readonly rows: Inline[][][] }

export function parseInline(text: string): Inline[] {
  const parts: Inline[] = []
  let last = 0
  for (const m of text.matchAll(/\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g)) {
    if (m.index > last) parts.push({ kind: 'text', text: text.slice(last, m.index) })
    if (m[1] !== undefined) parts.push({ kind: 'strong', text: m[1] })
    else if (m[2] !== undefined) parts.push({ kind: 'code', text: m[2] })
    else parts.push({ kind: 'link', text: m[3]!, href: m[4]! })
    last = m.index + m[0].length
  }
  if (last < text.length) parts.push({ kind: 'text', text: text.slice(last) })
  return parts
}

const cells = (line: string): string[] =>
  line.replace(/^\||\|\s*$/g, '').split('|').map((cell) => cell.trim())

export function parseMarkdown(source: string): Block[] {
  const blocks: Block[] = []
  const lines = source.split(/\r?\n/)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    if (!line.trim()) continue
    const heading = /^(#{1,2}) (.*)$/.exec(line)
    if (heading) {
      // Section numbers match across languages, so anchors survive a language switch.
      const section = /^(\d+)\. /.exec(heading[2]!)
      blocks.push({
        kind: 'heading',
        level: heading[1] === '#' ? 1 : 2,
        id: section ? `section-${section[1]}` : undefined,
        inline: parseInline(heading[2]!),
      })
    } else if (line.startsWith('|')) {
      const table = [line]
      while (lines[i + 1]?.startsWith('|')) table.push(lines[++i]!)
      blocks.push({
        kind: 'table',
        head: cells(table[0]!),
        rows: table.slice(2).map((row) => cells(row).map(parseInline)),
      })
    } else {
      blocks.push({ kind: 'paragraph', inline: parseInline(line) })
    }
  }
  return blocks
}
