import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import WeatherPanel from './WeatherPanel.vue'
import { useWeatherInputsStore } from './stores/weather-inputs.store'
import { useNotificationsStore } from '@/stores/notifications.store'
import { useLocale } from '@/shared/i18n/locale'

beforeEach(() => setActivePinia(createPinia()))
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('WeatherPanel', () => {
  it('validates input and displays an unchanged, attributed observation without changing the input', async () => {
    const now = new Date('2026-11-21T17:00:00Z')
    vi.useFakeTimers().setSystemTime(now)
    const fetchMock = vi.fn<() => Promise<unknown>>().mockResolvedValue({ ok: true, body: new Response(JSON.stringify(({ metar: { raw: 'EDDF 211620Z AUTO 17004KT CAVOK', station: 'EDDF', reportTime: '2026-11-21T16:20:00Z', reportTimeKnown: true } }))).body })
    vi.stubGlobal('fetch', fetchMock)
    const view = mount(WeatherPanel)
    const input = view.get('#weather-icao')
    await input.setValue('123')
    await view.get('form').trigger('submit')
    expect(view.get('[role=status]').text()).toContain('four-letter')
    expect(fetchMock).not.toHaveBeenCalled()
    await input.setValue('EDDF')
    await view.get('form').trigger('submit')
    await flushPromises()
    expect(view.text()).toContain('EDDF 211620Z AUTO 17004KT CAVOK')
    expect(useWeatherInputsStore().currentMetarWind?.wind.speed).toBe('4')
    expect(useWeatherInputsStore().currentMetar?.station).toBe('EDDF')
    expect(useWeatherInputsStore().metarReport).toEqual({ raw: 'EDDF 211620Z AUTO 17004KT CAVOK', station: 'EDDF', time: '2026-11-21T16:20:00.000Z' })
    expect(view.text()).toContain('2026-11-21 16:20 UTC')
    expect(view.text()).toContain('wxdecoder.com')
    expect((input.element as HTMLInputElement).value).toBe('EDDF')
    vi.advanceTimersByTime(20 * 60 * 1000 + 1)
    await view.vm.$nextTick()
    expect(view.get('[role=status]').text()).toContain('Outdated')
    expect(view.text()).toContain('OUTDATED')
    expect(useWeatherInputsStore().currentMetarWind).toBeNull()
    expect(useWeatherInputsStore().currentMetar).toBeNull()
    // The outdated report stays on screen, so the Briefing Pack keeps it and labels it stale.
    expect(useWeatherInputsStore().metarReport?.station).toBe('EDDF')
    await view.get('#weather-icao').setValue('EDD')
    expect(useWeatherInputsStore().metarReport).toBeNull()
    await view.get('#weather-icao').setValue('EDDF')
    expect(view.findAll('button').some(button => button.text() === 'Use')).toBe(false)
    view.unmount()
    vi.useRealTimers()
  })

  it('only emits a current value after the pilot explicitly chooses it', async () => {
    vi.useFakeTimers().setSystemTime(new Date('2026-11-21T17:00:00Z'))
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, body: new Response(JSON.stringify(({ metar: { raw: 'EDDF 211620Z 17004KT 12/08 Q1013', station: 'EDDF', reportTime: '2026-11-21T16:20:00Z', reportTimeKnown: true } }))).body }))
    const view = mount(WeatherPanel)
    await view.get('#weather-icao').setValue('EDDF')
    await view.get('form').trigger('submit')
    await flushPromises()
    expect(view.emitted('apply')).toBeUndefined()
    await view.findAll('button').find(button => button.text() === 'Use')!.trigger('click')
    expect(view.emitted('apply')?.map(call => (call as unknown[])[0])).toEqual(['wind', 'temperature', 'qnh'])
    expect(view.emitted('apply')?.[0]?.[1]).toMatchObject({ temperature: '12', qnh: '1013' })
    view.unmount()
    vi.useRealTimers()
  })

  it('offers verification only for copied values and keeps fields independent', async () => {
    const store = useWeatherInputsStore()
    const view = mount(WeatherPanel)
    expect(view.find('input[type=checkbox]').exists()).toBe(false)
    store.copyRetrieved('wind', { wind: { direction: '180', speed: '10', unit: 'kt', gust: '20' } }, 'Synthetic METAR')
    await view.vm.$nextTick()
    const boxes = view.findAll('input[type=checkbox]')
    expect(boxes).toHaveLength(3)
    await boxes[1]!.setValue(true)
    expect(store.verified.windSpeed).toBe(true)
    expect(store.verified.windDirection).toBeUndefined()
    await view.get('#weather-wind-speed').setValue('11')
    expect(view.findAll('input[type=checkbox]')).toHaveLength(1)
    expect(store.verified.windSpeed).toBeUndefined()
    view.unmount()
  })

  it('retains the applied METAR source and observation time for unedited wind fields', async () => {
    vi.useFakeTimers().setSystemTime(new Date('2026-11-21T17:00:00Z'))
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, body: new Response(JSON.stringify(({ metar: { raw: 'EDDF 211620Z 17004KT 12/08 Q1013', station: 'EDDF', reportTime: '2026-11-21T16:20:00Z', reportTimeKnown: true } }))).body }))
    const store = useWeatherInputsStore()
    const view = mount(WeatherPanel, { attrs: { onApply: store.copyRetrieved } })
    await view.get('#weather-icao').setValue('EDDF')
    await view.get('form').trigger('submit')
    await flushPromises()
    await view.findAll('button').find(button => button.text() === 'Use')!.trigger('click')
    expect(view.text()).toContain('wind source: METAR EDDF via wxdecoder.com, observed 2026-11-21 16:20 UTC (retrieved)')
    await view.get('#weather-wind-speed').setValue('5')
    expect(view.text()).toContain('wind source:')
    expect(view.text()).toContain('wind direction is true')
    await view.get('#weather-wind-direction').setValue('180')
    expect(view.text()).not.toContain('wind direction is true')
    view.unmount()
    vi.useRealTimers()
  })

  it('does not offer a wind whose direction range cannot be read, keeping other values available', async () => {
    vi.useFakeTimers().setSystemTime(new Date('2026-11-21T17:00:00Z'))
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, body: new Response(JSON.stringify(({ metar: { raw: 'EDDF 211620Z 18010KT 140V420 12/08 Q1013', station: 'EDDF', reportTime: '2026-11-21T16:20:00Z', reportTimeKnown: true } }))).body }))
    const view = mount(WeatherPanel)
    await view.get('#weather-icao').setValue('EDDF')
    await view.get('form').trigger('submit')
    await flushPromises()
    expect(view.text()).toContain('18010KT 140V420')
    expect(view.get('[data-testid=weather-proposal] strong').text()).toBe('12 °C · QNH 1013 hPa ·')
    expect(view.text()).toContain('In this report but not taken over: wind (18010KT 140V420).')
    expect(useWeatherInputsStore().currentMetarWind).toBeNull()
    expect(view.emitted('apply')).toBeUndefined()
    view.unmount()
    vi.useRealTimers()
  })

  it('does not request weather while offline', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const fetchMock = vi.fn<() => Promise<unknown>>()
    vi.stubGlobal('fetch', fetchMock)
    const view = mount(WeatherPanel)
    await view.get('#weather-icao').setValue('EDDF')
    await view.get('form').trigger('submit')
    expect(view.get('[role=status]').text()).toContain('Offline')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('distinguishes stale, empty, malformed and failed responses', async () => {
    vi.useFakeTimers().setSystemTime(new Date('2026-11-21T18:00:00Z'))
    const fetchMock = vi.fn<() => Promise<unknown>>()
      .mockResolvedValueOnce({ ok: true, body: new Response(JSON.stringify(({ metar: { raw: 'EDDF 211620Z AUTO', station: 'EDDF', reportTime: '2026-11-21T16:20:00Z', reportTimeKnown: true } }))).body })
      .mockResolvedValueOnce({ ok: true, body: new Response(JSON.stringify(({ metar: null }))).body })
      .mockResolvedValueOnce({ ok: true, body: new Response(JSON.stringify(({ metar: { raw: 'invalid', station: 'EDDF', reportTime: '2026-11-21T16:20:00Z', reportTimeKnown: true } }))).body })
      .mockRejectedValueOnce(new Error('network'))
    vi.stubGlobal('fetch', fetchMock)
    const view = mount(WeatherPanel)
    await view.get('#weather-icao').setValue('EDDF')
    for (const expected of ['Outdated', 'No METAR', 'Malformed', 'failed']) {
      await view.get('form').trigger('submit')
      await flushPromises()
      expect(view.get('[role=status]').text()).toContain(expected)
    }
    expect(view.text()).not.toContain('EDDF 211620Z AUTO')
    vi.useRealTimers()
  })
})

