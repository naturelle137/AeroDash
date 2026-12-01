/**
 * Unit tests for DecimalInput.vue
 *
 * @see frontend/src/shared/components/DecimalInput.vue
 */


import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import DecimalInput from '../DecimalInput.vue'
import { provideDecimalValidity } from '@/shared/composables/useDecimalValidity'

async function typeValue(wrapper: ReturnType<typeof mount>, value: string): Promise<void> {
  const input = wrapper.find('input')
  await input.setValue(value)
  await input.trigger('input')
}

describe('DecimalInput — decimal precision', () => {
  it('preserves precision when typing 1.105 (no trailing-zero strip)', async () => {
    const wrapper = mount(DecimalInput, {
      props: { modelValue: null, allowNull: true },
    })
    await typeValue(wrapper, '1.105')
    // Raw string is preserved
    const input = wrapper.find('input')
    expect((input.element as HTMLInputElement).value).toBe('1.105')
    // Emitted value is the correct float
    const emitted = (wrapper.emitted('update:modelValue') ?? []) as unknown[][]
    const lastEmit = emitted[emitted.length - 1]?.[0]
    expect(lastEmit).toBeCloseTo(1.105, 5)
  })

  it('preserves intermediate trailing dot while typing', async () => {
    const wrapper = mount(DecimalInput, {
      props: { modelValue: null, allowNull: true },
    })
    await typeValue(wrapper, '1.')
    // Intermediate state — should NOT emit a new value
    const emitted = wrapper.emitted('update:modelValue') ?? []
    expect(emitted).toHaveLength(0)
    // Raw string preserved
    const input = wrapper.find('input')
    expect((input.element as HTMLInputElement).value).toBe('1.')
  })
})

describe('DecimalInput — comma decimal separator', () => {
  it('accepts comma as decimal separator and parses the same as dot', async () => {
    const wrapper = mount(DecimalInput, {
      props: { modelValue: null, allowNull: true },
    })
    await typeValue(wrapper, '1,105')
    const emitted = (wrapper.emitted('update:modelValue') ?? []) as unknown[][]
    const lastEmit = emitted[emitted.length - 1]?.[0]
    expect(lastEmit).toBeCloseTo(1.105, 5)
  })
})

describe('DecimalInput — empty string / null', () => {
  it('emits null on empty string when allowNull=true', async () => {
    const wrapper = mount(DecimalInput, {
      props: { modelValue: 5, allowNull: true },
    })
    await typeValue(wrapper, '')
    const emitted = (wrapper.emitted('update:modelValue') ?? []) as unknown[][]
    expect(emitted[emitted.length - 1]?.[0]).toBeNull()
  })

  it('emits 0 on empty string when allowNull=false', async () => {
    const wrapper = mount(DecimalInput, {
      props: { modelValue: 5, allowNull: false },
    })
    await typeValue(wrapper, '')
    const emitted = (wrapper.emitted('update:modelValue') ?? []) as unknown[][]
    expect(emitted[emitted.length - 1]?.[0]).toBe(0)
  })
})

describe('DecimalInput — min enforcement', () => {
  it('does not emit a value below min=0 while typing a negative number', async () => {
    const wrapper = mount(DecimalInput, {
      props: { modelValue: 0, min: 0 },
    })
    await typeValue(wrapper, '-5')
    // Should NOT have emitted -5
    const emitted = (wrapper.emitted('update:modelValue') ?? []) as unknown[][]
    const values = emitted.map((e) => e[0])
    expect(values).not.toContain(-5)
  })

  it('emits valid value when within min bound', async () => {
    const wrapper = mount(DecimalInput, {
      props: { modelValue: 0, min: 0 },
    })
    await typeValue(wrapper, '10')
    const emitted = (wrapper.emitted('update:modelValue') ?? []) as unknown[][]
    expect(emitted[emitted.length - 1]?.[0]).toBe(10)
  })
})

