import { describe, expect, it } from 'vitest'
import { computeWindComponents, correctionWindComponents, gustWindInput, type OtherWind, type WindComponentInput } from './wind-components'
import { compareWindLimits } from './wind-limits'
import type { AircraftProfileWindLimit } from '../adapters/aircraft.schema'

const other = (windDirection: string, windSpeed: string, gustSpeed = '', unit: OtherWind['unit'] = 'kt'): OtherWind => ({ windDirection, windSpeed, gustSpeed, unit })
/** 20 kt headwind on runway 09, both references true. */
const input = (otherWinds: OtherWind[], extra: Partial<WindComponentInput> = {}): WindComponentInput =>
  ({ runwayHeading: '90', runwayReference: 'true', windDirection: '90', windReference: 'true', windSpeed: '20', unit: 'kt', otherWinds, ...extra })

describe('further applicable winds', () => {
  it('takes the lowest headwind and the largest crosswind, each from its own wind', () => {
    const winds = [other('90', '5'), other('180', '12')]
    expect(computeWindComponents(input(winds))).toMatchObject({ status: 'valid', headwind: 0, crosswind: 12 })
    expect(correctionWindComponents(input(winds))).toMatchObject({ status: 'valid', headwind: 0, crosswind: 12 })
  })

  it('counts a tailwind with its gust and converts the unit of each wind', () => {
    expect(correctionWindComponents(input([other('270', '5', '10', 'm/s')]))).toMatchObject({ status: 'valid', headwind: -19.5 })
  })

  it('counts a variable wind from behind and abeam, a calm one as nothing', () => {
    expect(computeWindComponents(input([other('', '10')]))).toMatchObject({ headwind: -10, crosswind: 10 })
    expect(correctionWindComponents(input([other('', '10', '15')]))).toMatchObject({ headwind: -15, crosswind: 15 })
    expect(correctionWindComponents(input([other('', '0')]))).toMatchObject({ headwind: 0, crosswind: 0 })
  })

  it('derives nothing while the entry or a further wind cannot be read', () => {
    expect(correctionWindComponents(input([other('180', '10')], { windSpeed: 'x' }))).toEqual({ status: 'unavailable' })
    expect(computeWindComponents(input([other('999', '10')])).status).toBe('invalid')
    expect(correctionWindComponents(input([other('999', '10')])).status).not.toBe('valid')
  })

  it('bounds a further wind by the variation where the runway reference is unstated', () => {
    const result = correctionWindComponents(input([other('270', '10')], { runwayReference: 'not-stated', variation: '10', variationDirection: 'E' }))
    expect(result).toMatchObject({ status: 'valid', bounded: true, bound: 10 })
  })

  it('has a gust of its own where only a further wind gusts', () => {
    expect(gustWindInput(input([other('180', '10')]))).toBeNull()
    expect(gustWindInput(input([other('180', '10', '18')]))).toMatchObject({ windSpeed: '20', otherWinds: [{ windSpeed: '18' }] })
    expect(gustWindInput(input([other('180', '10')], { gustSpeed: '25' }))).toMatchObject({ windSpeed: '25', otherWinds: [{ windSpeed: '10' }] })
  })

  it('judges wind limits on each wind, a variable one in full', () => {
    const limits: AircraftProfileWindLimit[] = [{ component: 'MaxTailwind', value: 5, classification: 'Limit' }, { component: 'MaxCrosswind', value: 5, classification: 'Limit' }]
    expect(compareWindLimits(input([other('', '8')]), limits).map((note) => note.component)).toEqual(['MaxTailwind', 'MaxCrosswind'])
    expect(compareWindLimits(input([other('90', '8')]), limits)).toEqual([])
  })
})