it('emits only fresh, structurally plausible present liquid precipitation', async () => {
  vi.useFakeTimers().setSystemTime(new Date('2026-11-21T17:00:00Z'))
  let raw = ''
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, body: new Response(JSON.stringify(({ metar: { raw, station: 'EDDF', reportTime: '2026-11-21T16:30:00Z', reportTimeKnown: true } }))).body })))
  const view = mount(WeatherPanel)
  await view.get('#weather-icao').setValue('EDDF')
  for (const [body, expected] of [['17004KT 9999 -RA BKN020 10/08 Q1013 TEMPO 4000 BR', true], ['17004KT 9999 BKN020 10/08 Q1013 BECMG -RA', false], ['17004KT 9999 +SHRASN BKN020 10/08 Q1013', true], ['17004KT 9999 BKN020 10/08 Q1013', false], ['17004KT 9999 VCSHRA', null], ['17004KT 9999 RMK RA', null], ['17004KT 9999 RA GARBAGE', null], ['17004KT CAVOK RA', null], ['17004KT 9999 TEMPO RA', null], ['17004KT 9999 FZSNRA BKN020 10/08 Q1013', null], ['99904KT 9999 RA BKN020 10/08 Q1013', null], ['17004KT 9999 RA BKN020 10/08 Q0000', null], ['garbage RA', null]] as const) {
    raw = `EDDF 211630Z ${body}`
    await view.get('form').trigger('submit')
    await flushPromises()
    const events = view.emitted('observation')!
    const value = events.at(-1)![0] as { liquid: boolean } | null
    expect(value?.liquid ?? null).toBe(expected)
  }
  vi.advanceTimersByTime(30 * 60 * 1000 + 1)
  await view.vm.$nextTick()
  expect(view.emitted('observation')!.at(-1)![0]).toBeNull()
  view.unmount()
  vi.useRealTimers()
})

