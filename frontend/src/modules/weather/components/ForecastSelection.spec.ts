import { flushPromises, mount } from '@vue/test-utils'
import { formatWhen } from '@/shared/i18n/date-text'
import { createPinia, setActivePinia } from 'pinia'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { useUnitPreferencesStore } from '@/modules/performance/stores/unit-preferences.store'
import { computeWindComponents } from '@/core/logic/wind-components'
import ForecastSelection from './ForecastSelection.vue'

beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })
afterEach(() => vi.restoreAllMocks())

it('uses the preferred wind unit for an empty forecast wind entry only', async () => {
  useUnitPreferencesStore().set('windSpeed', 'mph')
  const view = mount(ForecastSelection)
  const select = () => windUnitSelect(view).element
  const speed = () => view.findAll('label').find(item => item.text().includes('Forecast wind speed'))!.get('input')
  expect(select().value).toBe('mph')
  useUnitPreferencesStore().set('windSpeed', 'm/s')
  await view.vm.$nextTick()
  expect(select().value).toBe('m/s')
  await speed().setValue('10')
  useUnitPreferencesStore().set('windSpeed', 'km/h')
  await view.vm.$nextTick()
  expect(select().value).toBe('m/s')
  expect((speed().element as HTMLInputElement).value).toBe('10')
  view.unmount()
})

it('keeps a synthetic selection when browser connectivity changes', async () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  const view = mount(ForecastSelection)
  await view.get('select').setValue('arrival')
  await view.get('input[type="text"]').setValue('Test airfield')
  await view.get('input[type="datetime-local"]').setValue('2030-06-01T12:30')
  expect(view.get('[role="status"]').text()).toContain('Selection changed; retrieve the forecast again')
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  window.dispatchEvent(new Event('offline'))
  await view.vm.$nextTick()
  expect(view.get('[role="status"]').text()).toContain('Browser offline')
  expect((view.get('select').element as HTMLSelectElement).value).toBe('arrival')
  expect((view.get('input[type="text"]').element as HTMLInputElement).value).toBe('Test airfield')
  expect((view.get('input[type="datetime-local"]').element as HTMLInputElement).value).toBe('2030-06-01T12:30')
  view.unmount()
})

it('applies only valid pilot entries associated with a future selection', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2030-01-01T00:00:00'))
  const view = mount(ForecastSelection)
  const field = (label: string) => view.findAll('label').find(item => item.text().includes(label))!.get('input')
  const button = (text: string) => view.findAll('button').find(item => item.text() === text)!
  await field('Forecast temperature').setValue('12')
  expect(view.text()).toContain('temperature entered, QNH missing or invalid, wind missing or invalid')
  await button('Apply forecast temperature').trigger('click')
  expect(view.emitted('apply')).toBeUndefined()
  await field('Location').setValue('Test airfield')
  await field('Local date').setValue('2030-06-01T12:30')
  await field('Forecast temperature').setValue('12')
  await field('Forecast QNH').setValue('1200')
  expect(button('Apply forecast QNH').attributes('disabled')).toBeDefined()
  await field('Forecast QNH').setValue('0x3f5')
  expect(button('Apply forecast QNH').attributes('disabled')).toBeDefined()
  expect(view.text()).toContain('QNH is outside the supported range or is not a valid number')
  await field('Forecast QNH').setValue('1013')
  expect(button('Apply forecast QNH').attributes('disabled')).toBeUndefined()
  await field('Forecast wind speed').setValue('10')
  expect(button('Apply forecast wind').attributes('disabled')).toBeDefined()
  await field('Forecast wind direction').setValue('180')
  await windUnitSelect(view).setValue('m/s')
  await button('Apply forecast wind').trigger('click')
  expect(view.emitted('apply')![0]).toEqual(['wind', { temperature: '12', qnh: '1013', wind: { direction: '180', speed: '10', unit: 'm/s' } }, `Pilot-entered forecast for departure, Test airfield, 2030-06-01 12:30 local time (${new Date('2030-06-01T12:30').toISOString()})`, 'departure'])
  await field('Location').setValue('Another airfield')
  expect((field('Forecast temperature').element as HTMLInputElement).value).toBe('')
  await field('Forecast temperature').setValue('12')
  vi.setSystemTime(new Date('2030-07-01T00:00:00'))
  await vi.advanceTimersByTimeAsync(1000)
  expect(view.text()).toContain('pilot-entered forecast values are outdated')
  expect(button('Apply forecast temperature').attributes('disabled')).toBeDefined()
  await button('Apply forecast temperature').trigger('click')
  expect(view.emitted('apply')).toHaveLength(1)
  view.unmount()
  vi.useRealTimers()
})

it('applies a pilot-sourced QNH in inHg after conversion and retains it offline', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2030-01-01T00:00:00'))
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  const view = mount(ForecastSelection, { props: { currentQnh: '29.80', currentQnhUnit: 'inHg' } })
  const label = (name: string) => view.findAll('label').find(item => item.text().includes(name))!
  await label('Location').get('input').setValue('Test airfield')
  await label('Local date').get('input').setValue('2030-06-01T12:30')
  await label('Forecast QNH').get('input').setValue('1013')
  expect(view.text()).toContain('Current Flight Prep QNH: 29.80 inHg')
  await view.setProps({ currentQnh: '1005', currentQnhUnit: 'hPa' })
  expect(view.text()).toContain('Current Flight Prep QNH: 1005 hPa')
  await qnhUnitSelect(view).setValue('inHg')
  expect((label('Forecast QNH').get('input').element as HTMLInputElement).value).toBe('')
  await label('Forecast QNH').get('input').setValue('29.92')
  await qnhUnitSelect(view).setValue('hPa')
  expect((label('Forecast QNH').get('input').element as HTMLInputElement).value).toBe('1013')
  await qnhUnitSelect(view).setValue('inHg')
  expect((label('Forecast QNH').get('input').element as HTMLInputElement).value).toBe('29.92')
  expect(view.text()).toContain('QNH to apply: 1013.21 hPa. Applying replaces the current Flight Prep QNH.')
  await label('QNH source').get('input').setValue('Pilot briefing')
  await label('QNH source time').get('input').setValue('2030-01-02T00:00')
  const apply = view.findAll('button').find(button => button.text() === 'Apply forecast QNH')!
  expect(apply.attributes('disabled')).toBeDefined()
  await label('QNH source time').get('input').setValue('2029-12-31T23:00')
  await label('QNH time type').get('select').setValue('retrieval')
  await label('QNH valid from').get('input').setValue('2030-06-01T12:00')
  expect(apply.attributes('disabled')).toBeDefined()
  expect(view.text()).toContain('Enter both QNH validity times.')
  await label('QNH valid until').get('input').setValue('2030-06-01T11:00')
  expect(view.text()).toContain('QNH validity must end after it starts.')
  await label('QNH valid until').get('input').setValue('2030-06-01T12:30')
  expect(apply.attributes('disabled')).toBeDefined()
  expect(view.text()).toContain('The selected flight time is at or after the QNH validity end')
  await label('QNH valid until').get('input').setValue('2030-06-01T13:00')
  await apply.trigger('click')
  expect(view.emitted('apply')![0]).toEqual(['qnh', { qnh: '1013.21' }, `Pilot-entered forecast for departure, Test airfield, 2030-06-01 12:30 local time (${new Date('2030-06-01T12:30').toISOString()}); pilot-entered QNH: 29.92 inHg; pilot-declared QNH source: Pilot briefing; pilot-declared QNH source time: 2029-12-31 23:00 local time (${new Date('2029-12-31T23:00').toISOString()}); pilot-declared QNH time type: retrieval; pilot-declared QNH validity: 2030-06-01 12:00 to 2030-06-01 13:00 local time (${new Date('2030-06-01T12:00').toISOString()} to ${new Date('2030-06-01T13:00').toISOString()} UTC; end exclusive)`, 'departure'])
  expect(view.text()).toContain(`QNH selection: departure · Test airfield · 2030-06-01 12:30 device local time (${formatWhen(new Date('2030-06-01T12:30').toISOString(), 'en')})`)
  await view.findAll('button').find(button => button.text() === 'Clear QNH entry and source')!.trigger('click')
  expect((label('Forecast QNH').get('input').element as HTMLInputElement).value).toBe('')
  expect((label('QNH source').get('input').element as HTMLInputElement).value).toBe('')
  expect((label('QNH source time').get('input').element as HTMLInputElement).value).toBe('')
  expect((label('QNH time type').get('select').element as HTMLSelectElement).value).toBe('')
  expect((label('QNH valid from').get('input').element as HTMLInputElement).value).toBe('')
  expect((label('QNH valid until').get('input').element as HTMLInputElement).value).toBe('')
  expect(view.emitted('apply')).toHaveLength(1)
  await qnhUnitSelect(view).setValue('hPa')
  expect((label('Forecast QNH').get('input').element as HTMLInputElement).value).toBe('')
  await qnhUnitSelect(view).setValue('inHg')
  await label('Forecast QNH').get('input').setValue('40')
  expect(view.text()).toContain('QNH is outside the supported range or is not a valid number')
  expect(view.findAll('button').find(button => button.text() === 'Apply forecast QNH')!.attributes('disabled')).toBeDefined()
  view.unmount()
  vi.useRealTimers()
})

