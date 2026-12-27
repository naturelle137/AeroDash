import { describe, expect, it } from 'vitest'
import { omitUnverifiedTags } from './mb-print'

describe('omitUnverifiedTags', () => {
  it('removes per-value tags from nested strings and leaves other values untouched', () => {
    const input = {
      rows: [{ value: '40.0 kg (55.5 L) [UNVERIFIED]', n: 3 }],
      heading: 'METAR EDDF · Observed 2026-01-01T12:00:00.000Z (UTC) · STALE · [UNVERIFIED]',
      flag: true,
      none: null,
    }
    expect(omitUnverifiedTags(input)).toEqual({
      rows: [{ value: '40.0 kg (55.5 L)', n: 3 }],
      heading: 'METAR EDDF · Observed 2026-01-01T12:00:00.000Z (UTC) · STALE',
      flag: true,
      none: null,
    })
    expect(input.rows[0]!.value).toContain('[UNVERIFIED]')
  })
})
