import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import ResultSummary from '../ResultSummary.vue'
import { INFO_TERMS } from '@/shared/i18n/info-terms'
import type { MathCoreResult } from '@/modules/mass-balance/stores/mass-balance.types'

// REQ-UI-012. Synthetic values only.
const result: MathCoreResult = {
  success: true,
  violations: [],
  zeroFuelCenterOfGravityPoint: { arm: 1.9, mass: 500, moment: 950 },
  takeoffCenterOfGravityPoint: { arm: 1.91, mass: 530, moment: 1012.3 },
  landingCenterOfGravityPoint: { arm: 1.9, mass: 500, moment: 950 },
  migrationPath: [],
  loadStations: [{ kind: 'payload', index: 0, mass: 80, arm: 2, moment: 160 }],
} as unknown as MathCoreResult

const TERMS = ['resultUnits'] as const

describe('result summary help', () => {
  it.each(TERMS)('%s has distinct English and German text', (id) => {
    expect(INFO_TERMS[id].de.explanation).not.toBe(INFO_TERMS[id].en.explanation)
    expect(INFO_TERMS[id].de.label).not.toBe(INFO_TERMS[id].en.label)
    expect(INFO_TERMS[id].en.explanation).not.toMatch(/\d/)
  })

  it('explains the units as display only, in both languages', () => {
    expect(INFO_TERMS.resultUnits.en.explanation).toMatch(/only how the results are displayed/)
    expect(INFO_TERMS.resultUnits.de.explanation).toMatch(/nur die Darstellung/)
  })

  it('places help beside the unit selects without changing their labels', () => {
    const view = mount(ResultSummary, { props: { result, limits: null, canExport: false } })
    const names = view.findAll('.info-popover__button').map((b) => b.attributes('aria-label'))
    expect(names).toEqual(['Result mass unit: Result units info', 'Result arm unit: Result units info'])
    expect(view.get('[data-testid="result-mass-unit"] button').attributes('aria-label')).toBe('Result mass unit: kg. Change')
    expect(view.get('[data-testid="result-arm-unit"] button').attributes('aria-label')).toBe('Result arm unit: m. Change')
  })
})
