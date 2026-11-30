import { describe, expect, it } from 'vitest'
import { metarValues } from './metar-values'

describe('METAR values', () => {
  it('keeps a valid gust in the reported unit and drops invalid ones', () => {
    expect(metarValues('EDDF 211620Z 25015G25KT').wind).toEqual({ direction: '250', speed: '15', unit: 'kt', gust: '25' })
    expect(metarValues('UUEE 211620Z 25005G10MPS').wind).toEqual({ direction: '250', speed: '5', unit: 'm/s', gust: '10' })
    expect(metarValues('EDDF 211620Z 25015G12KT').wind).toEqual({ direction: '250', speed: '15', unit: 'kt' })
    expect(metarValues('EDDF 211620Z 25015G250KT').wind).toEqual({ direction: '250', speed: '15', unit: 'kt' })
    expect(metarValues('EDDF 211620Z 00000G10KT').wind).toEqual({ direction: '', speed: '0', unit: 'kt' })
    expect(metarValues('EDDF 211620Z VRB05G15KT').wind).toBeUndefined()
    expect(metarValues('EDDF 211620Z 25015G25KT 200V300').wind).toBeUndefined()
  })
  it('extracts only supported, unambiguous fields', () => {
    expect(metarValues('EDDF 211620Z 17004G12KT CAVOK M05/M10 Q1013')).toEqual({ wind: { direction: '170', speed: '4', unit: 'kt', gust: '12' }, temperature: '-5', qnh: '1013' })
    expect(metarValues('EDDF 211620Z 00000MPS 02/01 Q0999')).toEqual({ wind: { direction: '', speed: '0', unit: 'm/s' }, temperature: '2', qnh: '999' })
    expect(metarValues('KJFK 211620Z A2992')).toEqual({ qnh: '1013.21' })
    expect(metarValues('EDDF 211620Z VRB04KT //// Q////')).toEqual({})
    expect(metarValues('EDDF 211620Z 18010KT 140V220 12/08 Q1013')).toEqual({ temperature: '12', qnh: '1013' })
    expect(metarValues('EDDF 211620Z 18010KT 12/08 Q1013 RMK 140V220').wind).toEqual({ direction: '180', speed: '10', unit: 'kt' })
    expect(metarValues('EDDF 211620Z 99999KT 02/01 03/02 Q1013 Q1014')).toEqual({})
  })
})
