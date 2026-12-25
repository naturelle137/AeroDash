import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import ResultSummary from '../ResultSummary.vue'
import type { MathCoreResult } from '@/modules/mass-balance/stores/mass-balance.types'

interface CategoryLimits {
  maxTakeoffMass: number
  maxZeroFuelMass: number | null
}

function buildResult(overrides: Partial<MathCoreResult> = {}): MathCoreResult {
  return {
    success: true,
    violations: [],
    zeroFuelCenterOfGravityPoint: { arm: 1.9, mass: 500, moment: 950 },
    takeoffCenterOfGravityPoint: { arm: 1.91, mass: 530, moment: 1012.3 },
    landingCenterOfGravityPoint: { arm: 1.9, mass: 500, moment: 950 },
    migrationPath: [
      { arm: 1.91, mass: 530, moment: 1012.3, label: 'Takeoff' },
      { arm: 1.9, mass: 500, moment: 950, label: 'Landing' },
    ],
    ...overrides,
  }
}

const defaultLimits: CategoryLimits = {
  maxTakeoffMass: 630,
  maxZeroFuelMass: 600,
}

// The Load answer carries takeoff mass and CG; this summary states what the answer does not.
const ZFM = '[data-testid="zero-fuel-limit-difference"]'
const PROMPT = '[data-testid="exact-limit-cross-check"]'

function mountWith(takeoff: number, zeroFuel: number, limits: CategoryLimits | null = defaultLimits) {
  return mount(ResultSummary, {
    props: {
      result: buildResult({
        takeoffCenterOfGravityPoint: { arm: 1.91, mass: takeoff, moment: takeoff * 1.91 },
        zeroFuelCenterOfGravityPoint: { arm: 1.9, mass: zeroFuel, moment: zeroFuel * 1.9 },
      }),
      limits,
      canExport: false,
    },
  })
}

