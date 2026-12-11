// @vitest-environment node
import { expect, it, vi } from 'vitest'
import { copyLegalDocs } from '../copy-legal-docs'

it('emits the legal documents, assumptions and both user guides into the bundle', () => {
  const emitFile = vi.fn<(asset: { fileName: string }) => void>()
  const generate = copyLegalDocs().generateBundle as unknown as (this: unknown) => void
  generate.call({ emitFile, error: (message: string) => { throw new Error(message) } })
  expect(emitFile.mock.calls.map(([asset]) => asset.fileName)).toEqual([
    'DISCLAIMER.md',
    'LICENSE.txt',
    'ASSUMPTIONS.md',
    'user-guide.md',
    'user-guide-DE.md',
  ])
})
