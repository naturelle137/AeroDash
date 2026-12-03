import { describe, expect, it } from 'vitest'

// Vite raw imports avoid Node-only APIs so vue-tsc stays green.
const sources = import.meta.glob<string>(
  [
    './PrivacyView.vue',
    './ContributeView.vue',
    '../shared/components/ContributePromotionPanel.vue',
    '../shared/components/ContributeBugForm.vue',
    '../shared/components/ContributeFeatureForm.vue',
    '../shared/components/ContributeSecurityCard.vue',
    '../shared/components/ContributeCategoryGrid.vue',
  ],
  { query: '?raw', import: 'default', eager: true },
)

// @REQ-UQ-001 Privacy and Contribute buttons and standalone links keep a 44 px minimum hit target.
const MIN_PX = 44

function minHeight(file: string, selector: RegExp): number {
  const source = sources[file] ?? ''
  expect(source, `${file}: source loaded`).toBeTruthy()
  const rules = source.split('<style').slice(1).join('<style').split('}').filter((r) => selector.test(r))
  const value = rules.map((r) => /min-height:\s*(\d+)px/.exec(r)).find(Boolean)
  expect(value, `${file}: ${selector} rule with min-height`).toBeTruthy()
  return Number(value![1])
}

describe('REQ-UQ-001 touch targets for Privacy and Contribute', () => {
  it.each([
    ['./PrivacyView.vue', /(^|\n)\s*\.btn\s*\{/],
    ['./PrivacyView.vue', /\.privacy-view__contribute a\s*\{/],
    ['./ContributeView.vue', /\.contribute-view__popup-blocked a\s*\{/],
    ['../shared/components/ContributePromotionPanel.vue', /\.promotion-panel__links a\s*\{/],
  ] as const)('%s %s min-height is at least 44 px', (file, selector) => {
    expect(minHeight(file, selector)).toBeGreaterThanOrEqual(MIN_PX)
  })
})
