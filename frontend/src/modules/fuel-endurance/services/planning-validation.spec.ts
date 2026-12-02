import { describe, expect, it } from 'vitest'
import { planningValidationNotifications } from './planning-validation'

const positive = (v: number) => v > 0
const check = (path: string, raw: string, isValid = positive, unitUnavailable = false) => ({ path, raw, isValid, unitUnavailable })

describe('planning validation notification', () => {
  it('emits nothing for blank or valid entries', () => {
    expect(planningValidationNotifications([check('a', ''), check('b', '  '), check('c', '12,5')])).toEqual([])
  })
  it.each([
    ['abc', 'NOT_A_NUMBER'], ['1,200', 'AMBIGUOUS_DECIMAL'], ['-3', 'NOT_A_NUMBER'], ['0', 'OUT_OF_RANGE'],
  ])('names field, code and module for %s without echoing it', (raw, code) => {
    const [n, ...rest] = planningValidationNotifications([check('fuelEndurance.consumption', raw)])
    expect(rest).toEqual([])
    expect(n!).toMatchObject({ id: 'ERR-SYS-001', severity: 'ERROR', context: 'FuelEndurance.Validation', message: `Invalid input: fuelEndurance.consumption (${code})` })
    expect(n!.message).not.toContain(raw)
  })
  it('reports a unit that cannot be converted', () => {
    expect(planningValidationNotifications([check('x', '5', positive, true)])[0]!.message).toBe('Invalid input: x (VOLUME_UNIT_UNAVAILABLE)')
  })
  it('merges several failures into one notification and survives structured clone', () => {
    const list = planningValidationNotifications([check('a', 'x'), check('b', '0'), check('c', '4')])
    expect(list).toHaveLength(1)
    expect(list[0]!.message).toBe('Invalid input: a (NOT_A_NUMBER), b (OUT_OF_RANGE)')
    expect(structuredClone(list)).toEqual(list)
  })
})
