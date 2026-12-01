import { describe, expect, it } from 'vitest'

// Vite raw imports avoid Node-only APIs so vue-tsc stays green.
const sources = import.meta.glob<string>(
  ['./views/AircraftProfileWizardView.vue', './views/AircraftProfileEditorView.vue', './components/IdentitySection.vue', './components/AircraftModelSelector.vue'],
  { query: '?raw', import: 'default', eager: true },
)

const MIN_PX = 44

function minHeight(file: string, selector: RegExp): number {
  const source = sources[file] ?? ''
  expect(source, `${file}: source loaded`).toBeTruthy()
  const css = source.split('<style').slice(1).join('<style')
  const rules = css.split('}').filter((r) => selector.test(r))
  const value = rules.map((r) => /min-height:\s*(\d+)px/.exec(r)).find(Boolean)
  expect(value, `${file}: ${selector} rule with min-height`).toBeTruthy()
  return Number(value![1])
}

describe('Fleet wizard, editor and Identity touch targets', () => {
  it.each([
    ['./views/AircraftProfileWizardView.vue', /\.btn-back\s*\{/],
    ['./views/AircraftProfileWizardView.vue', /\.step-btn\s*\{/],
    ['./views/AircraftProfileWizardView.vue', /\.btn\s*\{/],
    ['./views/AircraftProfileEditorView.vue', /\.btn-back\s*\{/],
    ['./views/AircraftProfileEditorView.vue', /\.btn\s*\{/],
    ['./components/IdentitySection.vue', /\.field-group input,\s*\n\.field-group select/],
    ['./components/AircraftModelSelector.vue', /\.field-group select,\s*\n\.field-group input\[type='text'\]\s*\{/],
    ['./components/IdentitySection.vue', /\.powertrain-option\s*\{/],
  ] as const)('%s %s min-height is at least 44 px', (file, selector) => {
    expect(minHeight(file, selector)).toBeGreaterThanOrEqual(MIN_PX)
  })
})

describe('sticky footers do not hide focused fields', () => {
  it.each([
    ['./views/AircraftProfileWizardView.vue', '.wizard-footer'],
    ['./views/AircraftProfileEditorView.vue', '.editor-footer'],
  ] as const)('%s reserves scroll-padding-bottom for %s', (file, footer) => {
    const source = sources[file] ?? ''
    expect(source).toMatch(
      new RegExp(`:global\\(html:has\\(\\${footer}\\)\\)\\s*\\{[^}]*scroll-padding-bottom:\\s*calc\\(10rem`),
    )
  })
})
