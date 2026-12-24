import { expect, it } from 'vitest'
import { assessObstacle, describeObstacle, describeRunwayObstacle, emptyObstacleInput, obstacleDistanceBasis, obstacleRowLabel, obstacleMethod } from './obstacle-constraint'

const input = (over: Partial<ReturnType<typeof emptyObstacleInput>>) => ({ ...emptyObstacleInput(), ...over })

it('treats blank entries as no obstacle', () => {
  expect(assessObstacle(emptyObstacleInput())).toEqual({ status: 'none' })
  expect(describeObstacle({ status: 'none' })).toBe('None')
})

it('activates a valid obstacle with its units', () => {
  const active = assessObstacle(input({ height: '50', distance: '600', distanceUnit: 'm' }))
  expect(active).toMatchObject({ status: 'active', height: 50, heightUnit: 'ft', distance: 600, distanceUnit: 'm' })
  expect(describeObstacle(active)).toBe('50 ft above the runway at 600 m from the runway')
})

it.each([['0', '100'], ['-5', '100'], ['abc', '100'], ['50', ''], ['', '100'], ['50', 'Infinity'], ['50', '0x10']])(
  'never activates height %j distance %j', (height, distance) => {
    const result = assessObstacle(input({ height, distance }))
    expect(result.status).toBe('invalid')
    expect(describeObstacle(result)).toBe('Invalid entry, not used')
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

it('describes a saved obstacle from the end of TODA, or TORA without TODA', () => {
  const tree = { id: 'a', description: 'Trees', height: { value: 15, unit: 'm' as const, reference: 'aerodrome' as const }, distance: { value: 300, unit: 'm' as const }, source: 'AIP AD 2.10' }
  expect(obstacleDistanceBasis({ toda: { value: 700, unit: 'm' } })).toBe('TODA')
  expect(obstacleDistanceBasis({})).toBe('TORA')
  expect(describeRunwayObstacle(tree, 'TODA')).toBe('Trees: 15 m above aerodrome elevation, 300 m beyond the end of TODA · source: AIP AD 2.10')
  expect(obstacleRowLabel(0)).toBe('Unverified obstacle 1')
})

it('states the method once, names the estimate and what it leaves out', () => {
  expect(obstacleMethod()).toMatch(/50 ft/)
  expect(obstacleMethod()).toMatch(/ESTIMATE/)
  expect(obstacleMethod()).toMatch(/no turn, acceleration, engine failure/)
  expect(obstacleMethod()).toMatch(/headwind not credited/)
})
