import { describe, expect, it } from 'vitest'
import { parseMarkdown, type Block, type Inline } from '../markdown'
import english from '../../../../../docs/user-guide/README.md?raw'
import german from '../../../../../docs/user-guide/README-DE.md?raw'

const inlines = (block: Block): Inline[] =>
  block.kind === 'table' ? block.rows.flat(2) : block.inline

describe.each([
  ['EN', english],
  ['DE', german],
])('%s user guide rendering', (_, source) => {
  const blocks = parseMarkdown(source)

  it('leaves no unrendered Markdown behind', () => {
    const plain = blocks.flatMap(inlines).filter((part) => part.kind === 'text')
    expect(plain.filter((part) => /\*\*|`|\]\(|^#|^- /.test(part.text))).toEqual([])
  })

  it('anchors the notification reference and keeps every code row', () => {
    expect(blocks.some((b) => b.kind === 'heading' && b.id === 'section-11')).toBe(true)
    const table = blocks.find((b) => b.kind === 'table')
    expect(table?.kind === 'table' && table.rows.length).toBe(source.match(/^\| `/gm)?.length)
    expect(table?.kind === 'table' && table.rows.every((r) => r.length === table.head.length)).toBe(true)
  })

  it('links only to targets the app serves', () => {
    const served = ['README.md', 'README-DE.md', '../../DISCLAIMER.md', '../../ASSUMPTIONS.md']
    const hrefs = blocks.flatMap(inlines).flatMap((part) => (part.href ? [part.href] : []))
    expect(hrefs.length).toBeGreaterThan(0)
    expect(hrefs.filter((href) => !served.includes(href))).toEqual([])
  })
})
