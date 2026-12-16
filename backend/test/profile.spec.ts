import { describe, expect, it } from 'vitest'
import { normalizeProfile } from '../src/sync/profile'
import { validProfile } from './fixtures'

const WS = '00000000-0000-4000-a000-0000000000b1'

describe('server revalidation and the client-side at-rest seal', () => {
  it.each(['personal', 'organization', 'rest'] as const)('accepts a pushed profile without a seal (%s)', (scope) => {
    const body = validProfile()
    expect(body).not.toHaveProperty('integrity')
    expect(normalizeProfile(body, body.id, WS, scope)).not.toBeNull()
  })

  it.each(['personal', 'organization', 'rest'] as const)('neither rejects nor stores a seal member (%s)', (scope) => {
    const body = { ...validProfile(), integrity: 'a'.repeat(64) }
    const out = normalizeProfile(body, body.id, WS, scope)
    expect(out).not.toBeNull()
    expect(out).not.toHaveProperty('integrity')
  })
})
