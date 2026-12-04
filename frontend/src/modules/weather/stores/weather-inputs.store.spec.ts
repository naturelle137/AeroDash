import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { useWeatherInputsStore } from './weather-inputs.store'

beforeEach(() => setActivePinia(createPinia()))

describe('weather inputs store', () => {
  it('starts empty with default units and persists nothing', () => {
    const store = useWeatherInputsStore()
    expect(store.temperature).toBe('')
    expect(store.wind).toEqual({ windDirection: '', windSpeed: '', unit: 'kt', gustSpeed: '' })
    expect(store.qnh).toEqual({ qnh: '', qnhUnit: 'hPa' })
    expect(localStorage.length).toBe(0)
  })
  it('copies retrieved values with their unit and marks the source', () => {
    const store = useWeatherInputsStore()
    store.copyRetrieved('wind', { wind: { direction: '180', speed: '5', unit: 'm/s' } }, 'METAR TEST')
    store.copyRetrieved('temperature', { temperature: '-3' }, 'METAR TEST')
    store.copyRetrieved('qnh', { qnh: '995' }, 'METAR TEST')
    expect(store.wind).toMatchObject({ windDirection: '180', windSpeed: '5', unit: 'm/s' })
    expect(store.temperature).toBe('-3')
    expect(store.qnh).toEqual({ qnh: '995', qnhUnit: 'hPa' })
    expect(store.sourceOf('wind')).toBe('METAR TEST')
  })
  it('ignores a copy that has no value for the field', () => {
    const store = useWeatherInputsStore()
    store.copyRetrieved('temperature', {}, 'METAR TEST')
    expect(store.temperature).toBe('')
    expect(store.sourceOf('temperature')).toBeNull()
  })
  it('drops the source note as soon as the copied value is edited', () => {
    const store = useWeatherInputsStore()
    store.copyRetrieved('qnh', { qnh: '995' }, 'METAR TEST')
    store.qnh.qnh = '996'
    expect(store.sourceOf('qnh')).toBeNull()
    store.copyRetrieved('wind', { wind: { direction: '180', speed: '5', unit: 'kt' } }, 'TAF TEST')
    store.wind.unit = 'km/h'
    expect(store.windFieldSource('windSpeed')).toBeNull()
  })
  it('clears a gust when direction or speed changes', () => {
    const store = useWeatherInputsStore()
    Object.assign(store.wind, { windDirection: '180', windSpeed: '5' })
    store.wind.gustSpeed = '12'
    store.wind.windSpeed = '6'
    expect(store.wind.gustSpeed).toBe('')
  })
  it('copies a METAR gust with the wind and drops it with any wind change or replacement', () => {
    const store = useWeatherInputsStore()
    store.copyRetrieved('wind', { wind: { direction: '250', speed: '15', unit: 'kt', gust: '25' } }, 'METAR TEST')
    expect(store.wind.gustSpeed).toBe('25')
    expect(store.sourceOf('wind')).toBe('METAR TEST')
    store.copyRetrieved('wind', { wind: { direction: '260', speed: '15', unit: 'kt' } }, 'METAR TEST')
    expect(store.wind.gustSpeed).toBe('')
    store.copyRetrieved('wind', { wind: { direction: '250', speed: '15', unit: 'kt', gust: '25' } }, 'METAR TEST')
    store.wind.windSpeed = '16'
    expect(store.wind.gustSpeed).toBe('')
  })
  it('clear() empties values and notes', () => {
    const store = useWeatherInputsStore()
    store.copyRetrieved('temperature', { temperature: '10' }, 'METAR TEST')
    store.clear()
    expect(store.temperature).toBe('')
    expect(store.sources).toEqual({})
  })
})

describe('copied weather verification', () => {
  it('preserves untouched wind fields and invalidates a changed gust permanently', () => {
    const store = useWeatherInputsStore()
    store.copyRetrieved('wind', { wind: { direction: '180', speed: '10', unit: 'kt', gust: '20' } }, 'METAR TEST')
    Object.assign(store.verified, { windDirection: true, windSpeed: true, gustSpeed: true })
    store.wind.gustSpeed = '21'
    expect(store.verified).toEqual({ windDirection: true, windSpeed: true })
    expect(store.windFieldSource('windDirection')).toBe('METAR TEST')
    expect(store.windFieldSource('windSpeed')).toBe('METAR TEST')
    expect(store.windFieldSource('gustSpeed')).toBeNull()
    store.wind.gustSpeed = '20'
    expect(store.windFieldSource('gustSpeed')).toBeNull()
    store.wind.windSpeed = '11'
    expect(store.verified).toEqual({ windDirection: true })
    expect(store.wind.gustSpeed).toBe('')
  })
  it('clears confirmation on edits, unit changes, replacement and clear', () => {
    const store = useWeatherInputsStore()
    store.copyRetrieved('temperature', { temperature: '15' }, 'METAR TEST')
    store.verified.temperature = true
    store.temperature = '16'
    expect(store.verified.temperature).toBeUndefined()
    store.copyRetrieved('qnh', { qnh: '1013' }, 'METAR TEST')
    store.verified.qnh = true
    store.setQnhUnit('inHg')
    expect(store.verified.qnh).toBeUndefined()
    store.copyRetrieved('wind', { wind: { direction: '180', speed: '10', unit: 'kt', gust: '20' } }, 'METAR TEST')
    Object.assign(store.verified, { windDirection: true, windSpeed: true, gustSpeed: true })
    store.copyRetrieved('wind', { wind: { direction: '180', speed: '10', unit: 'kt', gust: '20' } }, 'TAF TEST')
    expect(store.verified).toEqual({})
    store.verified.windSpeed = true
    store.clear()
    expect(store.verified).toEqual({})
  })
})
