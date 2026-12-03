import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import PassengerProfilesSection from '../PassengerProfilesSection.vue'

describe('PassengerProfilesSection — standard weight unit', () => {
  const label = (unit: 'kg' | 'lbs') =>
    mount(PassengerProfilesSection, {
      props: { modelValue: [{ name: 'Adult', standardWeight: 80, unit }], sectionId: 'pp' },
    }).find('label[for="pp-weight-0"]').text()
  it('shows the unit M&B interprets the value in', () => {
    expect(label('kg')).toBe('Standard weight (kg)')
    expect(label('lbs')).toBe('Standard weight (lb)')
  })
})
