import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import PerformanceTablesSection from './PerformanceTablesSection.vue'
import { draftsFromProfiles, evaluateDrafts } from '../services/performance-table-entry'
import { emptyClimbDraft, evaluateClimbDraft } from '../services/climb-table-entry'

// Synthetic wiring values only; not POH data.
function mountSection() {
  const model = ref(draftsFromProfiles(undefined))
  const climb = ref(emptyClimbDraft())
  const wrapper = mount({
    components: { PerformanceTablesSection },
    setup: () => ({ model, climb }),
    template: '<PerformanceTablesSection v-model="model" v-model:climb="climb" />',
  })
  return { wrapper, model, climb }
}

describe('PerformanceTablesSection', () => {
  it('renders a pasted grid back, names missing cells and stores units and values', async () => {
    const { wrapper, model } = mountSection()
    const tor = () => wrapper.get('[data-testid="perf-TOR-summary"]')
    expect(tor().text()).toContain('Not entered')

    await wrapper.findAll('button').find((b) => b.text() === '+ Add mass')!.trigger('click')
    await wrapper.get('[aria-label="TOR mass 1"]').setValue('900')
    await wrapper.get('[aria-label="TOR mass 1 paste"]').setValue('x\t0\t20\n0\t100\t120\n2000\t130')
    await wrapper.findAll('button').find((b) => b.text() === 'Apply pasted grid')!.trigger('click')
    expect(tor().text()).toContain('Incomplete')
    expect(wrapper.text()).toContain('Missing distance at mass 900 kg, pressure altitude 2000 ft, temperature 20 °C.')
    expect(evaluateDrafts(model.value).blocked).toBe(true)

    await wrapper.get('[aria-label="TOR mass 1 distance, altitude 2, temperature 2"]').setValue('150')
    await wrapper.get('[aria-label="TOR distance unit"]').setValue('ft')
    expect(tor().text()).toContain('4 points')
    expect(wrapper.get('[data-testid="perf-TOR-readback"]').text()).toContain('Mass 900 kg — distance in ft')
    expect(wrapper.get('[data-testid="perf-TOR-readback"]').text()).toContain('150')
    expect(evaluateDrafts(model.value).profiles?.[0]?.sourceUnits?.distance).toBe('ft')
  })

  it('shows a pasted-grid error without changing the table', async () => {
    const { wrapper, model } = mountSection()
    await wrapper.findAll('button').find((b) => b.text() === '+ Add mass')!.trigger('click')
    await wrapper.get('[aria-label="TOR mass 1 paste"]').setValue('x\t0\n0\tabc')
    await wrapper.findAll('button').find((b) => b.text() === 'Apply pasted grid')!.trigger('click')
    expect(wrapper.text()).toContain('"abc" is not a plain number')
    expect(model.value.TakeoffRoll.altitudes).toEqual([])
  })

  it('enters a climb table by paste and a climb speed, and reads both back', async () => {
    const { wrapper, climb } = mountSection()
    const summary = () => wrapper.get('[data-testid="perf-CLIMB-summary"]')
    expect(summary().text()).toContain('Not entered')
    expect(wrapper.text()).toContain('gradient tables and Vx/Vy pairs without a rate of climb cannot be entered')

    await wrapper.get('[aria-label="Climb table source reference"]').setValue('synthetic page 5-9')
    await wrapper.get('[aria-label="Climb mass 1 paste"]').setValue('x\t0\t20\n0\t700\t650\n4000\t500\t450')
    await wrapper.findAll('button').find((b) => b.text() === 'Apply pasted grid' && b.element.closest('#climb-table'))!.trigger('click')
    expect(summary().text()).toContain('4 points')
    expect(wrapper.get('[data-testid="perf-CLIMB-readback"]').text()).toContain('rate of climb in ft/min')
    expect(evaluateClimbDraft(climb.value).climbSpeed).toBeUndefined()

    await wrapper.get('[aria-label="Climb speed value"]').setValue('70')
    await wrapper.get('[aria-label="Climb speed source reference"]').setValue('synthetic page 5-9')
    const result = evaluateClimbDraft(climb.value)
    expect(result.blocked).toBe(false)
    expect(result.climbSpeed).toEqual({ value: 70, unit: 'kt', basis: 'IAS', reference: 'synthetic page 5-9' })
    expect(result.climbPerformance?.dataPoints).toHaveLength(4)
  })
})