it('shows missing source details and the age of a pilot-declared QNH source', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2030-01-01T00:00:00'))
  const view = mount(ForecastSelection)
  const input = (name: string) => view.findAll('label').find(item => item.text().includes(name))!.get('input')
  await input('Forecast QNH').setValue('1013')
  expect(view.text()).toContain('QNH source not recorded')
  expect(view.text()).toContain('QNH source time not recorded; its age is unknown')
  expect(view.text()).toContain('QNH validity not recorded')
  await input('QNH source time').setValue('2029-12-31T23:00')
  expect(view.text()).toContain('60 minutes ago; this does not establish freshness')
  await input('QNH source time').setValue('2030-01-01T01:00')
  expect(view.text()).toContain('QNH source time must exist in the device time zone and must not be in the future')
  expect(view.text()).not.toContain('minutes ago; this does not establish freshness')
  view.unmount()
  vi.useRealTimers()
})

it('keeps each QNH value with its own source and validity in both switch directions', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2030-01-01T00:00:00'))
  const view = mount(ForecastSelection)
  const input = (name: string) => view.findAll('label').find(item => item.text().includes(name))!.get('input')
  const unit = qnhUnitSelect(view)
  const apply = view.findAll('button').find(item => item.text() === 'Apply forecast QNH')!
  await input('Location').setValue('Test airfield')
  await input('Local date').setValue('2030-06-01T12:30')
  await input('Forecast QNH').setValue('1013')
  await input('QNH source (').setValue('Source A')
  await input('QNH source time').setValue('2029-12-30T10:00')
  const timeKind = view.findAll('label').find(item => item.text().includes('QNH time type'))!.get('select')
  await timeKind.setValue('issue')
  await input('QNH valid from').setValue('2030-06-01T12:00')
  await input('QNH valid until').setValue('2030-06-01T13:00')
  expect(view.text()).toContain(`QNH source time in UTC: ${formatWhen(new Date('2029-12-30T10:00').toISOString(), 'en')}`)
  expect(view.text()).toContain(`QNH validity in UTC: ${formatWhen(new Date('2030-06-01T12:00').toISOString(), 'en')} to ${formatWhen(new Date('2030-06-01T13:00').toISOString(), 'en')}`)
  await unit.setValue('inHg')
  await input('Forecast QNH').setValue('29.92')
  await input('QNH source (').setValue('Source B')
  await input('QNH source time').setValue('2029-12-31T10:00')
  expect((timeKind.element as HTMLSelectElement).value).toBe('')
  await timeKind.setValue('retrieval')
  await input('QNH valid from').setValue('2030-06-01T13:00')
  await input('QNH valid until').setValue('2030-06-01T14:00')
  expect(apply.attributes('disabled')).toBeDefined()
  expect(view.text()).toContain('The selected flight time is before QNH validity starts.')
  await unit.setValue('hPa')
  expect(apply.attributes('disabled')).toBeUndefined()
  expect((timeKind.element as HTMLSelectElement).value).toBe('issue')
  await apply.trigger('click')
  expect(view.emitted('apply')![0]).toEqual(['qnh', { qnh: '1013' }, expect.stringContaining('source: Source A; pilot-declared QNH source time: 2029-12-30 10:00 local time'), 'departure'])
  expect(view.emitted('apply')![0]![2]).toContain('pilot-entered QNH: 1013 hPa')
  await unit.setValue('inHg')
  expect(apply.attributes('disabled')).toBeDefined()
  await input('QNH valid from').setValue('2030-06-01T12:00')
  await apply.trigger('click')
  expect(view.emitted('apply')![1]).toEqual(['qnh', { qnh: '1013.21' }, expect.stringContaining('source: Source B; pilot-declared QNH source time: 2029-12-31 10:00 local time'), 'departure'])
  expect(view.emitted('apply')![1]![2]).toContain('pilot-declared QNH time type: retrieval')
  expect(view.text()).toContain('QNH drafts: hPa present · inHg present')
  await view.findAll('button').find(item => item.text() === 'Clear current inHg QNH draft')!.trigger('click')
  expect(view.text()).toContain('QNH drafts: hPa present · inHg empty')
  expect((input('QNH source (').element as HTMLInputElement).value).toBe('')
  await unit.setValue('hPa')
  expect((input('Forecast QNH').element as HTMLInputElement).value).toBe('1013')
  await input('QNH valid until').setValue('2030-06-01T12:30')
  expect(apply.attributes('disabled')).toBeDefined()
  await unit.setValue('inHg')
  expect(apply.attributes('disabled')).toBeDefined()
  view.unmount()
  vi.useRealTimers()
})

it('marks a retrieved forecast outdated when its fetch age crosses the limit', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2030-01-01T00:00:00Z'))
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, body: new Response(JSON.stringify(({ airportIdent: 'KDFW', freshness: { forecastFetchedAt: '2029-12-31T20:00:01Z', stale: false }, hourly: [{ time: '2030-01-01T02:00:00Z', tempF: 68, windDir: 'N', windSpeedKt: 10 }] }))).body }))
  const view = mount(ForecastSelection)
  await view.get('input[type="text"]').setValue('KDFW')
  const local = new Date('2030-01-01T02:00:00Z')
  const pad = (n: number) => String(n).padStart(2, '0')
  await view.get('input[type="datetime-local"]').setValue(`${local.getFullYear()}-${pad(local.getMonth() + 1)}-${pad(local.getDate())}T${pad(local.getHours())}:00`)
  await view.findAll('button').find(button => button.text() === 'Retrieve US forecast')!.trigger('click')
  await vi.advanceTimersByTimeAsync(2000)
  expect(view.text()).toContain('OUTDATED')
  expect(view.findAll('button').find(button => button.text() === 'Replace temperature: US forecast')!.attributes('disabled')).toBeDefined()
  view.unmount()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})


