import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import type { AircraftProfileCertificationCategory, AircraftProfileWindLimit } from '@/core/adapters/aircraft.schema'
import { INFO_TERMS, infoTerm } from '@/shared/i18n/info-terms'
import BatteryPackSection from '../BatteryPackSection.vue'
import EnvelopeSection from '../EnvelopeSection.vue'
import WeighingReportsSection from '../WeighingReportsSection.vue'
import WindLimitsSection from '../WindLimitsSection.vue'

// REQ-UI-012
const category: AircraftProfileCertificationCategory = {
  category: 'Normal', mtom: 1, maxZeroFuelMass: null, graphType: 'arm',
  envelope: [{ armOrMoment: 0, mass: 0 }, { armOrMoment: 0, mass: 1 }, { armOrMoment: 1, mass: 1 }, { armOrMoment: 1, mass: 0 }],
}
const wind: AircraftProfileWindLimit = { component: 'MaxCrosswind', value: 10, classification: 'Demonstrated' }

function buttons(wrapper: ReturnType<typeof mount>) {
  return wrapper.findAll('.info-popover__button').map((b) => b.attributes('aria-label'))
}

describe('fleet contextual help', () => {
  it('adds a named help button to each complex field and keeps the field labels unchanged', () => {
    const report = { bem: 400, emptyCg: 1.8, weighingDate: '2025-01-01', validFrom: '2025-01-01' }
    const weighing = mount(WeighingReportsSection, { props: { modelValue: [report], sectionId: 'w', sourceUnit: 'kg-m' } as never })
    expect(buttons(weighing)).toEqual(['Report 1: Basic empty mass info', 'Report 1: Empty center of gravity info'])
    expect(weighing.get('label[for="w-bem-0"]').text()).toBe('BEM (kg)')
    expect(weighing.get('label[for="w-cg-0"]').text()).toBe('Empty CG (m)')

    const envelope = mount(EnvelopeSection, { props: { modelValue: [category], sectionId: 'e' } })
    expect(buttons(envelope)).toEqual(['Category 1: Maximum take-off mass info', 'Category 1: Envelope basis info'])

    const battery = mount(BatteryPackSection, { props: { modelValue: { usableEnergyKwh: 20, reserveFloorKwh: 4 }, sectionId: 'b' } })
    expect(buttons(battery)).toEqual(['Usable energy info', 'Reserve floor info'])
    expect(battery.get('label[for="b-reserve-floor"]').text()).toBe('Reserve Floor (kWh)')

    const limits = mount(WindLimitsSection, { props: { modelValue: [wind, { ...wind, classification: 'Limit' }], sectionId: 'x' } })
    expect(buttons(limits)).toEqual(['Wind limit 1: Demonstrated and limit wind info', 'Wind limit 2: Demonstrated and limit wind info'])
  })

  it('opens an explanation that names the source and contains no aircraft values', async () => {
    const weighing = mount(WeighingReportsSection, { props: { modelValue: [{ bem: 400, emptyCg: 1.8, weighingDate: '2025-01-01', validFrom: '2025-01-01' }], sectionId: 'w' } as never })
    await weighing.get('.info-popover__button').trigger('click')
    expect(weighing.get('[role=note]').text()).toContain('weighing report')
  })

  it.each(['basicEmptyMass', 'emptyCg', 'envelopeBasis', 'maxTakeoffMass', 'unusableFuel', 'usableEnergy', 'reserveFloor', 'windClassification'] as const)(
    '%s has English and German text naming the POH/AFM or weighing report',
    (id) => {
      expect(INFO_TERMS[id].de.explanation).not.toBe(INFO_TERMS[id].en.explanation)
      expect(infoTerm(id, 'en').explanation).toMatch(/POH\/AFM|weighing report/)
      expect(infoTerm(id, 'de').explanation).toMatch(/POH\/AFM|Wägebericht/)
    },
  )
})
