import { describe, expect, it } from 'vitest'
import { burnTaxiFuel, checkRampMass } from './taxi-fuel'

const tank = (usableFuelKg: number, position?: number) => ({ usableFuelKg, burnSequences: position === undefined ? [] : [{ sequenceName: 'A', ordinalPosition: position }] })

describe('burnTaxiFuel (REQ-FE-063, REQ-FE-064)', () => {
  it('takes a single tank without a sequence', () => {
    expect(burnTaxiFuel({ taxiFuelKg: 5, sequenceName: '', tanks: [tank(90)] })).toEqual({ ok: true, burnedKg: [5] })
  })
  it('empties several tanks in sequence order, not listing order', () => {
    expect(burnTaxiFuel({ taxiFuelKg: 5, sequenceName: 'A', tanks: [tank(50, 2), tank(3, 1)] })).toEqual({ ok: true, burnedKg: [2, 3] })
  })
  it('allows exactly all usable fuel and refuses more', () => {
    expect(burnTaxiFuel({ taxiFuelKg: 90, sequenceName: '', tanks: [tank(90)] })).toEqual({ ok: true, burnedKg: [90] })
    expect(burnTaxiFuel({ taxiFuelKg: 90.001, sequenceName: '', tanks: [tank(90)] })).toEqual({ ok: false, reason: 'EXCEEDS_USABLE_FUEL' })
  })
  it.each([
    ['no name', '', [tank(50, 1), tank(50, 2)]],
    ['unknown name', 'B', [tank(50, 1), tank(50, 2)]],
    ['a tank outside the sequence', 'A', [tank(50, 1), tank(50)]],
    ['a repeated position', 'A', [tank(50, 1), tank(50, 1)]],
    ['a fractional position', 'A', [tank(50, 1), tank(50, 1.5)]],
  ])('requires a complete sequence: %s', (_name, sequenceName, tanks) => {
    expect(burnTaxiFuel({ taxiFuelKg: 5, sequenceName, tanks })).toEqual({ ok: false, reason: 'SEQUENCE_REQUIRED' })
  })
  it.each([-1, Number.NaN, Number.POSITIVE_INFINITY])('rejects the amount %s', (taxiFuelKg) => {
    expect(burnTaxiFuel({ taxiFuelKg, sequenceName: '', tanks: [tank(90)] })).toEqual({ ok: false, reason: 'INVALID_INPUT' })
  })
})

describe('checkRampMass (REQ-MB-039)', () => {
  const check = (loadedMassKg: number, taxiFuelKg: number, maxRampMassKg: number | null) =>
    checkRampMass({ loadedMassKg, taxiFuelKg, maxRampMassKg, maxTakeoffMassKg: 1000 })
  it('compares with MTOM without a ramp mass, so taxi fuel cannot hide an overload', () => {
    expect(check(1001, 5, null)).toEqual({ massKg: 1001, limitKg: 1000, basis: 'mtom', exceeded: true })
    expect(check(1000, 5, null)).toMatchObject({ exceeded: false })
  })
  it('compares with the ramp mass when the profile states one', () => {
    expect(check(1004, 5, 1005)).toEqual({ massKg: 1004, limitKg: 1005, basis: 'ramp', exceeded: false })
    expect(check(1006, 5, 1005)).toMatchObject({ exceeded: true })
  })
  it('adds nothing without taxi fuel unless a stated ramp mass is exceeded', () => {
    expect(check(1001, 0, null)).toBeNull()
    expect(check(990, 0, 1005)).toBeNull()
    expect(check(1006, 0, 1005)).toMatchObject({ exceeded: true })
  })
})
