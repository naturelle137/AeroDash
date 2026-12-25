import { createPinia, setActivePinia } from 'pinia'
import { effectScope, reactive } from 'vue'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useLocale } from '@/shared/i18n/locale'
import { testPohAircraft } from '../../../../tests/fixtures/poh-aircraft'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import { usePerformanceStep, type PerformanceStepContext } from '../composables/performance-step'

beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })

// Synthetic corrections; wiring only, not POH data.
const r = (percent: number, reference: string, appliesTo: 'ground-roll' | 'total' | 'all' = 'ground-roll', perUnits = 1) => ({ percent, perUnits, appliesTo, reference })
const corrections = {
  takeoff: {
    headwind: r(-10, 'SYN p.1', 'total', 10), tailwind: r(20, 'SYN p.2', 'ground-roll', 5),
    uphill: r(10, 'SYN p.4'), downhill: r(-5, 'SYN p.5'),
    surfaces: [{ ...r(15, 'SYN p.3'), perUnits: 1 as const, condition: 'dry-short-grass' as const }],
  },
}
function setup(overrides: Record<string, unknown> = {}, surface: 'paved' | 'grass' = 'grass', toda = '') {
  const context = reactive<PerformanceStepContext>({
    ready: true, notReadyReason: '', category: 'Normal', revision: '',
    profile: {
      ...testPohAircraft(), schemaVersion: 4, status: 'verified',
      verification: { verifiedOn: new Date().toISOString().slice(0, 10), verifiedBy: 'SYN', pohRevision: 'Rev 3', sourceWeighingDate: '2026-01-01' },
      performanceCorrections: corrections, ...overrides,
    } as never,
    takeoff: { status: 'ready', massKg: 900, origin: 'M&B' }, landing: { status: 'ready', massKg: 900, origin: 'M&B' },
  })
  const runway = useManualRunwayStore(); runway.load()
  Object.assign(runway.draft, { icao: 'TEST', designator: '18', tora: '1000', lda: '900', toda, fieldElevation: '100',
    surfaceType: surface, surfaceCondition: surface === 'paved' ? 'dry' : 'dry-short-grass' })
  runway.save()
  const step = usePerformanceStep(() => context)
  step.pa.method.value = 'direct'; step.pa.direct.value = '1000'; step.temperature.value = '10'
  return step
}
function takeoff(step: ReturnType<typeof setup>) {
  const out = step.presentation.value.corrected[0]!
  if (out.status !== 'applied') throw new Error(out.status === 'unavailable' ? out.reason : '')
  return out
}
const run = (fn: () => void) => { const e = effectScope(); e.run(fn); e.stop() }

describe('German decimal comma in correction notes and slope', () => {
  afterEach(() => { useLocale().setLocale('en') })
  it('writes the entered wind in an applied rule with a decimal comma', () => run(() => {
    useLocale().setLocale('de')
    const step = setup()
    Object.assign(step.corrections.takeoff, { headwind: '10.8', slope: '0' })
    const notes = takeoff(step).notes.join(' ')
    expect(notes).toContain('Gegenwind 10,8 kt')
    expect(notes).not.toContain('10.8')
  }))
  it('writes a declared slope with a decimal comma and in German', () => run(() => {
    useLocale().setLocale('de')
    const step = setup()
    const runway = useManualRunwayStore()
    Object.assign(runway.draft, { slope: '1.5', slopeDirection: 'up' })
    runway.save()
    expect(step.declaredSlopes.value.takeoff?.label).toBe('1,5 % aufwärts')
  }))
})