describe('DecimalInput — forbidden characters & out-of-range rejection', () => {
  function rejections(wrapper: ReturnType<typeof mount>): { reason: string }[] {
    return (wrapper.emitted('reject') ?? []).map((e) => e[0] as { reason: string })
  }

  function values(wrapper: ReturnType<typeof mount>): unknown[] {
    return (wrapper.emitted('update:modelValue') ?? []).map((e) => e[0])
  }

  it('strips "e" and emits reject(invalid) instead of expanding "1e2" to 100', async () => {
    const wrapper = mount(DecimalInput, { props: { modelValue: null, allowNull: true } })
    await typeValue(wrapper, '1e2')

    expect(values(wrapper)).not.toContain(100)
    expect(rejections(wrapper).some((r) => r.reason === 'invalid')).toBe(true)
    expect((wrapper.find('input').element as HTMLInputElement).value).toBe('12')
  })

  it('strips a leading "+" and flags it invalid', async () => {
    const wrapper = mount(DecimalInput, { props: { modelValue: null, allowNull: true } })
    await typeValue(wrapper, '+5')

    expect(rejections(wrapper).some((r) => r.reason === 'invalid')).toBe(true)
    expect((wrapper.find('input').element as HTMLInputElement).value).toBe('5')
  })

  it('emits reject(min) and no value when the typed number is below min', async () => {
    const wrapper = mount(DecimalInput, { props: { modelValue: 10, min: 5 } })
    await typeValue(wrapper, '2')

    expect(values(wrapper)).not.toContain(2)
    expect(rejections(wrapper).some((r) => r.reason === 'min')).toBe(true)
  })

  it('emits reject(max) and no value when the typed number is above max', async () => {
    const wrapper = mount(DecimalInput, { props: { modelValue: 10, max: 100 } })
    await typeValue(wrapper, '150')

    expect(values(wrapper)).not.toContain(150)
    expect(rejections(wrapper).some((r) => r.reason === 'max')).toBe(true)
  })

  it('does not emit reject for a clean in-range value', async () => {
    const wrapper = mount(DecimalInput, {
      props: { modelValue: null, allowNull: true, min: 0, max: 100 },
    })
    await typeValue(wrapper, '42')

    expect(wrapper.emitted('reject')).toBeFalsy()
    expect(values(wrapper)).toContain(42)
  })
})

describe('DecimalInput — external modelValue sync', () => {
  it('syncs rawString when parent resets modelValue to null', async () => {
    const wrapper = mount(DecimalInput, {
      props: { modelValue: 42, allowNull: true },
    })
    await wrapper.setProps({ modelValue: null })
    const input = wrapper.find('input')
    expect((input.element as HTMLInputElement).value).toBe('')
  })

  it('syncs rawString when parent sets a new numeric modelValue', async () => {
    const wrapper = mount(DecimalInput, {
      props: { modelValue: null, allowNull: true },
    })
    await wrapper.setProps({ modelValue: 3.14 })
    const input = wrapper.find('input')
    expect((input.element as HTMLInputElement).value).toBe('3.14')
  })
})

describe('DecimalInput — mobile keyboard', () => {
  it('requests a keyboard with a minus key when negative values are allowed', () => {
    const wrapper = mount(DecimalInput, { props: { modelValue: null } })
    expect(wrapper.find('input').attributes('inputmode')).toBe('text')
  })

  it('keeps the decimal pad when the minimum is non-negative', () => {
    const wrapper = mount(DecimalInput, { props: { modelValue: null, min: 0 } })
    expect(wrapper.find('input').attributes('inputmode')).toBe('decimal')
  })
})

