import { describe, expect, it } from 'vitest'
import { emptyCorrectionInputs, defaultSafetyFactors } from '@/modules/performance/services/corrected-distances'
import { emptyObstacleInput } from '@/modules/performance/services/obstacle-constraint'
import { unverifiedEntries } from './export-gate'

describe('unverifiedEntries for runway obstacles', () => {
  it('lists every saved obstacle as unverified against its numbered briefing row', () => {
    const entries = unverifiedEntries({
      corrections: emptyCorrectionInputs(), safetyFactors: defaultSafetyFactors(),
      pressureAltitude: { method: '', direct: '', directUnit: 'ft', elevation: '', elevationUnit: 'ft', elevationVerified: false },
      obstacle: emptyObstacleInput(), wind: { runwayHeading: '', variation: '' }, fuel: null,
      runwayObstacles: [{ row: 'Unverified obstacle 1', description: 'Tree line', height: { value: 50, unit: 'ft' }, distance: { value: 600, unit: 'm' } }],
    })
    expect(entries).toEqual([
      { parameter: 'performance.entries', label: 'Tree line height', value: '50', unit: 'ft', row: 'Unverified obstacle 1' },
      { parameter: 'performance.entries', label: 'Tree line distance', value: '600', unit: 'm', row: 'Unverified obstacle 1' },
    ])
  })
})