it('retrieves DWD ICON separately and preserves missing values', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2030-01-01T00:00:00Z'))
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  const fetchMock = vi.fn<(url: string) => Promise<unknown>>().mockResolvedValue({ ok: true, body: new Response(JSON.stringify(({ latitude: 50, longitude: 8, elevation: 1000, utc_offset_seconds: 0, hourly_units: { time: 'iso8601', temperature_2m: '°C', dew_point_2m: '°C', wind_speed_10m: 'kn', wind_direction_10m: '°', wind_gusts_10m: 'kn', precipitation: 'mm', precipitation_probability: '%', cloud_cover: '%', visibility: 'm', surface_pressure: 'hPa' }, hourly: { time: ['2030-01-01T02:00'], surface_pressure: [898.75], temperature_2m: [12], wind_speed_10m: [null], wind_direction_10m: [null], dew_point_2m: [null], wind_gusts_10m: [null], precipitation: [null], precipitation_probability: [null], cloud_cover: [null], visibility: [null] } }))).body })
  vi.stubGlobal('fetch', fetchMock)
  const view = mount(ForecastSelection)
  const label = (name: string) => view.findAll('label').find(item => item.text().startsWith(name))!
  await label('Location').get('input').setValue('EDDF')
  const local = new Date('2030-01-01T02:00:00Z')
  const pad = (n: number) => String(n).padStart(2, '0')
  await label('Local date and time').get('input').setValue(`${local.getFullYear()}-${pad(local.getMonth() + 1)}-${pad(local.getDate())}T${pad(local.getHours())}:00`)
  await label('Latitude').get('input').setValue('50')
  await label('Longitude').get('input').setValue('8')
  await view.findAll('button').find(button => button.text() === 'Retrieve DWD ICON forecast')!.trigger('click')
  await flushPromises()
  expect(view.text()).toContain('DWD ICON forecast hour')
  expect(fetchMock.mock.calls[0]![0]).toContain('/v1/dwd-icon?')
  expect(fetchMock.mock.calls[0]![0]).toContain('elevation=nan')
  expect(view.text()).toContain('ISA-derived model altimeter-setting estimate: 1013')
  expect(view.text()).toContain('Wind: unavailable')
  expect(view.emitted('apply')).toBeUndefined()
  await view.findAll('button').find(button => button.text() === 'Replace QNH: derived model estimate')!.trigger('click')
  expect(view.emitted('apply')?.[0]).toMatchObject(['qnh', { qnh: expect.stringMatching(/^1013/) }, expect.stringContaining('not official QNH'), 'departure'])
  await view.findAll('button').find(button => button.text() === 'Replace temperature: DWD ICON forecast')!.trigger('click')
  expect(view.emitted('apply')?.[1]?.[2]).toContain('DWD ICON forecast')
  expect(view.emitted('apply')?.[1]?.[2]).toMatch(/retrieved 2030-01-01T00:00:00\.\d{3}Z/)
  view.unmount()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it('copies UTC QNH times without changing the represented instant', async () => {
  const view = mount(ForecastSelection)
  const label = (name: string) => view.findAll('label').find(item => item.text().includes(name))!.get('input')
  await label('QNH source or validity time in UTC').setValue('2030-06-01T12:00')
  await view.findAll('button').find(item => item.text() === 'Copy UTC to QNH valid from')!.trigger('click')
  expect(new Date((label('QNH valid from').element as HTMLInputElement).value).toISOString()).toBe('2030-06-01T12:00:00.000Z')
  view.unmount()
})

it('selects a UTC flight time and clears entries when it changes', async () => {
  const view = mount(ForecastSelection)
  const label = (name: string) => view.findAll('label').find(item => item.text().includes(name))!.get('input')
  await label('Flight date and time in UTC').setValue('2099-06-01T12:00')
  await view.findAll('button').find(item => item.text() === 'Use UTC flight time')!.trigger('click')
  expect(new Date((label('Local date and time').element as HTMLInputElement).value).toISOString()).toBe('2099-06-01T12:00:00.000Z')
  await label('Forecast QNH').setValue('1013')
  await label('Flight date and time in UTC').setValue('2099-06-01T13:00')
  await view.findAll('button').find(item => item.text() === 'Use UTC flight time')!.trigger('click')
  expect((label('Forecast QNH').element as HTMLInputElement).value).toBe('')
  view.unmount()
})

it('keeps independent requests and rejects obsolete responses', async () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  const responses: ((value: unknown) => void)[] = []
  vi.stubGlobal('fetch', vi.fn(() => new Promise(resolve => responses.push(resolve))))
  const view = mount(ForecastSelection)
  const input = (name: string) => view.findAll('label').find(item => item.text().includes(name))!.get('input')
  const button = (name: string) => view.findAll('button').find(item => item.text() === name)!
  await input('Location').setValue('KDFW')
  await input('Flight date and time in UTC').setValue('2099-06-01T12:00')
  await button('Use UTC flight time').trigger('click')
  await input('Latitude').setValue('32')
  await input('Longitude').setValue('-97')
  await button('Retrieve US forecast').trigger('click')
  await button('Retrieve global model forecast').trigger('click')
  const us = { airportIdent: 'KDFW', freshness: { forecastFetchedAt: new Date().toISOString(), stale: false }, hourly: [{ time: '2099-06-01T12:00:00Z', tempF: 68, windDir: 'N', windSpeedKt: 10 }] }
  const global = { latitude: 32, longitude: -97, utc_offset_seconds: 0, hourly_units: { time: 'iso8601', temperature_2m: '°C', dew_point_2m: '°C', wind_speed_10m: 'kn', wind_direction_10m: '°', wind_gusts_10m: 'kn', precipitation: 'mm', precipitation_probability: '%', cloud_cover: '%', visibility: 'm', freezing_level_height: 'm' }, hourly: { time: ['2099-06-01T12:00'], temperature_2m: [12], dew_point_2m: [8], wind_speed_10m: [10], wind_direction_10m: [180], wind_gusts_10m: [18], precipitation: [1.2], precipitation_probability: [40], cloud_cover: [75], visibility: [9000], freezing_level_height: [2400] } }
  responses[0]!({ ok: true, body: new Response(JSON.stringify(us)).body })
  responses[1]!({ ok: true, body: new Response(JSON.stringify(global)).body })
  await vi.waitFor(() => expect(view.text()).toContain('Requested coordinates: 32, -97'))
  expect(view.text()).toContain('Temperature: 20 °C')
  expect(view.text()).toContain('Model dew point at 2 m: 8 °C, temperature–dew point spread: 4 °C. This is not an observation and is not applied to calculations.')
  expect(view.text()).toContain('Model gust maximum during the preceding hour: 18 kt. Gusts are not applied to calculations.')
  await button('Retrieve US forecast').trigger('click')
  await input('Latitude').setValue('33')
  responses[2]!({ ok: true, body: new Response(JSON.stringify(us)).body })
  await vi.waitFor(() => expect(view.text()).toContain('Temperature: 20 °C'))
  await button('Retrieve global model forecast').trigger('click')
  await input('Location').setValue('KJFK')
  responses[3]!({ ok: true, body: new Response(JSON.stringify(global)).body })
  await vi.waitFor(() => expect(view.text()).not.toContain('Requested coordinates:'))
  expect(view.text()).toContain('Selection changed; retrieve the forecast again.')
  view.unmount()
  vi.unstubAllGlobals()
})

