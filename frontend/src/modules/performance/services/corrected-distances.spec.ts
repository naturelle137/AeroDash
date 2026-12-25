import { createPinia, setActivePinia } from 'pinia'
import { effectScope, reactive } from 'vue'
import { mount } from '@vue/test-utils'
import PerformanceStepPanel from '../components/PerformanceStepPanel.vue'
import { beforeEach, describe, expect, it } from 'vitest'
import { testPohAircraft } from '../../../../tests/fixtures/poh-aircraft'
import { useNotificationsStore } from '@/stores/notifications.store'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import { useWeatherInputsStore } from '@/modules/weather/stores/weather-inputs.store'
import { usePerformanceStep, type PerformanceStepContext } from '../composables/performance-step'
import { comparisonLine, type CorrectedOperationPresentation } from './corrected-distances'

beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })

// Synthetic wiring vectors on a profile that only matches the D-EBPN source scope; not POH data.
function s9Profile(registration = 'D-EBPN') {
  const profile = testPohAircraft()
  return { ...profile, registration, icaoTypeDesignator: 'P208', certificationCategories: [{ ...profile.certificationCategories[0]!, mtom: 650 }] }
}

function setup(registration?: string, surface: 'paved' | 'unpaved' | 'grass' = 'paved', save = true) {
  const context = reactive<PerformanceStepContext>({
    ready: true, notReadyReason: '', profile: s9Profile(registration), category: 'Normal', revision: '',
    takeoff: { status: 'ready', massKg: 900, origin: 'M&B' },
    landing: { status: 'ready', massKg: 900, origin: 'M&B' },
  })
  const runway = useManualRunwayStore(); runway.load()
  Object.assign(runway.draft, { icao: 'TEST', designator: '18', tora: '1000', lda: '900', fieldElevation: '100',
    surfaceType: surface, surfaceCondition: surface === 'paved' ? 'dry' : 'dry-short-grass' })
  if (save) runway.save()
  const step = usePerformanceStep(() => context)
  step.manualConfiguration.value = 's9'
  step.pa.method.value = 'direct'; step.pa.direct.value = '1000'; step.temperature.value = '10'
  return { step, runway, context }
}
const corrected = (step: ReturnType<typeof setup>['step'], index: number) => step.presentation.value.corrected[index]!

