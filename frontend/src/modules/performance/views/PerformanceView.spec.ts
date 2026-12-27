import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { beforeEach, expect, it, vi } from 'vitest'
import ManualRunwayPanel from '@/modules/airport/components/ManualRunwayPanel.vue'
import { testPohAircraft } from '../../../../tests/fixtures/poh-aircraft'
import { useFleetStore } from '@/modules/aircraft/stores/fleet.store'
import PerformanceView from './PerformanceView.vue'
import { candidateProvenance } from '../services/correction-source-messages'
import { CORRECTION_SOURCE_REGISTER } from '@/core/logic/performance.correction-sources'

// The runway form lives in Flight Prep; the host places it beside the view so these tests keep driving the real store.
const Host = defineComponent({ render: () => h('div', [h(PerformanceView), h(ManualRunwayPanel)]) })

beforeEach(() => { setActivePinia(createPinia()); localStorage.clear() })

/** Control inside the label whose own text starts with the given caption. */
function field(view: VueWrapper, caption: string) {
  const label = view.findAll('label').find((item) => item.text().startsWith(caption))
  if (!label) throw new Error(`No field ${caption}`)
  const target = label.attributes('for')
  return target ? view.get(`#${target}`) : label.find('input, select')
}
async function fillLookup(view: VueWrapper, mass: string, pressureAltitude: string, temperature: string) {
  await field(view, 'Enter pressure altitude directly').setValue(true)
  await field(view, 'Mass (kg)').setValue(mass)
  await field(view, 'Pressure altitude').setValue(pressureAltitude)
  await field(view, 'Temperature (°C)').setValue(temperature)
}
const results = (view: VueWrapper) => view.find('[aria-label="Base performance distances"]')

it('formats supported ranges without rounding lookup boundaries', async () => {
  const profile = testPohAircraft()
  for (const table of profile.performanceProfiles!) {
    table.extrapolation = 'prohibited'
    for (const point of table.dataPoints) {
      point.mass = point.mass === 800 ? 800.04 : 999.96
      point.pressureAltitude = point.pressureAltitude === 0 ? 0.04 : 1999.96
      point.temperature = point.temperature === 0 ? 0.04 : 19.96
    }
  }
  const fleet = useFleetStore()
  fleet.profiles = [profile]
  fleet.fleetLoadState = 'READY'
  vi.spyOn(fleet, 'loadAll').mockResolvedValue()
  const view = mount(Host, { global: { stubs: { RouterLink: true } } })
  await flushPromises()
  await view.get('select').setValue(profile.id)
  expect(view.get('.bounds caption').text()).toBe('All four tables')
  expect(view.findAll('.bounds tbody td').map((cell) => cell.text())).toEqual([
    '800.1 to 999.9 kg', '0.0 to 2000.0 ft', '0.0 to 20.0 °C',
  ])
  await fillLookup(view, '999.96', '1999.96', '19.96')
  expect(results(view).exists()).toBe(true)
  await field(view, 'Mass (kg)').setValue('999.97')
  expect(results(view).exists()).toBe(false)
  await field(view, 'Mass (kg)').setValue('999.96')
  await field(view, 'Pressure altitude').setValue('2000')
  expect(results(view).exists()).toBe(false)
  await field(view, 'Pressure altitude').setValue('1999.96')
  await field(view, 'Temperature (°C)').setValue('20')
  expect(results(view).exists()).toBe(false)
  await field(view, 'Temperature (°C)').setValue('0.04')
  await field(view, 'Pressure altitude').setValue('0.04')
  await field(view, 'Mass (kg)').setValue('800.04')
  expect(results(view).exists()).toBe(true)
  await field(view, 'Pressure altitude').setValue('0.03')
  expect(results(view).exists()).toBe(true)
  await field(view, 'Pressure altitude').setValue('0.04')
  await field(view, 'Temperature (°C)').setValue('0.03')
  expect(results(view).exists()).toBe(true)
})