describe('WeatherPanel forecast for the planned time', () => {
  const taf = { raw: 'TAF EDDF 211100Z 2112/2218 21005KT 9999 BKN020', station: 'EDDF', issueTime: '2026-11-21T11:00:00.000Z', validFrom: '2026-11-21T12:00:00.000Z', validTo: '2026-11-22T18:00:00.000Z' }
  const metar = { raw: 'EDDF 211620Z 17004KT 12/08 Q1013', station: 'EDDF', reportTime: '2026-11-21T16:20:00Z', reportTimeKnown: true }
  const at = (time: string) => Date.parse(`2026-11-21T${time}:00Z`)
  const withGroups = (groups: string) => ({ ...taf, raw: `${taf.raw} ${groups}` })
  async function load(data: { taf?: unknown; metar?: unknown }, props: { plannedTime?: number | null; returnTime?: number; station?: string } = { plannedTime: at('20:00') }) {
    vi.useFakeTimers().setSystemTime(new Date('2026-11-21T17:00:00Z'))
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: true, body: new Response(JSON.stringify(data)).body })))
    const view = mount(WeatherPanel, { props })
    await view.get('#weather-icao').setValue('EDDF')
    await view.get('form').trigger('submit')
    await flushPromises()
    return view
  }
  const proposal = (view: ReturnType<typeof mount>) => view.get('.proposal').text()
  const use = (view: ReturnType<typeof mount>) => view.findAll('button').find(b => b.text() === 'Use')!.trigger('click')
  const applied = (view: ReturnType<typeof mount>) => (view.emitted('apply') ?? []) as [string, { wind?: unknown }, string][]

  it('holds the shown METAR and TAF for the Briefing Pack until the panel goes away', async () => {
    const view = await load({ taf, metar })
    const inputs = useWeatherInputsStore()
    expect(inputs.tafReport).toEqual({ raw: taf.raw, station: 'EDDF', issued: taf.issueTime, to: taf.validTo })
    expect(inputs.metarReport?.raw).toBe(metar.raw)
    view.unmount()
    expect(inputs.tafReport).toBeNull()
    expect(inputs.metarReport).toBeNull()
  })

  it('keeps the METAR and TAF age current without a request, rounding up except below one minute', async () => {
    const view = await load({ taf, metar })
    const fetchMock = vi.mocked(fetch)
    const calls = fetchMock.mock.calls.length
    expect(view.text()).toContain('(40 min ago)')
    expect(view.text()).toContain('(360 min ago)')
    await vi.advanceTimersByTimeAsync(30 * 1000)
    expect(view.text()).toContain('(41 min ago)')
    expect(view.text()).toContain('(361 min ago)')
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000)
    expect(view.text()).toContain('(46 min ago)')
    expect(fetchMock.mock.calls.length).toBe(calls)
    expect(view.emitted('apply')).toBeUndefined()
    view.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('corrects the displayed age when the page becomes visible again and keeps stale state at 60 minutes', async () => {
    const view = await load({ taf, metar })
    vi.setSystemTime(new Date('2026-11-21T17:25:00Z'))
    const state = vi.spyOn(document, 'visibilityState', 'get')
    state.mockReturnValue('hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    await view.vm.$nextTick()
    expect(view.text()).toContain('(40 min ago)')
    state.mockReturnValue('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    await view.vm.$nextTick()
    expect(view.text()).toContain('(65 min ago)')
    view.unmount()
  })

  it('shows less than one minute for a fresh report', async () => {
    const view = await load({ taf, metar: { ...metar, raw: 'EDDF 211700Z 17004KT 12/08 Q1013', reportTime: '2026-11-21T17:00:00Z' } })
    expect(view.text()).toContain('less than 1 min ago')
    view.unmount()
  })

  it('takes the wind from the TAF of the same retrieval and marks temperature and QNH as observed now', async () => {
    const view = await load({ taf, metar })
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1)
    expect(proposal(view)).toContain('Forecast wind for 2026-11-21 20:00 UTC: Wind 210° / 5 kt (prevailing)')
    expect(proposal(view)).toContain('issued 2026-11-21 11:00 UTC')
    expect(proposal(view)).toContain('valid 2026-11-21 12:00 UTC to 2026-11-22 18:00 UTC')
    expect(proposal(view)).toContain('Temperature, QNH: observation from now, not for the planned 2026-11-21 20:00 UTC.')
    expect(view.text()).toContain(taf.raw)
    expect(view.emitted('apply')).toBeUndefined()
    await use(view)
    expect(applied(view).map(call => [call[0], call[2]])).toEqual([
      ['wind', 'TAF EDDF via wxdecoder.com, issued 2026-11-21T11:00:00.000Z, valid 2026-11-21T12:00:00.000Z to 2026-11-22T18:00:00.000Z, forecast for 2026-11-21T20:00:00.000Z'],
      ['temperature', 'METAR EDDF via wxdecoder.com, observed 2026-11-21T16:20:00.000Z'],
      ['qnh', 'METAR EDDF via wxdecoder.com, observed 2026-11-21T16:20:00.000Z'],
    ])
    view.unmount()
  })

  it('takes the stronger TEMPO wind with its gust, names the group and keeps the prevailing wind in view', async () => {
    const view = await load({ taf: withGroups('TEMPO 2118/2122 28018G30KT'), metar })
    expect(proposal(view)).toContain('Wind 280° / 18 kt, gusts 30 kt (TEMPO 2026-11-21 18:00 UTC to 2026-11-21 22:00 UTC)')
    expect(proposal(view)).toContain('Also forecast for that time: Wind 210° / 5 kt (prevailing)')
    await use(view)
    expect(applied(view)[0]![1].wind).toEqual({ direction: '280', speed: '18', unit: 'kt', gust: '30' })
    expect(applied(view)[0]![2]).toContain(', group TEMPO')
    view.unmount()
  })

  it('fills no wind while a stronger one cannot be taken over', async () => {
    const view = await load({ taf: withGroups('PROB30 TEMPO 2118/2122 VRB25G40KT'), metar })
    expect(proposal(view)).toContain('The strongest forecast wind, VRB25G40KT (PROB30 TEMPO')
    await use(view)
    expect(applied(view).map(call => call[0])).toEqual(['temperature', 'qnh'])
    view.unmount()
  })

  it.each([
    ['there is none', { taf: null, metar }, 'No TAF for EDDF: no forecast for the planned 2026-11-21 20:00 UTC.'],
    ['the time is outside it', { taf: { ...taf, validTo: '2026-11-21T19:00:00.000Z', raw: taf.raw.replace('2218', '2119') }, metar }, 'TAF EDDF is valid 2026-11-21 12:00 UTC to 2026-11-21 19:00 UTC: no forecast for the planned 2026-11-21 20:00 UTC.'],
    ['it cannot be read', { taf: withGroups('BECMG 27010KT'), metar }, 'TAF EDDF cannot be read for the planned 2026-11-21 20:00 UTC.'],
  ])('offers the METAR wind as an observation when %s', async (_name, data, line) => {
    const view = await load(data)
    expect(proposal(view)).toContain(line)
    expect(proposal(view)).toContain('Wind, temperature, QNH: observation from now, not for the planned')
    await use(view)
    expect(applied(view).map(call => call[0])).toEqual(['wind', 'temperature', 'qnh'])
    expect(applied(view).every(call => call[2].startsWith('METAR EDDF'))).toBe(true)
    view.unmount()
  })

  it('offers the METAR values unmarked while the observation still covers the planned time', async () => {
    const view = await load({ taf, metar }, { plannedTime: at('17:20') })
    expect(proposal(view)).toContain('Wind 170° / 4 kt · 12 °C · QNH 1013 hPa')
    expect(proposal(view)).not.toContain('Forecast wind')
    expect(proposal(view)).not.toContain('not for the planned')
    view.unmount()
  })

  it('asks for the planned time before it offers a forecast', async () => {
    const view = await load({ taf, metar }, {})
    expect(view.text()).toContain('Without a planned time no forecast wind is offered.')
    expect(proposal(view)).toContain('Wind 170° / 4 kt')
    view.unmount()
  })

  it('offers the forecast wind where the service has no METAR', async () => {
    const view = await load({ taf, metar: null })
    await use(view)
    expect(applied(view).map(call => call[0])).toEqual(['wind'])
    view.unmount()
  })

  it('names the wind forecast for the return of a local flight', async () => {
    const view = await load({ taf: withGroups('FM211900 30022KT 9999 BKN020'), metar }, { plannedTime: at('18:00'), returnTime: at('19:30') })
    expect(proposal(view)).toContain('Wind 210° / 5 kt')
    expect(view.text()).toContain('Planned return 2026-11-21 19:30 UTC: strongest forecast wind Wind 300° / 22 kt (FM')
    view.unmount()
  })

  it('follows a changed planned time and marks an applied forecast that no longer fits', async () => {
    const view = await load({ taf: withGroups('FM211800 30012KT 9999 BKN020'), metar })
    useWeatherInputsStore().copyRetrieved('wind', { wind: { direction: '300', speed: '12', unit: 'kt' } }, 'TAF EDDF via wxdecoder.com, issued 2026-11-21T11:00:00.000Z, valid 2026-11-21T12:00:00.000Z to 2026-11-22T18:00:00.000Z, forecast for 2026-11-21T20:00:00.000Z, group FM')
    await view.vm.$nextTick()
    expect(view.text()).not.toContain('not for the planned time')
    await view.setProps({ plannedTime: at('17:15') })
    expect(view.text()).not.toContain('Forecast wind for')
    expect(view.text()).toContain('group FM — not for the planned time')
    view.unmount()
  })

  it('drops the reports of the former aerodrome when the leg changes', async () => {
    const view = await load({ taf, metar }, { plannedTime: at('20:00'), station: 'EDDF' })
    await view.setProps({ station: 'EDDM' })
    expect(view.find('.proposal').exists()).toBe(false)
    expect(view.text()).not.toContain(taf.raw)
    view.unmount()
  })
})