describe('DecimalInput — strict entry inside a validity registry', () => {
  let hasInvalid: { value: boolean }
  const Host = defineComponent({
    props: { modelValue: { type: Number, default: 5 }, show: { type: Boolean, default: true }, min: Number, max: Number, allowNull: Boolean },
    emits: ['update:modelValue'],
    setup(props, { emit }) {
      hasInvalid = provideDecimalValidity().hasInvalid
      return () =>
        props.show
          ? h(DecimalInput, {
              modelValue: props.modelValue,
              min: props.min,
              max: props.max,
              allowNull: props.allowNull,
              'onUpdate:modelValue': (v: number | null) => emit('update:modelValue', v),
            })
          : null
    },
  })

  it.each(['12.', '12,', '-', '1,2,3', '1.2.3', '1e2', '--1'])(
    'keeps %s visible, flags it and commits nothing',
    async (text) => {
      const wrapper = mount(Host)
      const input = wrapper.find('input')
      await input.setValue(text)
      await input.trigger('blur')
      expect((input.element as HTMLInputElement).value).toBe(text)
      expect(input.attributes('aria-invalid')).toBe('true')
      expect(wrapper.find('[role="alert"]').exists()).toBe(true)
      expect(input.attributes('aria-describedby')).toBe(wrapper.find('[role="alert"]').attributes('id'))
      expect(wrapper.emitted('update:modelValue')).toBeUndefined()
      expect(hasInvalid.value).toBe(true)
    },
  )

  it('flags out-of-range values without clamping or committing', async () => {
    const wrapper = mount(Host, { props: { min: 1, max: 10 } })
    const input = wrapper.find('input')
    await input.setValue('11')
    await input.trigger('blur')
    expect((input.element as HTMLInputElement).value).toBe('11')
    expect(input.attributes('aria-invalid')).toBe('true')
    await input.setValue('0')
    expect(wrapper.find('[role="alert"]').text()).toContain('Minimum')
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })

  it('commits valid point and comma entries and clears the flag', async () => {
    const wrapper = mount(Host)
    const input = wrapper.find('input')
    await input.setValue('12.')
    expect(hasInvalid.value).toBe(true)
    await input.setValue('12,5')
    expect(hasInvalid.value).toBe(false)
    expect(input.attributes('aria-invalid')).toBeUndefined()
    await input.setValue('3.25')
    expect(wrapper.emitted('update:modelValue')).toEqual([[12.5], [3.25]])
  })

  it('an empty optional field stays empty and valid', async () => {
    const wrapper = mount(Host, { props: { allowNull: true } })
    const input = wrapper.find('input')
    await input.setValue('')
    await input.trigger('blur')
    expect(wrapper.emitted('update:modelValue')).toEqual([[null], [null]])
    expect(hasInvalid.value).toBe(false)
  })

  it('releases the flag when the invalid field is removed', async () => {
    const wrapper = mount(Host)
    await wrapper.find('input').setValue('1,2,3')
    expect(hasInvalid.value).toBe(true)
    await wrapper.setProps({ show: false })
    expect(hasInvalid.value).toBe(false)
  })
})

describe('DecimalInput — ambiguous thousands comma (explicit opt-in)', () => {
  it('rejects "1,200" in strict mode, names both readings and never stores it', async () => {
    let hasInvalid!: { value: boolean }
    const Host = defineComponent({
      setup() {
        hasInvalid = provideDecimalValidity().hasInvalid
        return () => h(DecimalInput, { modelValue: 5, thousandsAmbiguous: true, ambiguityLabel: 'BEM' })
      },
    })
    const wrapper = mount(Host)
    const input = wrapper.find('input')
    await input.setValue('1,200')
    const alert = wrapper.find('[role="alert"]').text()
    expect(alert).toContain('1.200')
    expect(alert).toContain('1200')
    expect(hasInvalid.value).toBe(true)
    const inner = wrapper.findComponent(DecimalInput)
    expect(inner.emitted('update:modelValue')).toBeUndefined()
    expect(inner.emitted('reject')?.[0]?.[0]).toMatchObject({ reason: 'ambiguous' })
    await input.setValue('1.200')
    expect(inner.emitted('update:modelValue')?.slice(-1)[0]).toEqual([1.2])
    expect(hasInvalid.value).toBe(false)
  })

  it('emits null (not 1.2) in preserve-invalid mode', async () => {
    const wrapper = mount(DecimalInput, {
      props: { modelValue: 80, allowNull: true, preserveInvalid: true, thousandsAmbiguous: true },
    })
    await typeValue(wrapper, '1,200')
    expect(wrapper.emitted('update:modelValue')?.slice(-1)[0]).toEqual([null])
    expect(wrapper.emitted('reject')?.[0]?.[0]).toMatchObject({ reason: 'ambiguous' })
    expect((wrapper.find('input').element as HTMLInputElement).value).toBe('1,200')
  })

  it('keeps 1,234 as 1.234 where the caller does not opt in', async () => {
    const wrapper = mount(DecimalInput, { props: { modelValue: null, allowNull: true } })
    await typeValue(wrapper, '1,234')
    expect(wrapper.emitted('update:modelValue')?.slice(-1)[0]).toEqual([1.234])
    expect(wrapper.emitted('reject')).toBeUndefined()
  })

  it('still reads a point as a decimal point and 1200 as 1200', async () => {
    const wrapper = mount(DecimalInput, {
      props: { modelValue: null, allowNull: true, preserveInvalid: true, thousandsAmbiguous: true },
    })
    await typeValue(wrapper, '1.200')
    expect(wrapper.emitted('update:modelValue')?.slice(-1)[0]).toEqual([1.2])
    await typeValue(wrapper, '1200')
    expect(wrapper.emitted('update:modelValue')?.slice(-1)[0]).toEqual([1200])
  })
})