function mountWith(profile = testPohAircraft()) {
  const fleet = useFleetStore()
  fleet.profiles = [profile]
  fleet.fleetLoadState = 'READY'
  vi.spyOn(fleet, 'loadAll').mockResolvedValue()
  const view = mount(Host, { global: { stubs: { RouterLink: true } } })
  return { view, select: async () => { await flushPromises(); await view.get('select').setValue(profile.id) } }
}

it('keeps one range block per table when one table differs', async () => {
  const profile = testPohAircraft()
  for (const point of profile.performanceProfiles![0]!.dataPoints) {
    if (point.temperature === 20) point.temperature = 25
  }
  const { view, select } = mountWith(profile)
  await select()
  expect(view.find('.bounds caption').exists()).toBe(false)
  const rows = view.findAll('.bounds tbody tr')
  expect(rows).toHaveLength(4)
  expect(rows.filter((row) => row.text().includes('0.0 to 25.0 °C'))).toHaveLength(1)
  expect(rows.filter((row) => row.text().includes('0.0 to 20.0 °C'))).toHaveLength(3)
})

it('opens the closed supported-ranges fold only when an entry is outside a range', async () => {
  const { view, select } = mountWith()
  await select()
  const fold = () => view.findAll('details').find((item) => item.get('summary').text().startsWith('Supported table ranges'))!
  await fillLookup(view, '900', '1000', '10')
  expect(fold().element.open).toBe(false)
  await field(view, 'Pressure altitude').setValue('2100')
  expect(fold().element.open).toBe(true)
})

it('uses persisted profiles and immediately clears results on numeric, selection and profile changes', async () => {
  const fleet = useFleetStore()
  fleet.profiles = [testPohAircraft(), { ...testPohAircraft(), id: '00000000-0000-4000-a000-000000000429', status: 'draft' }]
  fleet.fleetLoadState = 'READY'
  vi.spyOn(fleet, 'loadAll').mockResolvedValue()
  const view = mount(Host, { global: { stubs: { RouterLink: true } } })
  await flushPromises()
  await view.get('select').setValue(fleet.profiles[0]!.id)
  await fillLookup(view, '900', '1000', '10')
  expect(view.get('[aria-label="Base performance distances"]').text()).toContain('220.0 m')
  expect(results(view).text()).toContain('Base distances are uncorrected table values without operational factors or runway assessment.')
  expect(results(view).text()).toContain('1000 ft, entered directly')
  await field(view, 'Mass (kg)').setValue('')
  expect(view.find('[aria-label="Base performance distances"]').exists()).toBe(false)
  expect(view.text()).toContain('Enter a mass in kg.')
  await field(view, 'Mass (kg)').setValue('900')
  fleet.profiles[0]!.performanceProfiles = []
  await flushPromises()
  expect(results(view).exists()).toBe(false)
  await view.get('select').setValue(fleet.profiles[1]!.id)
  expect(view.get('[role="alert"]').text()).toContain('Draft')
  expect(view.find('[aria-label="Base performance distances"]').exists()).toBe(false)
})

it('reports storage error with retry and blocks computation', async () => {
  const fleet = useFleetStore()
  fleet.fleetLoadState = 'ERROR'
  fleet.fleetLoadError = 'Test read failure'
  vi.spyOn(fleet, 'loadAll').mockResolvedValue()
  const view = mount(Host, { global: { stubs: { RouterLink: true } } })
  await flushPromises()
  expect(view.get('[role="alert"]').text()).toContain('Test read failure')
  expect(view.find('form[aria-label="Performance lookup conditions"] button[type="submit"]').exists()).toBe(false)
  await view.get('[role="alert"] button').trigger('click')
  expect(fleet.loadAll).toHaveBeenCalledTimes(2)
})