describe('WeatherPanel shared inputs', () => {
  it('stores manually typed temperature, wind and QNH in the shared set without a source note', async () => {
    const view = mount(WeatherPanel)
    await view.get('#weather-temperature').setValue('15')
    await view.get('#weather-wind-direction').setValue('270')
    await view.get('#weather-wind-speed').setValue('12')
    await view.get('#weather-qnh').setValue('1013')
    const store = useWeatherInputsStore()
    expect(store.temperature).toBe('15')
    expect(store.wind).toMatchObject({ windDirection: '270', windSpeed: '12', unit: 'kt' })
    expect(store.qnh).toEqual({ qnh: '1013', qnhUnit: 'hPa' })
    expect(view.text()).not.toContain('source:')
  })
  const clearButton = (view: ReturnType<typeof mount>) => view.findAll('button').find(b => b.text() === 'Clear weather inputs')

  it('offers no clear action while all inputs are empty', () => {
    const view = mount(WeatherPanel)
    expect(clearButton(view)).toBeUndefined()
    view.unmount()
  })

  it.each(['#weather-temperature', '#weather-wind-direction', '#weather-wind-speed', '#weather-wind-gust', '#weather-qnh'])('offers the clear action once %s has text', async (field) => {
    const view = mount(WeatherPanel)
    await view.get(field).setValue('1')
    expect(clearButton(view)).toBeDefined()
    await view.get(field).setValue('')
    expect(clearButton(view)).toBeUndefined()
    view.unmount()
  })

  it('offers the clear action for restored entries and for a retained source without text', async () => {
    const store = useWeatherInputsStore()
    store.qnh.qnh = '1013'
    const view = mount(WeatherPanel)
    expect(clearButton(view)).toBeDefined()
    store.qnh.qnh = ''
    store.sources = { temperature: { source: 'Synthetic METAR', value: '' } }
    await view.vm.$nextTick()
    expect(clearButton(view)).toBeDefined()
    store.sources = {}
    store.verified = { qnh: true }
    await view.vm.$nextTick()
    expect(clearButton(view)).toBeDefined()
    view.unmount()
  })

  it('clears all shared inputs on request and focuses Temperature', async () => {
    const view = mount(WeatherPanel, { attachTo: document.body })
    await view.get('#weather-temperature').setValue('15')
    await clearButton(view)!.trigger('click')
    const temperature = view.get('#weather-temperature').element as HTMLInputElement
    expect(temperature.value).toBe('')
    expect(document.activeElement).toBe(temperature)
    expect(clearButton(view)).toBeUndefined()
    view.unmount()
  })
})