async function prepare(response: unknown) {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response))
  const view = mount(ForecastSelection)
  const input = (name: string) => view.findAll('label').find(item => item.text().includes(name))!.get('input')
  const button = (name: string) => view.findAll('button').find(item => item.text() === name)!
  await input('Location').setValue('KDFW')
  await input('Flight date and time in UTC').setValue('2099-06-01T12:00')
  await button('Use UTC flight time').trigger('click')
  await input('Latitude').setValue('32')
  await input('Longitude').setValue('-97')
  return { view, button }
}

it('shows each available model value for the selected hour as model data, applying none to calculations', async () => {
  const levels = [850, 700, 500, 600, 925, 800]
  const heights = [1500, 3000, 5500, 4200, 760, 1950]
  const units: Record<string, string> = { time: 'iso8601', temperature_2m: '°C', dew_point_2m: '°C', wind_speed_10m: 'kn', wind_direction_10m: '°', wind_gusts_10m: 'kn', precipitation: 'mm', precipitation_probability: '%', cloud_cover: '%', visibility: 'm', freezing_level_height: 'm', cape: 'J/kg', boundary_layer_height: 'm', snowfall: 'cm', snow_depth: 'm', pressure_msl: 'hPa', weather_code: 'wmo code', is_day: '', cloud_cover_low: '%', cloud_cover_mid: '%', cloud_cover_high: '%', relative_humidity_2m: '%', lifted_index: '', convective_inhibition: 'J/kg', wind_speed_80m: 'kn', wind_direction_80m: '°', temperature_850hPa: '°C' }
  const hourly: Record<string, unknown[]> = { time: ['2099-06-01T12:00'], temperature_2m: [12.3], dew_point_2m: [8], wind_speed_10m: [10], wind_direction_10m: [180], wind_gusts_10m: [18], precipitation: [1.2], precipitation_probability: [40], cloud_cover: [75], visibility: [9000], freezing_level_height: [2400], cape: [350], boundary_layer_height: [850], snowfall: [0.4], snow_depth: [0.05], pressure_msl: [1013.2], weather_code: [95], is_day: [1], cloud_cover_low: [60], cloud_cover_mid: [30], cloud_cover_high: [10], relative_humidity_2m: [62], lifted_index: [-2.5], convective_inhibition: [12], wind_speed_80m: [20], wind_direction_80m: [90], temperature_850hPa: [-2.5] }
  levels.forEach((level, index) => {
    Object.assign(units, { [`wind_speed_${level}hPa`]: 'kn', [`wind_direction_${level}hPa`]: '°', [`geopotential_height_${level}hPa`]: 'm' })
    Object.assign(hourly, { [`wind_speed_${level}hPa`]: [30 + index], [`wind_direction_${level}hPa`]: [270], [`geopotential_height_${level}hPa`]: [heights[index]] })
  })
  const { view, button } = await prepare({ ok: true, body: new Response(JSON.stringify(({ latitude: 32, longitude: -97, utc_offset_seconds: 0, hourly_units: units, hourly }))).body })
  await button('Retrieve global model forecast').trigger('click')
  await vi.waitFor(() => expect(view.text()).toContain('Requested coordinates: 32, -97'))
  const text = view.text()
  for (const expected of [
    'Model gust maximum during the preceding hour: 18 kt. Gusts are not applied to calculations.',
    'Model probability of more than 0.1 mm precipitation during the preceding hour: 40%. This does not establish runway conditions.',
    'Model total cloud cover: 75% · Model visibility: 9000 m.',
    'Model dew point at 2 m: 8 °C, temperature–dew point spread: 4.3 °C.',
    'Model total precipitation in the preceding hour: 1.2 mm',
    'Model freezing level: 2400 m above mean sea level.',
    'Model convective available potential energy (CAPE): 350 J/kg.',
    'Model cloud cover by layer: low 60% · mid 30% · high 10%.',
    'Model snowfall in the preceding hour: 0.4 cm.',
    'Model mean sea-level pressure: 1013.2 hPa. This is not aviation QNH',
    'Model weather: thunderstorm.',
    'Model boundary layer height: 850 m.',
    'Model relative humidity at 2 m: 62%.',
    'Model lifted index: -2.5.',
    'Model convective inhibition (CIN): 12 J/kg.',
    'Model wind at 80 m above ground: 090° true at 20 kt.',
    'Model wind aloft at 850 hPa (model height 1500 m): 270° true at 30 kt, -2.5 °C.',
    'Model wind aloft at 700 hPa (model height 3000 m): 270° true at 31 kt.',
    'Model wind aloft at 500 hPa (model height 5500 m): 270° true at 32 kt.',
    'Model wind aloft at 600 hPa (model height 4200 m): 270° true at 33 kt.',
    'Model wind aloft at 925 hPa (model height 760 m): 270° true at 34 kt.',
    'Model wind aloft at 800 hPa (model height 1950 m): 270° true at 35 kt.',
    'Model daylight flag: day at the selected hour. It is a model sun-position flag, not sunrise, sunset or legal night',
    'Model snow depth: 0.05 m.',
  ]) expect(text).toContain(expected)
  expect(text).not.toContain('Replace QNH')
  expect(view.emitted('apply')).toBeUndefined()
  view.unmount()
  vi.unstubAllGlobals()
})

it.each([
  ['US', 'Retrieve US forecast'],
  ['global', 'Retrieve global model forecast'],
])('reports a malformed %s forecast response without showing values', async (_name, label) => {
  const { view, button } = await prepare({ ok: true, body: new Response(JSON.stringify(({ unexpected: true }))).body })
  await button(label).trigger('click')
  await vi.waitFor(() => expect(view.text()).toContain('Malformed forecast response.'))
  expect(view.text()).not.toContain('Replace wind:')
  view.unmount()
  vi.unstubAllGlobals()
})

it.each([
  ['Retrieve US forecast', { ok: false }],
  ['Retrieve global model forecast', { ok: false }],
])('reports an unavailable service for %s', async (label, response) => {
  const { view, button } = await prepare(response)
  await button(label).trigger('click')
  await vi.waitFor(() => expect(view.text()).toContain('Forecast retrieval failed or is unavailable.'))
  view.unmount()
  vi.unstubAllGlobals()
})

it('shows source, validity and retrieval time and offers no forecast QNH', async () => {
  const us = { airportIdent: 'KDFW', freshness: { forecastFetchedAt: new Date().toISOString(), stale: false }, hourly: [{ time: '2099-06-01T12:00:00Z', tempF: 68, windDir: 'N', windSpeedKt: 10 }] }
  const { view, button } = await prepare({ ok: true, body: new Response(JSON.stringify(us)).body })
  await button('Retrieve US forecast').trigger('click')
  await vi.waitFor(() => expect(view.text()).toContain('Forecast hour: 2099-06-01 12:00 UTC'))
  expect(view.text()).toContain('NWS via')
  expect(view.text()).toContain('Source fetched:')
  expect(view.text()).toContain('Retrieved:')
  expect(view.text()).toContain('Forecast QNH: unavailable')
  expect(view.text()).not.toContain('OUTDATED')
  await button('Replace temperature: US forecast').trigger('click')
  expect(view.emitted('apply')?.[0]?.[2]).toContain(`source fetched ${us.freshness.forecastFetchedAt}`)
  expect(view.emitted('apply')?.[0]?.[2]).toContain('source fetch time is not forecast issue time')
  view.unmount()
  vi.unstubAllGlobals()
})

it('disables retrieval offline and keeps manual entries', async () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  const view = mount(ForecastSelection)
  await view.get('input[type="text"]').setValue('KDFW')
  for (const name of ['Retrieve US forecast', 'Retrieve global model forecast']) {
    expect(view.findAll('button').find(item => item.text() === name)!.attributes('disabled')).toBeDefined()
  }
  expect(view.text()).toContain('Browser offline: forecast retrieval is unavailable.')
  expect((view.get('input[type="text"]').element as HTMLInputElement).value).toBe('KDFW')
  view.unmount()
})