it('clears results on source-unit and provenance edits and visibly blocks invalid declarations', async () => {
  const fleet = useFleetStore()
  fleet.profiles = [testPohAircraft()]
  fleet.fleetLoadState = 'READY'
  vi.spyOn(fleet, 'loadAll').mockResolvedValue()
  const view = mount(Host, { global: { stubs: { RouterLink: true } } })
  await flushPromises()
  await view.get('select').setValue(fleet.profiles[0]!.id)
  await fillLookup(view, '900', '1000', '10')
  expect(view.find('[aria-label="Base performance distances"]').exists()).toBe(true)
  fleet.profiles[0]!.performanceProfiles![0]!.sourceUnits = { mass: 'kg', pressureAltitude: 'ft', temperature: '°C', distance: 'm' }
  await flushPromises()
  expect(results(view).text()).toContain('220.0 m')
  fleet.profiles[0]!.performanceProfiles![0]!.sourceReference = 'Changed manual reference'
  await flushPromises()
  expect(results(view).exists()).toBe(true)
  Object.assign(fleet.profiles[0]!.performanceProfiles![0]!.sourceUnits!, { distance: 'yd' })
  await flushPromises()
  expect(view.findAll('[role="alert"]')[0]!.text()).toContain('source-unit declarations')
  expect(view.find('[aria-label="Base performance distances"]').exists()).toBe(false)
})

it('composes the manual runway panel without letting runway entry create raw distances or an assessment', async () => {
  const fleet = useFleetStore()
  fleet.profiles = [testPohAircraft()]
  fleet.fleetLoadState = 'READY'
  vi.spyOn(fleet, 'loadAll').mockResolvedValue()
  const view = mount(Host, { global: { stubs: { RouterLink: true } } })
  await flushPromises()
  const panel = view.get('form[aria-labelledby="manual-runway-heading"]')
  for (const [selector, value] of [
    ['#manual-runway-icao', 'TEST'], ['#manual-runway-designator', '27'], ['#manual-runway-tora', '800'],
    ['#manual-runway-tora-unit', 'm'], ['#manual-runway-lda', '700'], ['#manual-runway-lda-unit', 'm'],
    ['#manual-runway-elevation', '1000'], ['#manual-runway-elevation-unit', 'ft'],
    ['#manual-runway-surface-type', 'paved'], ['#manual-runway-surface-condition', 'dry'],
  ] as const) await view.get(selector).setValue(value)
  await panel.trigger('submit')
  expect(view.get('[aria-label="Saved manual runway"]').text()).toContain('1000 ft (304.8 m)')
  expect(view.find('[aria-label="Base performance distances"]').exists()).toBe(false)
  expect(view.text()).toContain('Manual runway declaration')
  // Field elevation is never copied into pressure altitude: the departure runway supplies only the elevation, and QNH is still missing.
  expect(view.text()).toContain('Enter QNH for the departure in Weather; elevation comes from the departure runway TEST 27.')
  expect(view.text()).not.toContain('Derived pressure altitude')
  await field(view, 'Enter pressure altitude directly').setValue(true)
  expect((field(view, 'Pressure altitude').element as HTMLInputElement).value).toBe('')
})

async function mountReady() {
  const fleet = useFleetStore()
  fleet.profiles = [testPohAircraft()]
  fleet.fleetLoadState = 'READY'
  vi.spyOn(fleet, 'loadAll').mockResolvedValue()
  const view = mount(Host, { global: { stubs: { RouterLink: true } } })
  await flushPromises()
  await view.get('select').setValue(fleet.profiles[0]!.id)
  await field(view, 'Mass (kg)').setValue('900')
  await field(view, 'Temperature (°C)').setValue('10')
  return view
}
async function fillDerived(view: VueWrapper, qnh: string, qnhUnit: string, elevation: string, elevationUnit: string) {
  await field(view, 'Derive from QNH and field elevation').setValue(true)
  await field(view, 'QNH unit').setValue(qnhUnit)
  await field(view, 'QNH').setValue(qnh)
  await field(view, 'Pressure-altitude field elevation unit').setValue(elevationUnit)
  await field(view, 'Pressure-altitude field elevation').setValue(elevation)
}