it('accepts only current valid pasted METARs without a network request', async () => {
  vi.useFakeTimers().setSystemTime(new Date('2026-11-21T17:00:00Z'))
  const fetchMock = vi.fn<() => void>()
  vi.stubGlobal('fetch', fetchMock)
  const view = mount(WeatherPanel)
  const paste = view.get('#manual-metar')
  for (const [raw, liquid, heavy] of [
    ['EDDF 211630Z 17004KT 9999 -RA BKN020 10/08 Q1013', true, false],
    ['EDDF 211630Z 17004KT 9999 +RA BKN020 10/08 Q1013', true, true],
    ['EDDF 211630Z 17004KT CAVOK 10/08 Q1013', false, false],
  ] as const) {
    await paste.setValue(raw)
    await view.get('form:has(#manual-metar)').trigger('submit')
    expect(view.emitted('observation')!.at(-1)![0]).toMatchObject({ station: 'EDDF', time: '2026-11-21T16:30:00.000Z', source: 'manual METAR', liquid, heavy })
    expect(view.text()).toContain('unverified')
  }
  for (const raw of ['EDDF 211500Z 17004KT 9999 RA BKN020 10/08 Q1013', 'EDDF 211630Z garbage RA']) {
    await paste.setValue(raw)
    await view.get('form:has(#manual-metar)').trigger('submit')
    expect(view.emitted('observation')!.at(-1)![0]).toBeNull()
    expect(view.text()).toContain('Invalid or outdated')
  }
  expect(fetchMock).not.toHaveBeenCalled()
  view.unmount()
  vi.useRealTimers()
})

it('ignores a late response after unmount and preserves the remounted panel observation', async () => {
  vi.useFakeTimers().setSystemTime(new Date('2026-11-21T17:00:00Z'))
  let resolveOld!: (value: unknown) => void
  const oldResponse = new Promise<unknown>(resolve => { resolveOld = resolve })
  const metar = { raw: 'EDDF 211620Z 17004KT CAVOK', station: 'EDDF', reportTime: '2026-11-21T16:20:00Z', reportTimeKnown: true }
  vi.stubGlobal('fetch', vi.fn().mockReturnValueOnce(oldResponse).mockResolvedValueOnce({ ok: true, body: new Response(JSON.stringify(({ metar }))).body }))
  const old = mount(WeatherPanel)
  await old.get('#weather-icao').setValue('EDDF')
  await old.get('form').trigger('submit')
  old.unmount()
  const current = mount(WeatherPanel)
  await current.get('#weather-icao').setValue('EDDF')
  await current.get('form').trigger('submit')
  await flushPromises()
  expect(useWeatherInputsStore().currentMetarWind?.wind.speed).toBe('4')
  resolveOld({ ok: true, body: new Response(JSON.stringify(({ metar: { ...metar, raw: 'EDDF 211620Z VRB04KT CAVOK' } }))).body })
  await flushPromises()
  expect(useWeatherInputsStore().currentMetarWind?.wind.speed).toBe('4')
  current.unmount()
  vi.useRealTimers()
})

