import { describe, expect, it } from 'vitest'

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
  ],
  { query: '?raw', import: 'default', eager: true },
)

// @REQ-UQ-001 Fuel, Weather, Airport and Briefing Pack controls keep a 44 px minimum hit target.
const MIN_PX = 44

function style(file: string): string {
  const source = sources[file] ?? ''
  expect(source, `${file}: source loaded`).toBeTruthy()
  return source.split('<style').slice(1).join('<style')
}

function minHeight(file: string, selector: RegExp): number {
  const rules = style(file).split('}').filter((r) => selector.test(r))
  const value = rules.map((r) => /min-height:\s*(\d+)px/.exec(r)).find(Boolean)
  expect(value, `${file}: ${selector} rule with min-height`).toBeTruthy()
  return Number(value![1])
}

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
  ] as const)('%s %s min-height is at least 44 px', (file, selector) => {
    expect(minHeight(file, selector)).toBeGreaterThanOrEqual(MIN_PX)
  })

  it('InfoPopover trigger is at least 44 px wide', () => {
    const match = /info-popover__button\s*\{[^}]*min-width:\s*(\d+)px/.exec(style('../../shared/components/InfoPopover.vue'))
    expect(Number(match?.[1])).toBeGreaterThanOrEqual(MIN_PX)
  })
})
