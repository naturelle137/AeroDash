import { expect, it } from 'vitest'

const requirements = import.meta.glob<string>('../../../../docs/requirements/**/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
})

it('uses each requirement heading ID only once', () => {
  const seen = new Map<string, string>()
  const duplicates: string[] = []
  for (const [file, content] of Object.entries(requirements)) {
    for (const match of content.matchAll(/^#{1,6}\s+(REQ-[A-Z]+-\d+)\b/gm)) {
      const id = match[1]!
      if (seen.has(id)) duplicates.push(`${id}: ${seen.get(id)}, ${file}`)
      else seen.set(id, file)
    }
  }
  expect(seen.size).toBeGreaterThan(0)
  expect(duplicates).toEqual([])
})
