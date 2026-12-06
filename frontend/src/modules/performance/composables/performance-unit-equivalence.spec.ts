import { createPinia, setActivePinia } from 'pinia'
import { effectScope, reactive } from 'vue'
import { beforeEach, describe, expect, it } from 'vitest'
import { testPohAircraft } from '../../../../tests/fixtures/poh-aircraft'
import { FT_TO_M, INHG_TO_HPA, LB_TO_KG } from '@/core/logic/unit-conversion-constants'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import { usePerformanceStep, type PerformanceStepContext } from './performance-step'

beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })

/**
 * Synthetic wiring vectors, never POH data. The same physical aircraft, runway and
 * conditions are entered in SI units and in lb/ft/°F/inHg; every result must agree.
 * Tolerance: tables and conditions are converted with the exact constants, so raw
 * distances may differ only by floating-point noise (1e-6 m). Formatted, rounded
 * corrected distances and margins are compared verbatim.
 */
type Units = 'si' | 'imperial'

function profileIn(units: Units) {
  const base = testPohAircraft()
  // Fractional distances keep the 1 m ceiling away from an exact integer boundary.
  const performanceProfiles = base.performanceProfiles!.map((table) => ({
    ...table,
    sourceUnits: units === 'si'
      ? { mass: 'kg' as const, pressureAltitude: 'ft' as const, temperature: '°C' as const, distance: 'm' as const }
      : { mass: 'lb' as const, pressureAltitude: 'm' as const, temperature: '°F' as const, distance: 'ft' as const },
    dataPoints: table.dataPoints.map((point) => {
      const distance = point.distance + 0.37
      return units === 'si' ? { ...point, distance } : {
        mass: point.mass / LB_TO_KG,
        pressureAltitude: point.pressureAltitude * FT_TO_M,
        temperature: point.temperature * 1.8 + 32,
        distance: distance / FT_TO_M,
      }
    }),
  }))
  // The correction sources are scoped by registration and type; only the wiring matters here.
  return { ...base, registration: 'D-EBPN', icaoTypeDesignator: 'P208', performanceProfiles,
    certificationCategories: [{ ...base.certificationCategories[0]!, mtom: 650 }] }
}

function evaluate(units: Units, toraM: number, ldaBaseM: number) {
  const imperial = units === 'imperial'
  const context = reactive<PerformanceStepContext>({
    ready: true, notReadyReason: '', profile: profileIn(units), category: 'Normal', revision: '',
    takeoff: { status: 'ready', massKg: 900, origin: 'M&B' },
    landing: { status: 'ready', massKg: 900, origin: 'M&B' },
  })
  const runway = useManualRunwayStore(); runway.load()
  // Units first: changing a unit converts the text already entered.
  Object.assign(runway.draft, { toraUnit: imperial ? 'ft' : 'm', ldaUnit: imperial ? 'ft' : 'm', fieldElevationUnit: imperial ? 'ft' : 'm' })
  Object.assign(runway.draft, {
    aerodrome: 'TEST', designator: '18', surfaceType: 'paved', surfaceCondition: 'dry',
    tora: String(imperial ? toraM / FT_TO_M : toraM),
    lda: String(imperial ? ldaBaseM / FT_TO_M : ldaBaseM),
    fieldElevation: imperial ? '150' : String(150 * FT_TO_M),
  })
  expect(runway.save()).toBe(true)
  const step = usePerformanceStep(() => context)
  step.manualConfiguration.value = 's9'
  step.pa.method.value = 'qnh-elevation'
  // Units first: changing a unit converts the text already entered.
  Object.assign(step.pa.draft, imperial ? { qnhUnit: 'inHg', elevationUnit: 'ft' } : { qnhUnit: 'hPa', elevationUnit: 'm' })
  Object.assign(step.pa.draft, imperial
    ? { qnh: String(1000 / INHG_TO_HPA), elevation: '500' }
    : { qnh: '1000', elevation: String(500 * FT_TO_M) })
  step.temperatureUnit.value = imperial ? '°F' : '°C'
  step.temperature.value = imperial ? '59' : '15'
  for (const operation of ['takeoff', 'landing'] as const) Object.assign(step.corrections[operation], { headwind: '0', slope: '0' })
  step.safetyFactors.takeoff.preset = 'easa-standard'
  step.safetyFactors.landing.preset = 'easa-standard'
  return step.presentation.value
}

describe('Performance results are independent of the entry units', () => {
  // Available distances sit away from a 0.1 m rounding boundary; the declared lengths differ in margin sign.
  it.each([[1000, 900], [300, 500]] as const)('gives the same takeoff and landing results for TORA %d m and LDA %d m', (tora, lda) => {
    const scope = effectScope()
    scope.run(() => {
      const si = evaluate('si', tora, lda)
      setActivePinia(createPinia()); localStorage.clear()
      const imperial = evaluate('imperial', tora, lda)

      expect(si.conditions?.pressureAltitude).toBeDefined()
      for (const [a, b] of [[si.groups, imperial.groups]] as const) {
        expect(a).toHaveLength(2)
        a.forEach((group, i) => expect(group.status).toBe(b[i]!.status))
      }
      expect(si.groups.every((group) => group.status === 'success')).toBe(true)
      // Raw lookups (shown to 0.1 m): displayed values are identical text for identical physical results.
      expect(imperial.groups.map((g) => g.rows.map((r) => r.value))).toEqual(si.groups.map((g) => g.rows.map((r) => r.value)))
      expect(imperial.conditions?.pressureAltitude).toBe(si.conditions?.pressureAltitude)

      expect(si.corrected.map((c) => c.status)).toEqual(['applied', 'applied'])
      expect(imperial.corrected).toEqual(si.corrected)
      for (const item of si.corrected) {
        if (item.status !== 'applied') throw new Error('expected applied')
        expect(item.safetyFactor).toContain('1.25')
        expect(item.comparison.margin).not.toBe('Not available')
      }
    })
    scope.stop()
  })

  it('shows both a sufficient and an insufficient runway comparison across the two cases', () => {
    const scope = effectScope()
    scope.run(() => {
      const long = evaluate('imperial', 1000, 900).corrected
      setActivePinia(createPinia()); localStorage.clear()
      const short = evaluate('imperial', 300, 500).corrected
      const statuses = (items: typeof long) => items.map((item) => item.status === 'applied' ? item.comparison.status : item.status)
      expect(statuses(long)).toEqual(['sufficient', 'sufficient'])
      expect(statuses(short)).toEqual(['insufficient', 'insufficient'])
    })
    scope.stop()
  })
})
