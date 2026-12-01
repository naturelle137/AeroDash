import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import WeighingReportsSection from '../WeighingReportsSection.vue'
import WindLimitsSection from '../WindLimitsSection.vue'
import BatteryPackSection from '../BatteryPackSection.vue'
import { provideDecimalValidity } from '@/shared/composables/useDecimalValidity'
import type {
  AircraftProfileBatteryPack,
  AircraftProfileWeighingReport,
  AircraftProfileWindLimit,
} from '@/core/adapters/aircraft.schema'

// Hosts the section like the Fleet wizard/editor: v-model plus a validity registry.
function host<T>(section: object, initial: T) {
  const model = ref(initial) as { value: T }
  let invalid = { value: false }
  const Host = defineComponent({
    setup() {
      invalid = provideDecimalValidity().hasInvalid as unknown as { value: boolean }
      return () =>
        h(section, {
          modelValue: model.value,
          sectionId: 't',
          'onUpdate:modelValue': (v: T) => {
            model.value = v
          },
        })
    },
  })
  const wrapper = mount(Host, { attachTo: document.body })
  return { wrapper, model, invalid: () => invalid.value }
}

async function type(wrapper: ReturnType<typeof mount>, id: string, text: string) {
  const el = wrapper.find(`#${id}`)
  await el.setValue(text)
  await nextTick()
}

const report = (o: Partial<AircraftProfileWeighingReport> = {}): AircraftProfileWeighingReport => ({
  bem: 500,
  emptyCg: 1.2,
  weighingDate: '2025-01-01',
  validFrom: '2025-01-01',
  ...o,
})

describe('Fleet mandatory numbers', () => {
  it('loading an existing profile raises no flag', () => {
    const { invalid } = host(WeighingReportsSection, [report({ emptyCg: -0.2 })])
    expect(invalid()).toBe(false)
  })

  it('a cleared Empty CG is flagged, not stored as 0, and re-entry clears it', async () => {
    const { wrapper, model, invalid } = host(WeighingReportsSection, [report()])
    await type(wrapper, 't-cg-0', '')
    expect(invalid()).toBe(true)
    expect(wrapper.text()).toContain('Enter a value.')
    expect((model.value as AircraftProfileWeighingReport[])[0]!.emptyCg).toBeNaN()
    await type(wrapper, 't-cg-0', '1.5')
    expect(invalid()).toBe(false)
    expect((model.value as AircraftProfileWeighingReport[])[0]!.emptyCg).toBe(1.5)
  })

  it('an explicitly typed 0 and a negative Empty CG are accepted', async () => {
    const { wrapper, model, invalid } = host(WeighingReportsSection, [report()])
    await type(wrapper, 't-cg-0', '0')
    expect(invalid()).toBe(false)
    expect((model.value as AircraftProfileWeighingReport[])[0]!.emptyCg).toBe(0)
    await type(wrapper, 't-cg-0', '-0.3')
    expect(invalid()).toBe(false)
    expect((model.value as AircraftProfileWeighingReport[])[0]!.emptyCg).toBe(-0.3)
  })

  it('a new weighing row starts empty and blocks until entered; removing it clears the flag', async () => {
    const { wrapper, model, invalid } = host(WeighingReportsSection, [report()])
    await wrapper.find('.btn-add-row').trigger('click')
    await nextTick()
    const rows = model.value as AircraftProfileWeighingReport[]
    expect(rows).toHaveLength(2)
    expect(rows[1]!.bem).toBeNaN()
    expect(rows[1]!.emptyCg).toBeNaN()
    expect((wrapper.find('#t-bem-1').element as HTMLInputElement).value).toBe('')
    expect(invalid()).toBe(true)
    await wrapper.findAll('.btn-remove-row')[1]!.trigger('click')
    await nextTick()
    expect(invalid()).toBe(false)
  })

  it('a cleared wind limit value is flagged; typed 0 is accepted', async () => {
    const limits: AircraftProfileWindLimit[] = [
      { component: 'MaxCrosswind', value: 15, classification: 'Demonstrated' },
    ]
    const { wrapper, model, invalid } = host(WindLimitsSection, limits)
    await type(wrapper, 't-value-0', '')
    expect(invalid()).toBe(true)
    expect((model.value as AircraftProfileWindLimit[])[0]!.value).toBeNaN()
    await type(wrapper, 't-value-0', '0')
    expect(invalid()).toBe(false)
    expect((model.value as AircraftProfileWindLimit[])[0]!.value).toBe(0)
  })

  it('a new wind limit row starts empty and removal clears the flag', async () => {
    const { wrapper, invalid } = host(WindLimitsSection, [] as AircraftProfileWindLimit[])
    await wrapper.find('.btn-add-row').trigger('click')
    await nextTick()
    expect((wrapper.find('#t-value-0').element as HTMLInputElement).value).toBe('')
    expect(invalid()).toBe(true)
    await wrapper.find('.btn-remove-row').trigger('click')
    await nextTick()
    expect(invalid()).toBe(false)
  })

  it('cleared usable energy and reserve floor are flagged, not stored as 0', async () => {
    const pack: AircraftProfileBatteryPack = { usableEnergyKwh: 24.8, reserveFloorKwh: 4 }
    const { wrapper, model, invalid } = host(BatteryPackSection, pack)
    await type(wrapper, 't-reserve-floor', '')
    expect(invalid()).toBe(true)
    expect((model.value as AircraftProfileBatteryPack).reserveFloorKwh).toBeNaN()
    await type(wrapper, 't-reserve-floor', '0')
    expect(invalid()).toBe(false)
    expect((model.value as AircraftProfileBatteryPack).reserveFloorKwh).toBe(0)
    await type(wrapper, 't-usable-energy', '')
    expect(invalid()).toBe(true)
    expect((model.value as AircraftProfileBatteryPack).usableEnergyKwh).toBeNaN()
  })
})