it('names the specific reason a forecast cannot be requested', async () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  const fetchMock = vi.fn<() => void>()
  vi.stubGlobal('fetch', fetchMock)
  const view = mount(ForecastSelection)
  const input = (name: string) => view.findAll('label').find(item => item.text().includes(name))!.get('input')
  const button = (name: string) => view.findAll('button').find(item => item.text() === name)!
  const status = () => view.text()
  await button('Retrieve global model forecast').trigger('click')
  expect(status()).toContain('Enter a location.')
  await input('Location').setValue('KDFW')
  await input('Flight date and time in UTC').setValue('2099-06-01T12:00')
  await button('Use UTC flight time').trigger('click')
  await button('Retrieve global model forecast').trigger('click')
  expect(status()).toContain('Enter a latitude from -90 to 90.')
  await input('Latitude').setValue('32')
  await button('Retrieve global model forecast').trigger('click')
  expect(status()).toContain('Enter a longitude from -180 to 180.')
  await input('Location').setValue('KDF')
  await button('Retrieve US forecast').trigger('click')
  expect(status()).toContain('Enter a four-letter ICAO station.')
  await input('Location').setValue('KDFW')
  await input('Flight date and time in UTC').setValue('2000-06-01T12:00')
  await button('Use UTC flight time').trigger('click')
  await button('Retrieve US forecast').trigger('click')
  expect(status()).toContain('The selected flight time has passed')
  expect(fetchMock).not.toHaveBeenCalled()
  view.unmount()
  vi.unstubAllGlobals()
})

it('checks the US forecast hour in UTC when the device has a half-hour offset', async () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  const fetchMock = vi.fn<() => Promise<{ ok: boolean }>>().mockResolvedValue({ ok: false } as Response)
  vi.stubGlobal('fetch', fetchMock)
  const view = mount(ForecastSelection)
  const input = (name: string) => view.findAll('label').find(item => item.text().includes(name))!.get('input')
  const button = (name: string) => view.findAll('button').find(item => item.text() === name)!
  await input('Location').setValue('KDFW')
  await input('Flight date and time in UTC').setValue('2099-06-01T12:00')
  await button('Use UTC flight time').trigger('click')
  vi.spyOn(Date.prototype, 'getMinutes').mockReturnValue(30)
  await button('Retrieve US forecast').trigger('click')
  expect(fetchMock).toHaveBeenCalledOnce()
  await input('Flight date and time in UTC').setValue('2099-06-01T12:30')
  await button('Use UTC flight time').trigger('click')
  await button('Retrieve US forecast').trigger('click')
  expect(fetchMock).toHaveBeenCalledOnce()
  expect(view.text()).toContain('The US forecast covers exact UTC hours only')
  view.unmount()
  vi.unstubAllGlobals()
})

it('accepts one decimal comma like a point and rejects repeated, mixed or thousands separators', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2030-01-01T00:00:00'))
  const view = mount(ForecastSelection)
  const field = (label: string) => view.findAll('label').find(item => item.text().includes(label))!.get('input')
  const button = (text: string) => view.findAll('button').find(item => item.text() === text)!
  await field('Location').setValue('Test airfield')
  await field('Local date').setValue('2030-06-01T12:30')
  const available = () => view.text().match(/Available pilot entries: (.*?)\./)![1]
  const tempOk = async (v: string) => { await field('Forecast temperature').setValue(v); return button('Apply forecast temperature').attributes('disabled') === undefined }
  expect(await tempOk('-3,5')).toBe(true)
  expect(await tempOk('-3.5')).toBe(true)
  for (const bad of ['1,2,3', '1.2.3', '1.234,5', '1,234.5', '101,5']) expect(await tempOk(bad)).toBe(false)
  await field('Forecast temperature').setValue('-3,5')
  await button('Apply forecast temperature').trigger('click')
  expect((view.emitted('apply')![0] as unknown[])[1]).toMatchObject({ temperature: '-3.5' })

  await view.findAll('select').find(s => s.text().includes('inHg'))!.setValue('inHg')
  await field('Forecast QNH').setValue('29,92')
  expect(button('Apply forecast QNH').attributes('disabled')).toBeUndefined()
  await button('Apply forecast QNH').trigger('click')
  const qnhApply = view.emitted('apply')!.at(-1) as unknown[]
  expect(qnhApply[1]).toMatchObject({ qnh: '1013.21' })
  await field('Forecast QNH').setValue('29,9,2')
  expect(button('Apply forecast QNH').attributes('disabled')).toBeDefined()

  await view.findAll('select').find(s => s.text().includes('hPa'))!.setValue('hPa')
  await field('Forecast QNH').setValue('1013,2')
  expect(button('Apply forecast QNH').attributes('disabled')).toBeUndefined()
  await field('Forecast QNH').setValue('1,013')
  expect(button('Apply forecast QNH').attributes('disabled')).toBeDefined()
  expect(view.text()).toContain('Enter 1013, not 1,013')
  await field('Forecast QNH').setValue('1.013,2')
  expect(button('Apply forecast QNH').attributes('disabled')).toBeDefined()

  await field('Forecast wind speed').setValue('10,5')
  await field('Forecast wind direction').setValue('180,5')
  expect(available()).toContain('wind entered')
  await button('Apply forecast wind').trigger('click')
  expect((view.emitted('apply')!.at(-1) as unknown[])[1]).toMatchObject({ wind: { direction: '180.5', speed: '10.5' } })
  for (const [speed, direction] of [['10,5,1', '180'], ['10', '180,1,2'], ['201,0', '180'], ['10', '360,5']]) {
    await field('Forecast wind speed').setValue(speed)
    await field('Forecast wind direction').setValue(direction)
    expect(available()).toContain('wind missing or invalid')
  }
  view.unmount()
  vi.useRealTimers()
})

it('sends comma-typed coordinates to the model service with a decimal point', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2030-01-01T00:00:00'))
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue({ ok: false } as Response)
  vi.stubGlobal('fetch', fetchMock)
  const view = mount(ForecastSelection)
  const field = (label: string) => view.findAll('label').find(item => item.text().includes(label))!.get('input')
  await field('Location').setValue('Test airfield')
  await field('Local date').setValue('2030-06-01T12:00')
  const request = async (lat: string, lon: string) => {
    await field('Latitude').setValue(lat)
    await field('Longitude').setValue(lon)
    await view.findAll('button').find(b => b.text() === 'Retrieve global model forecast')!.trigger('click')
  }
  await request('52,5', '13,4')
  const params = new URL(String(fetchMock.mock.calls[0]![0])).searchParams
  expect([params.get('latitude'), params.get('longitude')]).toEqual(['52.5', '13.4'])
  await request('52,5,1', '13,4')
  await request('91,0', '13,4')
  for (const bad of ['0x10', '0b11', '1e1', '1E1', ' ', '1_0']) {
    await request(bad, '13,4')
    await request('52,5', bad)
  }
  expect(fetchMock).toHaveBeenCalledTimes(1)
  view.unmount()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it('converts forecast temperature units and preserves Fahrenheit when applied', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2030-01-01T00:00:00'))
  const view = mount(ForecastSelection)
  const label = (name: string) => view.findAll('label').find(item => item.text().includes(name))!
  await label('Location').get('input').setValue('Test airfield')
  await label('Local date').get('input').setValue('2030-06-01T12:30')
  await label('Forecast temperature (').get('input').setValue('15')
  await label('Forecast temperature unit').get('select').setValue('°F')
  expect((label('Forecast temperature (').get('input').element as HTMLInputElement).value).toBe('59')
  await view.findAll('button').find(button => button.text() === 'Apply forecast temperature')!.trigger('click')
  expect(view.emitted('apply')![0]![1]).toMatchObject({ temperature: '59', temperatureUnit: '°F' })
  await label('Forecast temperature (').get('input').setValue('bad')
  await label('Forecast temperature unit').get('select').setValue('°C')
  expect((label('Forecast temperature (').get('input').element as HTMLInputElement).value).toBe('bad')
  view.unmount()
  vi.useRealTimers()
})

