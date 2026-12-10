import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import { testPohAircraft } from '../../../../tests/fixtures/poh-aircraft'
import PerformanceTablesReview from './PerformanceTablesReview.vue'

it('shows original declarations, provenance and independently normalized values for review', () => {
  const profile = testPohAircraft()
  profile.performanceProfiles = [{ flightPhase: 'TakeoffRoll',
    sourceUnits: { mass: 'lb', pressureAltitude: 'm', temperature: '°F', distance: 'ft' },
    sourceReference: 'Synthetic example only',
    dataPoints: [{ mass: 2000, pressureAltitude: 304.8, temperature: 50, distance: 1000 },
      { mass: 1, pressureAltitude: -30.48, temperature: -40, distance: 1 }],
  }]
  const view = mount(PerformanceTablesReview, { props: { profile } })
  expect(view.text()).toContain('Synthetic example only')
  expect(view.findAll('table')[0]!.text()).toContain('Temperature (°F)')
  expect(view.findAll('tbody tr')[0]!.findAll('td').map((cell) => cell.text())).toEqual(['2000', '304.8', '50', '1000'])
  expect(view.findAll('tbody tr')[2]!.findAll('td').map((cell) => cell.text())).toEqual(['907.18474', '1000', '10', '304.8'])
  expect(view.findAll('tbody tr')[1]!.findAll('td').map((cell) => cell.text())).toEqual(['1', '-30.48', '-40', '1'])
  expect(view.findAll('tbody tr')[3]!.findAll('td').map((cell) => cell.text())).toEqual(['0.45359237', '-100', '-40', '0.3048'])
  expect(view.findAll('tbody th').map((cell) => cell.text())).toEqual(['1', '2', '1', '2'])
  expect(view.findAll('table')[1]!.text()).toContain('Mass (kg)')
  expect(view.findAll('table')[1]!.text()).toContain('Pressure altitude (ft)')
  expect(view.findAll('table')[1]!.text()).toContain('Temperature (°C)')
  expect(view.findAll('table')[1]!.text()).toContain('Distance (m)')
})

it('labels the undeclared legacy contract independently of M&B sourceUnit', () => {
  const profile = testPohAircraft()
  profile.sourceUnit = 'lb'
  const view = mount(PerformanceTablesReview, { props: { profile } })
  expect(view.text()).toContain('Legacy undeclared table: explicit kg / ft / °C / m contract')
  expect(view.text()).toContain('Not supplied')
  expect(view.findAll('table')[0]!.text()).toContain('Mass (kg)')
})

const factPattern = /Declared source units|Legacy undeclared table|Extrapolation:|Source reference:/
const lines = (element: Element) => [...element.querySelectorAll(':scope > p')]
  .map((line) => line.textContent!).filter((text) => factPattern.test(text))

it('states facts identical for all tables once above the closed folds', () => {
  const profile = testPohAircraft()
  profile.performanceProfiles = profile.performanceProfiles!.map((table) => ({ ...table, sourceReference: undefined }))
  const view = mount(PerformanceTablesReview, { props: { profile } })
  expect(lines(view.element)).toEqual([
    expect.stringContaining('Legacy undeclared table'),
    expect.stringContaining('Extrapolation: Software estimate permitted'),
    expect.stringContaining('Source reference: Not supplied'),
  ])
  const folds = view.findAll('details details')
  expect(folds).toHaveLength(4)
  expect(folds.flatMap((fold) => lines(fold.element))).toEqual([])
  expect(folds[0]!.attributes('open')).toBeUndefined()
  expect(folds[0]!.get('summary').text()).toBe('TakeoffRoll — 8 points')
})

it('shows a differing fact in each table and keeps the identical ones above', () => {
  const profile = testPohAircraft()
  profile.performanceProfiles = profile.performanceProfiles!.slice(0, 2)
    .map((table) => ({ ...table, sourceReference: undefined }))
  profile.performanceProfiles[1]!.sourceReference = 'Synthetic example only'
  const view = mount(PerformanceTablesReview, { props: { profile } })
  expect(lines(view.element).join()).not.toContain('Source reference')
  expect(lines(view.element)).toHaveLength(2)
  const own = view.findAll('details details').map((fold) => lines(fold.element))
  expect(own).toEqual([
    [expect.stringContaining('Source reference: Not supplied')],
    ['Source reference: Synthetic example only'],
  ])
})

it('keeps the invalid-units alert inside the affected table', () => {
  const profile = testPohAircraft()
  profile.performanceProfiles = profile.performanceProfiles!.slice(0, 2)
  profile.performanceProfiles[1]!.sourceUnits = { mass: 'stone' } as never
  const view = mount(PerformanceTablesReview, { props: { profile } })
  const folds = view.findAll('details details')
  expect(folds[0]!.find('[role="alert"]').exists()).toBe(false)
  expect(folds[1]!.get('[role="alert"]').text()).toContain('lookup unavailable')
})
