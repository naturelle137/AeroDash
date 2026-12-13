import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import type { AircraftProfileCertificationCategory, AircraftProfileWindLimit } from '@/core/adapters/aircraft.schema'
import { INFO_TERMS, infoTerm } from '@/shared/i18n/info-terms'
import IdentitySection from '../IdentitySection.vue'
import LoadPointsSection from '../LoadPointsSection.vue'
import PassengerProfilesSection from '../PassengerProfilesSection.vue'
import VerifyProfileDialog from '../VerifyProfileDialog.vue'
import BatteryPackSection from '../BatteryPackSection.vue'
import EnvelopeSection from '../EnvelopeSection.vue'
import WeighingReportsSection from '../WeighingReportsSection.vue'
import OperatingCostSection from '../OperatingCostSection.vue'
import WindLimitsSection from '../WindLimitsSection.vue'
import AircraftModelSelector from '../AircraftModelSelector.vue'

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

  it('places help beside the remaining Fleet fields without changing labels', () => {
    const identity = mount(IdentitySection, { props: { modelValue: { manufacturer: '', model: '', registration: '', icaoType: '', powertrain: 'piston', sourceUnit: 'kg-m', referenceDatumDescription: '', referenceDatumLocation: '' }, sectionId: 'i' } as never })
    expect(buttons(identity)).toEqual(['Manufacturer info', 'Model info', 'ICAO Type Designator info', 'POH mass unit info', 'POH arm unit info', 'Description: Reference datum info', 'Location: Reference datum info'])
    expect(identity.get('label[for="i-sourceUnit"]').text()).toBe('POH Mass Unit')
    expect(identity.get('label[for="i-refDatumDesc"]').text()).toBe('Reference Datum — Description')
    const stations = mount(LoadPointsSection, { props: { modelValue: [{ name: 'Test', kind: 'seat', arm: 1, armLookup: [], operationalLimit: null, defaultQuantity: 0, unit: 'kg', allowableCategories: null, fuelTank: null }], sectionId: 's' } as never })
    expect(buttons(stations)).toEqual(['Station 1: Station arm info', 'Station 1: Station unit info'])
    expect(stations.get('label[for="s-unit-0"]').text()).toBe('Unit')
    const passengers = mount(PassengerProfilesSection, { props: { modelValue: [{ name: 'Test', standardWeight: 80, unit: 'kg' }], sectionId: 'p' } })
    expect(buttons(passengers)).toEqual(['Passenger profile 1: Passenger standard weight info'])
    expect(passengers.get('label[for="p-weight-0"]').text()).toBe('Standard weight (kg)')
    const dialog = mount(VerifyProfileDialog, { props: { open: true, registration: 'TEST' }, global: { stubs: { teleport: true } } })
    expect(buttons(dialog)).toEqual(['Profile sign-off info'])
  })

  it('opens an explanation that names the source and contains no aircraft values', async () => {
    const weighing = mount(WeighingReportsSection, { props: { modelValue: [{ bem: 400, emptyCg: 1.8, weighingDate: '2025-01-01', validFrom: '2025-01-01' }], sectionId: 'w' } as never })
    await weighing.get('.info-popover__button').trigger('click')
    expect(weighing.get('[role=note]').text()).toContain('weighing report')
  })

  it.each(['basicEmptyMass', 'emptyCg', 'envelopeBasis', 'maxTakeoffMass', 'unusableFuel', 'usableEnergy', 'reserveFloor', 'windClassification', 'pohMassUnit', 'pohArmUnit', 'referenceDatum', 'stationArm', 'stationUnit', 'passengerWeight', 'profileSignoff'] as const)(
    '%s has English and German text naming the POH/AFM or weighing report',
    (id) => {
      expect(INFO_TERMS[id].de.explanation).not.toBe(INFO_TERMS[id].en.explanation)
      expect(infoTerm(id, 'en').explanation).toMatch(/POH\/AFM|weighing report/)
      expect(infoTerm(id, 'de').explanation).toMatch(/POH\/AFM|Wägebericht/)
    },
  )
})

it('explains performance review and unavailable tables in both languages', async () => {
  const { default: PerformanceTablesReview } = await import('../PerformanceTablesReview.vue')
  const profile = { performanceProfiles: [{ flightPhase: 'TakeoffRoll', dataPoints: [], sourceUnits: { mass: 'invalid' } }] }
  const review = mount(PerformanceTablesReview, { props: { profile } as never })
  const ids = ['fleetTablePhase', 'fleetTablePoints', 'fleetTableUnits', 'fleetTableUnavailable'] as const
  expect(buttons(review)).toEqual(ids.map((id) => `${id === 'fleetTableUnavailable' ? 'TakeoffRoll: ' : ''}${infoTerm(id).label} info`))
  for (const [index, id] of ids.entries()) {
    await review.findAll('.info-popover__button')[index]!.trigger('click')
    expect(review.findAll('[role=note]')[index]!.text()).toContain(infoTerm(id).explanation)
    expect(infoTerm(id, 'en').explanation).toContain('POH/AFM')
    expect(infoTerm(id, 'de').explanation).toContain('POH/AFM')
    expect(infoTerm(id, 'de').explanation).not.toBe(infoTerm(id, 'en').explanation)
  }
  expect(review.get('[role=alert]').text()).toContain('lookup unavailable')
})


