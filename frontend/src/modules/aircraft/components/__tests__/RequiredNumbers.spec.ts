import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import WeighingReportsSection from '../WeighingReportsSection.vue'
import WindLimitsSection from '../WindLimitsSection.vue'
import BatteryPackSection from '../BatteryPackSection.vue'
import EnvelopeSection from '../EnvelopeSection.vue'
import LoadPointsSection from '../LoadPointsSection.vue'
import { envelopeComplete, loadPointNumbersComplete } from '../../services/profile.validator'
import { provideDecimalValidity } from '@/shared/composables/useDecimalValidity'
import type {
  AircraftProfileBatteryPack,
  AircraftProfileCertificationCategory,
  AircraftProfileLoadPoint,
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

describe('Fleet envelope and fuel tank numbers (cleared is flagged, not 0)', () => {
  const cat = (): AircraftProfileCertificationCategory => ({
    category: 'Normal',
    mtom: 1000,
    maxZeroFuelMass: null,
    graphType: 'arm',
    envelope: [
      { armOrMoment: 0.9, mass: 600 },
      { armOrMoment: 0.9, mass: 1000 },
      { armOrMoment: 1.2, mass: 1000 },
      { armOrMoment: 1.2, mass: 600 },
    ],
  })
  const cats = (m: unknown) => m as AircraftProfileCertificationCategory[]

  it('loading an existing envelope raises no flag', () => {
    expect(host(EnvelopeSection, [cat()]).invalid()).toBe(false)
  })

  it('cleared MTOM, point arm and point mass are flagged; re-entry and typed 0 clear the flag', async () => {
    const { wrapper, model, invalid } = host(EnvelopeSection, [cat()])
    await type(wrapper, 't-mtom-0', '')
    expect(invalid()).toBe(true)
    expect(cats(model.value)[0]!.mtom).toBeNaN()
    await type(wrapper, 't-mtom-0', '950')
    expect(invalid()).toBe(false)
    expect(cats(model.value)[0]!.mtom).toBe(950)

    await type(wrapper, 't-env-arm-0-1', '')
    expect(invalid()).toBe(true)
    expect(cats(model.value)[0]!.envelope[1]!.armOrMoment).toBeNaN()
    await type(wrapper, 't-env-arm-0-1', '0')
    expect(invalid()).toBe(false)
    expect(cats(model.value)[0]!.envelope[1]!.armOrMoment).toBe(0)

    await type(wrapper, 't-env-mass-0-2', '')
    expect(invalid()).toBe(true)
    expect(cats(model.value)[0]!.envelope[2]!.mass).toBeNaN()
    expect(envelopeComplete(cats(model.value)[0]!)).toBe(false)
    await type(wrapper, 't-env-mass-0-2', '0')
    expect(invalid()).toBe(false)
    expect(envelopeComplete(cats(model.value)[0]!)).toBe(true)
  })

  it('a new point starts empty and blocks; removing it clears the flag', async () => {
    const { wrapper, model, invalid } = host(EnvelopeSection, [cat()])
    await wrapper.find('.btn-add-row').trigger('click')
    await nextTick()
    const pts = cats(model.value)[0]!.envelope
    expect(pts).toHaveLength(5)
    expect(pts[4]!.armOrMoment).toBeNaN()
    expect((wrapper.find('#t-env-mass-0-4').element as HTMLInputElement).value).toBe('')
    expect(invalid()).toBe(true)
    await wrapper.findAll('.btn-remove-row')[4]!.trigger('click')
    await nextTick()
    expect(invalid()).toBe(false)
  })

  it('a new category starts empty and blocks', async () => {
    const { wrapper, model, invalid } = host(EnvelopeSection, [cat()])
    await wrapper.find('.btn-add-category').trigger('click')
    await nextTick()
    expect(cats(model.value)[1]!.mtom).toBeNaN()
    expect(invalid()).toBe(true)
  })

  const tank = (): AircraftProfileLoadPoint => ({
    name: 'Main',
    kind: 'fuel',
    arm: 1.1,
    armLookup: [],
    operationalLimit: null,
    defaultQuantity: 50,
    unit: 'L',
    allowableCategories: null,
    fuelTank: { unusableFuel: 3, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] },
  })

  it('cleared unusable fuel is flagged, not stored as 0; typed 0 is accepted', async () => {
    const { wrapper, model, invalid } = host(LoadPointsSection, [tank()])
    await type(wrapper, 't-unusable-0', '')
    expect(invalid()).toBe(true)
    const lp = () => (model.value as AircraftProfileLoadPoint[])[0]!
    expect(lp().fuelTank!.unusableFuel).toBeNaN()
    expect(loadPointNumbersComplete(lp())).toBe(false)
    await type(wrapper, 't-unusable-0', '0')
    expect(invalid()).toBe(false)
    expect(lp().fuelTank!.unusableFuel).toBe(0)
    expect(loadPointNumbersComplete(lp())).toBe(true)
  })

  it('a new fuel tank starts with empty unusable fuel and arm; removal clears the flag', async () => {
    const { wrapper, model, invalid } = host(LoadPointsSection, [] as AircraftProfileLoadPoint[])
    const addTank = wrapper.findAll('button').find((b) => /fuel tank/i.test(b.text()))!
    await addTank.trigger('click')
    await nextTick()
    const lp = (model.value as AircraftProfileLoadPoint[])[0]!
    expect(lp.fuelTank!.unusableFuel).toBeNaN()
    expect(lp.arm).toBeNull()
    expect(loadPointNumbersComplete(lp)).toBe(false)
    expect(invalid()).toBe(true)
    await wrapper.find('.btn-remove-row').trigger('click')
    await nextTick()
    expect(invalid()).toBe(false)
  })

  const station = (o: Partial<AircraftProfileLoadPoint> = {}): AircraftProfileLoadPoint => ({
    ...tank(),
    name: 'Seat',
    kind: 'occupant',
    arm: null,
    fuelTank: null,
    ...o,
  })

  it('a new station flags a missing arm with text and aria-invalid; entry clears it, typed 0 is accepted', async () => {
    const { wrapper, model, invalid } = host(LoadPointsSection, [] as AircraftProfileLoadPoint[])
    const add = wrapper.findAll('button').find((b) => /add load station/i.test(b.text()))!
    await add.trigger('click')
    await nextTick()
    expect(invalid()).toBe(true)
    expect(wrapper.find('#t-arm-0').attributes('aria-invalid')).toBe('true')
    expect(wrapper.find('.decimal-input-error').text()).toBe('Enter a value.')
    await type(wrapper, 't-arm-0', '1.9')
    expect(invalid()).toBe(false)
    expect(wrapper.find('#t-arm-0').attributes('aria-invalid')).toBeUndefined()
    await type(wrapper, 't-arm-0', '')
    expect(wrapper.find('#t-arm-0').attributes('aria-invalid')).toBe('true')
    await type(wrapper, 't-arm-0', '0')
    expect(invalid()).toBe(false)
    expect((model.value as AircraftProfileLoadPoint[])[0]!.arm).toBe(0)
  })

  it('a new fuel tank flags the missing arm', async () => {
    const { wrapper } = host(LoadPointsSection, [] as AircraftProfileLoadPoint[])
    await wrapper.findAll('button').find((b) => /fuel tank/i.test(b.text()))!.trigger('click')
    await nextTick()
    expect(wrapper.find('#t-arm-0').attributes('aria-invalid')).toBe('true')
  })

  it('a station with an arm table keeps its disabled arm unflagged; removing the table flags it', async () => {
    const { wrapper, model, invalid } = host(LoadPointsSection, [
      station({ armLookup: [{ massOrVolume: 0, moment: 0 }, { massOrVolume: 10, moment: 20 }] }),
    ])
    expect(invalid()).toBe(false)
    expect(wrapper.find('#t-arm-0').attributes('aria-invalid')).toBeUndefined()
    expect(wrapper.find('#t-arm-0').attributes('disabled')).toBeDefined()
    const m = model as { value: AircraftProfileLoadPoint[] }
    m.value = [{ ...m.value[0]!, armLookup: [] }]
    await nextTick()
    expect(invalid()).toBe(true)
    expect(wrapper.find('#t-arm-0').attributes('aria-invalid')).toBe('true')
    m.value = [{ ...m.value[0]!, armLookup: [{ massOrVolume: 0, moment: 0 }] }]
    await nextTick()
    expect(invalid()).toBe(false)
    expect(wrapper.find('#t-arm-0').attributes('aria-invalid')).toBeUndefined()
  })

  it('an emptied default quantity keeps its documented default 0, shown to the pilot', async () => {
    const { wrapper, model, invalid } = host(LoadPointsSection, [tank()])
    await type(wrapper, 't-qty-0', '')
    expect(invalid()).toBe(false)
    expect((model.value as AircraftProfileLoadPoint[])[0]!.defaultQuantity).toBe(0)
    expect(wrapper.text()).toContain('Empty means 0 L.')
  })
})