it('keeps raw reports and pasted METAR collapsed while observation time, source and gust limit note stay outside', async () => {
  vi.useFakeTimers().setSystemTime(new Date('2026-11-21T17:00:00Z'))
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, body: new Response(JSON.stringify(({ metar: { raw: 'EDDF 211620Z 17004KT 12/08 Q1013', station: 'EDDF', reportTime: '2026-11-21T16:20:00Z', reportTimeKnown: true } }))).body }))
  const view = mount(WeatherPanel)
  await view.get('#weather-icao').setValue('EDDF')
  await view.get('form').trigger('submit')
  await flushPromises()
  // The retrieval fold holds the station entry and so stays open; every fold below the report is closed.
  const sections = view.findAll('details.advanced-section').filter(item => !item.text().startsWith('Retrieve METAR and TAF'))
  expect(sections.every(item => !(item.element as HTMLDetailsElement).open)).toBe(true)
  const hidden = sections.map(item => item.text()).join(' ')
  expect(hidden).toContain('EDDF 211620Z 17004KT 12/08 Q1013')
  expect(hidden).not.toContain('Observed: 2026-11-21T16:20:00.000Z')
  expect(view.text()).not.toContain('Gusts are used for tailwind and crosswind')
  await view.get('#weather-wind-gust').setValue('12')
  expect(view.text()).toContain('Gusts are used for tailwind and crosswind')
  expect(view.findAll('details').every(item => !item.text().includes('Gusts are used for tailwind and crosswind'))).toBe(true)
  await view.get('#manual-metar').setValue('EDDF 211650Z 17004KT')
  expect((view.get('#manual-metar').element.closest('details') as HTMLDetailsElement).open).toBe(true)
  view.unmount()
  vi.useRealTimers()
})

it('shows the retrieval-failed state when the METAR request times out', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)))
  const view = mount(WeatherPanel)
  await view.get('#weather-icao').setValue('EDDF')
  await view.get('form').trigger('submit')
  await vi.advanceTimersByTimeAsync(15_000)
  expect(view.get('[role=status]').text()).toContain('METAR retrieval failed or is unavailable.')
  view.unmount()
  vi.useRealTimers()
})

it('locks the shared station while the TAF request is pending', async () => {
  vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)))
  const view = mount(WeatherPanel)
  await view.get('#weather-icao').setValue('EDDF')
  await view.findAll('button').find(button => button.text() === 'Check TAF')!.trigger('click')
  expect((view.get('#weather-icao').element as HTMLInputElement).disabled).toBe(true)
  view.unmount()
})

it('shows no station hint or TAF card before any request', async () => {
  vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)))
  const view = mount(WeatherPanel)
  expect(view.get('[role=status]').text()).toBe('')
  expect(view.text()).not.toContain('Enter a station')
  expect(view.text()).not.toContain('TAF forecast')
  await view.get('form').trigger('submit')
  expect(view.get('[role=status]').text()).toBe('Enter a four-letter ICAO station code.')
  await view.get('#weather-icao').setValue('EDDF')
  await view.findAll('button').find(button => button.text() === 'Check TAF')!.trigger('click')
  expect(view.text()).toContain('TAF forecast')
  expect(view.text()).toContain('Loading TAF')
  view.unmount()
})

describe('Weather QNH unit placement', () => {
  it('shows each unit as text with a one-tap change and no picker until used', async () => {
    setActivePinia(createPinia())
    const view = mount(WeatherPanel)
    expect(view.find('#weather-qnh-unit').exists()).toBe(false)
    expect(view.find('#weather-wind-unit').exists()).toBe(false)
    expect(view.find('#weather-temperature-unit').exists()).toBe(false)
    expect(view.get('button[aria-label^="QNH unit"]').text()).toContain('hPa')
    await view.get('button[aria-label^="QNH unit"]').trigger('click')
    expect((view.get('#weather-qnh-unit').element as HTMLSelectElement).value).toBe('hPa')
    view.unmount()
  })
  it('keeps the QNH unit label screen-reader-only in the QNH row', async () => {
    setActivePinia(createPinia())
    const view = mount(WeatherPanel)
    await view.get('button[aria-label^="QNH unit"]').trigger('click')
    const labels = view.findAll('label').filter(item => item.text() === 'QNH unit')
    expect(labels).toHaveLength(1)
    const label = labels[0]!
    expect(label.classes()).toContain('unit-choice__label')
    const select = view.get('#weather-qnh-unit').element
    expect(label.attributes('for')).toBe('weather-qnh-unit')
    const row = select.closest('.value-unit')!
    expect(row.querySelector('#weather-qnh')).not.toBeNull()
    expect(row.querySelector('#weather-qnh')!.closest('label')!.nextElementSibling!.contains(select)).toBe(true)
    view.unmount()
  })
})