describe('ResultSummary', () => {
  it('renders nothing when result prop is null', () => {
    const wrapper = mount(ResultSummary, { props: { result: null, limits: null, canExport: false } })
    expect(wrapper.find('section.result-summary').exists()).toBe(false)
  })

  it('states zero-fuel mass against MZFM once, and repeats no takeoff mass, CG or station', () => {
    const wrapper = mountWith(530, 500)
    expect(wrapper.findAll('.result-summary__value').map(v => v.text())).toEqual(['500.0'])
    expect(wrapper.findAll('.result-summary__limit').map(v => v.text())).toEqual(['/ MZFM 600.0 kg'])
    expect(wrapper.text()).not.toMatch(/Takeoff Mass|CG \(|530|1\.910/)
    expect(wrapper.find('table').exists()).toBe(false)
  })

  it('states takeoff and arrival values only while the Load answer has no rows', async () => {
    const wrapper = mountWith(530, 500, { maxTakeoffMass: 630, maxZeroFuelMass: 490 })
    expect(wrapper.find('[data-testid="withheld-takeoff-mass"]').exists()).toBe(false)
    await wrapper.setProps({ answerWithheld: true, arrival: { mass: 515, arm: 1.905 } })
    expect(wrapper.get('[data-testid="withheld-takeoff-mass"]').text()).toMatch(/530\.0\s*kg/)
    expect(wrapper.get('[data-testid="takeoff-limit-difference"]').text()).toBe('Below MTOM by 100.0 kg')
    expect(wrapper.get('[data-testid="withheld-takeoff-cg"]').text()).toMatch(/1\.910\s*m/)
    expect(wrapper.get('[data-testid="withheld-arrival"]').text()).toMatch(/515\.0\s*kg\s*1\.905\s*m/)
  })

  it('shows only the unit choices without an MZFM', () => {
    const wrapper = mountWith(530, 500, { maxTakeoffMass: 630, maxZeroFuelMass: null })
    expect(wrapper.find('dl').exists()).toBe(false)
    // The scope statement still covers the takeoff comparison in the Load answer.
    expect(wrapper.get('.result-summary__scope').text()).toContain('not a flight-suitability or Go/No-Go')
    expect(mountWith(530, 500, null).find('.result-summary__scope').exists()).toBe(false)
    expect(wrapper.find('[data-testid="result-mass-unit"]').exists()).toBe(true)
  })

  it('rounds a non-integer kg limit down, never presenting more permissible mass', () => {
    // 2000 lb = 907.18474 kg.
    const wrapper = mountWith(530, 500, { maxTakeoffMass: 1088.621688, maxZeroFuelMass: 907.18474 })
    expect(wrapper.get('.result-summary__limit').text()).toBe('/ MZFM 907.1 kg')
  })

  it.each([
    [530, 'Below MZFM by 70.0 kg', false],
    [600.0001, 'Above MZFM by 0.1 kg', true],
    [600, 'Exactly at MZFM', false],
    [599.96, 'Below MZFM by less than 0.1 kg', false],
  ])('relates ZFM %s kg to MZFM by raw value', (zeroFuel, text, over) => {
    const wrapper = mountWith(610, zeroFuel)
    expect(wrapper.get(ZFM).text()).toBe(text)
    expect(wrapper.get('.result-summary__value').classes().includes('result-summary__value--over')).toBe(over)
    expect(wrapper.find('.result-summary__sr-only').exists()).toBe(over)
    expect(wrapper.get('.result-summary__scope').text()).toContain('not a flight-suitability or Go/No-Go')
  })

  it('prompts once for raw equality, naming each limit that is exact', () => {
    expect(mountWith(630, 500).get(PROMPT).text()).toMatch(/^Exactly at MTOM: /)
    expect(mountWith(620, 600).get(PROMPT).text()).toMatch(/^Exactly at MZFM: /)
    const both = mountWith(630, 600)
    expect(both.findAll(PROMPT)).toHaveLength(1)
    expect(both.get(PROMPT).text()).toMatch(/^Exactly at MTOM and MZFM: no arithmetic mass difference remains\./)
    expect(both.get(PROMPT).text()).not.toMatch(/payload|suitab/i)
  })

  it.each([629.96, 630.04])('does not infer equality from takeoff mass %s kg near MTOM', (takeoff) => {
    expect(mountWith(takeoff, 500).find(PROMPT).exists()).toBe(false)
  })

  it('hides the comparison and prompt for a pending or absent result and restores the current one', async () => {
    const w = mountWith(630, 600)
    const valid = w.props('result')
    await w.setProps({ showLimitDifference: false })
    expect(w.find(ZFM).exists()).toBe(false)
    expect(w.find(PROMPT).exists()).toBe(false)
    await w.setProps({ showLimitDifference: true, result: null })
    expect(w.find(PROMPT).exists()).toBe(false)
    await w.setProps({ result: valid })
    expect(w.findAll(PROMPT)).toHaveLength(1)
    await w.setProps({ limits: { maxTakeoffMass: 700, maxZeroFuelMass: 650 } })
    expect(w.find(PROMPT).exists()).toBe(false)
  })

  it('shows error message instead of NaN values when result.success is false', () => {
    const failedResult = buildResult({
      success: false,
      violations: [{ type: 'INVALID_INPUT', field: 'stations.0.arm', code: 'REQUIRED' }],
      zeroFuelCenterOfGravityPoint: { arm: Number.NaN, mass: Number.NaN, moment: Number.NaN },
      takeoffCenterOfGravityPoint: { arm: Number.NaN, mass: Number.NaN, moment: Number.NaN },
      landingCenterOfGravityPoint: { arm: Number.NaN, mass: Number.NaN, moment: Number.NaN },
    })

    const wrapper = mount(ResultSummary, {
      props: { result: failedResult, limits: null, canExport: false },
    })

    expect(wrapper.find('.result-summary__error').exists()).toBe(true)
    expect(wrapper.text()).toContain('Input validation failed')
    expect(wrapper.findAll('.result-summary__value')).toHaveLength(0)
  })
})

describe('ResultSummary display units', () => {
  const result = buildResult({ zeroFuelCenterOfGravityPoint: { arm: 1, mass: 0.45359237 * 1900, moment: 1 } })

  it('shows mass and limit in the selected unit', () => {
    const w = mount(ResultSummary, {
      props: { result, limits: { maxTakeoffMass: 2000, maxZeroFuelMass: 0.45359237 * 2000 }, canExport: false, massUnit: 'lb', armUnit: 'in' },
    })
    expect(w.text()).toContain('1900.0')
    expect(w.text()).toContain('MZFM 2000.0 lb')
  })

  it('keeps kg / m by default and emits unit changes', async () => {
    const w = mount(ResultSummary, { props: { result, limits: null, canExport: false } })
    await w.get('[data-testid="result-mass-unit"] button').trigger('click')
    await w.get('[data-testid="result-mass-unit"] select').setValue('lb')
    await w.get('[data-testid="result-arm-unit"] button').trigger('click')
    await w.get('[data-testid="result-arm-unit"] select').setValue('ft')
    expect(w.emitted('update:massUnit')![0]).toEqual(['lb'])
    expect(w.emitted('update:armUnit')![0]).toEqual(['ft'])
  })
})