it('applies nothing for non-decimal temperature, QNH, wind direction and speed', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2030-01-01T00:00:00'))
  const view = mount(ForecastSelection)
  const field = (label: string) => view.findAll('label').find(item => item.text().includes(label))!.get('input')
  const button = (label: string) => view.findAll('button').find(item => item.attributes('aria-label') === label || item.text() === label)!
  await field('Location').setValue('Test airfield')
  await field('Local date').setValue('2030-06-01T12:30')
  for (const bad of ['0x10', '0b11', '1e1', '1E1', ' ', '']) {
    await field('Forecast temperature').setValue(bad)
    await field('Forecast QNH').setValue(bad)
    await field('Forecast wind speed').setValue(bad)
    await field('Forecast wind direction').setValue('180')
    expect(button('Apply forecast temperature').attributes('disabled')).toBeDefined()
    expect(button('Apply forecast QNH').attributes('disabled')).toBeDefined()
    expect(button('Apply forecast wind').attributes('disabled')).toBeDefined()
    await field('Forecast wind speed').setValue('10')
    await field('Forecast wind direction').setValue(bad)
    expect(button('Apply forecast wind').attributes('disabled')).toBeDefined()
  }
  expect(view.emitted('apply')).toBeUndefined()
  view.unmount()
  vi.useRealTimers()
})

it('hands an accepted wind entry to the wind components unchanged', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2030-01-01T00:00:00'))
  const view = mount(ForecastSelection)
  const field = (label: string) => view.findAll('label').find(item => item.text().includes(label))!.get('input')
  await field('Location').setValue('Test airfield')
  await field('Local date').setValue('2030-06-01T12:30')
  await field('Forecast wind speed').setValue('+10,5')
  await field('Forecast wind direction').setValue('180,5')
  await view.findAll('button').find(b => b.attributes('aria-label') === 'Apply forecast wind' || b.text() === 'Apply forecast wind')!.trigger('click')
  const wind = (view.emitted('apply')![0] as unknown[])[1] as { wind: { direction: string; speed: string; unit: string } }
  expect(wind.wind).toEqual({ direction: '180.5', speed: '+10.5', unit: 'kt' })
  const result = computeWindComponents({ runwayHeading: '180', windDirection: wind.wind.direction, windSpeed: wind.wind.speed, unit: wind.wind.unit })
  expect(result.status).toBe('valid')
  view.unmount()
  vi.useRealTimers()
})

// Unit labels are screen-reader-only and linked by id, not wrapping the select.
const unitSelect = (view: ReturnType<typeof mount>, text: string) => {
  const labels = view.findAll('label').filter(item => item.text() === text)
  expect(labels).toHaveLength(1)
  const label = labels[0]!
  expect(label.classes()).toContain('sr-only')
  return view.get<HTMLSelectElement>(`select[id="${label.attributes('for')}"]`)
}
const qnhUnitSelect = (view: ReturnType<typeof mount>) => unitSelect(view, 'QNH unit')
const windUnitSelect = (view: ReturnType<typeof mount>) => unitSelect(view, 'Forecast wind unit')

describe('forecast entries and device clock changes', () => {
  const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env
  const zone = env.TZ
  beforeAll(() => { env.TZ = 'Europe/Berlin' })
  afterAll(() => { if (zone === undefined) delete env.TZ; else env.TZ = zone })
  afterEach(() => vi.useRealTimers())

  function open(now: string) {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(now))
    const view = mount(ForecastSelection, { attachTo: document.body })
    const field = (name: string) => view.findAll('label').find(item => item.text().includes(name))!.get('input')
    const button = (name: string) => view.findAll('button').find(item => item.text() === name)!
    return { view, field, button }
  }

  it('clears entered values when the phase changes and focuses the QNH input on request', async () => {
    const { view, field, button } = open('2030-01-01T00:00:00Z')
    await field('Forecast temperature').setValue('12')
    await view.get('select').setValue('arrival')
    expect((field('Forecast temperature').element as HTMLInputElement).value).toBe('')
    await button('Enter aviation QNH manually').trigger('click')
    expect(document.activeElement).toBe(field('Forecast QNH').element)
    view.unmount()
  })

  it('prevents applying a value for a flight, QNH source or QNH validity time skipped by a clock change', async () => {
    const { view, field, button } = open('2030-01-01T00:00:00Z')
    await field('Location').setValue('Test airfield')
    await field('Forecast temperature').setValue('12')
    await field('Local date').setValue('2030-03-31T02:30')
    expect(button('Apply forecast temperature').attributes('disabled')).toBeDefined()
    await button('Apply forecast temperature').trigger('click')
    expect(view.emitted('apply')).toBeUndefined()
    await field('Local date').setValue('2030-06-01T12:30')
    await field('Forecast temperature').setValue('12')
    expect(button('Apply forecast temperature').attributes('disabled')).toBeUndefined()
    await field('Forecast QNH').setValue('1013')
    await field('QNH source time').setValue('2030-03-31T02:30')
    expect(view.text()).toContain('QNH source time must exist in the device time zone')
    expect(button('Apply forecast QNH').attributes('disabled')).toBeDefined()
    await field('QNH source time').setValue('')
    await field('QNH valid from').setValue('2030-03-31T02:30')
    await field('QNH valid until').setValue('2030-07-01T00:00')
    expect(view.text()).toContain('A QNH validity time does not exist in the device time zone')
    expect(button('Apply forecast QNH').attributes('disabled')).toBeDefined()
    view.unmount()
  })

  it('requires confirmation of the UTC interpretation of a repeated flight or QNH time', async () => {
    const { view, field, button } = open('2031-01-01T00:00:00Z')
    await field('Location').setValue('Test airfield')
    await field('Local date').setValue('2032-10-31T02:30')
    await field('Forecast temperature').setValue('12')
    expect(button('Apply forecast temperature').attributes('disabled')).toBeDefined()
    await field('This flight time occurs twice').setValue(true)
    expect(button('Apply forecast temperature').attributes('disabled')).toBeUndefined()
    await field('Local date').setValue('2032-06-01T12:30')
    await field('Forecast QNH').setValue('1013')
    await field('QNH valid from').setValue('2031-10-26T02:30')
    await field('QNH valid until').setValue('2033-01-01T00:00')
    expect(view.text()).toContain('QNH validity in UTC: 2031-10-26 00:30 UTC to 2032-12-31 23:00 UTC')
    expect(button('Apply forecast QNH').attributes('disabled')).toBeDefined()
    await field('Some QNH times occur twice').setValue(true)
    expect(button('Apply forecast QNH').attributes('disabled')).toBeUndefined()
    view.unmount()
  })

  it('accepts a flight time exactly at the QNH validity start and rejects it at the end', async () => {
    const { view, field, button } = open('2030-01-01T00:00:00Z')
    await field('Location').setValue('Test airfield')
    await field('Local date').setValue('2030-06-01T12:30')
    await field('Forecast QNH').setValue('1013')
    await field('QNH valid from').setValue('2030-06-01T12:30')
    await field('QNH valid until').setValue('2030-06-01T13:30')
    expect(button('Apply forecast QNH').attributes('disabled')).toBeUndefined()
    await field('QNH valid from').setValue('2030-06-01T11:30')
    await field('QNH valid until').setValue('2030-06-01T12:30')
    expect(button('Apply forecast QNH').attributes('disabled')).toBeDefined()
    expect(view.text()).toContain('at or after the QNH validity end')
    view.unmount()
  })

  it('converts a UTC time to local time but rejects the second occurrence of a repeated local time', async () => {
    const { view, field, button } = open('2030-01-01T00:00:00Z')
    await field('Flight date and time in UTC').setValue('2030-10-27T00:30')
    await button('Use UTC flight time').trigger('click')
    expect((field('Local date and time').element as HTMLInputElement).value).toBe('2030-10-27T02:30')
    await field('Flight date and time in UTC').setValue('2030-10-27T01:30')
    await button('Use UTC flight time').trigger('click')
    expect(view.text()).toContain('second occurrence of a repeated local time')
    expect((field('Local date and time').element as HTMLInputElement).value).toBe('2030-10-27T02:30')
    await field('QNH source or validity time in UTC').setValue('2030-10-27T00:30')
    await button('Copy UTC to QNH valid from').trigger('click')
    expect((field('QNH valid from').element as HTMLInputElement).value).toBe('2030-10-27T02:30')
    await field('QNH source or validity time in UTC').setValue('2030-10-27T01:30')
    await button('Copy UTC to QNH valid until').trigger('click')
    expect(view.text()).toContain('second occurrence of a repeated local time')
    expect((field('QNH valid until').element as HTMLInputElement).value).toBe('')
    view.unmount()
  })
})