describe('Weather entry checks', () => {
  it('reports at the field, keeps the entry and publishes no notification', async () => {
    const view = mount(WeatherPanel)
    const message = (id: string) => view.get(`#${id}-check`).text()
    expect(view.findAll('.field-error, [data-warning]')).toHaveLength(0)
    await view.get('#weather-temperature').setValue('55')
    await view.get('#weather-qnh').setValue('940')
    await view.get('#weather-wind-direction').setValue('361')
    await view.get('#weather-wind-speed').setValue('12')
    await view.get('#weather-wind-gust').setValue('8')
    expect(message('weather-temperature')).toContain('WARN-UI-001: Temperature 55 °C')
    expect(message('weather-qnh')).toContain('WARN-UI-001: QNH 940 hPa')
    expect(message('weather-wind-direction')).toBe('Wind direction must be from 1 to 360 degrees.')
    expect(message('weather-wind-gust')).toBe('Gust speed is below the wind speed.')
    expect(view.get('#weather-wind-gust').attributes()).toMatchObject({ 'aria-invalid': 'true', 'aria-describedby': 'weather-wind-gust-check' })
    expect(useWeatherInputsStore().wind.gustSpeed).toBe('8')
    await view.get('#weather-temperature').setValue('warm')
    expect(message('weather-temperature')).toBe('Temperature must be a number.')
    expect((view.get('#weather-temperature').element as HTMLInputElement).value).toBe('warm')
    expect(useNotificationsStore().all).toEqual([])
    for (const id of ['temperature', 'qnh', 'wind-direction', 'wind-speed', 'wind-gust']) await view.get(`#weather-${id}`).setValue('')
    expect(view.findAll('.field-error, [data-warning]')).toHaveLength(0)
    view.unmount()
  })

  it('checks a restored or converted entry without further typing', () => {
    const inputs = useWeatherInputsStore()
    inputs.qnh.qnh = '27'
    inputs.qnh.qnhUnit = 'inHg'
    const view = mount(WeatherPanel)
    expect(view.get('#weather-qnh-check').text()).toContain('914.3 hPa')
    view.unmount()
  })
})

it.each([
  ['en-US', 'Weather inputs', 'Pasted METAR', 'Verify all values with an authorised source.', 'verify the actual runway condition'],
  ['de-DE', 'Wettereingaben', 'Eingefügtes METAR', 'Alle Werte mit einer zugelassenen Quelle prüfen.', 'den tatsächlichen Bahnzustand prüfen'],
])('shows the weather help in the %s language', (language, inputsLabel, metarLabel, inputsText, metarText) => {
  vi.spyOn(navigator, 'language', 'get').mockReturnValue(language)
  const view = mount(WeatherPanel)
  const help = (label: string) => view.get(`summary[aria-label="${label} help"]`).element.parentElement!.textContent
  expect(help(inputsLabel)).toContain(inputsText)
  expect(help(metarLabel)).toContain(metarText)
  view.unmount()
})

it.each([
  ['en-US', ['Temperature', 'Wind direction', 'Wind speed and gust', 'QNH'], 'Outside air temperature used to look up performance'],
  ['de-DE', ['Temperatur', 'Windrichtung', 'Windgeschwindigkeit und Böen', 'QNH'], 'Außenlufttemperatur für die Leistungsabfrage'],
])('explains each manual weather input in the %s language', (language, labels, text) => {
  vi.spyOn(navigator, 'language', 'get').mockReturnValue(language)
  const view = mount(WeatherPanel)
  const fields = ['#weather-temperature', '#weather-wind-direction', '#weather-wind-speed', '#weather-qnh']
  labels.forEach((label, index) => {
    const summary = view.get(`summary[aria-label="${label} help"]`)
    expect(summary.element.closest('div')!.contains(view.get(fields[index]!).element)).toBe(true)
  })
  expect(view.text()).toContain(text)
  expect(view.get('#weather-temperature').element.closest('label')!.textContent).not.toContain('help')
  view.unmount()
})