it.each(['en', 'de'] as const)('opens each performance explanation in %s', async (locale) => {
  const language = vi.spyOn(navigator, 'language', 'get').mockReturnValue(locale)
  try {
    const { default: PerformanceTablesReview } = await import('../PerformanceTablesReview.vue')
    const profile = { performanceProfiles: [{ flightPhase: 'TakeoffRoll', dataPoints: [], sourceUnits: { mass: 'invalid' } }] }
    const review = mount(PerformanceTablesReview, { props: { profile } as never })
    review.findAll('details').forEach((details) => { (details.element as HTMLDetailsElement).open = true })
    for (const id of ['fleetTablePhase', 'fleetTablePoints', 'fleetTableUnits', 'fleetTableUnavailable'] as const) {
      const button = review.findAll('button').find((element) => element.attributes('aria-label')?.includes(infoTerm(id, locale).label))!
      await button.trigger('click')
      expect(review.findAll('[role=note]').find((note) => note.isVisible() && note.text().includes(infoTerm(id, locale).explanation))).toBeDefined()
    }
  } finally {
    language.mockRestore()
  }
})

it.each(['en', 'de'] as const)('provides Fleet status, restore and table help in %s', (locale) => {
  for (const id of ['fleetProfileStatus', 'fleetBackupRestore', 'fleetTableImport'] as const) {
    expect(infoTerm(id, locale).label).toBeTruthy()
    expect(infoTerm(id, locale).explanation).toBeTruthy()
    expect(infoTerm(id, 'en').explanation).not.toBe(infoTerm(id, 'de').explanation)
  }
})

describe('operating cost help', () => {
  const props = { sectionId: 'o', costText: '', fuelCostIncluded: false, error: 'Bad amount' }

  it('adds named help to both controls, keeps labels, shortens the hint and keeps the alert', () => {
    const section = mount(OperatingCostSection, { props })
    expect(buttons(section)).toEqual(['Flight-hour cost info', 'Fuel in cost info'])
    expect(section.get('label[for="o-cost"]').text()).toBe('Operating cost per flight hour')
    expect(section.get('.checkbox-row').text()).toContain('Fuel included')
    expect(section.get('.field-hint').text().length).toBeLessThan(60)
    expect(section.get('[role=alert]').text()).toBe('Bad amount')
  })

  it.each(['en', 'de'] as const)('opens both explanations in %s', async (locale) => {
    const language = vi.spyOn(navigator, 'language', 'get').mockReturnValue(locale)
    try {
      const section = mount(OperatingCostSection, { props })
      for (const [index, id] of (['operatingCost', 'operatingCostFuel'] as const).entries()) {
        await section.findAll('.info-popover__button')[index]!.trigger('click')
        expect(section.findAll('[role=note]')[index]!.text()).toContain(infoTerm(id, locale).explanation)
      }
      expect(infoTerm('operatingCost', 'de').explanation).not.toBe(infoTerm('operatingCost', 'en').explanation)
      expect(infoTerm('operatingCostFuel', 'de').explanation).not.toBe(infoTerm('operatingCostFuel', 'en').explanation)
    } finally {
      language.mockRestore()
    }
  })
})

it('adds help to the wizard model selector without changing its labels', async () => {
  const selector = mount(AircraftModelSelector)
  expect(buttons(selector)).toEqual(['Manufacturer info', 'Model info', 'ICAO Type Designator info'])
  expect(selector.get('label[for="manufacturer-select"]').text()).toBe('Manufacturer')
  expect(selector.get('label[for="model-input"]').text()).toBe('Model')
  expect(selector.get('label[for="icao-designator-input"]').text()).toBe('ICAO Type Designator')
  await selector.findAll('.info-popover__button')[2]!.trigger('click')
  expect(selector.findAll('[role=note]')[2]!.text()).toContain('Doc 8643')
  const other = mount(AircraftModelSelector, { props: { manufacturer: 'Other' } })
  expect(buttons(other)).toHaveLength(3)
})

it.each(['modelManufacturer', 'modelName', 'icaoTypeDesignator'] as const)('%s has English and German text naming the POH/AFM', (id) => {
  expect(INFO_TERMS[id].de.explanation).not.toBe(INFO_TERMS[id].en.explanation)
  expect(infoTerm(id, 'en').explanation).toMatch(/POH\/AFM/)
  expect(infoTerm(id, 'de').explanation).toMatch(/POH\/AFM/)
})