describe('corrected distances in the performance step', () => {
  it('applies the derived tailwind independently to takeoff and landing distances', () => {
    const effect = effectScope()
    effect.run(() => {
      const { step, runway } = setup()
      runway.draft.heading = '180'
      runway.draft.headingReference = 'true'
      expect(runway.save()).toBe(true)
      Object.assign(useWeatherInputsStore().wind, { windDirection: '360', windSpeed: '2', unit: 'kt' })
      useWeatherInputsStore().windReference = 'true'
      step.corrections.takeoff.slope = '0'
      step.corrections.landing.slope = '0'
      const tailwind = [corrected(step, 0), corrected(step, 1)]
      step.corrections.takeoff.headwind = '0'
      step.corrections.landing.headwind = '0'
      const calm = [corrected(step, 0), corrected(step, 1)]
      for (const index of [0, 1]) {
        const adverse = tailwind[index]!
        const baseline = calm[index]!
        if (adverse.status !== 'applied' || baseline.status !== 'applied') throw new Error('expected corrected distances')
        const number = (value: string) => Number.parseFloat(value.replaceAll(',', ''))
        expect(number(adverse.rows[0]!.corrected) - number(baseline.rows[0]!.corrected)).toBe(index === 0 ? 30 : 26)
      }
    })
    effect.stop()
  })
  it.each(['takeoff', 'landing'] as const)('honours pilot ground correction order for %s', (operation) => {
    const effect = effectScope()
    effect.run(() => {
      const { step } = setup()
      const input = step.corrections[operation]
      Object.assign(input, { headwind: '0', slope: '0', surfaceFactor: '2', surfaceSource: 'Synthetic surface', slopeAddend: '25', slopeSource: 'Synthetic slope' })
      const index = operation === 'takeoff' ? 0 : 1
      const first = corrected(step, index)
      if (first.status !== 'applied') throw new Error('expected result')
      input.groundOrder = 'slope-first'
      const second = corrected(step, index)
      if (second.status !== 'applied') throw new Error('expected result')
      const distance = (value: string) => Number.parseFloat(value.replaceAll(',', ''))
      expect(distance(second.rows[0]!.corrected) - distance(first.rows[0]!.corrected)).toBe(25)
      expect(distance(second.rows[1]!.corrected) - distance(first.rows[1]!.corrected)).toBe(25)
      expect(second.partial).toBe(true)
      expect(second.notes.join(' ')).toContain('slope then surface')
    })
    effect.stop()
  })

  it.each(['takeoff', 'landing'] as const)('honours pilot wind correction order for %s', (operation) => {
    const effect = effectScope()
    effect.run(() => {
      const { step } = setup()
      const input = step.corrections[operation]
      Object.assign(input, { headwind: '5', slope: '0', windFactor: '0.5', windSource: 'Synthetic wind', slopeAddend: '40', slopeSource: 'Synthetic slope' })
      const index = operation === 'takeoff' ? 0 : 1
      const after = corrected(step, index)
      input.windOrder = 'before-ground'
      const before = corrected(step, index)
      if (after.status !== 'applied' || before.status !== 'applied') throw new Error('expected result')
      const distance = (value: string) => Number.parseFloat(value.replaceAll(',', ''))
      // Wind scales both distances; the ground addend then adds to ground roll only, so order shifts the result by 20 m.
      expect(distance(before.rows[0]!.corrected) - distance(after.rows[0]!.corrected)).toBe(20)
      expect(distance(before.rows[1]!.corrected) - distance(after.rows[1]!.corrected)).toBe(20)
      expect(before.partial).toBe(true)
      expect(before.notes.join(' ')).toContain('before the pilot-entered ground corrections')
    })
    effect.stop()
  })

  it.each(['takeoff', 'landing'] as const)('replaces the surface rule on ground roll only for %s and invalidates it', (operation) => {
    const effect = effectScope()
    effect.run(() => {
      const { step, runway } = setup(undefined, 'unpaved')
      Object.assign(step.corrections[operation], { headwind: '0', slope: '0', surfaceFactor: '1', surfaceSource: 'Synthetic manual section 2' })
      const index = operation === 'takeoff' ? 0 : 1
      const baseline = corrected(step, index)
      if (baseline.status !== 'applied') throw new Error('expected result')
      step.corrections[operation].surfaceFactor = '1.5'
      const result = corrected(step, index)
      if (result.status !== 'applied') throw new Error('expected result')
      const number = (value: string) => Number.parseFloat(value.replaceAll(',', ''))
      const delta = number(result.rows[0]!.corrected) - number(baseline.rows[0]!.corrected)
      expect(number(result.rows[1]!.corrected) - number(baseline.rows[1]!.corrected)).toBe(delta)
      expect(result.partial).toBe(true)
      expect(result.comparison.margin).toContain('UNVERIFIED PILOT-ENTERED')
      expect(result.notes.join(' ')).toContain('Synthetic manual section 2')
      for (const invalid of ['0', '-1', 'Infinity', 'abc']) {
        step.corrections[operation].surfaceFactor = invalid
        expect(corrected(step, index).status).toBe('unavailable')
      }
      step.corrections[operation].surfaceFactor = '1.5'
      runway.draft.tora = '999'
      expect(step.corrections[operation].surfaceFactor).toBe('')
      expect(step.corrections[operation].surfaceSource).toBe('')
    })
    effect.stop()
  })

  it.each(['takeoff', 'landing'] as const)('applies a manual additive surface correction for %s', (operation) => {
    const { step, runway } = setup(undefined, 'unpaved')
    const input = step.corrections[operation]
    const index = operation === 'takeoff' ? 0 : 1
    Object.assign(input, { headwind: '0', slope: '0', surfaceFactor: '1', surfaceSource: 'Synthetic section' })
    const baseline = corrected(step, index)
    if (baseline.status !== 'applied') throw new Error('expected result')
    input.surfaceFactor = ''
    input.surfaceAddend = '25'
    const result = corrected(step, index)
    if (result.status !== 'applied') throw new Error('expected result')
    for (let i = 0; i < 2; i++) expect(Number.parseFloat(result.rows[i]!.corrected.replaceAll(',', ''))).toBe(Number.parseFloat(baseline.rows[i]!.corrected.replaceAll(',', '')) + 25)
    expect(result.rows[0]!.corrected).toContain('UNVERIFIED PILOT-ENTERED SURFACE ADDEND')
    expect(result.notes.join(' ')).toContain('Synthetic section')
    expect(result.partial).toBe(true)
    expect(result.comparison.margin).toContain('UNVERIFIED PILOT-ENTERED')
    input.surfaceFactor = '1'
    expect(corrected(step, index).status).toBe('unavailable')
    input.surfaceFactor = ''
    for (const invalid of ['abc', '-99999']) {
      input.surfaceAddend = invalid
      expect(corrected(step, index).status).toBe('unavailable')
    }
    input.surfaceAddend = '25'
    input.surfaceSource = ''
    expect(corrected(step, index).status).toBe('unavailable')
    runway.draft.tora = '999'
    expect(input.surfaceAddend).toBe('')
  })

  it.each(['D-OTHER', 'D-EBPN'])('replaces takeoff slope for %s without changing the airborne segment', (registration) => {
    const { step } = setup(registration)
    const input = step.corrections.takeoff
    Object.assign(input, { headwind: '0', slope: '2', slopeFactor: '1', slopeSource: 'Synthetic section' })
    const baseline = corrected(step, 0)
    if (baseline.status !== 'applied') throw new Error('expected result')
    input.slopeFactor = ''
    input.slopeAddend = '25'
    const result = corrected(step, 0)
    if (result.status !== 'applied') throw new Error('expected result')
    for (let i = 0; i < 2; i++) expect(Number.parseFloat(result.rows[i]!.corrected.replaceAll(',', ''))).toBe(Number.parseFloat(baseline.rows[i]!.corrected.replaceAll(',', '')) + 25)
    expect(result.partial).toBe(true)
    expect(result.comparison.margin).toContain('UNVERIFIED PILOT-ENTERED')
    expect(result.notes.join(' ')).toContain('Synthetic section')
    input.slopeFactor = '1'
    expect(corrected(step, 0).status).toBe('unavailable')
    input.slopeFactor = ''
    input.slopeSource = ''
    expect(corrected(step, 0).status).toBe('unavailable')
    input.slope = '3'
    expect(input.slopeAddend).toBe('')
  })

  it('applies a manual landing slope factor only to ground roll and clears it on condition changes', () => {
    const effect = effectScope()
    effect.run(() => {
      const { step } = setup('D-OTHER')
      Object.assign(step.corrections.landing, { headwind: '0', slope: '-2' })
      const before = corrected(step, 1)
      if (before.status !== 'applied') throw new Error('expected result')
      step.corrections.landing.slopeFactor = '1.2'
      expect(corrected(step, 1).status).toBe('unavailable')
      step.corrections.landing.slopeSource = 'Synthetic manual section 2'
      const after = corrected(step, 1)
      if (after.status !== 'applied') throw new Error('expected result')
      const roll = Number.parseFloat(before.rows[0]!.corrected.replaceAll(',', ''))
      const total = Number.parseFloat(before.rows[1]!.corrected.replaceAll(',', ''))
      expect(after.rows[0]!.corrected).toContain(`${Math.ceil(roll * 1.2)} m`)
      expect(after.rows[1]!.corrected).toContain(`${Math.ceil(total + roll * 0.2)} m`)
      expect(after.notes.join(' ')).toContain('Synthetic manual section 2')
      expect(after.partial).toBe(true)
      expect(after.comparison.margin).toContain('UNVERIFIED PILOT-ENTERED')
      step.corrections.landing.slope = '-3'
      expect(step.corrections.landing.slopeFactor).toBe('')
      expect(step.corrections.landing.slopeSource).toBe('')
    })
    effect.stop()
  })
  it('applies an additive landing slope correction only to ground roll and rejects invalid inputs', () => {
    const { step } = setup()
    const input = step.corrections.landing
    Object.assign(input, { headwind: '0', slope: '-2', slopeFactor: '1', slopeSource: 'Synthetic section' })
    const baseline = corrected(step, 1)
    if (baseline.status !== 'applied') throw new Error('expected result')
    input.slopeFactor = ''
    input.slopeAddend = '25'
    const result = corrected(step, 1)
    if (result.status !== 'applied') throw new Error('expected result')
    for (let i = 0; i < 2; i++) expect(Number.parseFloat(result.rows[i]!.corrected.replaceAll(',', ''))).toBe(Number.parseFloat(baseline.rows[i]!.corrected.replaceAll(',', '')) + 25)
    expect(result.notes.join(' ')).toContain('Synthetic section')
    expect(result.partial).toBe(true)
    expect(result.comparison.margin).toContain('UNVERIFIED PILOT-ENTERED')
    input.slopeFactor = '1'
    expect(corrected(step, 1).status).toBe('unavailable')
    input.slopeFactor = ''
    input.slopeAddend = '-99999'
    expect(corrected(step, 1).status).toBe('unavailable')
    input.slopeAddend = 'abc'
    expect(corrected(step, 1).status).toBe('unavailable')
    input.slopeAddend = '25'
    input.slopeSource = ''
    expect(corrected(step, 1).status).toBe('unavailable')
    input.slope = '-3'
    expect(input.slopeAddend).toBe('')
  })

  it.each(['takeoff', 'landing'] as const)('applies a pilot-entered whole-distance wind multiplier for %s and clears it on changed conditions', (operation) => {
    const effect = effectScope()
    effect.run(() => {
      const { step } = setup('D-OTHER')
      Object.assign(step.corrections[operation], { headwind: '-5', slope: '0' })
      const index = operation === 'takeoff' ? 0 : 1
      const before = corrected(step, index)
      if (before.status !== 'applied') throw new Error('expected result')
      step.corrections[operation].windFactor = '1.2'
      expect(corrected(step, index).status).toBe('unavailable')
      step.corrections[operation].windSource = 'Synthetic manual, section 1'
      const after = corrected(step, index)
      if (after.status !== 'applied') throw new Error('expected result')
      expect(after.rows.map(row => row.corrected)).toEqual(before.rows.map(row => `${Math.ceil(Number.parseFloat(row.corrected.replaceAll(',', '')) * 1.2)} m [UNVERIFIED PILOT-ENTERED WIND FACTOR]`))
      expect(after.notes.join(' ')).toContain('Synthetic manual, section 1')
      expect(after.partial).toBe(true)
      expect(after.comparison.margin).toContain('UNVERIFIED PILOT-ENTERED')
      step.corrections[operation].headwind = '-6'
      expect(step.corrections[operation].windFactor).toBe('')
      expect(step.corrections[operation].windSource).toBe('')
    })
    effect.stop()
  })

  it.each(['takeoff', 'landing'] as const)('applies an additive wind correction for %s and invalidates it', (operation) => {
    const { step } = setup()
    const input = step.corrections[operation]
    Object.assign(input, { headwind: '-2', slope: '0', windFactor: '1', windSource: 'Synthetic section' })
    const index = operation === 'takeoff' ? 0 : 1
    const baseline = corrected(step, index)
    if (baseline.status !== 'applied') throw new Error('expected result')
    input.windFactor = ''
    input.windAddend = '25'
    const result = corrected(step, index)
    if (result.status !== 'applied') throw new Error('expected result')
    for (let i = 0; i < 2; i++) {
      expect(Number.parseFloat(result.rows[i]!.corrected.replaceAll(',', ''))).toBe(Number.parseFloat(baseline.rows[i]!.corrected.replaceAll(',', '')) + 25)
    }
    expect(result.notes.join(' ')).toContain('Synthetic section')
    expect(result.partial).toBe(true)
    expect(result.comparison.margin).toContain('UNVERIFIED PILOT-ENTERED')
    input.windFactor = '1'
    expect(corrected(step, index).status).toBe('unavailable')
    input.windFactor = ''
    input.windAddend = '-99999'
    expect(corrected(step, index).status).toBe('unavailable')
    input.headwind = '-3'
    expect(input.windAddend).toBe('')
    expect(input.windSource).toBe('')
  })

  it('replaces the built-in wind rule without applying it twice', () => {
    const { step } = setup()
    Object.assign(step.corrections.takeoff, { headwind: '-2', slope: '0', windFactor: '1', windSource: 'Synthetic section' })
    const withManualWind = corrected(step, 0)
    if (withManualWind.status !== 'applied') throw new Error('expected result')
    expect(withManualWind.rows[0]!.corrected).toBe('198 m [UNVERIFIED PILOT-ENTERED WIND FACTOR]')
    expect(withManualWind.safetyFactor).toContain('1.10')
    expect(withManualWind.partial).toBe(true)
  })

  it('replaces the built-in landing slope rule without applying it twice', () => {
    const { step } = setup()
    Object.assign(step.corrections.landing, { headwind: '0', slope: '-2', slopeFactor: '1', slopeSource: 'Synthetic section' })
    const result = corrected(step, 1)
    if (result.status !== 'applied') throw new Error('expected result')
    expect(result.rows[0]!.corrected).toBe('378 m [UNVERIFIED PILOT-ENTERED SLOPE FACTOR]')
    expect(result.partial).toBe(true)
  })

  it('clears the manual selection when the profile changes', () => {
    const effect = effectScope()
    effect.run(() => {
      const { step, context } = setup()
      Object.assign(step.corrections.takeoff, { headwind: '0', slope: '0' })
      expect(corrected(step, 0).status).toBe('applied')
      context.profile = s9Profile('D-OTHER')
      expect(step.manualConfiguration.value).toBe('')
      expect(corrected(step, 0)).toMatchObject({ status: 'applied', partial: true, source: 'No applicable wind, surface or slope correction source' })
    })
    effect.stop()
  })

  it('stays uncorrected until wind and slope are entered; empty is never zero', () => {
    const effect = effectScope()
    effect.run(() => {
      const { step } = setup()
      expect(corrected(step, 0)).toMatchObject({ operation: 'takeoff', status: 'unavailable' })
      expect((corrected(step, 0) as { reason: string }).reason).toContain('headwind component')
      expect((corrected(step, 0) as { reason: string }).reason).toContain('runway slope')
      step.corrections.takeoff.headwind = '0'
      expect((corrected(step, 0) as { reason: string }).reason).toContain('runway slope')
      step.corrections.takeoff.slope = 'abc'
      expect(corrected(step, 0).status).toBe('unavailable')
      step.corrections.takeoff.slope = '100'
      expect(corrected(step, 0).status).toBe('unavailable')
    })
    effect.stop()
  })

  it.each(['takeoff', 'landing'] as const)('reports required corrections and a selected empty factor for %s', (operation) => {
    const effect = effectScope()
    effect.run(() => {
      const { step } = setup()
      for (const op of ['takeoff', 'landing'] as const) Object.assign(step.corrections[op], { headwind: '0', slope: '0' })
      const notice = () => useNotificationsStore().byModule.performance.find(n => n.id === 'ERR-SYS-001')?.message ?? ''
      const index = operation === 'takeoff' ? 0 : 1
      for (const field of ['headwind', 'slope'] as const) {
        step.corrections[operation][field] = ''
        expect(notice()).toContain(`performance.${operation}.${field} (MISSING)`)
        expect(corrected(step, index).status).toBe('unavailable')
        step.corrections[operation][field] = '0'
        expect(notice()).not.toContain(`performance.${operation}.${field}`)
      }
      step.safetyFactors[operation].preset = 'custom'
      expect(notice()).toContain(`performance.${operation}.safetyFactor (MISSING)`)
      expect(corrected(step, index).status).toBe('unavailable')
      step.safetyFactors[operation].custom = '1.5'
      expect(notice()).not.toContain(`performance.${operation}.safetyFactor`)
      expect(corrected(step, index).status).toBe('applied')
    })
    effect.stop()
  })

  it.each(['takeoff', 'landing'] as const)('names the %s correction that leaves no valid distance, until corrected', (operation) => {
    const effect = effectScope()
    effect.run(() => {
      const { step } = setup()
      for (const op of ['takeoff', 'landing'] as const) Object.assign(step.corrections[op], { headwind: '0', slope: '0' })
      const index = operation === 'takeoff' ? 0 : 1
      const published = () => useNotificationsStore().forModules(['performance']).filter(n => n.id === 'ERR-SYS-001').map(n => n.message)
      const input = step.corrections[operation]
      for (const [kind, key, bad] of (['wind', 'surface', 'slope'] as const).flatMap(kind => [[kind, 'Addend', '-99999'], [kind, 'Factor', `0.${'0'.repeat(330)}1`]] as const)) {
        Object.assign(input, { [`${kind}${key}`]: bad, [`${kind}Source`]: 'Synthetic section' })
        expect(corrected(step, index).status).toBe('unavailable')
        expect(published()).toEqual([`Invalid input: performance.${operation}.${kind}${key} (OUT_OF_RANGE)`])
        Object.assign(input, { [`${kind}${key}`]: '', [`${kind}Source`]: '' })
        expect(published()).toEqual([])
        expect(corrected(step, index).status).toBe('applied')
      }
      Object.assign(input, { windAddend: '-99999', windSource: 'Synthetic section', windOrder: 'before-ground' })
      expect(published()).toEqual([`Invalid input: performance.${operation}.windAddend (OUT_OF_RANGE)`])
      input.windAddend = '10'
      expect(published()).toEqual([])
    })
    effect.stop()
  })

  it('publishes validation beside other Performance notices and withdraws only the error', () => {
    const effect = effectScope()
    effect.run(() => {
      const { step } = setup()
      const ids = () => useNotificationsStore().forModules(['performance']).map(n => n.id)
      for (const op of ['takeoff', 'landing'] as const) Object.assign(step.corrections[op], { headwind: '0', slope: '0' })
      const others = ids()
      expect(others).not.toContain('ERR-SYS-001')
      step.corrections.takeoff.headwind = 'abc'
      expect(ids()).toContain('ERR-SYS-001')
      step.corrections.takeoff.headwind = '0'
      expect(ids()).toEqual(others)
    })
    effect.stop()
    expect(useNotificationsStore().forModules(['performance'])).toEqual([])
  })

  it.each(['takeoff', 'landing'] as const)('identifies unapplied inputs for %s', (operation) => {
    const effect = effectScope()
    effect.run(() => {
      const { step } = setup('D-OTHER')
      Object.assign(step.corrections[operation], { headwind: '-5', slope: '2' })
      const item = corrected(step, operation === 'takeoff' ? 0 : 1)
      if (item.status !== 'applied') throw new Error('expected partial result')
      expect(item.partial).toBe(true)
      expect(item.notes.join(' ')).toContain('Wind component -5 kt was not applied')
      expect(item.notes.join(' ')).toContain('Runway slope 2 % was not applied')
      expect(item.notes.join(' ')).toContain('surface')
      expect(item.comparison.margin).toBe('Not available')
      const initial = item.rows[0]!.factored
      step.safetyFactors[operation].preset = 'custom'
      step.safetyFactors[operation].custom = '2'
      const updated = corrected(step, operation === 'takeoff' ? 0 : 1)
      if (updated.status !== 'applied') throw new Error('expected partial result')
      expect(updated.rows[0]!.factored).not.toBe(initial)
      expect(updated.rows[0]!.factored).toBe(`${operation === 'takeoff' ? 440 : 840} m`)
    })
    effect.stop()
  })

  it('identifies zero and invalid entries when the correction source is unavailable', () => {
    const { step } = setup('D-OTHER')
    Object.assign(step.corrections.landing, { headwind: '0', slope: 'abc' })
    const item = corrected(step, 1)
    if (item.status !== 'unavailable') throw new Error('expected unavailable')
    expect(item.reason).toContain('Wind component 0 kt was not applied')
    expect(item.reason).toContain('Runway slope abc % was not applied')
  })

  it.each(['takeoff', 'landing'] as const)('applies available manual corrections with missing surface for %s', (operation) => {
    const { step, runway } = setup()
    runway.draft.surfaceCondition = 'wet'; runway.save()
    Object.assign(step.corrections[operation], { headwind: '-2', slope: operation === 'takeoff' ? '1' : '-1' })
    const item = corrected(step, operation === 'takeoff' ? 0 : 1)
    if (item.status !== 'applied') throw new Error('expected partial result')
    expect(item.partial).toBe(true)
    expect(item.notes.join(' ')).toContain('no applicable correction applied for surface')
    expect(item.comparison.margin).toBe('Not available')
    const roll = operation === 'takeoff' ? 220 * 1.07 + 30 : 420 * 1.03 + 26
    expect(item.rows[0]!.corrected).toBe(`${Math.ceil(roll)} m`)
    expect(item.rows[0]!.factored).toBe(`${Math.ceil(roll * (operation === 'takeoff' ? 1.1 : 1.67))} m`)
  })

  const omissionCase = (operation: 'takeoff' | 'landing', slope: string, check: (item: Extract<CorrectedOperationPresentation, { status: 'applied' }>) => void) => {
    const effect = effectScope()
    effect.run(() => {
      const { step, runway } = setup('D-OTHER')
      Object.assign(step.corrections[operation], { headwind: '5', slope })
      const index = operation === 'takeoff' ? 0 : 1
      const item = corrected(step, index)
      if (item.status !== 'applied') throw new Error('expected applied')
      expect(item.partial).toBe(true)
      expect(item.comparison.summary).not.toMatch(/fits|Do not use this comparison/)
      expect(item.notes.join(' ')).toContain('Wind component 5 kt was not applied')
      expect(item.notes.join(' ')).toContain(`Runway slope ${slope} % was not applied`)
      check(item)
      Object.assign(runway.draft, { tora: '100', lda: '100' }); runway.save()
      const short = corrected(step, index)
      if (short.status !== 'applied') throw new Error('expected applied')
      expect(short.comparison.status).toBe('insufficient')
    })
    effect.stop()
  }

  it('shows the takeoff comparison and names the benefits it did not credit', () => {
    omissionCase('takeoff', '-1', (item) => {
      expect(item.comparison.status).toBe('sufficient')
      expect(item.comparison.uncredited).toEqual(expect.arrayContaining(['headwind not credited', 'favourable slope not credited']))
      expect(comparisonLine(item.comparison)).toMatch(/Required [\d,]+ m .*difference \+[\d,.]+ m.*headwind not credited/)
    })
  })

  it('withholds the landing comparison and names the single missing slope correction', () => {
    omissionCase('landing', '-1', (item) => {
      expect(item.comparison.status).toBe('unavailable')
      expect(item.comparison.summary).toContain('Comparison withheld: slope correction missing')
      expect(comparisonLine(item.comparison)).toBe('')
    })
  })

  it('withholds the comparison for a tailwind without a source and names where to enter it', () => {
    const effect = effectScope()
    effect.run(() => {
      const { step, runway } = setup('D-OTHER')
      Object.assign(step.corrections.landing, { headwind: '-5', slope: '0' })
      Object.assign(runway.draft, { tora: '5000', lda: '5000' }); runway.save()
      const item = corrected(step, 1)
      if (item.status !== 'applied') throw new Error('expected applied')
      expect(item.comparison.status).toBe('unavailable')
      expect(item.comparison.summary).toContain('tailwind correction missing — enter the POH tailwind correction')
    })
    effect.stop()
  })

  it.each(['takeoff', 'landing'] as const)('an entered headwind never yields less comparison than 0 kt for %s', (operation) => {
    const effect = effectScope()
    effect.run(() => {
      const { step } = setup('D-OTHER')
      const index = operation === 'takeoff' ? 0 : 1
      Object.assign(step.corrections[operation], { headwind: '0', slope: '0' })
      const calm = corrected(step, index)
      Object.assign(step.corrections[operation], { headwind: '12', slope: '0' })
      const windy = corrected(step, index)
      if (calm.status !== 'applied' || windy.status !== 'applied') throw new Error('expected applied')
      expect(calm.comparison.status).not.toBe('unavailable')
      expect(windy.comparison.status).toBe(calm.comparison.status)
      expect(windy.comparison.difference).toBe(calm.comparison.difference)
      expect(windy.comparison.uncredited).toContain('headwind not credited')
    })
    effect.stop()
  })

  it('applies the manual rules to the raw table distance with source provenance', () => {
    const effect = effectScope()
    effect.run(() => {
      const { step } = setup()
      expect(step.presentation.value.groups[0]!.rows[0]!.value).toBe('220.0 m')
      Object.assign(step.corrections.takeoff, { headwind: '-2', slope: '1' })
      const item = corrected(step, 0)
      if (item.status !== 'applied') throw new Error('expected applied')
      // roll 220 → paved ×0.9 → slope ×1.07 → +30 m tailwind, × 1.10; over 50 ft keeps the airborne part.
      const roll = 220 * 0.9 * 1.07 + 30
      expect(item.rows[0]!.factored).toBe(`${Math.ceil(roll * 1.1)} m`)
      expect(item.rows[0]!.raw).toBe('220.0 m')
      expect(item.source).toContain('Revision 18')
      expect(item.notes.join(' ')).toContain('in-service factor')
      // The raw group is untouched.
      expect(step.presentation.value.groups[0]!.rows[0]!.value).toBe('220.0 m')
    })
    effect.stop()
  })

  describe('FSM 3/75 estimate without an aircraft manual rule set', () => {
    // Synthetic profile outside every manual scope; arithmetic wiring only.
    function fsmSetup(surface: 'paved' | 'unpaved' | 'grass' = 'unpaved', condition = 'dry-short-grass') {
      const { step, runway, context } = setup('D-TEST', surface)
      context.profile = { ...testPohAircraft(), registration: 'D-TEST' }
      Object.assign(runway.draft, { surfaceType: surface, surfaceCondition: condition }); runway.save()
      return { step, runway, context }
    }

    it('estimates take-off slope and grass on the ground roll, marked ESTIMATED', () => {
      const effect = effectScope()
      effect.run(() => {
        const { step } = fsmSetup()
        Object.assign(step.corrections.takeoff, { headwind: '0', slope: '2' })
        const item = corrected(step, 0)
        if (item.status !== 'applied') throw new Error('expected applied')
        // roll 220 → slope ×1.2 → grass ×1.2 → × regulatory baseline 1.25 (no manual factor).
        expect(item.rows[0]!.corrected).toBe(`${Math.ceil(220 * 1.2 * 1.2)} m ESTIMATED (FSM 3/75)`)
        expect(item.rows[0]!.factored).toBe(`${Math.ceil(220 * 1.2 * 1.2 * 1.25)} m ESTIMATED (FSM 3/75)`)
        expect(item.rows[0]!.raw).toBe('220.0 m')
        expect(item.comparison.required).toContain('ESTIMATED (FSM 3/75)')
        expect(item.partial).toBe(false)
        expect(item.comparison.summary).not.toContain('partially corrected distances')
        expect(item.safetyFactor).toContain('no manual factor')
        expect(item.notes.join(' ')).toContain('not validated by it')
        expect(item.notes.join(' ')).toContain('supplies no wind correction')
        expect(item.notes.join(' ')).toContain('can understate that surcharge')
      })
      effect.stop()
    })

    it.each([['long-grass', 1.2 * 1.2], ['damaged-turf', 1.2 * 1.1]] as const)('estimates %s with slope first and the disclosure', (condition, factor) => {
      const effect = effectScope()
      effect.run(() => {
        const { step } = fsmSetup('unpaved', condition)
        Object.assign(step.corrections.takeoff, { headwind: '0', slope: '2' })
        const item = corrected(step, 0)
        if (item.status !== 'applied') throw new Error('expected applied')
        expect(item.rows[0]!.corrected).toBe(`${Math.ceil(220 * 1.2 * factor)} m ESTIMATED (FSM 3/75)`)
        expect(item.partial).toBe(false)
        expect(item.notes.join(' ')).toContain('can understate that surcharge')
      })
      effect.stop()
    })

    describe('paved snow with explicit type and depth', () => {
      const saveSnow = (runway: ReturnType<typeof fsmSetup>['runway'], snowType: string, surfaceDepthCm: string) => {
        Object.assign(runway.draft, { surfaceCondition: 'snow', snowType, surfaceDepthCm }); runway.save()
      }
      it('applies row 6b or 6c on the ground roll and withdraws on edit or out-of-range depth', () => {
        const effect = effectScope()
        effect.run(() => {
          const { step, runway } = fsmSetup('paved', 'dry')
          Object.assign(step.corrections.takeoff, { headwind: '0', slope: '2' })
          saveSnow(runway, 'normal-moist', '5')
          const moist = corrected(step, 0)
          if (moist.status !== 'applied') throw new Error('expected applied')
          expect(moist.rows[0]!.corrected).toBe(`${Math.ceil(220 * 1.2 * 1.5)} m ESTIMATED (FSM 3/75)`)
          expect(moist.notes.join(' ')).toContain('6b (normal / moist snow, maximum 5 cm): +50 %')
          runway.draft.snowType = 'powder'
          expect(corrected(step, 0).status).toBe('unavailable')
          saveSnow(runway, 'powder', '8')
          const powder = corrected(step, 0)
          if (powder.status !== 'applied') throw new Error('expected applied')
          expect(powder.rows[0]!.corrected).toBe(`${Math.ceil(220 * 1.2 * 1.25)} m ESTIMATED (FSM 3/75)`)
          saveSnow(runway, 'normal-moist', '8')
          const deep = corrected(step, 0)
          if (deep.status !== 'applied') throw new Error('expected applied')
          expect(deep.rows[0]!.corrected).toBe(`${Math.ceil(220 * 1.2)} m ESTIMATED (FSM 3/75)`)
          expect(deep.partial).toBe(true)
          expect(deep.notes.join(' ')).toContain('snow correction was not applied')
          saveSnow(runway, '', '3')
          const untyped = corrected(step, 0)
          expect(untyped.status === 'applied' && untyped.notes.join(' ')).toContain('no type')
        })
        effect.stop()
      })
    })

    describe('grass snow with explicit type and depth', () => {
      const saveSnow = (runway: ReturnType<typeof fsmSetup>['runway'], snowType: string, surfaceDepthCm: string) => {
        Object.assign(runway.draft, { surfaceCondition: 'snow-ice', snowType, surfaceDepthCm }); runway.save()
      }
      it('compounds 5a with 6b or 6c, discloses ice or deeper snow and withdraws on any change', () => {
        const effect = effectScope()
        effect.run(() => {
          const { step, runway } = fsmSetup('grass', 'dry-short-grass')
          Object.assign(step.corrections.takeoff, { headwind: '0', slope: '2' })
          saveSnow(runway, 'normal-moist', '5')
          const moist = corrected(step, 0)
          if (moist.status !== 'applied') throw new Error('expected applied')
          expect(moist.rows[0]!.corrected).toBe(`${Math.ceil(220 * 1.2 * 1.2 * 1.5)} m ESTIMATED (FSM 3/75)`)
          expect(moist.notes.join(' ')).toContain('rows 5a (grass): +20 % then 6b (normal / moist snow, maximum 5 cm): +50 %')
          const declaration = step.presentation.value.runway
          expect(declaration.status === 'declared' && declaration.rows.find((row) => row.label === 'Surface')?.value).toContain('Grass · Snow / ice · normal / moist snow · depth 5 cm (pilot-entered)')
          runway.draft.surfaceDepthCm = '4'
          expect(corrected(step, 0).status).toBe('unavailable')
          saveSnow(runway, 'powder', '8')
          const powder = corrected(step, 0)
          expect(powder.status === 'applied' && powder.rows[0]!.corrected).toBe(`${Math.ceil(220 * 1.2 * 1.2 * 1.25)} m ESTIMATED (FSM 3/75)`)
          for (const [snowType, depth] of [['', '3'], ['normal-moist', '8'], ['powder', '']] as const) {
            saveSnow(runway, snowType, depth)
            const item = corrected(step, 0)
            if (item.status !== 'applied') throw new Error('expected applied')
            expect(item.partial).toBe(true)
            expect(item.rows[0]!.corrected).toBe(`${Math.ceil(220 * 1.2)} m ESTIMATED (FSM 3/75)`)
            expect(item.notes.join(' ')).toContain('The grass snow correction was not applied')
          }
          saveSnow(runway, 'powder', '8')
          runway.draft.surfaceType = 'unpaved'
          expect(runway.draft).toMatchObject({ surfaceCondition: 'snow-ice', snowType: '', surfaceDepthCm: '' })
          expect(corrected(step, 0).status).toBe('unavailable')
          runway.save()
          const unpaved = corrected(step, 0)
          expect(unpaved.status === 'applied' && unpaved.notes.join(' ')).toContain('no applicable correction applied for surface')
        })
        effect.stop()
      })
    })

    describe('damp grass with explicit confirmation', () => {
      const saveDamp = (runway: ReturnType<typeof fsmSetup>['runway'], confirmed: boolean, surfaceCondition = 'wet-grass') => {
        Object.assign(runway.draft, { surfaceCondition, surfaceDampConfirmed: confirmed }); runway.save()
      }
      it('applies 5a then 5b after slope, marks it estimated and withdraws on edit, condition or surface change', () => {
        const effect = effectScope()
        effect.run(() => {
          const { step, runway } = fsmSetup('unpaved', 'dry-short-grass')
          Object.assign(runway.draft, { surfaceType: 'grass' })
          saveDamp(runway, false)
          Object.assign(step.corrections.takeoff, { headwind: '0', slope: '2' })
          const unconfirmed = corrected(step, 0)
          if (unconfirmed.status !== 'applied') throw new Error('expected applied')
          expect(unconfirmed.rows[0]!.corrected).toBe(`${Math.ceil(220 * 1.2)} m ESTIMATED (FSM 3/75)`)
          expect(unconfirmed.partial).toBe(true)
          expect(unconfirmed.notes.join(' ')).toContain('wet grass correction was not applied')
          saveDamp(runway, true)
          const item = corrected(step, 0)
          if (item.status !== 'applied') throw new Error('expected applied')
          expect(item.rows[0]!.corrected).toBe(`${Math.ceil(220 * 1.2 * 1.2 * 1.1)} m ESTIMATED (FSM 3/75)`)
          expect(item.notes.join(' ')).toContain('rows 5a and 5b')
          runway.draft.surfaceDampConfirmed = false
          expect(corrected(step, 0).status).toBe('unavailable')
          runway.save()
          // Changing the condition withdraws the confirmation; returning to Wet needs a new one.
          Object.assign(runway.draft, { surfaceCondition: 'dry-short-grass' })
          expect(runway.draft.surfaceDampConfirmed).toBe(false)
          saveDamp(runway, true)
          Object.assign(runway.draft, { surfaceCondition: 'long-grass' })
          Object.assign(runway.draft, { surfaceCondition: 'wet-grass' })
          expect(runway.draft.surfaceDampConfirmed).toBe(false)
        })
        effect.stop()
      })
      it('keeps landing unchanged and a pilot surface correction in precedence', () => {
        const effect = effectScope()
        effect.run(() => {
          const { step, runway } = fsmSetup('unpaved', 'dry-short-grass')
          Object.assign(runway.draft, { surfaceType: 'grass' })
          saveDamp(runway, true)
          Object.assign(step.corrections.takeoff, { headwind: '0', slope: '0', surfaceFactor: '1.5', surfaceSource: 'Synthetic section' })
          const item = corrected(step, 0)
          if (item.status !== 'applied') throw new Error('expected applied')
          expect(item.rows[0]!.corrected).toContain(`${Math.ceil(220 * 1.5)} m`)
          expect(item.notes.join(' ')).not.toContain('rows 5a and 5b')
          Object.assign(step.corrections.landing, { headwind: '0', slope: '0' })
          const landing = corrected(step, 1)
          expect(landing.status === 'applied' && landing.rows[0]!.corrected).not.toContain('FSM')
        })
        effect.stop()
      })
    })

    describe('paved standing water and slush with explicit depth', () => {
      const saveDepth = (runway: ReturnType<typeof fsmSetup>['runway'], surfaceDepthCm: string, surfaceCondition = 'standing-water') => {
        Object.assign(runway.draft, { surfaceCondition, surfaceDepthCm, snowType: '' }); runway.save()
      }
      it.each(['standing-water', 'slush'])('applies +30 %% on the ground roll of %s for a saved depth and invalidates on edit', (condition) => {
        const effect = effectScope()
        effect.run(() => {
          const { step, runway } = fsmSetup('paved', 'dry')
          saveDepth(runway, '1', condition)
          Object.assign(step.corrections.takeoff, { headwind: '0', slope: '2' })
          const item = corrected(step, 0)
          if (item.status !== 'applied') throw new Error('expected applied')
          expect(item.rows[0]!.corrected).toBe(`${Math.ceil(220 * 1.2 * 1.3)} m ESTIMATED (FSM 3/75)`)
          expect(item.notes.join(' ')).toContain('pilot-entered depth of 1 cm')
          // Depth edit without saving withdraws the declaration and its result.
          runway.draft.surfaceDepthCm = '0.5'
          expect(corrected(step, 0).status).toBe('unavailable')
          runway.save()
          expect(corrected(step, 0).status).toBe('applied')
          saveDepth(runway, '1.5', condition)
          const deep = corrected(step, 0)
          if (deep.status !== 'applied') throw new Error('expected applied')
          // Only the FSM slope row remains; the 30 % surface row is withdrawn.
          expect(deep.rows[0]!.corrected).toBe(`${Math.ceil(220 * 1.2)} m ESTIMATED (FSM 3/75)`)
          expect(deep.partial).toBe(true)
          expect(deep.notes.join(' ')).toContain('and 1.5 cm was entered')
        })
        effect.stop()
      })
      it('leaves the fallback unapplied and disclosed without a depth', () => {
        const effect = effectScope()
        effect.run(() => {
          const { step, runway } = fsmSetup('paved', 'dry')
          saveDepth(runway, '')
          Object.assign(step.corrections.takeoff, { headwind: '0', slope: '0' })
          const item = corrected(step, 0)
          if (item.status !== 'applied') throw new Error('expected applied')
          expect(item.rows[0]!.corrected).toBe('220 m ESTIMATED (FSM 3/75)')
          expect(item.partial).toBe(true)
          expect(item.notes.join(' ')).toContain('none was entered')
        })
        effect.stop()
      })
      it('keeps landing unchanged and a pilot surface correction in precedence', () => {
        const effect = effectScope()
        effect.run(() => {
          const { step, runway } = fsmSetup('paved', 'dry')
          saveDepth(runway, '1')
          Object.assign(step.corrections.takeoff, { headwind: '0', slope: '0', surfaceFactor: '1.5', surfaceSource: 'Synthetic section' })
          const item = corrected(step, 0)
          if (item.status !== 'applied') throw new Error('expected applied')
          expect(item.rows[0]!.corrected).toContain(`${Math.ceil(220 * 1.5)} m`)
          expect(item.rows[0]!.corrected).not.toContain('220 m ESTIMATED')
          expect(item.notes.join(' ')).not.toContain('row 6a')
          Object.assign(step.corrections.landing, { headwind: '0', slope: '0' })
          const landing = corrected(step, 1)
          expect(landing.status === 'applied' && landing.rows[0]!.corrected).not.toContain('FSM')
        })
        effect.stop()
      })
    })

    it('lets a pilot-entered surface correction replace the FSM long-grass row', () => {
      const effect = effectScope()
      effect.run(() => {
        const { step } = fsmSetup('unpaved', 'long-grass')
        Object.assign(step.corrections.takeoff, { headwind: '0', slope: '0', surfaceFactor: '1.5', surfaceSource: 'Synthetic section' })
        const item = corrected(step, 0)
        if (item.status !== 'applied') throw new Error('expected applied')
        // Pilot surface factor replaces the FSM surcharge (not 1.2 × 1.2); slope stays an FSM estimate.
        expect(item.rows[0]!.corrected).toContain(`${Math.ceil(220 * 1.5)} m`)
        expect(item.rows[0]!.corrected).toContain('PILOT-ENTERED SURFACE FACTOR')
      })
      effect.stop()
    })

    it.each(['TakeoffRoll', 'TakeoffDistance50ft'] as const)('retains extrapolated and CAA-estimated provenance with FSM when %s is missing', (phase) => {
      const effect = effectScope()
      effect.run(() => {
        const { step, runway, context } = fsmSetup()
        context.profile!.performanceProfiles = context.profile!.performanceProfiles!.filter(table => table.flightPhase !== phase)
        context.takeoff = { status: 'ready', massKg: 1050, origin: 'M&B' }
        Object.assign(step.corrections.takeoff, { headwind: '0', slope: '2' })
        Object.assign(runway.draft, { tora: '100', toda: '5000' }); runway.save()
        expect(corrected(step, 0).status).toBe('unavailable')
        step.extrapolationAcknowledged.value = true
        const item = corrected(step, 0)
        if (item.status !== 'applied') throw new Error('expected applied')
        const extrapolated = 'ESTIMATED — EXTRAPOLATED (+20 % penalty)'
        const caa = 'ESTIMATED (CAA SSL 07)'
        const fsm = 'ESTIMATED (FSM 3/75)'
        for (const row of item.rows) for (const value of [row.corrected, row.factored]) {
          expect(value).toContain(extrapolated)
          expect(value).toContain(fsm)
        }
        for (const value of [item.rows[1]!.corrected, item.rows[1]!.factored, item.comparison.required, item.comparison.margin]) {
          expect(value).toContain(extrapolated)
          expect(value).toContain(caa)
          expect(value).toContain(fsm)
        }
        for (const value of [item.rows[0]!.corrected, item.rows[0]!.factored, item.comparison.summary]) {
          expect(value.includes(caa)).toBe(phase === 'TakeoffRoll')
          expect(value).toContain(extrapolated)
          expect(value).toContain(fsm)
        }
      })
      effect.stop()
    })

    it('applies available estimates while identifying unsupported tailwind and surface', () => {
      const effect = effectScope()
      effect.run(() => {
        const { step, runway } = fsmSetup()
        Object.assign(step.corrections.landing, { headwind: '0', slope: '1' })
        const landing = corrected(step, 1)
        if (landing.status !== 'applied') throw new Error('expected partial landing result')
        expect(landing.partial).toBe(true)
        expect(landing.notes.join(' ')).toContain('Runway slope 1 % was not applied')
        Object.assign(step.corrections.takeoff, { headwind: '-3', slope: '1' })
        const tail = corrected(step, 0)
        if (tail.status !== 'applied') throw new Error('expected partial estimate')
        expect(tail.partial).toBe(true)
        expect(tail.rows[0]!.corrected).toBe(`${Math.ceil(220 * 1.1 * 1.2)} m ESTIMATED (FSM 3/75)`)
        expect(tail.notes.join(' ')).toContain('no applicable correction applied for wind')
        expect(tail.comparison.status).toBe('unavailable')
        step.corrections.takeoff.headwind = '0'
        runway.draft.surfaceCondition = 'wet-soft-ground'; runway.save()
        const surface = corrected(step, 0)
        if (surface.status !== 'applied') throw new Error('expected partial estimate')
        expect(surface.rows[0]!.corrected).toBe(`${Math.ceil(220 * 1.1)} m ESTIMATED (FSM 3/75)`)
        expect(surface.notes.join(' ')).toContain('no applicable correction applied for surface')
        expect(surface.comparison.margin).toBe('Not available')
      })
      effect.stop()
    })

    it('does not credit headwind or downhill slope and marks the result partial', () => {
      const effect = effectScope()
      effect.run(() => {
        const { step } = fsmSetup('paved', 'dry')
        Object.assign(step.corrections.takeoff, { headwind: '8', slope: '-1' })
        const item = corrected(step, 0)
        if (item.status !== 'applied') throw new Error('expected applied')
        expect(item.partial).toBe(true)
        expect(item.comparison.status).toBe('sufficient')
        expect(item.comparison.uncredited).toHaveLength(2)
        expect(item.comparison.required).toContain('ESTIMATED (FSM 3/75)')
        expect(item.rows[0]!.corrected).toBe('220 m ESTIMATED (FSM 3/75)')
        expect(item.notes.join(' ')).toContain('Headwind is not credited')
        expect(item.notes.join(' ')).toContain('Favourable slope is not credited')
      })
      effect.stop()
    })
  })

  it('reports not-credited headwind and keeps landing independent of takeoff inputs', () => {
    const effect = effectScope()
    effect.run(() => {
      const { step } = setup('D-EBPN', 'unpaved')
      Object.assign(step.corrections.landing, { headwind: '10', slope: '-2' })
      expect(corrected(step, 0).status).toBe('unavailable')
      const landing = corrected(step, 1)
      if (landing.status !== 'applied') throw new Error('expected applied')
      expect(landing.notes.join(' ')).toContain('Headwind is not credited')
      expect(landing.notes.join(' ')).toContain('650 kg only')
      expect(step.presentation.value.inputs).toContainEqual({ label: 'Landing headwind component', value: '10 kt (pilot-entered override)' })
    })
    effect.stop()
  })

  it.each([
    ['an unsaved runway', () => setup('D-EBPN', 'paved', false), 'Save the manual runway'],
  ])('refuses correction for %s', (_name, build, message) => {
    const effect = effectScope()
    effect.run(() => {
      const { step } = build()
      Object.assign(step.corrections.takeoff, { headwind: '0', slope: '0' })
      const item = corrected(step, 0)
      expect(item.status).toBe('unavailable')
      expect((item as { reason: string }).reason).toContain(message)
    })
    effect.stop()
  })

  it('removes a corrected result when a condition changes', () => {
    const effect = effectScope()
    effect.run(() => {
      const { step } = setup()
      Object.assign(step.corrections.takeoff, { headwind: '0', slope: '0' })
      expect(corrected(step, 0).status).toBe('applied')
      step.corrections.takeoff.headwind = ''
      expect(corrected(step, 0).status).toBe('unavailable')
    })
    effect.stop()
  })

  it('blocks a previously saved runway if storage reports an error', () => {
    const effect = effectScope()
    effect.run(() => {
      const { step, runway } = setup()
      Object.assign(step.corrections.takeoff, { headwind: '0', slope: '0' })
      expect(corrected(step, 0).status).toBe('applied')
      runway.storageError = 'Storage unavailable'
      expect(corrected(step, 0).status).toBe('unavailable')
      expect(step.presentation.value.runway.status).toBe('unavailable')
    })
    effect.stop()
  })

  it('invalidates the comparison on a surface edit and marks an unsupported saved condition incomplete', () => {
    const effect = effectScope()
    effect.run(() => {
      const { step, runway } = setup()
      Object.assign(step.corrections.takeoff, { headwind: '0', slope: '0' })
      expect(corrected(step, 0).status).toBe('applied')
      runway.draft.surfaceCondition = 'ice'
      expect(corrected(step, 0).status).toBe('unavailable')
      expect(runway.save()).toBe(true)
      expect(corrected(step, 0)).toMatchObject({ status: 'applied', partial: true })
    })
    effect.stop()
  })

  it('compares the final distance over 50 ft with the declared runway and reports margins', () => {
    const effect = effectScope()
    effect.run(() => {
      const { step, runway } = setup()
      Object.assign(step.corrections.takeoff, { headwind: '0', slope: '0' })
      const fits = corrected(step, 0)
      if (fits.status !== 'applied') throw new Error('expected applied')
      expect(fits.comparison).toMatchObject({ status: 'sufficient', availableLabel: 'TORA', available: '1,000.0 m' })
      expect(fits.comparison.margin).toMatch(/^\+.* m \(\+.* %\)$/)
      // Shortening the declared runway below the requirement flips the result after saving.
      runway.draft.tora = '100'; runway.save()
      const short = corrected(step, 0)
      if (short.status !== 'applied') throw new Error('expected applied')
      expect(short.comparison.status).toBe('insufficient')
      expect(short.comparison.summary).toContain('Runway insufficient')
      expect(short.comparison.margin.startsWith('−')).toBe(true)
    })
    effect.stop()
  })

  it('keeps shared notifications aligned with current results and clears them when inputs become invalid', () => {
    const effect = effectScope()
    effect.run(() => {
      const { step, runway } = setup()
      Object.assign(step.corrections.takeoff, { headwind: '0', slope: '0' })
      expect(step.presentation.value.notifications.map(n => n.id)).toEqual(['WARN-PF-002'])
      runway.draft.tora = '100'; runway.save()
      expect(step.presentation.value.notifications.map(n => n.id)).toEqual(['CRIT-PF-002', 'WARN-PF-002'])
      expect(step.presentation.value.notifications[0]).toMatchObject({ severity: 'CRITICAL', context: 'Performance.RunwayLength', persistent: true })
      runway.draft.surfaceCondition = ''
      expect(corrected(step, 0).status).toBe('unavailable')
      expect(step.presentation.value.notifications).toEqual([])
    })
    effect.stop()
  })

  it('renders WARN-PF-002 as a dismissible alert that returns when changed or recurring and stays listed', async () => {
    const effect = effectScope()
    const { step, runway } = effect.run(() => setup())!
    Object.assign(step.corrections.takeoff, { headwind: '0', slope: '0' })
    const view = mount(PerformanceStepPanel, { props: { step, canCompute: true }, global: { stubs: { RouterLink: true } } })
    const alert = () => view.find('[data-warning="WARN-PF-002"]')
    const dismiss = () => view.get('[data-warning="WARN-PF-002"] button').trigger('click')
    expect(alert().attributes('role')).toBe('alert')
    expect(alert().text()).toContain('WARNING')
    expect(alert().get('button').text()).toBe('Dismiss takeoff safety factor warning')
    expect(view.find('[data-notification="WARN-PF-002"]').exists()).toBe(false)
    const listed = step.presentation.value.notifications
    await dismiss()
    expect(alert().exists()).toBe(false)
    expect(step.presentation.value.notifications).toEqual(listed)
    expect(step.annotationWarnings.value.join()).toContain('WARN-PF-002')
    // Changed warning
    Object.assign(step.safetyFactors.takeoff, { preset: 'custom', custom: '1.01' })
    await view.vm.$nextTick()
    expect(alert().text()).toContain('1.01')
    await dismiss()
    // Resolved and recurring with identical text
    step.safetyFactors.takeoff.custom = '2'
    await view.vm.$nextTick()
    expect(alert().exists()).toBe(false)
    step.safetyFactors.takeoff.custom = '1.01'
    await view.vm.$nextTick()
    expect(alert().exists()).toBe(true)
    // Invalidated result and recurrence
    await dismiss()
    runway.draft.surfaceCondition = ''
    await view.vm.$nextTick()
    runway.draft.surfaceCondition = 'dry'; runway.save()
    await view.vm.$nextTick()
    expect(alert().exists()).toBe(true)
    view.unmount()
    effect.stop()
  })

  it('shows no obstacle warning or gradient at the obstacle entry; the estimate belongs to the decision view', async () => {
    const effect = effectScope()
    const { step } = effect.run(() => setup())!
    const view = mount(PerformanceStepPanel, { props: { step, canCompute: true }, global: { stubs: { RouterLink: true } } })
    Object.assign(step.obstacle, { height: '50', distance: '600' })
    await view.vm.$nextTick()
    expect(view.find('.obstacle-inputs').text()).not.toMatch(/WARN-PF-001|gradient/i)
    expect(view.find('[data-notification="WARN-PF-001"]').exists()).toBe(false)
    view.unmount()
    effect.stop()
  })

  it('places estimate and margin help beside synthetic performance results', () => {
    const effect = effectScope()
    const { step, context } = effect.run(() => setup('D-TEST', 'unpaved'))!
    context.profile = { ...testPohAircraft(), registration: 'D-TEST' }
    Object.assign(step.corrections.takeoff, { headwind: '0', slope: '0' })
    const view = mount(PerformanceStepPanel, { props: { step, canCompute: true }, global: { stubs: { RouterLink: true } } })
    expect(view.get('[data-corrected="takeoff"]').text()).toContain('ESTIMATED (FSM 3/75)')
    expect(view.find('[data-corrected="takeoff"] button[aria-label*="FSM estimate info"]').exists()).toBe(true)
    expect(view.find('[data-corrected="takeoff"] button[aria-label*="Runway margin info"]').exists()).toBe(true)
    view.unmount()
    effect.stop()
  })

  it('renders CRIT-PF-002 as a flashing alert without dismiss control', async () => {
    const effect = effectScope()
    const { step, runway } = effect.run(() => setup())!
    Object.assign(step.corrections.takeoff, { headwind: '0', slope: '0' })
    const view = mount(PerformanceStepPanel, { props: { step, canCompute: true }, global: { stubs: { RouterLink: true } } })
    expect(view.findAll('.banner--flashing')).toHaveLength(0)
    runway.draft.tora = '100'; runway.save()
    await view.vm.$nextTick()
    const alerts = view.findAll('.banner--flashing')
    expect(alerts.map(a => a.attributes('data-notification') ?? a.attributes('data-comparison'))).toEqual(['CRIT-PF-002', 'insufficient'])
    for (const alert of alerts) {
      expect(alert.classes()).toContain('banner--critical')
      expect(alert.attributes('role')).toBe('alert')
      expect(alert.text()).toMatch(/^CRITICAL · /)
      expect(alert.find('button').exists()).toBe(false)
    }
    expect(view.get('[data-warning="WARN-PF-002"]').classes()).not.toContain('banner--flashing')
    runway.draft.tora = '1000'; runway.save()
    await view.vm.$nextTick()
    expect(view.findAll('.banner--flashing')).toHaveLength(0)
    view.unmount()
    effect.stop()
  })

  it('compares landing with LDA and treats feet as converted and rounded down', () => {
    const effect = effectScope()
    effect.run(() => {
      const { step, runway } = setup()
      runway.draft.ldaUnit = 'ft'; runway.draft.lda = '3000'; runway.save()
      Object.assign(step.corrections.landing, { headwind: '0', slope: '0' })
      const landing = corrected(step, 1)
      if (landing.status !== 'applied') throw new Error('expected applied')
      expect(landing.comparison.availableLabel).toBe('LDA')
      expect(landing.comparison.available).toBe('914.4 m')
    })
    effect.stop()
  })

  it('applies the selected safety factor and raises WARN-PF-002 below the recommended minimum', () => {
    const effect = effectScope()
    effect.run(() => {
      const { step } = setup()
      Object.assign(step.corrections.takeoff, { headwind: '0', slope: '0' })
      Object.assign(step.corrections.landing, { headwind: '0', slope: '0' })
      const at = (index: number) => { const item = corrected(step, index); if (item.status !== 'applied') throw new Error('expected applied'); return item }
      // Manual default: take-off 1.10 is below the 1.25 baseline, landing 1.67 is above 1.43.
      expect(at(0).safetyFactorWarning).toContain('WARN-PF-002')
      expect(at(0).safetyFactorWarning).toContain('1.25')
      expect(at(1).safetyFactorWarning).toBeNull()
      const roll = at(0).rows[0]!.corrected
      step.safetyFactors.takeoff.preset = 'easa-standard'
      expect(at(0).safetyFactorWarning).toBeNull()
      expect(at(0).rows[0]!.factored).toBe(`${Math.ceil(Number(roll.replace(/[^\d]/g, '')) * 1.25)} m`)
      // The EASA landing baseline is below the manual's 1.67, so choosing it warns.
      step.safetyFactors.landing.preset = 'easa-standard'
      expect(at(1).safetyFactorWarning).toContain('1.67')
      step.safetyFactors.landing.preset = 'custom'
      expect(corrected(step, 1)).toMatchObject({ status: 'unavailable' })
      step.safetyFactors.landing.custom = '3.01'
      expect(corrected(step, 1).status).toBe('unavailable')
      step.safetyFactors.landing.custom = '1.7'
      expect(at(1).safetyFactorWarning).toBeNull()
      expect(at(1).safetyFactor).toContain('1.70')
    })
    effect.stop()
  })

  it.each([
    ['TakeoffDistance50ft', false, true],
    ['TakeoffRoll', true, false],
  ] as const)('marks each value according to its inputs when %s is missing', (phase, rollEstimated, over50Estimated) => {
    const effect = effectScope()
    effect.run(() => {
      const { step, runway, context } = setup()
      context.profile!.performanceProfiles = context.profile!.performanceProfiles!.filter(table => table.flightPhase !== phase)
      step.manualConfiguration.value = 's9'
      Object.assign(step.corrections.takeoff, { headwind: '0', slope: '0' })
      Object.assign(runway.draft, { tora: '100', toda: '5000', todaUnit: 'm' }); runway.save()
      const item = corrected(step, 0)
      if (item.status !== 'applied') throw new Error('expected applied')
      const marked = (value: string) => value.includes('ESTIMATED (CAA SSL 07)')
      expect(marked(item.rows[0]!.raw)).toBe(rollEstimated)
      expect(marked(item.rows[0]!.corrected)).toBe(rollEstimated)
      expect(marked(item.rows[0]!.factored)).toBe(rollEstimated)
      expect(marked(item.rows[1]!.raw)).toBe(over50Estimated)
      expect(marked(item.rows[1]!.corrected)).toBe(true)
      expect(marked(item.rows[1]!.factored)).toBe(true)
      expect(marked(item.comparison.required)).toBe(true)
      expect(marked(item.comparison.margin)).toBe(true)
      expect(item.comparison.summary).toContain('ground roll')
      expect(marked(item.comparison.summary)).toBe(rollEstimated)
    })
    effect.stop()
  })

  it('applies the takeoff safety factor after estimating the 50 ft distance', () => {
    const effect = effectScope()
    effect.run(() => {
      const { step, context } = setup()
      context.profile!.performanceProfiles = context.profile!.performanceProfiles!.filter(table => table.flightPhase !== 'TakeoffDistance50ft')
      Object.assign(step.corrections.takeoff, { headwind: '0', slope: '0' })
      step.safetyFactors.takeoff.preset = 'easa-standard'
      const item = corrected(step, 0)
      if (item.status !== 'applied') throw new Error('expected applied')
      expect(item.rows[1]!.raw).toBe('418.0 m ESTIMATED (CAA SSL 07)')
      expect(item.rows[1]!.factored).toBe('523 m ESTIMATED (CAA SSL 07)')
    })
    effect.stop()
  })

  it('applies the landing safety factor after estimating the 50 ft distance', () => {
    const effect = effectScope()
    effect.run(() => {
      const { step, context } = setup()
      context.profile!.performanceProfiles = context.profile!.performanceProfiles!.filter(table => table.flightPhase !== 'LandingDistance50ft')
      step.manualConfiguration.value = 's9'
      Object.assign(step.corrections.landing, { headwind: '0', slope: '0' })
      const item = corrected(step, 1)
      if (item.status !== 'applied') throw new Error('expected applied')
      expect(item.rows[1]!.raw).toBe('701.4 m ESTIMATED (CAA SSL 07)')
      expect(item.rows[1]!.factored).toBe('1,102 m ESTIMATED (CAA SSL 07)')
    })
    effect.stop()
  })

  it('retains lower-axis estimate markers in corrected distances and runway comparisons', () => {
    const effect = effectScope()
    effect.run(() => {
      const { step, runway } = setup()
      step.pa.direct.value = '-1'; step.temperature.value = '-1'
      Object.assign(step.corrections.takeoff, { headwind: '0', slope: '0' })
      Object.assign(runway.draft, { tora: '100', toda: '5000' }); runway.save()
      const item = corrected(step, 0)
      if (item.status !== 'applied') throw new Error('expected applied')
      const marker = 'ESTIMATED (lower-axis table boundary)'
      for (const row of item.rows) for (const value of [row.raw, row.corrected, row.factored]) expect(value).toContain(marker)
      for (const value of [item.comparison.required, item.comparison.margin, item.comparison.summary]) expect(value).toContain(marker)
    })
    effect.stop()
  })

  it('retains extrapolation markers in corrected distances and runway comparisons after acknowledgement', () => {
    const effect = effectScope()
    effect.run(() => {
      const { step, context, runway } = setup()
      context.takeoff = { status: 'ready', massKg: 1050, origin: 'M&B' }
      Object.assign(step.corrections.takeoff, { headwind: '0', slope: '0' })
      Object.assign(runway.draft, { tora: '100', toda: '5000' }); runway.save()
      expect(corrected(step, 0).status).toBe('unavailable')
      step.extrapolationAcknowledged.value = true
      const item = corrected(step, 0)
      if (item.status !== 'applied') throw new Error('expected applied')
      const marker = 'ESTIMATED — EXTRAPOLATED (+20 % penalty)'
      for (const row of item.rows) for (const value of [row.raw, row.corrected, row.factored]) expect(value).toContain(marker)
      expect(item.comparison.required).toContain(marker)
      expect(item.comparison.margin).toContain(marker)
      expect(item.comparison.summary).toContain(marker)
      step.temperature.value = '11'
      expect(corrected(step, 0).status).toBe('unavailable')
    })
    effect.stop()
  })

  it('compares the 50 ft distance with TODA and the ground roll with TORA when TODA is declared', () => {
    const effect = effectScope()
    effect.run(() => {
      const { step, runway } = setup()
      Object.assign(step.corrections.takeoff, { headwind: '0', slope: '0' })
      Object.assign(runway.draft, { toda: '2000', todaUnit: 'm' }); runway.save()
      const item = corrected(step, 0)
      if (item.status !== 'applied') throw new Error('expected applied')
      expect(item.comparison).toMatchObject({ status: 'sufficient', availableLabel: 'TODA', available: '2,000.0 m' })
      expect(step.presentation.value.runway).toMatchObject({ status: 'declared' })
      // A ground roll beyond TORA is insufficient even when TODA is long.
      runway.draft.tora = '100'; runway.draft.toda = '5000'; runway.save()
      const short = corrected(step, 0)
      if (short.status !== 'applied') throw new Error('expected applied')
      expect(short.comparison.status).toBe('insufficient')
      expect(short.comparison.summary).toContain('ground roll')
    })
    effect.stop()
  })
  describe.each(['takeoff', 'landing'] as const)('ambiguous thousands comma in additive %s corrections', (operation) => {
    const index = operation === 'takeoff' ? 0 : 1
    it.each([
      ['windAddend', 'windSource'], ['surfaceAddend', 'surfaceSource'], ['slopeAddend', 'slopeSource'],
    ] as const)('rejects 1,200 in %s and keeps 12,5, 12,50, 1200 and negatives', (field, sourceField) => {
      const { step } = setup(undefined, 'unpaved')
      const input = step.corrections[operation]
      Object.assign(input, { headwind: '0', slope: '0', [sourceField]: 'Synthetic section' })
      input[field] = '1200'
      const base = corrected(step, index)
      expect(base.status).toBe('applied')
      for (const same of ['1200', '12,5', '12,50', '12.5', '-12,5']) {
        input[field] = same
        expect(corrected(step, index).status).toBe('applied')
      }
      for (const ambiguous of ['1,200', '-1,200']) {
        input[field] = ambiguous
        const result = corrected(step, index)
        if (result.status !== 'unavailable') throw new Error('expected unavailable')
        expect(result.reason).toContain('1.200')
        expect(result.reason).toContain('1200')
        expect(result.reason).toContain('Nothing was applied')
      }
    })
  })
})

