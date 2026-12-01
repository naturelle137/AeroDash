import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { MASS_UNITS, ARM_UNITS } from '@/core/domain/units'
import { normalizeMomentToSI } from '@/core/logic/unit-normalization'
import { LB_TO_KG, IN_TO_M, FT_TO_M } from '@/core/logic/unit-conversion-constants'
import EnvelopeSection from '../components/EnvelopeSection.vue'
import { sourceUnitLabels } from './source-unit-labels'

const cat = {
  category: 'Normal' as const,
  mtom: 650,
  maxZeroFuelMass: null,
  graphType: 'moment' as const,
  envelope: [
    { armOrMoment: 1, mass: 1 },
    { armOrMoment: 1, mass: 2 },
    { armOrMoment: 2, mass: 2 },
    { armOrMoment: 2, mass: 1 },
  ],
}

describe('source unit labels (REQ-UQ-005, REQ-MB-027)', () => {
  for (const m of MASS_UNITS) {
    for (const a of ARM_UNITS) {
      it(`${m}-${a}: shown moment unit equals the one normalization uses`, () => {
        const labels = sourceUnitLabels(`${m}-${a}`)!
        expect(labels.moment).toBe(`${m}·${a}`)
        const factor = (m === 'lb' ? LB_TO_KG : 1) * (a === 'in' ? IN_TO_M : a === 'ft' ? FT_TO_M : 1)
        expect(normalizeMomentToSI(1, m, a)).toBeCloseTo(factor, 12)
        const w = mount(EnvelopeSection, {
          props: { modelValue: [cat], sectionId: 't', sourceUnit: `${m}-${a}` },
        })
        expect(w.find('.envelope-table th').text()).toBe(`Moment (${m}·${a})`)
        expect(w.find('input[aria-label^="Moment for point 1"]').attributes('aria-label')).toBe(
          `Moment for point 1 (${m}·${a})`,
        )
        expect(w.findAll('.envelope-table th')[1]!.text()).toBe(`Mass (${m})`)
      })
    }
  }

  it('mass-only unit uses the metre arm that normalization defaults to', () => {
    expect(sourceUnitLabels('lb')).toEqual({ mass: 'lb', arm: 'm', moment: 'lb·m' })
  })

  it('states a missing unit instead of guessing', () => {
    expect(sourceUnitLabels('')).toBeNull()
    const w = mount(EnvelopeSection, {
      props: { modelValue: [{ ...cat, graphType: 'arm' as const }], sectionId: 't', sourceUnit: '' },
    })
    expect(w.find('.envelope-table th').text()).toBe('Arm (unit missing)')
  })

  it('changing the unit updates labels without touching stored values', async () => {
    const w = mount(EnvelopeSection, {
      props: { modelValue: [cat], sectionId: 't', sourceUnit: 'lb-in' },
    })
    await w.setProps({ sourceUnit: 'kg-m' })
    expect(w.find('.envelope-table th').text()).toBe('Moment (kg·m)')
    expect(w.emitted('update:modelValue')).toBeUndefined()
  })
})
