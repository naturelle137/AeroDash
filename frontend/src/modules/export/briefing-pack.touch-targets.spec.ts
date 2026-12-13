import { describe, expect, it } from 'vitest'
import { declaredSizePx, MIN_TOUCH_PX } from '@/shared/utils/__tests__/touch-target-source'

// Vite raw imports avoid Node-only APIs so vue-tsc stays green.
const sources = import.meta.glob<string>(
  [
    './MbPrintPreview.vue',
    './UnverifiedExportGate.vue',
    './HandoverExchange.vue',
    '../weather/WeatherPanel.vue',
    '../weather/TafView.vue',
    '../weather/components/ForecastSelection.vue',
    '../airport/components/ManualRunwayPanel.vue',
    '../fuel-endurance/components/FuelEnduranceCard.vue',
    '../fuel-endurance/components/ElectricEnergyCard.vue',
    '../../shared/components/InfoPopover.vue',
    '../training/TrainingReview.vue',
    '../annotations/AnnotationPanel.vue',
    '../weather/components/WeatherVerify.vue',
    '../fuel-endurance/components/TripTimeHelper.vue',
    '../performance/components/CorrectionSourcePanel.vue',
    '../mass-balance/views/MassBalanceView.vue',
  ],
  { query: '?raw', import: 'default', eager: true },
)

// @REQ-UQ-001 Fuel, Weather, Airport, Briefing Pack, Trip Time, Training, Annotation and Mass & Balance controls keep a 44 px minimum hit target.
const minHeight = (file: string, selector: RegExp) => declaredSizePx(sources, file, selector)

describe('REQ-UQ-001 touch targets for Fuel, Weather, Airport and Briefing Pack', () => {
  it.each([
    ['./MbPrintPreview.vue', /\.mb-print-controls button/],
    ['./MbPrintPreview.vue', /\.mb-print-controls input/],
    ['./MbPrintPreview.vue', /\.briefing-gate button/],
    ['./UnverifiedExportGate.vue', /\.export-gate button/],
    ['./HandoverExchange.vue', /\.handover-exchange button/],
    ['../weather/WeatherPanel.vue', /(^|\n)\s*select, input, button/],
    ['../weather/WeatherPanel.vue', /(^|\n)\s*textarea/],
    ['../weather/TafView.vue', /(^|\n)\s*input, button/],
    ['../weather/components/ForecastSelection.vue', /(^|\n)\s*button/],
    ['../weather/components/ForecastSelection.vue', /(^|\n)\s*input, select/],
    ['../airport/components/ManualRunwayPanel.vue', /(^|\n)\s*input, select, button/],
    ['../fuel-endurance/components/FuelEnduranceCard.vue', /(^|\n)\s*input,\s*\n?\s*select/],
    ['../fuel-endurance/components/ElectricEnergyCard.vue', /(^|\n)\s*input/],
    ['../../shared/components/InfoPopover.vue', /info-popover__button/],
    ['../training/TrainingReview.vue', /\.training button/],
    ['../training/TrainingReview.vue', /\.training__check/],
    ['../annotations/AnnotationPanel.vue', /\.annotation-panel button/],
    ['../weather/components/WeatherVerify.vue', /\.verify label/],
    ['../fuel-endurance/components/TripTimeHelper.vue', /(^|\n)\s*input, select, button/],
    ['../performance/components/CorrectionSourcePanel.vue', /(^|\n)button/],
    ['../performance/components/CorrectionSourcePanel.vue', /(^|\n)summary/],
    ['../mass-balance/views/MassBalanceView.vue', /\.local-export button/],
    ['../mass-balance/views/MassBalanceView.vue', /\.session-drop-banner__dismiss \{/],
    ['../mass-balance/views/MassBalanceView.vue', /\.state-banner__dismiss \{/],
    ['../mass-balance/views/MassBalanceView.vue', /\.review-input-btn/],
    ['../mass-balance/views/MassBalanceView.vue', /\.draft-ack__btn \{/],
    ['../mass-balance/views/MassBalanceView.vue', /\.retry-btn \{/],
    ['../mass-balance/views/MassBalanceView.vue', /\.fleet-empty__cta \{/],
    ['../mass-balance/views/MassBalanceView.vue', /\.demo-start__button/],
  ] as const)('%s %s min-height is at least 44 px', (file, selector) => {
    expect(minHeight(file, selector)).toBeGreaterThanOrEqual(MIN_TOUCH_PX)
  })

  it('InfoPopover trigger is at least 44 px wide', () => {
    expect(declaredSizePx(sources, '../../shared/components/InfoPopover.vue', /info-popover__button/, 'min-width')).toBeGreaterThanOrEqual(MIN_TOUCH_PX)
  })
})