describe('forecast wind and QNH units', () => {
  const setup = async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2030-01-01T00:00:00'))
    const view = mount(ForecastSelection)
    const field = (label: string) => view.findAll('label').find(item => item.text().includes(label))!
    await field('Location').get('input').setValue('Test airfield')
    await field('Local date').get('input').setValue('2030-06-01T12:30')
    return { view, field, button: (text: string) => view.findAll('button').find(item => item.text() === text)! }
  }
  afterEach(() => vi.useRealTimers())

  it('offers all four wind and three QNH units', async () => {
    const { view } = await setup()
    expect(windUnitSelect(view).findAll('option').map(o => o.text())).toEqual(['kt', 'km/h', 'mph', 'm/s'])
    expect(qnhUnitSelect(view).findAll('option').map(o => o.text())).toEqual(['hPa', 'inHg', 'mmHg'])
    view.unmount()
  })

  it.each([['kt', '20'], ['km/h', '37'], ['mph', '23'], ['m/s', '10.3']])('applies wind in %s unconverted for Weather and Performance', async (unit, speed) => {
    const { view, field, button } = await setup()
    await field('Forecast wind direction').get('input').setValue('180')
    await field('Forecast wind speed').get('input').setValue(speed)
    await windUnitSelect(view).setValue(unit)
    await button('Apply forecast wind').trigger('click')
    expect(view.emitted('apply')![0]![1]).toMatchObject({ wind: { direction: '180', speed, unit } })
    view.unmount()
  })

  it.each([['km/h', '200', true], ['km/h', '200.1', false], ['mph', '201', false], ['m/s', '0', true]])('range for %s %s valid=%s', async (unit, speed, ok) => {
    const { view, field, button } = await setup()
    await field('Forecast wind direction').get('input').setValue('180')
    await windUnitSelect(view).setValue(unit)
    await field('Forecast wind speed').get('input').setValue(speed)
    expect(button('Apply forecast wind').attributes('disabled') === undefined).toBe(ok)
    view.unmount()
  })

  it.each([['hPa', '1013.25', '1013.25'], ['inHg', '29.92', '1013.21'], ['mmHg', '760', '1013.25']])('applies QNH in %s as hPa', async (unit, entered, hpa) => {
    const { view, field, button } = await setup()
    await qnhUnitSelect(view).setValue(unit)
    await field('Forecast QNH').get('input').setValue(entered)
    expect(view.text()).toContain(`QNH to apply: ${hpa} hPa`)
    await button('Apply forecast QNH').trigger('click')
    expect(view.emitted('apply')![0]![1]).toEqual({ qnh: hpa })
    view.unmount()
  })

  it.each([['hPa', '849'], ['hPa', '1101'], ['inHg', '25.0'], ['inHg', '32.5'], ['mmHg', '637'], ['mmHg', '826'], ['mmHg', '760.1.2'], ['mmHg', '1,013.2'], ['inHg', '29..9']])('rejects %s QNH %s', async (unit, entered) => {
    const { view, field, button } = await setup()
    await qnhUnitSelect(view).setValue(unit)
    await field('Forecast QNH').get('input').setValue(entered)
    expect(button('Apply forecast QNH').attributes('disabled')).toBeDefined()
    view.unmount()
  })

  it('keeps mmHg drafts separate and never converts on unit switch', async () => {
    const { view, field } = await setup()
    await qnhUnitSelect(view).setValue('mmHg')
    await field('Forecast QNH').get('input').setValue('760')
    await qnhUnitSelect(view).setValue('hPa')
    expect((field('Forecast QNH').get('input').element as HTMLInputElement).value).toBe('')
    await qnhUnitSelect(view).setValue('mmHg')
    expect((field('Forecast QNH').get('input').element as HTMLInputElement).value).toBe('760')
    expect(view.text()).toContain('mmHg present')
    view.unmount()
  })
})

it('keeps optional forecast inputs collapsed until used and opens them for manual QNH', async () => {
  const view = mount(ForecastSelection, { attachTo: document.body })
  const section = (summary: string) => view.findAll('details.advanced-section').find(item => item.get('summary').text().startsWith(summary))!.element as HTMLDetailsElement
  const field = (label: string) => view.findAll('label').find(item => item.text().startsWith(label))!.get('input')
  for (const summary of ['Flight time in UTC', 'US airport forecast', 'Model forecasts', 'Pilot-entered forecast values', 'QNH source and validity record']) expect(section(summary).open).toBe(false)
  ;(section('Pilot-entered forecast values') as HTMLDetailsElement).open = true
  await view.findAll('button').find(button => button.text() === 'Enter aviation QNH manually')!.trigger('click')
  expect(section('Pilot-entered forecast values').open).toBe(true)
  expect(document.activeElement).toBe(field('Forecast QNH').element)
  await field('QNH source (optional)').setValue('Synthetic source')
  expect(section('QNH source and validity record').open).toBe(true)
  expect(view.text()).toContain('QNH source and validity record (optional) · active')
  view.unmount()
})