describe('corrected distances from the verified profile corrections', () => {
  it('applies the profile corrections with citations and no per-flight factor', () => {
    run(() => {
      const step = setup()
      Object.assign(step.corrections.takeoff, { headwind: '0', slope: '2' })
      const out = takeoff(step)
      expect(out.source).toContain('Aircraft profile POH corrections')
      expect(out.source).toContain('Rev 3')
      expect(out.rows[0]!.corrected).toContain('SYN p.3')
      expect(out.rows[0]!.corrected).toContain('SYN p.4')
      expect(out.rows[1]!.corrected).toContain('SYN p.3')
      expect(out.notes.join(' ')).toContain('combine multiplicatively')
      expect(out.partial).toBe(false)
    })
  })
  it('stays incomplete with a named gap for an unentered tailwind rule', () => {
    run(() => {
      const step = setup({ performanceCorrections: { takeoff: { headwind: corrections.takeoff.headwind, uphill: corrections.takeoff.uphill, surfaces: corrections.takeoff.surfaces } } })
      Object.assign(step.corrections.takeoff, { headwind: '-4', slope: '0' })
      const out = takeoff(step)
      expect(out.partial).toBe(true)
      expect(out.notes.join(' ')).toContain('no tailwind rule')
      expect(out.comparison.status).not.toBe('sufficient')
    })
  })
  it('does not credit an unentered headwind rule and still gives a number', () => {
    run(() => {
      const step = setup({ performanceCorrections: { takeoff: { tailwind: corrections.takeoff.tailwind, surfaces: corrections.takeoff.surfaces, uphill: corrections.takeoff.uphill } } })
      Object.assign(step.corrections.takeoff, { headwind: '10', slope: '0' })
      const out = takeoff(step)
      expect(out.notes.join(' ')).toContain('Headwind is not credited')
    })
  })
  it('ignores the corrections while the profile is a Draft', () => {
    run(() => {
      const step = setup({ status: 'draft', verification: undefined })
      Object.assign(step.corrections.takeoff, { headwind: '0', slope: '0' })
      const out = step.presentation.value.corrected[0]!
      expect(JSON.stringify(out)).not.toContain('SYN p.')
    })
  })
  it('lets a per-flight wind multiplier override the profile wind rule', () => {
    run(() => {
      const step = setup()
      Object.assign(step.corrections.takeoff, { headwind: '10', slope: '0', windFactor: '1.5', windSource: 'SYN override' })
      const out = takeoff(step)
      expect(out.rows[1]!.corrected).toContain('UNVERIFIED PILOT-ENTERED WIND FACTOR')
      expect(out.rows[1]!.corrected).not.toContain('SYN p.1')
      expect(out.rows[1]!.corrected).toContain('SYN p.3')
    })
  })
  it('leaves the TORA check unavailable when a total-distance penalty leaves the roll uncorrected and a TODA is declared', () => {
    run(() => {
      const step = setup({ performanceCorrections: { takeoff: { ...corrections.takeoff, tailwind: r(20, 'SYN p.2', 'total', 5) } } }, 'grass', '1200')
      Object.assign(step.corrections.takeoff, { headwind: '-10', slope: '0' })
      const out = takeoff(step)
      expect(out.partial).toBe(true)
      expect(out.rows[0]!.corrected).toContain('not corrected for the total-distance rule SYN p.2')
      expect(out.comparison.status).toBe('unavailable')
      expect(out.comparison.summary).toContain('TORA check is unavailable')
      expect(out.withheld).toEqual({ rollOnly: true, correction: null, label: 'tailwind correction for the ground roll (aircraft profile)' })
    })
  })
  it('names a total-distance headwind once as not credited to the roll and does not withhold', () => {
    run(() => {
      const step = setup({}, 'grass', '1200')
      Object.assign(step.corrections.takeoff, { headwind: '10', slope: '0' })
      const out = takeoff(step)
      expect(out.withheld).toBeNull()
      expect(out.comparison.status).toBe('sufficient')
      expect(out.comparison.uncredited).toEqual(['headwind not credited to the ground roll'])
    })
  })
  it('corrects both distances with an all-distances tailwind rule', () => {
    run(() => {
      const step = setup({ performanceCorrections: { takeoff: { ...corrections.takeoff, tailwind: r(20, 'SYN all', 'all', 5) } } }, 'grass', '1200')
      Object.assign(step.corrections.takeoff, { headwind: '-10', slope: '0' })
      const out = takeoff(step)
      expect(out.withheld).toBeNull()
      expect(out.rows[0]!.corrected).toContain('SYN all')
      expect(out.rows[1]!.corrected).toContain('SYN all')
      expect(out.notes.join(' ')).toContain('on all distances')
    })
  })
})