it('blocks computation until a pressure-altitude method is chosen', async () => {
  const view = await mountReady()
  expect(view.get('[role="alert"]').text()).toContain('Choose a pressure altitude source.')
  expect(results(view).exists()).toBe(false)
})

it('derives pressure altitude from QNH and elevation and uses the unrounded value', async () => {
  const view = await mountReady()
  await fillDerived(view, '1000', 'hPa', '457.2', 'm')
  // Independent reference: 1863.794043 ft (Python decimal); TOR = 200 + 100 + PA/100 + 10.
  expect(view.get('[aria-label="Derived pressure altitude"]').text()).toContain('1864 ft')
  expect(view.text()).not.toContain('The lookup uses the unrounded value.')
  expect(view.text()).toContain('Field elevation source: Entered by you.')
  expect(results(view).text()).toContain('228.7 m')
  expect(results(view).text()).toContain('1864 ft, derived from QNH and field elevation')
  // Raw PA 1854.494043 ft gives 228.544940 m, displayed rounded up as 228.6 m.
  await field(view, 'Pressure-altitude field elevation').setValue('454.36536')
  expect(view.get('[aria-label="Derived pressure altitude"]').text()).toContain('1855 ft')
  expect(results(view).text()).toContain('228.6 m')
})

it('keeps the direct entry untouched across method changes and clears results on every change', async () => {
  const view = await mountReady()
  await fillLookup(view, '900', '1000', '10')
  // Exact standard QNH at 100 ft gives 100 ft, TOR 211.0 m.
  await fillDerived(view, '1013.25', 'hPa', '100', 'ft')
  expect(results(view).text()).toContain('211.0 m')
  for (const [caption, value] of [['QNH', '1013'], ['QNH unit', ''], ['Pressure-altitude field elevation', '1'], ['Pressure-altitude field elevation unit', 'm']] as const) {
      await field(view, caption).setValue(value)
    expect(results(view).exists()).toBe(caption === 'QNH')
  }
  await fillDerived(view, '1013.25', 'hPa', '100', 'ft')
  await field(view, 'Enter pressure altitude directly').setValue(true)
  expect(results(view).exists()).toBe(true)
  expect((field(view, 'Pressure altitude').element as HTMLInputElement).value).toBe('1000')
  expect(results(view).text()).toContain('220.0 m')
})

it.each([
  ['', 'hPa', '', 'ft', 'Enter QNH and field elevation.'],
  ['', 'hPa', '0', 'ft', 'Enter QNH.'],
  ['1013', '', '0', 'ft', 'Select the QNH unit'],
  ['849', 'hPa', '0', 'ft', 'outside the supported 850–1100 hPa'],
  ['1013', 'hPa', 'Infinity', 'ft', 'as a decimal'],
  ['1013', 'hPa', '0', '', 'ft or m'],
  ['1013', 'hPa', '-1501', 'ft', 'outside the supported'],
])('blocks invalid derived input QNH %j %s elevation %j %s', async (qnh, qnhUnit, elevation, elevationUnit, message) => {
  const view = await mountReady()
  await fillDerived(view, qnh, qnhUnit, elevation, elevationUnit)
  expect(view.text()).toContain(message)
  expect(view.findAll('[role="alert"]').some(alert => alert.text().includes('Derived pressure altitude is unavailable'))).toBe(true)
  expect(view.find('[aria-label="Derived pressure altitude"]').exists()).toBe(false)
  expect(results(view).exists()).toBe(false)
})

it('warns outside the standard QNH band without blocking inside the model range', async () => {
  const view = await mountReady()
  await fillDerived(view, '940', 'hPa', '-30.48', 'm')
  expect(view.text()).toContain('WARN-UI-001')
  expect(results(view).exists()).toBe(true)
})

