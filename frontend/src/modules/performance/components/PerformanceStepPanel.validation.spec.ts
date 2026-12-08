import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h } from 'vue'
import { beforeEach, describe, expect, it } from 'vitest'
import { useNotificationsStore } from '@/stores/notifications.store'
import { useWeatherInputsStore } from '@/modules/weather/stores/weather-inputs.store'
import { usePerformanceStep, type PerformanceStep } from '../composables/performance-step'
import PerformanceStepPanel from './PerformanceStepPanel.vue'

beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })

const notices = () => useNotificationsStore().byModule.performance.filter(n => n.id === 'ERR-SYS-001')
function render() {
  let step!: PerformanceStep
  const view = mount(defineComponent({
    setup() {
      step = usePerformanceStep(() => ({ ready: true, notReadyReason: '', profile: null, category: null, takeoff: { status: 'unavailable', reason: '' }, landing: { status: 'unavailable', reason: '' } }))
      return () => h(PerformanceStepPanel, { step, canCompute: false })
    },
  }), { global: { stubs: { RouterLink: true } } })
  return { view, step }
}
const expected = (message: string) => [expect.objectContaining({ id: 'ERR-SYS-001', severity: 'ERROR', context: 'Performance.Validation', message: `Invalid input: ${message}` })]

type Case = { field: string; selector: string; bad: string; good: string; code: string; before?: (view: ReturnType<typeof render>['view']) => Promise<void> }
const method = (value: string) => async (view: ReturnType<typeof render>['view']) => { await view.get(`input[value="${value}"]`).setValue(true) }
const pair = (other: string, value: string) => async (view: ReturnType<typeof render>['view']) => {
  await method('qnh-elevation')(view)
  await view.get(other).setValue(value)
}
const custom = (operation: string) => async (view: ReturnType<typeof render>['view']) => { await view.get(`#performance-${operation}-safety-factor`).setValue('custom') }
const cases: Case[] = [
  { field: 'temperature', selector: '#performance-temperature', bad: 'abc', good: '15', code: 'NOT_A_NUMBER' },
  { field: 'temperature', selector: '#performance-temperature', bad: 'Infinity', good: '15', code: 'NOT_FINITE' },
  { field: 'pressureAltitude', selector: '#pa-direct', bad: '1,500', good: '1500', code: 'AMBIGUOUS', before: method('direct') },
  { field: 'qnh', selector: '#pa-qnh', bad: '500', good: '1013', code: 'OUT_OF_RANGE', before: pair('#pa-elevation', '100') },
  { field: 'fieldElevation', selector: '#pa-elevation', bad: '99999', good: '100', code: 'OUT_OF_RANGE', before: pair('#pa-qnh', '1013') },
  { field: 'obstacle.height', selector: '#performance-obstacle-height', bad: '-5', good: '50', code: 'OUT_OF_RANGE', before: async (view) => { await view.get('#performance-obstacle-distance').setValue('500') } },
  { field: 'obstacle.distance', selector: '#performance-obstacle-distance', bad: '0x10', good: '500', code: 'NOT_A_NUMBER', before: async (view) => { await view.get('#performance-obstacle-height').setValue('50') } },
  ...['takeoff', 'landing'].flatMap((operation): Case[] => [
    { field: `${operation}.headwind`, selector: `#performance-${operation}-headwind`, bad: 'abc', good: '-3', code: 'NOT_A_NUMBER' },
    { field: `${operation}.slope`, selector: `#performance-${operation}-slope`, bad: '100', good: '2', code: 'OUT_OF_RANGE' },
    ...['wind', 'surface', 'slope'].flatMap((kind): Case[] => [
      { field: `${operation}.${kind}Factor`, selector: `#performance-${operation}-${kind}-factor`, bad: '0', good: '1.1', code: 'OUT_OF_RANGE' },
      { field: `${operation}.${kind}Addend`, selector: `#performance-${operation}-${kind}-addend`, bad: '1,000', good: '-20', code: 'AMBIGUOUS' },
    ]),
    { field: `${operation}.safetyFactor`, selector: `#performance-${operation}-safety-factor-custom`, bad: '3.5', good: '1.5', code: 'OUT_OF_RANGE', before: custom(operation) },
  ]),
]

