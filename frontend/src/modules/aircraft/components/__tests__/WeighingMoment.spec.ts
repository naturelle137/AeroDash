import { describe, expect, it } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { provideDecimalValidity } from '@/shared/composables/useDecimalValidity'
import WeighingReportsSection from '../WeighingReportsSection.vue'

function setup(source = 'kg-m', bem = 500) {
  const rows = ref([{ bem, emptyCg: 1, weighingDate: '2025-01-01', validFrom: '2025-01-01' }])
  const units = ref(source)
  const Host = defineComponent({ setup() {
    provideDecimalValidity()
    return () => h(WeighingReportsSection, { modelValue: rows.value, sourceUnit: units.value, sectionId: 'w', 'onUpdate:modelValue': (v) => { rows.value = v } })
  } })
  return { wrapper: mount(Host), rows, units }
}

describe('weighing report moment entry', () => {
  it.each([
    ['kg-m', 500, 'kg·m', 1000],
    ['kg-m', 500, 'in-lb', 1000 / (0.45359237 * 0.0254)],
    ['kg-m', 500, 'ft-lb', 1000 / (0.45359237 * 0.3048)],
    ['lb-m', 500 / 0.45359237, 'kg·m', 1000],
    ['lb-m', 500 / 0.45359237, 'in-lb', 1000 / (0.45359237 * 0.0254)],
    ['lb-m', 500 / 0.45359237, 'ft-lb', 1000 / (0.45359237 * 0.3048)],
  ])('converts %s BEM and %s moment', async (source, bem, unit, moment) => {
    const { wrapper, rows } = setup(source, bem)
    await wrapper.find('#w-mode-0').setValue('moment')
    await wrapper.find('#w-moment-unit-0').setValue(unit)
    await wrapper.find('#w-moment-0').setValue(String(moment))
    expect(rows.value[0]!.emptyCg).toBeCloseTo(2, 10)
    expect(wrapper.find('output').text()).toContain('(m)')
    await wrapper.find('#w-bem-0').setValue(String(bem * 2))
    expect(rows.value[0]!.emptyCg).toBeCloseTo(1, 10)
  })
  it.each([
    ['kg-m', '(m)', '1.667 (m)'],
    ['kg-in', '(in)', '65.62 (in)'],
    ['kg-ft', '(ft)', '5.468 (ft)'],
  ])('shows the CG derived in %s at the %s display precision', async (source, _unit, shown) => {
    const { wrapper, rows } = setup(source, 600)
    await wrapper.find('#w-mode-0').setValue('moment')
    await wrapper.find('#w-moment-0').setValue('1000')
    expect(wrapper.find('output').text()).toBe(shown)
    expect(String(rows.value[0]!.emptyCg).length).toBeGreaterThan(8)
  })
  it('invalidates stale results on bad entries, mode, unit and source changes', async () => {
    const { wrapper, rows, units } = setup()
    await wrapper.find('#w-mode-0').setValue('moment')
    expect(rows.value[0]!.emptyCg).toBeNaN()
    await wrapper.find('#w-moment-0').setValue('-1000')
    expect(rows.value[0]!.emptyCg).toBe(-2)
    for (const bad of ['', '1,200', 'abc']) {
      await wrapper.find('#w-moment-0').setValue(bad)
      expect(rows.value[0]!.emptyCg).toBeNaN()
    }
    await wrapper.find('#w-moment-0').setValue('1000')
    for (const bad of ['', '0', '-1', 'abc']) {
      await wrapper.find('#w-bem-0').setValue(bad)
      expect(rows.value[0]!.emptyCg).toBeNaN()
    }
    await wrapper.find('#w-bem-0').setValue('500')
    await wrapper.find('#w-moment-0').setValue('1000')
    await wrapper.find('#w-moment-unit-0').setValue('in-lb')
    expect(rows.value[0]!.emptyCg).toBeNaN()
    await wrapper.find('#w-moment-0').setValue('1000')
    units.value = ''
    await wrapper.vm.$nextTick()
    expect(rows.value[0]!.emptyCg).toBeNaN()
    units.value = 'lb-in'
    await wrapper.vm.$nextTick()
    expect(rows.value[0]!.emptyCg).toBeNaN()
    await wrapper.find('#w-mode-0').setValue('cg')
    expect(rows.value[0]!.emptyCg).toBeNaN()
  })
})