describe('level runway', () => {
  const texts = (item: CorrectedOperationPresentation) => item.status === 'applied' ? item.notes.join(' ') : item.status === 'unavailable' ? item.reason : ''

  it.each([['0', false], ['2', true]] as const)('lists a slope of %s %% as missing without a correction: %s', (slope, listed) => {
    const effect = effectScope()
    effect.run(() => {
      // Grass without a selected manual: no source corrects the slope.
      const { step } = setup('D-OTHER', 'grass')
      step.manualConfiguration.value = ''
      for (const operation of ['takeoff', 'landing'] as const) Object.assign(step.corrections[operation], { headwind: '0', slope })
      for (const index of [0, 1]) {
        const text = texts(corrected(step, index))
        expect(text).toContain('Incomplete: no applicable correction applied for')
        expect(/applied for [^.]*slope/.test(text)).toBe(listed)
        expect(text.includes(`Runway slope ${slope} % was not applied.`)).toBe(listed)
      }
    })
    effect.stop()
  })

  it.each([['0', false], ['2', true]] as const)('names a slope of %s %% as unapplied when no distances are available: %s', (slope, listed) => {
    const effect = effectScope()
    effect.run(() => {
      const { step } = setup('D-EBPN', 'paved', false)
      for (const operation of ['takeoff', 'landing'] as const) Object.assign(step.corrections[operation], { headwind: '0', slope })
      const item = corrected(step, 0)
      expect(item.status).toBe('unavailable')
      expect(texts(item).includes(`Runway slope ${slope} % was not applied.`)).toBe(listed)
    })
    effect.stop()
  })
})