describe('WeatherPanel one-tap retrieval', () => {
  const report = (raw: string, station = 'EDDF') => ({ ok: true, body: new Response(JSON.stringify({ metar: { raw, station, reportTime: '2026-11-21T16:20:00Z', reportTimeKnown: true } })).body })
  const use = (view: ReturnType<typeof mount>) => view.findAll('button').find(b => b.text() === 'Use')
  beforeEach(() => vi.useFakeTimers().setSystemTime(new Date('2026-11-21T17:00:00Z')))
  afterEach(() => { vi.useRealTimers(); useLocale().setLocale('en') })

  async function fetched(raw: string, before?: (store: ReturnType<typeof useWeatherInputsStore>) => void, station: string | undefined = 'EDDF') {
    const fetchMock = vi.fn<(url: string) => Promise<unknown>>().mockImplementation(async () => report(raw))
    vi.stubGlobal('fetch', fetchMock)
    const store = useWeatherInputsStore()
    before?.(store)
    const view = mount(WeatherPanel, { props: { station }, attrs: { onApply: store.copyRetrieved } })
    expect(fetchMock).not.toHaveBeenCalled()
    ;(view.vm as unknown as { fetchStation: () => void }).fetchStation()
    await flushPromises()
    return { view, store, fetchMock }
  }

  it('asks for the aerodrome\'s own station and offers one line with one action for all three values', async () => {
    const { view, store, fetchMock } = await fetched('EDDF 211620Z 17004G15KT 12/08 Q1013')
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://wxdecoder.com/api/wx/EDDF')
    expect(view.get('[data-testid=weather-proposal]').text()).toBe('Wind 170° / 4 kt, gusts 15 kt · 12 °C · QNH 1013 hPa · METAR EDDF via wxdecoder.com · Observed: 2026-11-21 16:20 UTC (40 min ago)')
    // Nothing is filled before the pilot chooses it, and the manual lookup stays folded.
    expect(store.temperature).toBe('')
    expect(view.text()).not.toContain('Use replaces')
    expect((view.findAll('details').find(d => d.find('#weather-icao').exists())!.element as HTMLDetailsElement).open).toBe(false)
    await use(view)!.trigger('click')
    expect(store.wind).toMatchObject({ windDirection: '170', windSpeed: '4', gustSpeed: '15', unit: 'kt' })
    expect([store.temperature, store.qnh.qnh]).toEqual(['12', '1013'])
    for (const field of ['wind', 'temperature', 'qnh'] as const) expect(store.sourceOf(field)).toBe('METAR EDDF via wxdecoder.com, observed 2026-11-21T16:20:00.000Z')
    expect(store.verified).toEqual({})
    view.unmount()
  })

  it('names every typed value before replacing it, a typed gust included', async () => {
    const { view, store } = await fetched('EDDF 211620Z 17004KT 12/08 Q1013', (inputs) => {
      inputs.temperature = '8'
      inputs.qnh.qnh = '1009'
      Object.assign(inputs.wind, { windDirection: '200', windSpeed: '7' })
      inputs.wind.gustSpeed = '18'
    })
    expect(view.text()).toContain('Use replaces your typed wind direction 200°, wind speed 7 kt, gust speed 18 kt, temperature 8 °C, QNH 1009 hPa.')
    expect(store.temperature).toBe('8')
    await use(view)!.trigger('click')
    expect(store.wind.gustSpeed).toBe('')
    expect(view.text()).not.toContain('Use replaces')
    view.unmount()
  })

  it('fills the values a report has and names the one left open', async () => {
    const { view, store } = await fetched('EDDF 211620Z 17004KT 12/08', (inputs) => { inputs.qnh.qnh = '1009' })
    expect(view.text()).toContain('Not in this report, left as it is: QNH.')
    expect(view.text()).not.toContain('Use replaces')
    await use(view)!.trigger('click')
    expect([store.temperature, store.qnh.qnh]).toEqual(['12', '1009'])
    expect(store.sourceOf('qnh')).toBeNull()
    view.unmount()
  })

  it.each([
    ['en', 'VRB00KT', 'In this report but not taken over: wind (VRB00KT). Enter by hand; nothing is changed.'],
    ['en', '21004KT 160V400', 'In this report but not taken over: wind (21004KT 160V400). Enter by hand; nothing is changed.'],
    ['de', 'VRB00KT', 'Im Bericht, aber nicht übernommen: Wind (VRB00KT). Von Hand eintragen; nichts wird geändert.'],
    ['de', '17005KT 130V430', 'Im Bericht, aber nicht übernommen: Wind (17005KT 130V430). Von Hand eintragen; nichts wird geändert.'],
  ] as const)('shows the wind group it does not take over instead of calling it absent (%s, %s)', async (lang, wind, text) => {
    useLocale().setLocale(lang)
    const { view } = await fetched(`EDDF 211620Z ${wind} 12/08 Q1013`)
    expect(view.text()).toContain(text)
    expect(view.text()).not.toMatch(/Not in this report|Nicht in diesem Bericht/)
    view.unmount()
  })

  it.each([
    ['en', 'Not in this report, left as it is: wind, temperature.', 'In this report but not taken over: QNH (Q1013 A3000).'],
    ['de', 'Nicht in diesem Bericht, bleibt unverändert: Wind, Temperatur.', 'Im Bericht, aber nicht übernommen: QNH (Q1013 A3000).'],
  ] as const)('separates a missing group from a discarded one (%s)', async (lang, absent, unused) => {
    useLocale().setLocale(lang)
    const { view } = await fetched('EDDF 211620Z CAVOK Q1013 A3000')
    expect(view.text()).toContain(absent)
    expect(view.text()).toContain(unused)
    view.unmount()
  })

  it('shows a discarded temperature group', async () => {
    const { view } = await fetched('EDDF 211620Z 17004KT ///08 Q1013')
    expect(view.text()).toContain('In this report but not taken over: temperature (///08).')
    expect(view.text()).not.toContain('Not in this report')
    view.unmount()
  })

  it('words the proposal in German with a decimal comma', async () => {
    useLocale().setLocale('de')
    const { view } = await fetched('EDDF 211620Z 00000KT M02/M04 A2992')
    expect(view.get('[data-testid=weather-proposal] strong').text()).toBe('Windstille · -2 °C · QNH 1013,21 hPa ·')
    expect(view.findAll('button').some(b => b.text() === 'Übernehmen')).toBe(true)
    view.unmount()
  })

  it('cannot use a report older than 60 minutes', async () => {
    const { view } = await fetched('EDDF 211620Z 17004KT 12/08 Q1013')
    vi.advanceTimersByTime(20 * 60 * 1000 + 1)
    await view.vm.$nextTick()
    expect(use(view)).toBeUndefined()
    expect(view.get('[role=status]').text()).toContain('Outdated')
    view.unmount()
  })

  it('says so for an aerodrome without an ICAO indicator and sends nothing', async () => {
    const { view, fetchMock } = await fetched('', undefined, '')
    expect(view.get('[role=status]').text()).toBe('No ICAO indicator for this aerodrome: no report fetched.')
    expect(fetchMock).not.toHaveBeenCalled()
    view.unmount()
  })

  it('drops the offer when the flight\'s aerodrome changes', async () => {
    const { view } = await fetched('EDDF 211620Z 17004KT 12/08 Q1013')
    await view.setProps({ station: 'EDDM' })
    expect(use(view)).toBeUndefined()
    expect(view.find('[data-testid=weather-proposal]').exists()).toBe(false)
    expect((view.get('#weather-icao').element as HTMLInputElement).value).toBe('')
    expect(useWeatherInputsStore().currentMetar).toBeNull()
    view.unmount()
  })
})
