import { expect, it } from 'vitest'
import { compareWithRunway } from './corrected-distances'
import { formatFactorDown, formatFeetSuffix, formatNumberDown, formatNumberUp, formatSignedMargin } from './performance-presentation'

it('never displays a safety factor above its value and keeps exact factors exact', () => {
  expect(formatFactorDown(1.25)).toBe('1.25')
  expect(formatFactorDown(1.43)).toBe('1.43')
  expect(formatFactorDown(1.15)).toBe('1.15')
  expect(formatFactorDown(1.248)).toBe('1.24')
  expect(formatFactorDown(1.2499999)).toBe('1.24')
  expect(formatFactorDown(1.251)).toBe('1.25')
  expect(formatFactorDown(1.429)).toBe('1.42')
})

it('rounds masses and raw distances up at the boundaries and keeps grouping', () => {
  expect(formatNumberUp(1012.41)).toBe('1,012.5')
  expect(formatNumberUp(1012.4)).toBe('1,012.4')
  expect(formatNumberUp(1012.401)).toBe('1,012.5')
  expect(formatNumberUp(0.1 + 0.2)).toBe('0.3')
  expect(formatNumberUp(1012.49)).toBe('1,012.5')
})

it('rounds a positive margin down and a negative one away from zero', () => {
  expect(formatSignedMargin(12.39)).toBe('+12.3')
  expect(formatSignedMargin(12.3)).toBe('+12.3')
  expect(formatSignedMargin(0.05)).toBe('+0.0')
  expect(formatSignedMargin(-12.31)).toBe('−12.4')
  expect(formatSignedMargin(-12.3)).toBe('−12.3')
  expect(formatSignedMargin(-0.01)).toBe('−0.1')
})

it('rounds available distances down with exact values kept despite binary noise', () => {
  expect(formatNumberDown(304.96)).toBe('304.9')
  expect(formatNumberDown(305)).toBe('305.0')
  expect(formatNumberDown(304.99)).toBe('304.9')
  expect(formatNumberDown(1000.1 * 3)).toBe('3,000.3')
  expect(formatNumberDown(0.1 + 0.2)).toBe('0.3')
})

it('shows runway margin and declared distances conservatively without changing the status', () => {
  const above = compareWithRunway('takeoff', 400, 200, { tora: 412.36, lda: 500 })
  expect(above).toMatchObject({ status: 'sufficient', available: '412.3 m' })
  expect(above.margin.startsWith('+12.3 m')).toBe(true)
  const exact = compareWithRunway('landing', 400, 200, { tora: 500, lda: 412.3 })
  expect(exact.margin.startsWith('+12.3 m')).toBe(true)
  const short = compareWithRunway('landing', 400, 200, { tora: 500, lda: 399.96 })
  expect(short.status).toBe('insufficient')
  expect(short.margin.startsWith('−0.1 m')).toBe(true)
  const shortExact = compareWithRunway('landing', 400, 200, { tora: 500, lda: 399.9 })
  expect(shortExact.margin.startsWith('−0.1 m')).toBe(true)
  const zero = compareWithRunway('landing', 400, 200, { tora: 500, lda: 400 })
  expect(zero).toMatchObject({ status: 'sufficient' })
  expect(zero.margin.startsWith('+0.0 m')).toBe(true)
})

it('rounds the declared TORA down in the ground-roll summary', () => {
  const result = compareWithRunway('takeoff', 300, 305, { tora: 304.96, toda: 500, lda: 500 })
  expect(result.summary).toContain('final ground roll of 305 m exceeds the declared TORA of 304.9 m')
})

it('adds conservative feet only when ft is selected', () => {
  expect(formatFeetSuffix(121.92, 'up', 'ft')).toBe(' (400 ft)')
  expect(formatFeetSuffix(121.93, 'up', 'ft')).toBe(' (401 ft)')
  expect(formatFeetSuffix(121.92, 'down', 'ft')).toBe(' (400 ft)')
  expect(formatFeetSuffix(121.91, 'down', 'ft')).toBe(' (399 ft)')
  expect(formatFeetSuffix(1000, 'up', 'm')).toBe('')
  expect(formatFeetSuffix(1000, 'up', undefined)).toBe('')
})

it('rounds the ft margin down when positive and away from zero when short, never 0 ft for a shortfall', () => {
  expect(formatFeetSuffix(12.19, 'margin', 'ft')).toBe(' (+39 ft)')
  expect(formatFeetSuffix(0, 'margin', 'ft')).toBe(' (+0 ft)')
  expect(formatFeetSuffix(-0.01, 'margin', 'ft')).toBe(' (−1 ft)')
  expect(formatFeetSuffix(-0.3049, 'margin', 'ft')).toBe(' (−2 ft)')
})

it('shows ft beside metres in the runway comparison without changing the m display or status', () => {
  const available = { tora: 500, lda: 412.3 }
  const metres = compareWithRunway('landing', 400, 200, available)
  const feet = compareWithRunway('landing', 400, 200, available, 'ft')
  expect(feet.status).toBe(metres.status)
  expect(feet).toMatchObject({ required: '400 m (1,313 ft)', available: '412.3 m (1,352 ft)' })
  expect(feet.margin.startsWith('+12.3 m (+40 ft)')).toBe(true)
  expect(compareWithRunway('landing', 400, 200, available, 'm')).toEqual(metres)
  const short = compareWithRunway('landing', 400, 200, { tora: 500, lda: 399.96 }, 'ft')
  expect(short.status).toBe('insufficient')
  expect(short.margin.startsWith('−0.1 m (−1 ft)')).toBe(true)
})
