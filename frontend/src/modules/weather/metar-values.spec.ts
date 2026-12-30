import { describe, expect, it } from 'vitest'
import { metarGroups, metarValues } from './metar-values'

describe('METAR values', () => {
  it('keeps a valid gust in the reported unit and drops invalid ones', () => {
    expect(metarValues('EDDF 211620Z 25015G25KT').wind).toEqual({ direction: '250', speed: '15', unit: 'kt', gust: '25' })
    expect(metarValues('UUEE 211620Z 25005G10MPS').wind).toEqual({ direction: '250', speed: '5', unit: 'm/s', gust: '10' })
    expect(metarValues('EDDF 211620Z 25015G12KT').wind).toEqual({ direction: '250', speed: '15', unit: 'kt' })
    expect(metarValues('EDDF 211620Z 25015G250KT').wind).toEqual({ direction: '250', speed: '15', unit: 'kt' })
    expect(metarValues('EDDF 211620Z 00000G10KT').wind).toEqual({ direction: '', speed: '0', unit: 'kt' })
  })
  it('takes a changing direction over with its range or as VRB', () => {
    expect(metarValues('EDDF 211620Z 21004KT 160V250').wind).toEqual({ direction: '210', speed: '4', unit: 'kt', range: '160V250' })
    expect(metarValues('EDDF 211620Z 25015G25KT 200V300').wind).toEqual({ direction: '250', speed: '15', unit: 'kt', gust: '25', range: '200V300' })
    expect(metarValues('EDDF 211620Z 01004KT 330V040').wind).toEqual({ direction: '10', speed: '4', unit: 'kt', range: '330V040' })
    expect(metarValues('EDDF 211620Z VRB02KT').wind).toEqual({ direction: '', speed: '2', unit: 'kt', range: 'VRB' })
    expect(metarValues('EDDF 211620Z VRB05G15MPS').wind).toEqual({ direction: '', speed: '5', unit: 'm/s', gust: '15', range: 'VRB' })
    // Calm has no direction to vary; a range that cannot be read or appears twice withholds the wind.
    expect(metarValues('EDDF 211620Z 00000KT 160V250').wind).toEqual({ direction: '', speed: '0', unit: 'kt' })
    expect(metarValues('EDDF 211620Z VRB00KT').wind).toBeUndefined()
    expect(metarValues('EDDF 211620Z 21004KT 160V400').wind).toBeUndefined()
    expect(metarValues('EDDF 211620Z 21004KT 160V250 170V240').wind).toBeUndefined()
  })
  it('extracts only supported, unambiguous fields', () => {
    expect(metarValues('EDDF 211620Z 17004G12KT CAVOK M05/M10 Q1013')).toEqual({ wind: { direction: '170', speed: '4', unit: 'kt', gust: '12' }, temperature: '-5', qnh: '1013' })
    expect(metarValues('EDDF 211620Z 00000MPS 02/01 Q0999')).toEqual({ wind: { direction: '', speed: '0', unit: 'm/s' }, temperature: '2', qnh: '999' })
    expect(metarValues('KJFK 211620Z A2992')).toEqual({ qnh: '1013.21' })
    expect(metarValues('EDDF 211620Z VRB04KT //// Q////')).toEqual({ wind: { direction: '', speed: '4', unit: 'kt', range: 'VRB' } })
    expect(metarValues('EDDF 211620Z 12/08 Q1013=')).toEqual({ temperature: '12', qnh: '1013' })
    expect(metarValues('EDDF 211620Z 18010KT 140V220 12/08 Q1013')).toEqual({ wind: { direction: '180', speed: '10', unit: 'kt', range: '140V220' }, temperature: '12', qnh: '1013' })
    expect(metarValues('EDDF 211620Z 18010KT 12/08 Q1013 RMK 140V220').wind).toEqual({ direction: '180', speed: '10', unit: 'kt' })
    expect(metarValues('EDDF 211620Z 99999KT 02/01 03/02 Q1013 Q1014')).toEqual({})
  })
  it('ignores everything from a trend onward', () => {
    expect(metarValues('EDDF 211620Z /////KT 9999 FEW030 10/05 Q1013 BECMG 27015G25KT').wind).toBeUndefined()
    expect(metarValues('EDDF 211620Z 24010KMH 10/05 Q1013 TEMPO 27015KT').wind).toBeUndefined()
    expect(metarValues('EDDF 211620Z 10/05 Q1013 NOSIG 27015KT').wind).toBeUndefined()
    expect(metarValues('EDDF 211620Z 24010KT 10/05 Q1013 TEMPO 27015G25KT').wind).toEqual({ direction: '240', speed: '10', unit: 'kt' })
    expect(metarValues('EDDF 211620Z 24010KT Q1013 BECMG 200V300 05/04 Q1000')).toEqual({ wind: { direction: '240', speed: '10', unit: 'kt' }, qnh: '1013' })
    expect(metarValues('EDDF 211620Z 24010KT 200V300 Q1013 TEMPO 27015KT').wind).toEqual({ direction: '240', speed: '10', unit: 'kt', range: '200V300' })
  })
  it('uses two pressure groups only when they agree within rounding', () => {
    expect(metarValues('KJFK 211620Z Q1013 A2992').qnh).toBe('1013')
    expect(metarValues('KJFK 211620Z A2992 Q1013').qnh).toBe('1013')
    expect(metarValues('KJFK 211620Z Q1013 A3000').qnh).toBeUndefined()
    expect(metarValues('KJFK 211620Z Q1013 Q1013').qnh).toBe('1013')
    expect(metarValues('KJFK 211620Z Q1013 A2992 A2992').qnh).toBeUndefined()
  })
})

describe('metarGroups', () => {
  it.each([
    ['VRB02KT', 'VRB02KT'],
    ['21004KT 160V250', '21004KT 160V250'],
    ['VRB05G15KT', 'VRB05G15KT'],
    ['160V250', '160V250'],
    ['/////KT', '/////KT'],
    ['P99KT', 'P99KT'],
    ['24010KMH', '24010KMH'],
  ])('reports the wind group %s', (wind, expected) => {
    expect(metarGroups(`EDDF 211620Z ${wind} CAVOK`).wind).toBe(expected)
  })

  it('reports unread temperature and pressure groups', () => {
    expect(metarGroups('EDDF 211620Z 12/ Q////=')).toEqual({ temperature: '12/', qnh: 'Q////' })
    expect(metarGroups('EDDF 211620Z 12/08 13/08 Q0700')).toEqual({ temperature: '12/08 13/08', qnh: 'Q0700' })
  })

  it('finds nothing in trends, remarks, visibility or runway groups', () => {
    expect(metarGroups('KJFK 211620Z 1 1/2SM R25/190095 R07/P1500 NOSIG 27015KT 12/08 RMK A2992')).toEqual({})
    expect(metarGroups('EDDF 211620Z CAVOK TEMPO VRB15KT')).toEqual({})
  })
})