it.each(['Retrieve US forecast', 'Retrieve DWD ICON forecast'])('shows the retrieval-failed state when "%s" times out', async (name) => {
  vi.useFakeTimers()
  const { view, button } = await prepare(new Promise(() => undefined))
  await button(name).trigger('click')
  await vi.advanceTimersByTimeAsync(15_000)
  expect(view.text()).toContain('Forecast retrieval failed or is unavailable.')
  view.unmount()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it('copies the station only on explicit selection', async () => {
  const view = mount(ForecastSelection, { props: { station: 'EDDF' } })
  const location = view.get('input[placeholder="Airport or location"]')
  expect((location.element as HTMLInputElement).value).toBe('')
  await view.findAll('button').find(button => button.text() === 'Use EDDF')!.trigger('click')
  expect((location.element as HTMLInputElement).value).toBe('EDDF')
  await view.setProps({ station: 'EDDM' })
  expect((location.element as HTMLInputElement).value).toBe('EDDF')
  view.unmount()
})

describe('forecast QNH unit placement', () => {
  it('puts the QNH unit selector directly right of the QNH field', () => {
    const view = mount(ForecastSelection)
    const row = qnhUnitSelect(view).element.closest('.value-unit')!
    expect(row.querySelector('input')!.closest('label')!.textContent).toContain('Forecast QNH')
    expect(row.querySelectorAll('input')).toHaveLength(1)
    expect(row.querySelectorAll('select')).toHaveLength(1)
    view.unmount()
  })
})

describe('forecast tool activity', () => {
  const lastActive = (view: ReturnType<typeof mount>) => view.emitted<[boolean]>('active')!.at(-1)![0]
  it('reports idle while it holds no entry', () => {
    const view = mount(ForecastSelection, { attachTo: document.body })
    expect(lastActive(view)).toBe(false)
    expect([...view.element.querySelectorAll('details')].every(item => !item.open)).toBe(true)
    view.unmount()
  })
  it('reports active for an existing selection', async () => {
    const view = mount(ForecastSelection, { attachTo: document.body })
    await view.get('input[type="text"]').setValue('Test airfield')
    expect(lastActive(view)).toBe(true)
    view.unmount()
  })
  it('reports active for an existing pilot entry and opens its fold', async () => {
    const view = mount(ForecastSelection, { attachTo: document.body })
    await view.findAll('label').find(item => item.text().includes('Forecast temperature ('))!.get('input').setValue('12')
    expect(lastActive(view)).toBe(true)
    const entry = [...view.element.querySelectorAll('details')].find(item => item.querySelector('summary')!.textContent!.includes('Pilot-entered forecast values'))!
    expect(entry.open).toBe(true)
    view.unmount()
  })
  it.each(['Latitude', 'Longitude', 'Flight date and time in UTC', 'QNH source or validity time in UTC'])('reports active while %s holds an entry', async (name) => {
    const view = mount(ForecastSelection, { attachTo: document.body })
    const input = view.findAll('label').find(item => item.text().startsWith(name))!.get('input')
    await input.setValue(input.attributes('type') === 'datetime-local' ? '2030-01-01T12:00' : '50')
    expect(lastActive(view)).toBe(true)
    view.unmount()
  })
})

it.each([
  ['en-US', ['Time-specific forecast', 'Pilot-entered forecast values'], 'These pilot-entered values are not an official forecast.'],
  ['de-DE', ['Zeitbezogene Vorhersage', 'Selbst eingegebene Vorhersagewerte'], 'Diese vom Piloten eingegebenen Werte sind keine amtliche Vorhersage.'],
])('shows the forecast help in the %s language', (language, labels, text) => {
  vi.spyOn(navigator, 'language', 'get').mockReturnValue(language)
  const view = mount(ForecastSelection)
  for (const label of labels) expect(view.find(`summary[aria-label="${label} help"]`).exists()).toBe(true)
  expect(view.text()).toContain(text)
  view.unmount()
})

it('shows the US forecast source help in German', async () => {
  vi.spyOn(navigator, 'language', 'get').mockReturnValue('de-DE')
  vi.useFakeTimers().setSystemTime(new Date('2030-01-01T00:00:00Z'))
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, body: new Response(JSON.stringify({ airportIdent: 'KDFW', freshness: { forecastFetchedAt: '2030-01-01T00:00:00Z', stale: false }, hourly: [{ time: '2030-01-01T02:00:00Z', tempF: 68, windDir: 'N', windSpeedKt: 10 }] })).body }))
  const view = mount(ForecastSelection)
  await view.get('input[type="text"]').setValue('KDFW')
  const local = new Date('2030-01-01T02:00:00Z')
  const pad = (n: number) => String(n).padStart(2, '0')
  await view.get('input[type="datetime-local"]').setValue(`${local.getFullYear()}-${pad(local.getMonth() + 1)}-${pad(local.getDate())}T${pad(local.getHours())}:00`)
  await view.findAll('button').find(button => button.text() === 'Retrieve US forecast')!.trigger('click')
  await vi.waitFor(() => expect(view.find('summary[aria-label="Quellen der US-Vorhersage help"]').exists()).toBe(true))
  expect(view.get('summary[aria-label="Quellen der US-Vorhersage help"]').element.parentElement!.textContent).toContain('Quellen: NOAA/NWS')
  view.unmount()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it.each([
  ['en-US', ['Forecast location', 'Forecast time', 'Latitude', 'Longitude'], 'The airport or place the forecast is for.', 'Model data is a forecast, not an observation'],
  ['de-DE', ['Vorhersageort', 'Vorhersagezeit', 'Breitengrad', 'Längengrad'], 'Der Flugplatz oder Ort, für den die Vorhersage gilt.', 'Modelldaten sind eine Vorhersage, keine Beobachtung'],
])('explains the forecast location, time and coordinates in the %s language', (language, labels, location, model) => {
  vi.spyOn(navigator, 'language', 'get').mockReturnValue(language)
  const view = mount(ForecastSelection)
  const help = (label: string) => view.get(`summary[aria-label="${label} help"]`)
  const inputs = [view.get('input[type="text"]'), view.get('input[type="datetime-local"]'), ...view.findAll('input[inputmode="decimal"]')]
  labels.forEach((label, index) => expect(help(label).element.parentElement!.parentElement!.contains(inputs[index]!.element)).toBe(true))
  expect(help(labels[0]!).element.parentElement!.textContent).toContain(location)
  expect(help(labels[2]!).element.parentElement!.textContent).toContain(model)
  expect(help(labels[3]!).element.parentElement!.textContent).toContain(model)
  view.unmount()
})

it('asks neither station nor time the flight has, and asks the forecast for the nearest full hour', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2030-01-01T00:00:00Z'))
  const fetchMock = vi.fn<() => Promise<unknown>>(() => Promise.resolve({ ok: true, body: new Response('{}').body }))
  vi.stubGlobal('fetch', fetchMock)
  const departure = Date.parse('2030-01-01T02:00:00Z'), arrival = Date.parse('2030-01-01T04:40:00Z')
  const view = mount(ForecastSelection, { props: { flight: { departure: { station: 'EDXA', time: departure }, arrival: { station: 'EDXB', time: arrival } } } })
  const labels = () => view.findAll('label').map(item => item.text())
  expect(view.text()).toContain('Station from the flight: EDXA')
  expect(view.text()).toContain(`Time from the flight:`)
  expect(labels().some(text => text.startsWith('Location') || text.startsWith('Local date and time') || text.startsWith('Flight date and time in UTC'))).toBe(false)
  await view.findAll('select')[0]!.setValue('arrival')
  expect(view.text()).toContain('Station from the flight: EDXB')
  expect(view.text()).toContain(`Forecast hour used: `)
  // 04:40 is asked for as 05:00, without a message that only full hours are accepted.
  await view.findAll('button').find(button => button.text() === 'Retrieve US forecast')!.trigger('click')
  await flushPromises()
  expect(fetchMock).toHaveBeenCalledTimes(1)
  await view.setProps({ flight: { departure: { time: null }, arrival: { time: null } } })
  expect(labels().some(text => text.startsWith('Location'))).toBe(true)
  expect(labels().some(text => text.startsWith('Local date and time'))).toBe(true)
  view.unmount()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})
