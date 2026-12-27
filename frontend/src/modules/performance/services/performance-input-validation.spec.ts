import { describe, expect, it } from 'vitest'
import { rejectedPerformanceEntries } from './performance-input-validation'

type Entries = Parameters<typeof rejectedPerformanceEntries>[0]
const corrections = (headwind: string) => {
  const one = { headwind, slope: '0', windFactor: '', windAddend: '', windSource: '', surfaceFactor: '', surfaceAddend: '', surfaceSource: '', slopeFactor: '', slopeAddend: '', slopeSource: '' }
  return { takeoff: one, landing: { ...one } }
}
const entries = (over: Partial<Entries> = {}): Entries => ({
  temperature: '15', method: 'direct', direct: '1000', draft: { qnh: '', qnhUnit: 'hPa', elevation: '', elevationUnit: 'ft' }, effectiveDraft: { qnh: '', qnhUnit: 'hPa', elevation: '', elevationUnit: 'ft' },
  derivation: { status: 'valid', errors: {} }, corrections: corrections(''), correctionRequired: { takeoff: true, landing: true },
  safetyFactors: { takeoff: { preset: 'poh-afm', custom: '' }, landing: { preset: 'poh-afm', custom: '' } },
  obstacle: { height: '', distance: '', heightUnit: 'ft', distanceUnit: 'm' }, obstacleAssessment: { status: 'none' },
  ...over,
}) as unknown as Entries

describe('rejectedPerformanceEntries missing wind component', () => {
  it('reports an empty required headwind as missing', () => {
    expect(rejectedPerformanceEntries(entries())).toContainEqual({ field: 'performance.takeoff.headwind', code: 'MISSING' })
  })
  it('does not report it while the wind waits for a stored magnetic variation', () => {
    const rejected = rejectedPerformanceEntries(entries({ missingVariation: { takeoff: true, landing: false } }))
    expect(rejected).not.toContainEqual({ field: 'performance.takeoff.headwind', code: 'MISSING' })
    expect(rejected).toContainEqual({ field: 'performance.landing.headwind', code: 'MISSING' })
  })
})
