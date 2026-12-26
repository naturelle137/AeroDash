import { describe, expect, it } from 'vitest'
import { tafForecast } from './taf-forecast'

// Synthetic forecasts; no real report.
const start = Date.parse('2026-11-30T12:00:00Z')
const end = Date.parse('2026-12-01T18:00:00Z')
const base = '21005KT 9999 BKN020'
const at = (time: string) => Date.parse(`2026-11-30T${time}Z`)

/** The wind that would be filled in, as `group:raw`, and every applying wind. */
function read(body: string, time: number) {
  const result = tafForecast(body, start, end, time)
  if (result.status !== 'ok') return result.status
  return { take: result.take && `${result.take.group}:${result.take.raw}`, winds: result.winds.map((wind) => `${wind.group}:${wind.raw}`) }
}
const only = (raw: string, group = 'base') => ({ take: `${group}:${raw}`, winds: [`${group}:${raw}`] })

describe('TAF wind for a planned time', () => {
  it.each([
    [base, start, only('21005KT')],
    [base, start - 1, 'outside'],
    [base, end, 'outside'],
    [`${base} FM301400 25010KT 9999 BKN020`, at('13:59:59'), only('21005KT')],
    [`${base} FM301400 25010KT 9999 BKN020`, at('14:00:00'), only('25010KT', 'FM')],
    [`${base} BECMG 3014/3016 25010KT`, at('16:00:00'), only('25010KT', 'BECMG')],
    [`${base} BECMG 3014/3016 RA`, at('16:00:00'), only('21005KT')],
    [`${base} TEMPO 3014/3016 25020KT`, at('13:59:00'), only('21005KT')],
    [`${base} TEMPO 3014/3016 25020KT`, at('16:01:00'), only('21005KT')],
    [`${base} TEMPO 3014/3016 25020KT FM301500 30008KT 9999 SKC`, at('15:30:00'), only('30008KT', 'FM')],
    [`${base} TX12/3014Z TN03/3022Z`, start, only('21005KT')],
    [`${base} WS020/24035KT`, start, only('21005KT')],
    [`${base} RMK 30030KT`, start, only('21005KT')],
  ] as const)('reads %s at %s', (body, time, expected) => {
    expect(read(body, time)).toEqual(expected)
  })

  it.each(['TEMPO', 'PROB30', 'PROB40 TEMPO', 'INTER'])('takes the stronger %s wind, gusts included, and keeps the prevailing one', (group) => {
    expect(read(`${base} ${group} 3014/3016 27008G30KT`, at('15:00:00')))
      .toEqual({ take: `${group}:27008G30KT`, winds: ['base:21005KT', `${group}:27008G30KT`] })
  })

  it('keeps a prevailing wind that is stronger than the temporary one', () => {
    expect(read(`${base} TEMPO 3014/3016 27003KT`, at('15:00:00'))).toEqual({ take: 'base:21005KT', winds: ['base:21005KT', 'TEMPO:27003KT'] })
  })

  it('takes the stronger of both winds while a change is under way', () => {
    expect(read('27020KT 9999 BKN020 BECMG 3014/3016 21005KT', at('15:00:00'))).toEqual({ take: 'base:27020KT', winds: ['base:27020KT', 'BECMG:21005KT'] })
    expect(read(`${base} BECMG 3014/3016 27020KT`, at('15:00:00'))).toEqual({ take: 'BECMG:27020KT', winds: ['base:21005KT', 'BECMG:27020KT'] })
  })

  it('compares speeds across units', () => {
    expect(read('27010KT 9999 SKC TEMPO 3014/3016 21006MPS', at('15:00:00'))).toMatchObject({ take: 'TEMPO:21006MPS' })
  })

  it.each(['VRB25G40KT', '24060KMH', '240P99KT', '/////KT', '240250KT', '24015G10KT'])('fills no weaker wind while %s applies', (raw) => {
    const result = tafForecast(`${base} TEMPO 3014/3016 ${raw}`, start, end, at('15:00:00'))
    expect(result).toMatchObject({ status: 'ok', take: null, strongest: { raw, group: 'TEMPO' } })
  })

  it('fills the prevailing wind while a weaker variable one applies', () => {
    expect(read(`${base} TEMPO 3014/3016 VRB03KT`, at('15:00:00'))).toMatchObject({ take: 'base:21005KT' })
  })

  it('carries gust, calm and metres per second into the input', () => {
    const value = (body: string) => { const result = tafForecast(body, start, end, start); return result.status === 'ok' ? result.take?.value : result.status }
    expect(value('21012G25KT 9999 SKC')).toEqual({ direction: '210', speed: '12', unit: 'kt', gust: '25' })
    expect(value('00000KT CAVOK')).toEqual({ direction: '', speed: '0', unit: 'kt' })
    expect(value('21005MPS CAVOK')).toEqual({ direction: '210', speed: '5', unit: 'm/s' })
  })

  it.each([
    '9999 BKN020', 'CNL', `${base} FM301400 9999`, `${base} TEMPO 3016/3014 27010KT`, `${base} TEMPO 27010KT`,
    `${base} TEMPO 3014/3016 27010KT 28012KT`,
  ])('reads no wind from %s', (body) => {
    expect(tafForecast(body, start, end, start)).toEqual({ status: 'unreadable' })
  })
})