const tempWarning = (view: VueWrapper) => view.find('[data-warning="WARN-UI-001"]')
it.each([['-40'], ['50'], ['', ], ['abc'], ['NaN'], ['0x10']])('no temperature advisory for %j', async (value) => {
  const view = await mountReady()
  await field(view, 'Temperature (°C)').setValue(value)
  expect(tempWarning(view).exists()).toBe(false)
})
it.each([['-40.1'], ['50.1'], ['-60']])('temperature advisory for %j names value and unit', async (value) => {
  const view = await mountReady()
  await field(view, 'Temperature (°C)').setValue(value)
  expect(tempWarning(view).text()).toContain(`WARNING WARN-UI-001: Temperature ${Number(value)} °C`)
})

it('recomputes the temperature advisory on every edit and clears it with the value', async () => {
  const view = await mountReady()
  const input = field(view, 'Temperature (°C)')
  await input.setValue('55')
  expect(tempWarning(view).text()).toContain('55 °C')
  await input.setValue('20')
  expect(tempWarning(view).exists()).toBe(false)
  await input.setValue('-45')
  expect(tempWarning(view).text()).toContain('-45 °C')
  await input.setValue('')
  expect(tempWarning(view).exists()).toBe(false)
})

it('copies the saved runway elevation only on request and drops it when the runway changes', async () => {
  const view = await mountReady()
  const runwayFields = [
    ['#manual-runway-icao', 'TEST'], ['#manual-runway-designator', '27'], ['#manual-runway-tora', '800'],
    ['#manual-runway-tora-unit', 'm'], ['#manual-runway-lda', '700'], ['#manual-runway-lda-unit', 'm'],
    ['#manual-runway-elevation-unit', 'm'], ['#manual-runway-elevation', '304.8'],
    ['#manual-runway-surface-type', 'paved'], ['#manual-runway-surface-condition', 'dry'],
  ] as const
  for (const [selector, value] of runwayFields) await view.get(selector).setValue(value)
  await view.get('form[aria-labelledby="manual-runway-heading"]').trigger('submit')
  await field(view, 'Derive from QNH and field elevation').setValue(true)
  expect((field(view, 'Pressure-altitude field elevation').element as HTMLInputElement).value).toBe('')
  await field(view, 'QNH unit').setValue('hPa')
  await field(view, 'QNH').setValue('1013.25')
  const copy = view.findAll('button').find((button) => button.text().includes('Use saved manual runway elevation'))!
  await copy.trigger('click')
  expect((field(view, 'Pressure-altitude field elevation').element as HTMLInputElement).value).toBe('304.8')
  expect((field(view, 'Pressure-altitude field elevation unit').element as HTMLSelectElement).value).toBe('m')
  expect(view.text()).toContain('Copied by you from the saved manual runway TEST 27')
  // Exact standard QNH at 1000 ft gives 1000 ft, TOR 220.0 m.
  expect(view.get('[aria-label="Derived pressure altitude"]').text()).toContain('1000 ft')
  expect(results(view).text()).toContain('220.0 m')
  // Editing the runway invalidates the copied elevation, its derived PA and the distances.
  await view.get('#manual-runway-elevation').setValue('0')
  expect(results(view).exists()).toBe(false)
  expect((field(view, 'Pressure-altitude field elevation').element as HTMLInputElement).value).toBe('')
  expect(view.text()).toContain('copied field elevation was removed')
  expect(view.find('[aria-label="Derived pressure altitude"]').exists()).toBe(false)
  // A pilot edit after copying becomes pilot-entered and survives runway clearing.
  await view.get('#manual-runway-elevation').setValue('304.8')
  await copy.trigger('click')
  await field(view, 'Pressure-altitude field elevation').setValue('304.9')
  expect(view.text()).toContain('Field elevation source: Entered by you.')
  const clear = view.findAll('button').find((button) => button.text().startsWith('Clear'))
  await clear!.trigger('click')
  expect((field(view, 'Pressure-altitude field elevation').element as HTMLInputElement).value).toBe('304.9')
})

