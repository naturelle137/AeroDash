import { expect, it } from 'vitest'
import { obstacleGradient } from '@/core/logic/obstacle-gradient'
import { assessObstacle, describeGradient, emptyObstacleInput, obstacleNotification, roundUpFourSignificant } from './obstacle-constraint'

const input = (over: Partial<ReturnType<typeof emptyObstacleInput>>) => ({ ...emptyObstacleInput(), ...over })

it('treats blank entries as no obstacle and emits no warning', () => {
  const none = assessObstacle(emptyObstacleInput())
  expect(none).toEqual({ status: 'none' })
  expect(obstacleNotification(none)).toEqual([])
})

it('activates a valid obstacle with units and a persistent non-dismissible warning (REQ-PF-009)', () => {
  const active = assessObstacle(input({ height: '50', distance: '600', distanceUnit: 'm' }))
  expect(active).toMatchObject({ status: 'active', height: 50, heightUnit: 'ft', distance: 600, distanceUnit: 'm' })
  expect(obstacleNotification(active)).toMatchObject([{ id: 'WARN-PF-001', severity: 'WARNING', persistent: true, dismissible: false }])
  expect(obstacleNotification(active)[0]!.message).toContain('not calculated or verified')
})

it.each([['0', '100'], ['-5', '100'], ['abc', '100'], ['50', ''], ['', '100'], ['50', 'Infinity'], ['50', '0x10']])(
  'never activates height %j distance %j', (height, distance) => {
    const result = assessObstacle(input({ height, distance }))
    expect(result.status).toBe('invalid')
    expect(obstacleNotification(result)).toEqual([])
  })

it('rounds the displayed gradient up at four significant digits, exact values unchanged', () => {
  expect(roundUpFourSignificant(5)).toBe(5)
  expect(roundUpFourSignificant(3.125)).toBe(3.125)
  expect(roundUpFourSignificant(12.3401)).toBe(12.35)
  expect(roundUpFourSignificant(12.3449)).toBe(12.35)
  expect(roundUpFourSignificant(12.34)).toBe(12.34)
  expect(roundUpFourSignificant(0.0123401)).toBeCloseTo(0.01235, 10)
  const active = assessObstacle(input({ height: '10', distance: '300', heightUnit: 'm', distanceUnit: 'm' }))
  expect(describeGradient(active)).toBe('Approximately 3.334%') // 3.3333… never shown as 3.333
  expect(describeGradient(assessObstacle(input({ height: '5', distance: '100', heightUnit: 'm', distanceUnit: 'm' })))).toBe('Approximately 5.000%')
})

it('accepts a decimal comma and rejects ambiguous or malformed obstacle entries', () => {
  const base = { heightUnit: 'ft', distanceUnit: 'm' } as const
  expect(assessObstacle({ ...base, height: '15,5', distance: '300.0' })).toMatchObject({ status: 'active', height: 15.5, distance: 300 })
  expect(assessObstacle({ ...base, height: '1,500', distance: '2,5,0' })).toMatchObject({
    status: 'invalid',
    errors: { height: expect.stringContaining('1.500 or 1500'), distance: expect.stringContaining('must be a number') },
  })
})

it('starts an empty entry in the preferred units and falls back to the defaults (REQ-SYS-051)', () => {
  expect(emptyObstacleInput({ fieldElevation: 'm', runwayDistance: 'ft' })).toMatchObject({ heightUnit: 'm', distanceUnit: 'ft' })
  expect(emptyObstacleInput()).toMatchObject({ heightUnit: 'ft', distanceUnit: 'm' })
})

it('gives the same gradient for equivalent metre and foot entries', () => {
  const ft = assessObstacle(input({ height: '328.084', heightUnit: 'ft', distance: '3280.84', distanceUnit: 'ft' }))
  const m = assessObstacle(input({ height: '100', heightUnit: 'm', distance: '1000', distanceUnit: 'm' }))
  expect(describeGradient(ft)).toBe(describeGradient(m))
  expect(obstacleGradient(328.084, 'ft', 3280.84, 'ft')).toBeCloseTo(obstacleGradient(100, 'm', 1000, 'm')!, 6)
})
