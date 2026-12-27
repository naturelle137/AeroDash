import { describe, expect, it } from 'vitest'
import { AircraftProfileSchema, USUAL_FUEL_UNITS, UsualFuelSchema } from '@/core/adapters/aircraft.schema'
import { FUEL_ENTRY_UNITS } from '@/core/logic/fuel-mass'
import { migrateProfileDocument } from '@/core/logic/profile-migrations'
import { minimiseForShare } from '@aerodash/schema/share'
import { testPohAircraft } from '../../../../tests/fixtures/poh-aircraft'
import { exportProfileToJson, importProfileFromJson } from '../services/profile.import'
import { evaluateUsualFuel, usualFuelForm, type UsualFuel } from '../services/usual-fuel-form'

const usual: UsualFuel = {
  method: { value: 'direct', source: 'Synthetic' },
  taxi: { value: 4.5, unit: 'L', source: 'Synthetic' },
  consumption: { value: 1.125, unit: 'USG', source: 'Synthetic' },
  reserve: { kind: 'fuel', value: 0, unit: 'lb', source: 'Synthetic' },
}
const profile = () => AircraftProfileSchema.parse({ ...testPohAircraft(), usualFuel: usual })

describe('usual fuel figures', () => {
  it('uses the fuel entry units of the planner', () => {
    expect([...USUAL_FUEL_UNITS]).toEqual([...FUEL_ENTRY_UNITS])
  })

  it.each(['en', 'de'])('round-trips through the profile form (%s)', (locale) => {
    const form = usualFuelForm(usual, locale)
    expect(form.taxi).toBe(locale === 'de' ? '4,5' : '4.5')
    // Three decimals after a comma would read as ambiguous.
    expect(form.consumption).toBe('1.125')
    expect(evaluateUsualFuel(form)).toEqual({ usualFuel: usual, errors: {} })
  })

  it('stores nothing for an empty form', () => {
    expect(evaluateUsualFuel(usualFuelForm(undefined, 'en'))).toEqual({ usualFuel: undefined, errors: {} })
  })

  it.each([
    ['methodSource', { method: 'direct' }, 'source'],
    ['methodSource', { methodSource: 'POH' }, 'value'],
    ['taxiSource', { taxi: '3' }, 'source'],
    ['taxi', { taxiSource: 'POH' }, 'value'],
    ['taxi', { taxi: '-1', taxiSource: 'POH' }, 'number'],
    ['consumption', { consumption: '0', consumptionSource: 'POH' }, 'positive'],
    ['consumption', { consumption: '1,500', consumptionSource: 'POH' }, 'ambiguous'],
    ['reserve', { reserve: 'x', reserveSource: 'POH' }, 'number'],
    ['reserveSource', { reserve: '45', reserveKind: 'time' }, 'source'],
  ] as const)('rejects %s for %j', (field, entries, error) => {
    expect(evaluateUsualFuel({ ...usualFuelForm(undefined, 'en'), ...entries }).errors[field]).toBe(error)
  })

  it('requires a source and accepts no unknown entry in stored data', () => {
    expect(UsualFuelSchema.safeParse({ taxi: { value: 3, unit: 'kg', source: ' ' } }).success).toBe(false)
    expect(UsualFuelSchema.safeParse({ reserve: { kind: 'time', value: 30, unit: 'kg', source: 'x' } }).success).toBe(false)
  })

  it('travels with a share copy and an exchange file', () => {
    expect(minimiseForShare(profile()).usualFuel).toEqual(usual)
    expect(importProfileFromJson(exportProfileToJson(profile())).usualFuel).toEqual(usual)
  })

  it('opens an older profile unchanged, without figures', () => {
    const older = { ...testPohAircraft(), schemaVersion: 5 }
    const result = migrateProfileDocument(older)
    expect(result).toMatchObject({ kind: 'migrated', versionsApplied: [5] })
    if (result.kind !== 'migrated') return
    expect(result.profile).not.toHaveProperty('usualFuel')
  })
})
