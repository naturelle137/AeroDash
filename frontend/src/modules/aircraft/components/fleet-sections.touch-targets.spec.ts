import { describe, expect, it } from 'vitest'

const sources = import.meta.glob<string>(
  ['./WeighingReportsSection.vue', './WindLimitsSection.vue', './BatteryPackSection.vue', './LoadPointsSection.vue', './PassengerProfilesSection.vue', './OperatingCostSection.vue'],
  { query: '?raw', import: 'default', eager: true },
)

// @REQ-UQ-001 Weighing, Wind Limits, Battery Pack, Load Stations and Passenger Profiles controls keep a 44 px minimum hit target.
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

describe('REQ-UQ-001 touch targets for Weighing, Wind Limits, Battery Pack, Load Stations and Passenger Profiles', () => {
  it.each([
    ['./WeighingReportsSection.vue', /:deep\(input\)/],
    ['./WeighingReportsSection.vue', /\.btn-remove-row/],
    ['./WeighingReportsSection.vue', /\.btn-add-row/],
    ['./WindLimitsSection.vue', /:deep\(select\)/],
    ['./WindLimitsSection.vue', /:deep\(input\)/],
    ['./WindLimitsSection.vue', /\.btn-remove-row/],
    ['./WindLimitsSection.vue', /\.btn-add-row/],
    ['./BatteryPackSection.vue', /:deep\(input\)/],
    ['./LoadPointsSection.vue', /:deep\(input\)/],
    ['./LoadPointsSection.vue', /\.btn-remove-row/],
    ['./LoadPointsSection.vue', /\.btn-add-row/],
    ['./LoadPointsSection.vue', /\.checkbox-inline input/],
    ['./OperatingCostSection.vue', /\.checkbox-row input/],
    ['./PassengerProfilesSection.vue', /:deep\(input\)/],
    ['./PassengerProfilesSection.vue', /\sbutton \{/],
  ] as const)('%s %s min-height is at least 44 px', (file, selector) => {
    expect(minHeight(file, selector)).toBeGreaterThanOrEqual(MIN_PX)
  })
})
