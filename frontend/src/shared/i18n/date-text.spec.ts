import { describe, expect, it } from 'vitest'

import { formatWhen } from './date-text'

describe('formatWhen', () => {
  it.each([
    ['2026-12-24T10:41:43.144Z', '24.12.2026, 10:41 UTC', '2026-12-24 10:41 UTC'],
    ['2026-01-01T00:30:00+01:00', '31.12.2025, 23:30 UTC', '2025-12-31 23:30 UTC'],
    ['2026-09-05', '05.09.2026', '2026-09-05'],
    // A time typed without a zone is local: its digits stay and no zone is claimed.
    ['2026-09-05T08:15', '05.09.2026, 08:15', '2026-09-05 08:15'],
    ['2026-09-05 08:15', '05.09.2026, 08:15', '2026-09-05 08:15'],
  ])('words %s', (value, de, en) => {
    expect(formatWhen(value, 'de')).toBe(de)
    expect(formatWhen(value, 'en')).toBe(en)
  })

  it.each(['', 'Unknown', '2026-13-01', '2026-02-30', '2026-12-24T99:00:00Z', 'observed 2026-12-24'])('leaves %j unchanged', (value) => {
    expect(formatWhen(value, 'de')).toBe(value)
  })
})