describe('performance entry validation notification', () => {
  it('emits nothing for untouched empty fields, with either pressure-altitude method', async () => {
    const { view } = render()
    expect(notices()).toEqual([])
    for (const value of ['direct', 'qnh-elevation']) {
      await method(value)(view)
      expect(notices()).toEqual([])
    }
    await custom('takeoff')(view)
    expect(notices()).toEqual(expected('performance.takeoff.safetyFactor (MISSING)'))
  })

  it.each(cases)('reports rejected $field ($code) once, resolved by correction', async ({ field, selector, bad, good, code, before }) => {
    const { view } = render()
    await before?.(view)
    await view.get(selector).setValue(bad)
    expect(notices()).toEqual(expected(`performance.${field} (${code})`))
    const sourceSelector = selector.replace(/-(factor|addend)$/, '-source')
    if (sourceSelector !== selector) await view.get(sourceSelector).setValue('Synthetic source')
    await view.get(selector).setValue(good)
    expect(notices()).toEqual([])
    await view.get(selector).setValue(bad)
    expect((view.get(selector).element as HTMLInputElement).value).toBe(bad)
  })

  it.each(cases.filter(c => !c.before || c.field === 'pressureAltitude'))('is resolved by clearing $field', async ({ selector, bad, before }) => {
    const { view } = render()
    await before?.(view)
    await view.get(selector).setValue(bad)
    await view.get(selector).setValue('')
    expect(notices()).toEqual([])
  })

  it.each([
    ['#pa-qnh', '1013', 'performance.fieldElevation (MISSING)'],
    ['#pa-elevation', '100', 'performance.qnh (MISSING)'],
  ])('names the missing partner of %s until the pair is cleared', async (selector, value, message) => {
    const { view } = render()
    await pair(selector, value)(view)
    expect(notices()).toEqual(expected(message))
    await view.get(selector).setValue('')
    expect(notices()).toEqual([])
  })

  it('reports incomplete and conflicting manual corrections', async () => {
    const { view } = render()
    await view.get('#performance-takeoff-wind-factor').setValue('1.1')
    expect(notices()).toEqual(expected('performance.takeoff.windSource (MISSING)'))
    await view.get('#performance-takeoff-wind-source').setValue('Synthetic source')
    expect(notices()).toEqual([])
    await view.get('#performance-takeoff-wind-addend').setValue('10')
    expect(notices()).toEqual(expected('performance.takeoff.windAddend (INVALID_SELECTION)'))
    await view.get('#performance-takeoff-wind-addend').setValue('')
    expect(notices()).toEqual([])
  })

  it('names a missing obstacle partner until the obstacle is cleared', async () => {
    const { view, step } = render()
    await view.get('#performance-obstacle-height').setValue('50')
    expect(notices()).toEqual(expected('performance.obstacle.distance (MISSING)'))
    Object.assign(step.obstacle, { height: '', distance: '' })
    expect(notices()).toEqual([])
  })

  it('names a missing unit selection', async () => {
    const { view } = render()
    await pair('#pa-elevation', '100')(view)
    await view.get('#pa-qnh').setValue('1013')
    await view.get('#pa-qnh-unit').setValue('')
    expect(notices()).toEqual(expected('performance.qnhUnit (INVALID_SELECTION)'))
  })

  it('lists several rejected fields once each in one notification', async () => {
    const { view } = render()
    await view.get('#performance-temperature').setValue('abc')
    await view.get('#performance-takeoff-headwind').setValue('x9')
    expect(notices()).toEqual(expected('performance.temperature (NOT_A_NUMBER), performance.takeoff.headwind (NOT_A_NUMBER)'))
    expect(view.get('[data-notification="ERR-SYS-001"]').text()).toContain('performance.takeoff.headwind (NOT_A_NUMBER)')
    expect(notices()[0]!.message).not.toMatch(/abc|x9/)
  })

  it('drops entries of the inactive pressure-altitude method', async () => {
    const { view } = render()
    await method('direct')(view)
    await view.get('#pa-direct').setValue('abc')
    await method('qnh-elevation')(view)
    expect(notices()).toEqual([])
  })

  it('recomputes when the shared Weather fallback changes', async () => {
    const { view } = render()
    const weather = useWeatherInputsStore()
    weather.temperature = 'abc'
    expect(notices()).toEqual(expected('performance.temperature (NOT_A_NUMBER)'))
    await view.get('#performance-temperature').setValue('15')
    expect(notices()).toEqual([])
    await view.get('#performance-temperature').setValue('')
    weather.temperature = ''
    expect(notices()).toEqual([])
  })

  it('names every restored entry and resolves when they are restored blank', () => {
    const { step } = render()
    const restore = (text: string) => {
      step.temperature.value = text
      step.pa.restore({ ...step.pa.snapshot(), method: 'qnh-elevation', draft: { qnh: text, qnhUnit: 'hPa', elevation: text, elevationUnit: 'ft' } })
      for (const operation of ['takeoff', 'landing'] as const) {
        Object.assign(step.corrections[operation], { headwind: text, slope: text })
        Object.assign(step.safetyFactors[operation], { preset: 'custom', custom: text })
      }
      Object.assign(step.obstacle, { height: text, distance: text })
    }
    restore('abc')
    const fields = ['temperature', 'qnh', 'fieldElevation', 'takeoff.headwind', 'takeoff.slope', 'takeoff.safetyFactor', 'landing.headwind', 'landing.slope', 'landing.safetyFactor', 'obstacle.height', 'obstacle.distance']
    expect(notices()).toEqual(expected(fields.map(field => `performance.${field} (NOT_A_NUMBER)`).join(', ')))
    expect(step.temperature.value).toBe('abc')
    restore('')
    expect(notices()).toEqual(expected('performance.takeoff.safetyFactor (MISSING), performance.landing.safetyFactor (MISSING)'))
  })

  it('reports restored entries and clears on unmount', async () => {
    const { view, step } = render()
    step.pa.restore({ ...step.pa.snapshot(), method: 'direct', direct: 'abc' })
    expect(notices()).toEqual(expected('performance.pressureAltitude (NOT_A_NUMBER)'))
    expect(step.pa.direct.value).toBe('abc')
    view.unmount()
    expect(notices()).toEqual([])
  })
})