it('does not persist pressure-altitude inputs', async () => {
  const view = await mountReady()
  await fillDerived(view, '1000', 'hPa', '100', 'ft')
  view.unmount()
  expect(Object.keys(localStorage)).toEqual([])
  const again = await mountReady()
  expect(again.text()).toContain('No method selected')
})

const assessment = (view: VueWrapper) => view.find('[aria-label="Correction source assessment"]')
const assessButton = (view: VueWrapper) => view.findAll('button').find((item) => item.text() === 'Assess correction sources')!

it('assesses correction sources on request and clears the assessment when any basis changes', async () => {
  const fleet = useFleetStore()
  // Synthetic type designator of an inspected manual; the match must never count as applicability.
  const tecnamLike = { ...testPohAircraft(), icaoTypeDesignator: 'P208',
    certificationCategories: [{ ...testPohAircraft().certificationCategories[0]!, mtom: 650 }],
    surfaceConditions: [{ name: 'Grass', takeoffFactor: 1.2, landingFactor: 1.2 }] }
  fleet.profiles = [tecnamLike]
  fleet.fleetLoadState = 'READY'
  vi.spyOn(fleet, 'loadAll').mockResolvedValue()
  const view = mount(PerformanceView, { global: { stubs: { RouterLink: true } } })
  await flushPromises()
  expect(assessButton(view).attributes('disabled')).toBeDefined()
  await view.get('#performance-aircraft').setValue(tecnamLike.id)
  await assessButton(view).trigger('click')
  expect(assessment(view).text()).toContain('No correction source is available')
  await view.findAll('select').at(-1)!.setValue('s4')
  await assessButton(view).trigger('click')
  const text = assessment(view).text()
  expect(text).toContain('A source is identified for some corrections')
  expect(text).toContain('stores surface factors without source, target or range evidence. They are not used.')
  expect(text).toContain('Supplement S4 (650 kg)')
  const candidates = assessment(view).find('[aria-label="Runway surface source"]').findAll('.candidate')
  const s4 = candidates.find((item) => item.text().includes('Supplement S4 (650 kg)'))!
  const caa = candidates.find((item) => item.text().includes('UK CAA Safety Sense Leaflet 09'))!
  expect(s4.text()).toContain('Document: Tecnam P2008 JC Aircraft Flight Manual · Doc. 2008/100, Edition 2, Revision 7 (30 July 2020)')
  expect(s4.text()).toContain('Section: Supplement S4 (650 kg), take-off p. 5W-7 and landing p. 5W-15')
  expect(s4.text()).toContain('Origin: Manufacturer-authored manual obtained from a third-party mirror')
  expect(caa.text()).toContain('Safety Sense 09, August 2024')
  expect(caa.text()).toContain('Section: Page 15, surface factors')
  expect(caa.text()).toContain('Origin: Regulator-hosted UK general-aviation guidance.')
  expect(text).toContain('Written for 630 kg; this profile\'s maximum mass is 650.0 kg.')
  expect(text).toContain('No saved, unchanged manual runway')
  expect(text).not.toMatch(/selected source|approved source|×\s?\d/)
  expect(view.find('[aria-label="Base performance distances"]').exists()).toBe(false)

  await field(view, 'Mass (kg)').setValue('900')
  expect(assessment(view).exists()).toBe(false)
  await assessButton(view).trigger('click')
  // Another view of the same store, as Flight Prep is: a runway edit there changes the basis.
  const runwayForm = mount(ManualRunwayPanel)
  await runwayForm.get('#manual-runway-icao').setValue('TEST')
  await flushPromises()
  expect(assessment(view).exists()).toBe(false)
  await assessButton(view).trigger('click')
  fleet.profiles = [{ ...tecnamLike, registration: 'D-TESU' }]
  await flushPromises()
  expect(assessment(view).exists()).toBe(false)
})

