import { describe, expect, it } from 'vitest'
import { declaredSizePx, MIN_TOUCH_PX } from '@/shared/utils/__tests__/touch-target-source'

// Vite raw imports avoid Node-only APIs so vue-tsc stays green.
const sources = import.meta.glob<string>(
  [
    '../views/PerformanceView.vue',
    './PerformanceStepPanel.vue',
    './PressureAltitudeFieldset.vue',
    './ManualWindComponentPanel.vue',
    '../../fuel-endurance/components/FuelEnduranceCard.vue',
    '../../fuel-endurance/components/ElectricEnergyCard.vue',
    './CorrectionSourcePanel.vue',
    './UnitPreferencesFieldset.vue',
    '../../mass-balance/components/ResultSummary.vue',
    '../../mass-balance/views/MassBalanceView.vue',
    '../../training/TrainingReview.vue',
    '../../annotations/AnnotationPanel.vue',
    '../../fuel-endurance/components/TripTimeHelper.vue',
  ],
  { query: '?raw', import: 'default', eager: true },
)

// @REQ-UQ-001 Performance and Fuel numeric inputs keep a 44 px minimum hit target.
const MIN_PX = 44

function inputRuleMinHeight(file: string): number {
  const source = sources[file] ?? ''
  expect(source, `${file}: source loaded`).toBeTruthy()
  const style = source.split('<style')[1] ?? ''
  const rules = style.split('}').filter((r: string) => /(^|\n)\s*input[\s,{]/.test(r))
  const match = rules.map((r: string) => /min-height:\s*(\d+)px/.exec(r)).find(Boolean)
  expect(match, `${file}: input rule with min-height`).toBeTruthy()
  return Number(match![1])
}

describe('REQ-UQ-001 touch targets for Performance and Fuel inputs', () => {
  it.each([
    '../views/PerformanceView.vue',
    './PerformanceStepPanel.vue',
    './PressureAltitudeFieldset.vue',
    './ManualWindComponentPanel.vue',
    '../../fuel-endurance/components/FuelEnduranceCard.vue',
    '../../fuel-endurance/components/ElectricEnergyCard.vue',
  ])('%s input min-height is at least 44 px', (file) => {
    expect(inputRuleMinHeight(file)).toBeGreaterThanOrEqual(MIN_PX)
  })
})

describe('REQ-UQ-001 touch targets for select and text controls', () => {
  it.each([
    ['./CorrectionSourcePanel.vue', /(^|\n)select/],
    ['./UnitPreferencesFieldset.vue', /(^|\n)select/],
    ['../../mass-balance/components/ResultSummary.vue', /\.result-summary__units select/],
    ['../../mass-balance/views/MassBalanceView.vue', /\.aircraft-select \{/],
    ['../../training/TrainingReview.vue', /\.training select/],
    ['../../training/TrainingReview.vue', /input\[type='text'\]/],
    ['../../annotations/AnnotationPanel.vue', /\.annotation-panel__form input/],
    ['../../fuel-endurance/components/TripTimeHelper.vue', /(^|\n)input, select, button/],
  ] as const)('%s %s min-height is at least 44 px', (file, selector) => {
    expect(declaredSizePx(sources, file, selector)).toBeGreaterThanOrEqual(MIN_TOUCH_PX)
  })
})