it('marks missing candidate provenance without inventing it', async () => {
  const candidate = CORRECTION_SOURCE_REGISTER.find((item) => item.id === 'caa-wind')!
  expect(candidateProvenance({ ...candidate, section: '', document: { ...candidate.document, title: ' ', identifier: '', revision: '', origin: '' } })).toEqual({
    title: 'Not recorded', identifier: 'Not recorded', revision: 'Not recorded', section: 'Not recorded', origin: 'Not recorded',
  })
  const revision = candidate.document.revision
  try {
    candidate.document.revision = ''
    const fleet = useFleetStore()
    fleet.profiles = [testPohAircraft()]
    fleet.fleetLoadState = 'READY'
    vi.spyOn(fleet, 'loadAll').mockResolvedValue()
    const view = mount(Host, { global: { stubs: { RouterLink: true } } })
    await flushPromises()
    await view.get('#performance-aircraft').setValue(fleet.profiles[0]!.id)
    await assessButton(view).trigger('click')
    const entry = assessment(view).findAll('.candidate').find((item) => item.text().includes('UK CAA Safety Sense Leaflet 09'))!
    expect(entry.text()).toContain('Safety Sense 09, Not recorded')
    expect(entry.text()).toContain('not applied')
    view.unmount()
  } finally {
    candidate.document.revision = revision
  }
})

it('refuses source assessment for a Draft or a profile without complete base tables', async () => {
  const fleet = useFleetStore()
  fleet.profiles = [{ ...testPohAircraft(), performanceProfiles: [] }, { ...testPohAircraft(), id: '00000000-0000-4000-a000-000000000429', status: 'draft' }]
  fleet.fleetLoadState = 'READY'
  vi.spyOn(fleet, 'loadAll').mockResolvedValue()
  const view = mount(Host, { global: { stubs: { RouterLink: true } } })
  await flushPromises()
  await view.get('#performance-aircraft').setValue(fleet.profiles[0]!.id)
  await assessButton(view).trigger('click')
  expect(assessment(view).text()).toContain('No correction source can replace missing aircraft tables')
  await view.get('#performance-aircraft').setValue(fleet.profiles[1]!.id)
  await assessButton(view).trigger('click')
  expect(assessment(view).text()).toContain('This profile is a Draft')
})

it('collapses the pressure-altitude method details and places each unit selector right after its numeric field', async () => {
  const view = await mountReady()
  await field(view, 'Derive from QNH and field elevation').setValue(true)
  const method = view.get('details.method-limits')
  expect(method.attributes('open')).toBeUndefined()
  for (const [valueId, unitId] of [['pa-qnh', 'pa-qnh-unit'], ['pa-elevation', 'pa-elevation-unit']]) {
    const numericLabel = view.get(`#${valueId}`).element.closest('label')!
    expect(numericLabel.nextElementSibling?.querySelector(`select#${unitId}`)).not.toBeNull()
    expect(view.get(`label[for="${unitId}"]`).text()).toContain('unit')
  }
})

it.each(['takeoff', 'landing'])('offers a minus-capable keyboard for %s headwind and runway slope', async (operation) => {
  const view = await mountReady()
  for (const name of ['headwind', 'slope']) {
    expect(view.get(`#performance-${operation}-${name}`).attributes('inputmode')).toBe('text')
  }
})

it('puts the profile select first, links Fleet in one line and keeps the verification limit', async () => {
  const view = await mountReady()
  expect(view.get('header').findAll('p:not(.eyebrow)').map((item) => item.text()))
    .toEqual(['Uncorrected table distances from your aircraft tables, with no flight approval.'])
  const section = view.get('[aria-labelledby="aircraft-heading"]')
  expect(section.element.children[1]!.querySelector('label')!.getAttribute('for')).toBe('performance-aircraft')
  expect(section.find('router-link-stub[to="/fleet"]').exists()).toBe(true)
  expect(section.text()).toContain('Verified records user review, not aviation certification or operational validation')
  expect(section.text()).not.toContain('Import an aircraft exchange JSON')
})
