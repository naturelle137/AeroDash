import { computeWindComponents } from '@/core/logic/wind-components'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { reactive, nextTick, computed, effectScope } from 'vue'
import type { CanonicalFuelType } from '@/core/logic/fuel-density'
import { useFuelPlanning } from '@/modules/fuel-endurance/services/use-fuel-planning'
import { useLoadedUnitPreferences } from '@/modules/performance/stores/unit-preferences.store'
import { createPinia, setActivePinia } from 'pinia'
import { testPohAircraft } from '../../../tests/fixtures/poh-aircraft'
import { mapFleetProfileToContext } from '@/modules/mass-balance/services/fleet-profile.mapper'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import { presentPerformance, presentOperationalAssessment } from '@/modules/performance/services/performance-presentation'
import MbPrintPreview from './MbPrintPreview.vue'
import { assembleMbPrint, canPrintMb, unverifiedGate, type MbPrintSource } from './mb-print'

function source(): MbPrintSource {
  setActivePinia(createPinia())
  const profile = testPohAircraft()
  profile.status = 'draft'
  const store = useMassBalanceStore()
  store.loadProfile(mapFleetProfileToContext(profile))
  return reactive({ state: store.uiState, ready: true, profile, aircraft: store.aircraft,
    category: store.activeCategoryDef, result: store.lastResult, chartEnvelope: store.activeEnvelopeSI, stations: store.availableStations,
    notifications: store.notifications })
}
afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks() })
describe('M&B print presentation with real store calculation', () => {
  it('limits fuel-density warnings to the affected M&B point', () => {
    const input = source()
    input.notifications.push({ id: 'WARN-FE-002', severity: 'WARNING', message: 'Verify fuel mass', context: 'FuelEndurance.Density', persistent: false, dismissible: true })
    const points = assembleMbPrint(input, new Date())!.points
    expect(points.map(p => p.massWarnings.some(n => n.message === 'Verify fuel mass'))).toEqual([true, false, false])
    expect(points.map(p => p.cgWarnings.some(n => n.message === 'Verify fuel mass'))).toEqual([true, false, false])
  })
  it('keeps the takeoff limit exceedance on the Load result and omits the repeated fuel-plan mass rows', () => {
    const input = source()
    input.state = 'ERROR_CRITICAL'
    input.result!.violations.push({ type: 'MTOM_EXCEEDED' })
    input.notifications.push({ id: 'CRIT-MB-002', severity: 'CRITICAL', message: 'MTOM Exceeded', context: 'MassBalance.TotalMass', persistent: false, dismissible: true })
    input.fuel = { inputKey: 'synthetic', reason: null, method: 'direct', sequence: '', pathAssessment: 'Inside envelope', cgReason: null, warnings: [], rows: [{ label: 'Takeoff mass', value: '900 kg' }, { label: 'Estimated arrival mass', value: '850 kg' }] }
    const snapshot = assembleMbPrint(input, new Date())!
    expect(snapshot.points[0]!.massWarnings.map(n => n.message)).toContain('MTOM Exceeded')
    expect(snapshot.fuel!.rows.map(row => row.label)).toEqual([])
  })
  it('carries density warnings to distances using current fuel-dependent masses', () => {
    const input = source()
    input.notifications.push({ id: 'WARN-FE-002', severity: 'WARNING', message: 'Verify fuel mass', context: 'FuelEndurance.Density', persistent: false, dismissible: true })
    const base = presentPerformance({ inputKey: 'k', inputs: [], aircraft: null, takeoff: { status: 'unavailable', reason: 'x' }, landing: { status: 'unavailable', reason: 'x' }, assessment: null, pressureAltitudeBasis: '', pendingReason: 'x', runway: { status: 'unavailable', reason: 'x' }, operational: presentOperationalAssessment(null, 'x') })
    input.performance = { ...base, groups: [
      { id: 'takeoff', title: 'Takeoff', mass: '900 kg — M&B', status: 'success', reason: null, rows: [{ label: 'Ground roll', value: '100 m', note: null }] },
      { id: 'landing', title: 'Landing', mass: '800 kg — trip arrival', status: 'success', reason: null, rows: [{ label: 'Ground roll', value: '90 m', note: null }] },
    ] }
    const snapshot = assembleMbPrint(input, new Date())!
    expect(snapshot.performance!.groups.map(g => g.rows[0]!.warnings)).toEqual([['Verify fuel mass'], ['Verify fuel mass']])
    expect(input.performance.groups[0]!.rows[0]!.warnings).toBeUndefined()
  })
  it('retains fuel and condition warnings in the compact appendix', async () => {
    const input = source()
    input.appendix = { fuel: [{ label: 'Arrival', value: '0 kg' }], fuelNote: '', fuelMethod: '', aircraftSource: '', obstacleMethod: '', pressureBasis: '', aerodromes: [] }
    input.fuel = { inputKey: 'f', reason: null, method: 'direct', sequence: '', pathAssessment: '', cgReason: null, warnings: [], rows: [{ label: 'Fuel shortfall', value: '2 kg', warnings: ['Insufficient fuel for the entered trip plus reserve.'] }] }
    input.performance = presentPerformance({ inputKey: 'p', inputs: [{ label: 'QNH', value: '940 hPa', warnings: ['WARNING WARN-UI-001: QNH advisory'] }], aircraft: null, takeoff: { status: 'unavailable', reason: 'x' }, landing: { status: 'unavailable', reason: 'x' }, assessment: null, pressureAltitudeBasis: '', pendingReason: 'x', runway: { status: 'unavailable', reason: 'x' }, operational: presentOperationalAssessment(null, 'x') })
    const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
    await wrapper.get('button').trigger('click')
    const text = document.querySelector('.mb-print-sheet')!.textContent!
    expect(text).toContain('Insufficient fuel for the entered trip plus reserve.')
    expect(text).toContain('QNH advisory')
    expect(text).not.toContain('WARN-UI-001')
    wrapper.unmount()
  })
  it('carries the performance derivation in the appendix, which the Takeoff & landing step does not show', async () => {
    const input = source()
    input.appendix = { fuel: [], fuelNote: '', fuelMethod: '', aircraftSource: '', obstacleMethod: '', pressureBasis: '', aerodromes: [] }
    input.performance = { ...presentPerformance({ inputKey: 'p', inputs: [], aircraft: null, takeoff: { status: 'unavailable', reason: 'x' }, landing: { status: 'unavailable', reason: 'x' }, assessment: null, pressureAltitudeBasis: '', pendingReason: 'x', runway: { status: 'unavailable', reason: 'x' }, operational: presentOperationalAssessment(null, 'No source.') }), conditions: { pressureAltitude: '1800 ft', temperature: '15 °C', densityAltitude: '2,100 ft' } }
    const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
    await wrapper.get('button').trigger('click')
    const text = document.querySelector('.mb-print-sheet')!.textContent!
    expect(text.indexOf('Current Performance')).toBeGreaterThan(text.indexOf('Appendix'))
    expect(text).toContain('Calculation basis: 1800 ft · 15 °C · Density altitude 2,100 ft')
    wrapper.unmount()
  })
  const unavailable = { status: 'unavailable' as const, reason: 'x' }
  const assessment = (summaries: Record<string, 'source-identified' | 'no-source'>) => presentOperationalAssessment({ status: 'assessed', profile: {} as never,
    corrections: (['takeoff', 'landing'] as const).flatMap(operation => (['wind', 'slope'] as const).map(correction => ({
      correction, operation, inputGap: null, candidates: [], status: 'x', selected: null, summary: summaries[`${operation} ${correction}`] ?? 'source-identified',
    }))) } as never, 'x')
  const applied = (operation: 'takeoff' | 'landing', title: string) => ({ operation, title, status: 'applied' as const, source: 'Synthetic', partial: true, pilotEntered: false, withheld: null, finalM: { groundRoll: 120, distanceOver50ft: 220 },
    rows: [], safetyFactor: '1.25 (basis)', safetyFactorWarning: null, notes: [`${title} roll note: headwind not credited.`],
    comparison: { status: 'sufficient' as const, summary: `${title} within declared length.`, required: '220 m', availableLabel: 'TODA', available: '800 m', margin: '580 m', difference: '580 m', uncredited: ['headwind not credited to the ground roll', 'slope not credited'], explained: ['headwind not credited to the ground roll'] } })
  const printed = async (summaries: Record<string, 'source-identified' | 'no-source'>) => {
    const input = source()
    input.appendix = { fuel: [], fuelNote: '', fuelMethod: '', aircraftSource: '', obstacleMethod: 'Synthetic obstacle method.', pressureBasis: '', aerodromes: [] }
    input.performance = { ...presentPerformance({ inputKey: 'p', inputs: [], aircraft: null, takeoff: unavailable, landing: unavailable, assessment: null, pressureAltitudeBasis: '', pendingReason: 'x', runway: unavailable,
      operational: assessment(summaries), corrected: [applied('takeoff', 'Takeoff'), applied('landing', 'Landing')], obstacleActive: true,
      notifications: [{ id: 'WARN-PF-001', severity: 'WARNING', message: 'Synthetic advisory.', context: 'x', persistent: true, dismissible: false }] }),
    scope: ['Synthetic scope.', 'Synthetic obstacle method.'] }
    const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
    await wrapper.get('button').trigger('click')
    const text = document.querySelector('.mb-print-sheet')!.textContent!
    wrapper.unmount()
    return text
  }
  const times = (text: string, part: string) => text.split(part).length - 1
  it('claims nothing unavailable when both operations are corrected, and states each note once', async () => {
    const text = await printed({})
    expect(text).not.toContain('Operational assessment unavailable')
    expect(text).not.toContain('once its inputs are entered')
    expect(text).not.toContain('Corrections without')
    expect(times(text, 'Synthetic obstacle method.')).toBe(1)
    expect(times(text, 'Synthetic scope.')).toBe(1)
    expect(times(text, 'Synthetic advisory.')).toBe(1)
    expect(times(text, 'Takeoff roll note')).toBe(1)
    expect(times(text, 'headwind not credited to the ground roll')).toBe(0)
    expect(times(text, 'slope not credited')).toBe(2)
  })
  it('names the operation and correction that have no source', async () => {
    const text = await printed({ 'landing slope': 'no-source' })
    expect(text).toContain('Corrections without an accepted source')
    expect(text).toContain('Landing: Runway slope — No source available.')
    expect(text).not.toContain('Takeoff: ')
    expect(text).not.toContain('Operational assessment unavailable')
  })
  it('leaves the pressure altitude out of the calculation basis when the aerodrome section states it', async () => {
    const input = source()
    const derived = '1800 ft, derived from synthetic inputs'
    input.appendix = { fuel: [], fuelNote: '', fuelMethod: '', aircraftSource: '', obstacleMethod: '', pressureBasis: '', aerodromes: [{ title: 'Departure', source: 's', rows: [{ id: 'pressureAltitude', label: 'Pressure altitude', value: derived }] }] }
    input.performance = { ...presentPerformance({ inputKey: 'p', inputs: [], aircraft: null, takeoff: unavailable, landing: unavailable, assessment: null, pressureAltitudeBasis: '', pendingReason: 'x', runway: unavailable, operational: presentOperationalAssessment(null, 'x') }),
      conditions: { pressureAltitude: derived, temperature: '15 °C', densityAltitude: '2,100 ft' } }
    const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
    await wrapper.get('button').trigger('click')
    const text = document.querySelector('.mb-print-sheet')!.textContent!
    expect(text.split(derived).length - 1).toBe(1)
    expect(text).toContain('Calculation basis: 15 °C · Density altitude 2,100 ft')
    wrapper.unmount()
  })
  it('prints no status line and never a Go verdict (REQ-DOC-038)', async () => {
    const input = source()
    const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
    await wrapper.get('button').trigger('click')
    const text = document.querySelector('.mb-print-sheet')!.textContent!
    expect(text).not.toContain('Overall status')
    expect(text).not.toContain('Advisory preparation status')
    expect(text).not.toContain('Unavailable assessments')
    expect(text).not.toMatch(/\bGo\b/)
    expect(text).toContain('Pilot in Command')
    wrapper.unmount()
  })
  it('copies weather provenance and invalidates the preview on source changes', async () => {
    const input = source()
    input.weather = [{ label: 'Temperature', value: '12 °C [UNVERIFIED]', source: 'METAR TEST observed 2026-01-01T12:00Z' }, { label: 'QNH', value: 'Unavailable', source: 'Unavailable' }]
    const snapshot = assembleMbPrint(input, new Date())!
    const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
    await wrapper.get('button').trigger('click')
    expect(document.querySelector('[aria-label="Current weather"]')!.textContent).toContain('METAR TEST observed 2026-01-01T12:00Z')
    input.weather[0]!.source = 'Forecast TEST valid 2026-01-01T15:00Z'
    expect(snapshot.weather[0]!.source).toContain('METAR')
    await nextTick()
    expect(document.querySelector('[aria-label="Current weather"]')).toBeNull()
    expect(document.querySelector<HTMLButtonElement>('button:disabled')?.textContent).toContain('Print')
    wrapper.unmount()
  })
  const pack = () => document.querySelector('[aria-label="Current weather"]')!.textContent!
  const metar = (time: Date) => ({ raw: 'METAR EDDF 211620Z 17004KT 12/08 Q1013', station: 'EDDF', time: time.toISOString() })
  const taf = (to: Date) => ({ raw: 'TAF EDDF 211100Z 2112/2218 21005KT 9999 SCT030', station: 'EDDF', issued: '2026-11-21T11:00:00.000Z', to: to.toISOString() })
  const minutes = (count: number) => new Date(Date.now() + count * 60000)
  const openPack = async (input: MbPrintSource) => {
    const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
    await wrapper.get('button').trigger('click')
    return wrapper
  }
  it('shows retrieved report text with station and time, marked unverified and listed for review', async () => {
    const input = source()
    const observed = minutes(-5)
    input.reports = { metar: metar(observed), taf: taf(minutes(60)) }
    const wrapper = await openPack(input)
    expect(pack()).toContain(`METAR EDDF · Observed ${observed.toISOString().slice(0, 16).replace('T', ' ')} UTC`)
    expect(pack()).not.toContain('[UNVERIFIED]')
    expect(pack()).toContain('METAR EDDF 211620Z 17004KT 12/08 Q1013')
    expect(pack()).toContain('TAF EDDF · Issued 2026-11-21 11:00 UTC, valid to')
    expect(pack()).toContain('TAF EDDF 211100Z 2112/2218 21005KT 9999 SCT030')
    expect(pack()).not.toContain('STALE')
    expect(pack()).not.toContain('No METAR')
    const gate = unverifiedGate(assembleMbPrint(input, new Date())!)!
    expect(gate.parameters).toContain('weather.reports')
    expect(gate.items.filter(item => item.section === 'Weather').map(item => item.value)).toEqual([input.reports.metar!.raw, input.reports.taf!.raw])
    wrapper.unmount()
  })
  it('labels an old observation and an expired forecast as stale', async () => {
    const input = source()
    input.reports = { metar: metar(minutes(-61)), taf: taf(minutes(-1)) }
    const wrapper = await openPack(input)
    expect(pack().match(/STALE/g)).toHaveLength(2)
    wrapper.unmount()
  })
  it('states the missing report', async () => {
    const input = source()
    input.reports = { metar: null, taf: null }
    const none = await openPack(input)
    expect(pack()).toContain('No METAR/TAF retrieved')
    none.unmount()
    input.reports = { metar: null, taf: taf(minutes(60)) }
    const partial = await openPack(input)
    expect(pack()).toContain('No METAR retrieved')
    expect(pack()).not.toContain('No METAR/TAF retrieved')
    partial.unmount()
  })
  it.each([
    ['a new retrieval', (input: MbPrintSource) => { input.reports!.metar = metar(minutes(-1)) }],
    ['a discarded report', (input: MbPrintSource) => { input.reports!.metar = null }],
  ])('invalidates the open preview after %s', async (_name, change) => {
    const input = source()
    input.reports = { metar: metar(minutes(-5)), taf: null }
    const wrapper = await openPack(input)
    change(input)
    await nextTick()
    expect(document.querySelector('[aria-label="Current weather"]')).toBeNull()
    wrapper.unmount()
  })
  it('does not print a report that turned stale while the preview was open', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const input = source()
    input.reports = { metar: metar(minutes(-59)), taf: null }
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    const wrapper = await openPack(input)
    vi.setSystemTime(minutes(2))
    window.dispatchEvent(new Event('beforeprint'))
    await nextTick()
    expect(document.querySelector('.mb-print-root')!.hasAttribute('data-print-invalid')).toBe(true)
    expect(print).not.toHaveBeenCalled()
    wrapper.unmount()
    vi.useRealTimers()
  })
  it('snapshots valid manual wind and omits invalid results', () => {
    const input = source()
    const entries = { runwayHeading: '270', windDirection: '330', windSpeed: '20', unit: 'kt' }
    input.profile!.windLimits = [{ component: 'MaxCrosswind', value: 10, classification: 'Limit' }]
    input.wind = { input: entries, result: computeWindComponents(entries) }
    const snapshot = assembleMbPrint(input, new Date())!
    expect(snapshot.wind?.result).toMatchObject({ headwind: 10, crosswind: 17.4 })
    expect(snapshot.wind?.notifications[0]?.id).toBe('CRIT-WX-001')
    entries.windDirection = 'VRB'
    expect(snapshot.wind?.input.windDirection).toBe('330')
    input.wind.result = computeWindComponents(entries)
    expect(assembleMbPrint(input, new Date())!.wind).toBeNull()
  })
  it('snapshots gust warnings and removes them after the gust changes', () => {
    const input = source()
    const entries = { runwayHeading: '270', windDirection: '330', windSpeed: '5', unit: 'kt', gustSpeed: '20' }
    input.profile!.windLimits = [{ component: 'MaxCrosswind', value: 10, classification: 'Demonstrated' }]
    input.wind = { input: entries, result: computeWindComponents(entries) }
    const snapshot = assembleMbPrint(input, new Date())!
    expect(snapshot.wind?.notifications[0]?.message).toContain('manual gust')
    entries.gustSpeed = ''
    expect(snapshot.wind?.input.gustSpeed).toBe('20')
    expect(assembleMbPrint(input, new Date())!.wind?.notifications).toEqual([])
  })
  it('states that wind limits were not checked only when limits exist and the comparison is not valid', async () => {
    const input = source()
    const entries = { runwayHeading: '', windDirection: '330', windSpeed: '20', unit: 'kt' }
    input.profile!.windLimits = [{ component: 'MaxCrosswind', value: 10, classification: 'Limit' }]
    input.wind = { input: entries, result: computeWindComponents(entries) }
    expect(assembleMbPrint(input, new Date())!.windLimitsNotChecked).toBe('runway heading missing')
    const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
    await wrapper.get('button').trigger('click')
    expect(document.querySelector('[aria-label="Wind limits not checked"]')!.textContent).toContain('Wind limits: not checked — runway heading missing')
    wrapper.unmount()
    input.profile!.windLimits = []
    expect(assembleMbPrint(input, new Date())!.windLimitsNotChecked).toBeNull()
    input.profile!.windLimits = [{ component: 'MaxCrosswind', value: 10, classification: 'Limit' }]
    entries.runwayHeading = '270'
    input.wind = { input: entries, result: computeWindComponents(entries) }
    expect(assembleMbPrint(input, new Date())!.windLimitsNotChecked).toBeNull()
  })
  it('prints destination and alternate limit warnings and what was not checked, also without a departure wind', async () => {
    const input = source()
    input.profile!.windLimits = [{ component: 'MaxCrosswind', value: 10, classification: 'Limit' }]
    input.windSpeedUnit = 'km/h'
    const entries = { runwayHeading: '90', windDirection: '360', windSpeed: '12', unit: 'kt', runwayReference: 'true' as const, windReference: 'true' as const }
    input.legWinds = [
      { role: 'destination', place: 'EDXB 09', gustSource: 'pilot', input: entries },
      { role: 'alternate', place: 'EDXC 18', gustSource: 'pilot', input: { ...entries, windReference: 'not-stated', variation: '5' } },
    ]
    const snapshot = assembleMbPrint(input, new Date())!
    expect(snapshot.legWinds.map(leg => [leg.role, leg.notifications.map(note => note.id), leg.notChecked])).toEqual([
      ['destination', ['CRIT-WX-001'], null], ['alternate', [], 'wind reference is uncertain'],
    ])
    const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
    await wrapper.get('button').trigger('click')
    expect(document.querySelector('[aria-label="Wind limits · Destination EDXB 09"]')!.textContent).toContain('CRITICAL: Crosswind exceeds Limit 10 kt (18.5 km/h) (manual wind) at destination EDXB 09.')
    expect(document.querySelector('[aria-label="Wind limits · Alternate EDXC 18"]')!.textContent).toContain('Wind limits: not checked — wind reference is uncertain.')
    wrapper.unmount()
    entries.windDirection = '90'
    expect(assembleMbPrint(input, new Date())!.legWinds.map(leg => leg.role)).toEqual(['alternate'])
  })
  it('places steady and gust limit warnings beside the affected wind values', async () => {
    const input = source()
    const entries = { runwayHeading: '270', windDirection: '330', windSpeed: '20', gustSpeed: '30', unit: 'kt' }
    input.profile!.windLimits = [{ component: 'MaxCrosswind', value: 10, classification: 'Limit' }, { component: 'MaxGust', value: 25, classification: 'Demonstrated' }]
    input.wind = { input: entries, result: computeWindComponents(entries) }
    const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
    await wrapper.get('button').trigger('click')
    const section = document.querySelector('[aria-label="Manual wind components"]')!
    const paragraphs = [...section.querySelectorAll('p')].map(p => p.textContent!)
    expect(paragraphs.findIndex(p => p.includes('manual gust'))).toBeGreaterThan(paragraphs.findIndex(p => p.includes('Pilot-entered gust')))
    expect(paragraphs.findIndex(p => p.includes('manual wind'))).toBe(paragraphs.findIndex(p => p.startsWith('Crosswind:')) + 1)
    expect(paragraphs.find(p => p.startsWith('Headwind:'))).not.toContain('exceeds')
    wrapper.unmount()
  })
  // Hand-computed for 20 kt at 60° / 120° off the runway: headwind 10, crosswind 17.3205 kt; 1 kt = 1.852 km/h = 1.150779 mph = 0.514444 m/s.
  it.each([
    ['km/h', '330', 'Headwind: 10.0 kt (18.5 km/h).', 'Crosswind: 17.4 kt (32.1 km/h) from the right.', '10 kt (18.5 km/h)'],
    ['mph', '330', 'Headwind: 10.0 kt (11.5 mph).', 'Crosswind: 17.4 kt (20.0 mph) from the right.', '10 kt (11.5 mph)'],
    ['m/s', '330', 'Headwind: 10.0 kt (5.1 m/s).', 'Crosswind: 17.4 kt (9.0 m/s) from the right.', '10 kt (5.1 m/s)'],
    ['km/h', '150', 'Tailwind: 10.0 kt (18.6 km/h).', 'Crosswind: 17.4 kt (32.1 km/h) from the left.', '10 kt (18.5 km/h)'],
    ['mph', '150', 'Tailwind: 10.0 kt (11.6 mph).', 'Crosswind: 17.4 kt (20.0 mph) from the left.', '10 kt (11.5 mph)'],
    ['m/s', '150', 'Tailwind: 10.0 kt (5.2 m/s).', 'Crosswind: 17.4 kt (9.0 m/s) from the left.', '10 kt (5.1 m/s)'],
    ['kt', '330', 'Headwind: 10.0 kt.', 'Crosswind: 17.4 kt from the right.', '10 kt'],
  ] as const)('adds the selected wind unit %s to printed components and limits (wind from %s)', async (windSpeedUnit, windDirection, along, across, limit) => {
    const input = source()
    const entries = { runwayHeading: '270', windDirection, windSpeed: '20', gustSpeed: '30', unit: 'kt' }
    input.profile!.windLimits = [{ component: 'MaxCrosswind', value: 10, classification: 'Limit' }, { component: 'MaxGust', value: 10, classification: 'Demonstrated' }]
    input.wind = { input: entries, result: computeWindComponents(entries) }
    const plain = assembleMbPrint(input, new Date('2026-11-14'))!
    input.windSpeedUnit = windSpeedUnit
    const selected = assembleMbPrint(input, new Date('2026-11-14'))!
    expect(selected.wind!.result).toEqual(plain.wind!.result)
    expect(selected.wind!.notifications.map(n => n.id)).toEqual(plain.wind!.notifications.map(n => n.id))
    expect(unverifiedGate(selected)).toEqual(unverifiedGate(plain))
    const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
    await wrapper.get('button').trigger('click')
    const text = document.querySelector('[aria-label="Manual wind components"]')!.textContent!
    for (const expected of [along, across, `Crosswind exceeds Limit ${limit} (manual wind).`, `Gust exceeds Demonstrated ${limit} (manual gust).`]) expect(text).toContain(expected)
    wrapper.unmount()
  })
  it('adds nothing when components and limit are already in the selected unit', () => {
    const input = source()
    const entries = { runwayHeading: '270', windDirection: '330', windSpeed: '40', unit: 'km/h' }
    input.profile!.windLimits = [{ component: 'MaxCrosswind', value: 20, unit: 'km/h', classification: 'Limit' }]
    input.wind = { input: entries, result: computeWindComponents(entries) }
    input.windSpeedUnit = 'km/h'
    const wind = assembleMbPrint(input, new Date())!.wind!
    expect(wind.also).toEqual({ headwind: '', crosswind: '' })
    expect(wind.notifications[0]!.message).toBe('Crosswind exceeds Limit 20 km/h (manual wind).')
  })
  it('invalidates an open preview when the wind-speed unit changes', async () => {
    const input = source()
    input.windSpeedUnit = 'kt'
    const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
    await wrapper.get('button').trigger('click')
    expect(document.querySelector('.mb-print-sheet')).not.toBeNull()
    input.windSpeedUnit = 'km/h'
    await nextTick()
    expect(document.body.textContent).toContain('Preview invalidated')
    wrapper.unmount()
  })
  it('retains warnings, honest endpoints, units and draft markers without mutating verification (REQ-DOC-002)', () => {
    const input = source()
    const before = JSON.stringify(input)
    const result = assembleMbPrint(input, new Date('2026-11-14T12:00:00Z'))!
    expect(result.points.map(p => p.label)).toEqual(['Takeoff', 'Zero fuel', 'All usable fuel burned'])
    expect(result.points[0]!.mass).toBe('500.0 kg [UNVERIFIED]')
    expect(result.status).toBe('draft; draft [UNVERIFIED]')
    expect(result.notifications).toEqual(input.notifications.map(({ id, severity, message, context }) => ({ id, severity, message, context, ...(id === 'WARN-AC-002' ? { messageKey: 'notif.mb.draftProfile' } : {}) })))
    expect(result.generated).toBe('2026-11-14 12:00 UTC')
    expect(JSON.stringify(input)).toBe(before)
  })
  it('normalizes source limits and marks expired and unattributed provenance', () => {
    const input = source()
    input.aircraft!.sourceUnit = 'lb-in'
    input.category!.maxTakeoffMass = 1000
    input.category!.envelope[0] = { mass: 1000, armOrMoment: 40 }
    let result = assembleMbPrint(input, new Date('2026-11-14'))!
    expect(result.mtom).toBe('453.5 kg [UNVERIFIED]')
    expect(result.envelope[0]!.horizontal).toBe('1.016 m [UNVERIFIED]')
    input.profile!.status = 'verified'
    expect(assembleMbPrint(input, new Date('2026-11-14'))!.status).toContain('verified-unattributed [UNVERIFIED]')
    input.profile!.verification = { verifiedOn: '2026-01-01', verifiedBy: 'TEST', pohRevision: 'Synthetic', sourceWeighingDate: '2026-01-01' }
    result = assembleMbPrint(input, new Date('2026-11-14'))!
    expect(result.status).toContain('expired-aged [UNVERIFIED]')
    expect(result.provenance!.revision).toBe('Synthetic')
  })
  it.each(['lb-in', 'kg'] as const)('rounds %s limits DOWN and actual masses UP with freshness markers', sourceUnit => {
    setActivePinia(createPinia())
    const profile = testPohAircraft()
    profile.sourceUnit = sourceUnit
    profile.status = 'verified'
    profile.verification = { verifiedOn: '2026-11-01', verifiedBy: 'TEST', pohRevision: 'Synthetic', sourceWeighingDate: '2026-01-01' }
    const imperial = sourceUnit === 'lb-in'
    profile.weighingReports[0]!.bem = imperial ? 1500 : 680.388555
    profile.weighingReports[0]!.emptyCg = imperial ? 40 : 1.016
    profile.certificationCategories = [{
      category: 'Normal', mtom: imperial ? 2400 : 1088.621688,
      maxZeroFuelMass: imperial ? 2000 : 907.18474, graphType: 'arm',
      envelope: [
        { mass: imperial ? 1000 : 400, armOrMoment: imperial ? 20 : 0.5 },
        { mass: imperial ? 2600 : 1200, armOrMoment: imperial ? 20 : 0.5 },
        { mass: imperial ? 2600 : 1200, armOrMoment: imperial ? 60 : 1.5 },
        { mass: imperial ? 1000 : 400, armOrMoment: imperial ? 60 : 1.5 },
      ],
    }]
    const store = useMassBalanceStore()
    store.loadProfile(mapFleetProfileToContext(profile))
    const input: MbPrintSource = { state: store.uiState, ready: true, profile, aircraft: store.aircraft,
      category: store.activeCategoryDef, result: store.lastResult, chartEnvelope: store.activeEnvelopeSI,
      stations: store.availableStations, notifications: store.notifications }
    expect(store.lastResult!.takeoffCenterOfGravityPoint.mass).toBeCloseTo(680.388555, 6)
    for (const [date, marker] of [['2026-11-14', ''], ['2027-03-01', ' [UNVERIFIED]']] as const) {
      const result = assembleMbPrint(input, new Date(date))!
      expect(result.mtom).toBe(`1088.6 kg${marker}`)
      expect(result.mzfm).toBe(`907.1 kg${marker}`)
      expect(result.points.map(point => point.limit)).toEqual([
        `MTOM: 1088.6 kg${marker}`, `MZFM: 907.1 kg${marker}`, 'Not specified',
      ])
      expect(result.points.map(point => point.mass)).toEqual(Array(3).fill(`680.4 kg${marker}`))
      expect(result.marker).toBe(marker)
      expect(result.unverified).toBe(marker !== '')
    }
    input.category!.maxZeroFuelMass = null
    const absent = assembleMbPrint(input, new Date('2026-11-14'))!
    expect(absent.mzfm).toBe('Not specified')
    expect(absent.points[1]!.limit).toBe('Not specified')
    profile.status = 'draft'
    const draft = assembleMbPrint(input, new Date('2026-11-14'))!
    expect(draft.mtom).toBe('1088.6 kg [UNVERIFIED]')
    expect(draft.points[0]!.mass).toBe('680.4 kg [UNVERIFIED]')
    expect(draft.mzfm).toBe('Not specified')
  })
  it('adds the selected lb/in result units next to kg/m, rounded separately at and just above a limit', () => {
    const build = (bem: number, mtom: number) => {
      setActivePinia(createPinia())
      const profile = testPohAircraft()
      profile.sourceUnit = 'lb-in'
      profile.status = 'verified'
      profile.verification = { verifiedOn: '2026-11-01', verifiedBy: 'TEST', pohRevision: 'Synthetic', sourceWeighingDate: '2026-01-01' }
      profile.weighingReports[0]!.bem = bem
      profile.weighingReports[0]!.emptyCg = 40
      profile.certificationCategories = [{ category: 'Normal', mtom, maxZeroFuelMass: null, graphType: 'arm', envelope: [
        { mass: 1000, armOrMoment: 20 }, { mass: 2600, armOrMoment: 20 }, { mass: 2600, armOrMoment: 60 }, { mass: 1000, armOrMoment: 60 }] }]
      const store = useMassBalanceStore()
      store.loadProfile(mapFleetProfileToContext(profile))
      return { state: store.uiState, ready: true, profile, aircraft: store.aircraft, category: store.activeCategoryDef, result: store.lastResult,
        chartEnvelope: store.activeEnvelopeSI, stations: store.availableStations, notifications: store.notifications } as MbPrintSource
    }
    const now = new Date('2026-11-14')
    const at = build(1500, 2400)
    expect(assembleMbPrint(at, now)!.points[0]).toMatchObject({ mass: '680.4 kg', cg: '1.016 m', limit: 'MTOM: 1088.6 kg' })
    const plain = assembleMbPrint({ ...at, resultUnits: { mass: 'kg', arm: 'm' } }, now)!
    expect(plain.points[0]!.mass).toBe('680.4 kg')
    expect(plain.envelope[0]!.horizontal).toBe('0.508 m')
    const atLb = assembleMbPrint({ ...at, resultUnits: { mass: 'lb', arm: 'in' } }, now)!
    expect(atLb.points[0]).toMatchObject({ mass: '680.4 kg (1500.0 lb)', cg: '1.016 m (40.00 in)', limit: 'MTOM: 1088.6 kg (2400.0 lb)' })
    expect(atLb.envelope[0]!.horizontal).toBe('0.508 m (20.00 in)')
    const above = build(1500.04, 2400.04)
    const aboveLb = assembleMbPrint({ ...above, resultUnits: { mass: 'lb', arm: 'ft' } }, now)!
    expect(aboveLb.points[0]!.mass).toBe('680.5 kg (1500.1 lb)')
    expect(aboveLb.points[0]!.limit).toBe('MTOM: 1088.6 kg (2400.0 lb)')
    expect(aboveLb.points[0]!.cg).toBe('1.016 m (3.333 ft)')
  })
  it('invalidates an open preview when the result units change', async () => {
    const input = source()
    const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
    await wrapper.get('button').trigger('click')
    expect(document.querySelector('.mb-print-sheet')).not.toBeNull()
    input.resultUnits = { mass: 'lb', arm: 'in' }
    await nextTick()
    expect(document.body.textContent).toContain('Preview invalidated')
    wrapper.unmount()
  })
  it('prints lb-in moment envelope rows in kg·m from the real store calculation', () => {
    // Synthetic vectors: 1 lb = 0.45359237 kg, 1 in = 0.0254 m. 50000 / 100000 lb·in =
    // 576.0623099 / 1152.1246198 kg·m; BEM 1500 lb × 40 in = 691.27477188 kg·m.
    setActivePinia(createPinia())
    const profile = testPohAircraft()
    profile.status = 'draft'
    profile.sourceUnit = 'lb-in'
    profile.weighingReports = [{ bem: 1500, emptyCg: 40, weighingDate: '2026-01-01', validFrom: '2026-01-01' }]
    profile.certificationCategories = [{
      category: 'Normal', mtom: 2400, maxZeroFuelMass: null, graphType: 'moment',
      envelope: [
        { mass: 1500, armOrMoment: 50000 }, { mass: 2600, armOrMoment: 50000 },
        { mass: 2600, armOrMoment: 100000 }, { mass: 1500, armOrMoment: 100000 },
      ],
    }]
    const store = useMassBalanceStore()
    store.loadProfile(mapFleetProfileToContext(profile))
    expect(store.lastResult!.takeoffCenterOfGravityPoint.moment).toBeCloseTo(691.27477188, 6)
    const result = assembleMbPrint(reactive({ state: store.uiState, ready: true, profile, aircraft: store.aircraft,
      category: store.activeCategoryDef, result: store.lastResult, chartEnvelope: store.activeEnvelopeSI, stations: store.availableStations,
      notifications: store.notifications }), new Date('2026-11-14'))!
    expect(result.graphType).toBe('moment')
    expect(result.envelope.map(r => r.horizontal)).toEqual([
      '576.062 kg·m [UNVERIFIED]', '576.062 kg·m [UNVERIFIED]',
      '1152.125 kg·m [UNVERIFIED]', '1152.125 kg·m [UNVERIFIED]',
    ])
    expect(result.chart.envelope).toEqual(store.activeEnvelopeSI)
    expect(result.chart.result).toEqual(store.lastResult)
    expect(result.chart.envelope[0]!.armOrMoment).toBeCloseTo(576.0623099, 6)
    expect(result.envelope[0]!.mass).toBe('680.4 kg [UNVERIFIED]')
    expect(result.points[0]!.cg).toBe('1.016 m [UNVERIFIED]')
  })
  it.each(['INITIAL', 'LOADING', 'UNCONFIGURED', 'UNVERIFIED', 'ERROR_CRITICAL'] as const)('blocks retained success in %s', state => {
    const input = source()
    input.state = state
    expect(assembleMbPrint(input, new Date())).toBeNull()
  })
  it('exports only known computed exceedances and binds exact warnings to affected values', () => {
    const input = source()
    input.state = 'ERROR_CRITICAL'
    input.result!.violations.push({ type: 'MTOM_EXCEEDED' }, { type: 'CG_OUT_OF_ENVELOPE' })
    input.notifications.push(
      { id: 'CRIT-MB-002', severity: 'CRITICAL', message: 'MTOM Exceeded', context: 'MassBalance.TotalMass', persistent: false, dismissible: true },
      { id: 'CRIT-MB-001', severity: 'CRITICAL', message: 'CG Out of Envelope', context: 'MassBalance.CG', persistent: false, dismissible: true },
    )
    const pack = assembleMbPrint(input, new Date())!
    expect(pack.chart.severity).toBe('critical')
    expect(pack.points[0]!.massWarnings.map(n => n.message)).toContain('MTOM Exceeded')
    expect(pack.points[1]!.massWarnings.map(n => n.message)).not.toContain('MTOM Exceeded')
    expect(pack.points.map(p => p.cgWarnings.some(n => n.message === 'CG Out of Envelope'))).toEqual([true, false, false])
    input.result!.takeoffCenterOfGravityPoint.arm = NaN
    expect(canPrintMb(input)).toBe(false)
    input.result!.takeoffCenterOfGravityPoint.arm = 1
    input.notifications.push({ id: 'CRIT-SYS-002', severity: 'CRITICAL', message: 'Adapter failed', persistent: false, dismissible: false })
    expect(canPrintMb(input)).toBe(false)
  })
  it.each([
    ['kg', false, 50, '50.0 kg'],
    ['kg', false, 77.1107029, '77.2 kg'],
    ['lb', false, 165.3466965, '165.4 lb'],
    ['kg', true, 20.25, '20.3 kg'],
    ['L', true, 55.55, '55.5 L'],
    ['USG', true, 14.69, '14.6 USG'],
  ] as const)('prints a loading quantity in %s (fuel tank: %s) %s as %s', (unit, fuel, weight, shown) => {
    const input = source()
    const station = input.aircraft!.loadPoints[0]!
    input.aircraft = { ...input.aircraft!, loadPoints: [{ ...station, unit,
      fuelTank: fuel ? { unusableFuel: 0, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] } : null }] }
    input.stations = [{ index: 0, name: 'Synthetic load', weight, mandatory: false, touched: true, verified: false, hasError: false }]
    expect(assembleMbPrint(input, new Date())!.loading[0]!.quantity).toBe(`${shown} [UNVERIFIED]`)
  })
  it('associates a real synthetic takeoff-only exceedance with takeoff', () => {
    setActivePinia(createPinia())
    const profile = testPohAircraft()
    profile.weighingReports[0]!.bem = 750
    profile.certificationCategories[0]!.envelope[2]!.armOrMoment = 1.05
    profile.certificationCategories[0]!.envelope[3]!.armOrMoment = 1.05
    profile.loadPoints = [{ name: 'Synthetic tank', kind: 'fuel', arm: 2, armLookup: [], operationalLimit: 100,
      defaultQuantity: 50, unit: 'kg', allowableCategories: null,
      fuelTank: { unusableFuel: 0, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] } }]
    const store = useMassBalanceStore()
    store.loadProfile(mapFleetProfileToContext(profile))
    const input: MbPrintSource = { state: store.uiState, ready: true, profile, aircraft: store.aircraft,
      category: store.activeCategoryDef, result: store.lastResult, chartEnvelope: store.activeEnvelopeSI,
      stations: store.availableStations, notifications: store.notifications }
    expect(input.result!.takeoffCenterOfGravityPoint.arm).toBeGreaterThan(1.05)
    expect(input.result!.zeroFuelCenterOfGravityPoint.arm).toBe(1)
    const pack = assembleMbPrint(input, new Date())!
    expect(pack.points.map(p => p.cgWarnings.some(n => n.id === 'CRIT-MB-001'))).toEqual([true, false, false])
  })
  it('keeps migration and unsubstantiated CG warnings at trajectory level', () => {
    const input = source()
    input.notifications.push(
      { id: 'CRIT-MB-001', severity: 'WARNING', message: 'CG evidence unavailable', context: 'MassBalance.CG', persistent: false, dismissible: true },
      { id: 'CRIT-MB-003', severity: 'WARNING', message: 'CG Migration Limit Exceeded', context: 'MassBalance.CG', persistent: false, dismissible: true },
    )
    const pack = assembleMbPrint(input, new Date())!
    expect(pack.cgTrajectoryWarnings.map(n => n.message)).toEqual(['CG evidence unavailable', 'CG Migration Limit Exceeded'])
    expect(pack.points.every(p => p.cgWarnings.every(n => n.context !== 'MassBalance.CG'))).toBe(true)
  })
  it('presents actionable warnings without exposing their internal IDs (REQ-DOC-005)', async () => {
    const input = source()
    input.state = 'ERROR_CRITICAL'
    input.result!.violations.push({ type: 'MTOM_EXCEEDED' }, { type: 'CG_OUT_OF_ENVELOPE' })
    input.stations.push({ index: 0, name: 'Synthetic load', weight: 10, mandatory: false, touched: true, verified: false, hasError: false })
    input.notifications.push(
      { id: 'CRIT-MB-002', severity: 'CRITICAL', message: 'MTOM Exceeded', context: 'MassBalance.TotalMass', persistent: false, dismissible: true },
      { id: 'CRIT-MB-001', severity: 'CRITICAL', message: 'CG Out of Envelope', context: 'MassBalance.CG', persistent: false, dismissible: true },
      { id: 'WARN-MB-005', severity: 'WARNING', message: 'Station 0 limit exceeded', context: 'MassBalance.Loading', persistent: false, dismissible: true },
      { id: 'INFO-TEST-001', severity: 'INFO', message: 'INFO-TEST-001: Advisory details', context: 'MassBalance', persistent: false, dismissible: true },
    )
    const pack = assembleMbPrint(input, new Date())!
    expect(pack.notifications.map(n => n.id)).toContain('CRIT-MB-002')
    const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
    await wrapper.get('button').trigger('click')
    const preview = document.querySelector('[role="dialog"]')!
    const text = preview.textContent!
    for (const id of ['CRIT-MB-002', 'CRIT-MB-001', 'WARN-MB-005', 'INFO-TEST-001']) expect(text).not.toContain(id)
    for (const message of ['MTOM Exceeded', 'CG Out of Envelope', 'Station 0 limit exceeded', 'Advisory details']) expect(text).toContain(message)
    expect(input.notifications.find(n => n.id === 'INFO-TEST-001')!.message).toContain('INFO-TEST-001')
    expect(preview.querySelectorAll('.briefing-critical').length).toBeGreaterThan(1)
    expect([...preview.querySelectorAll('.briefing-warning')].some(e => e.textContent?.includes('Station 0 limit exceeded'))).toBe(true)
    expect(text).toContain('500.0 kg')
    expect(text).toContain('CRITICAL')
    wrapper.unmount()
  })
  it('prints instructor notes separately and leaves system warnings untouched', async () => {
    const input = source()
    input.stations.push({ index: 0, name: 'Synthetic load', weight: 10, mandatory: false, touched: true, verified: false, hasError: false })
    input.notifications.push({ id: 'WARN-MB-005', severity: 'WARNING', message: 'Station 0 limit exceeded', context: 'MassBalance.Loading', persistent: false, dismissible: true })
    const annotations = [{ id: 'n1', aircraftId: input.aircraft!.id, anchor: 'takeoff' as 'takeoff' | 'landingDistance', author: 'CRI Meyer', text: 'Aft CG migration', createdAt: '2026-01-01T10:00:00.000Z', updatedAt: '2026-01-01T10:00:00.000Z' }]
    annotations.push({ ...annotations[0]!, id: 'n2', anchor: 'landingDistance' as const, text: 'Check landing distance' })
    annotations.push({ ...annotations[0]!, id: 'n3', anchor: 'warning:mb:CRIT-1%20%C2%B7%20MTOM%20Exceeded' as never, text: 'Review overload' })
    const wrapper = mount(MbPrintPreview, { props: { source: input, annotations }, attachTo: document.body })
    await wrapper.get('button').trigger('click')
    const preview = document.querySelector('[role="dialog"]')!
    const section = preview.querySelector('[aria-label="Instructor notes"]')!
    expect(section.textContent).toContain('Instructor note on Takeoff')
    expect(section.textContent).toContain('CRI Meyer (self-declared, unverified): Aft CG migration')
    expect(section.textContent).toContain('Instructor note on Landing distance')
    expect(section.textContent).toContain('Warning: CRIT-1 · MTOM Exceeded')
    expect(section.textContent).toContain('Review overload')
    expect(section.textContent).toContain('Check landing distance')
    const notifications = [...preview.querySelectorAll('section')].find(e => e.getAttribute('aria-label') === 'Current M&B notifications')!
    expect(notifications.textContent).toContain('Station 0 limit exceeded')
    expect(notifications.textContent).not.toContain('Aft CG migration')
    expect([...preview.querySelectorAll('.briefing-warning')].some(e => e.textContent?.includes('Station 0 limit exceeded'))).toBe(true)
    wrapper.unmount()
  })
  it('blocks error notifications, pending selection, failed result and incomplete loading', () => {
    const input = source()
    input.ready = false
    expect(canPrintMb(input)).toBe(false)
    input.ready = true
    input.notifications.push({ id: 'test', severity: 'CRITICAL', message: 'Blocked', persistent: false, dismissible: false })
    expect(canPrintMb(input)).toBe(false)
    input.notifications.pop()
    input.result!.success = false
    expect(canPrintMb(input)).toBe(false)
    input.result!.success = true
    input.stations.push({ index: 0, name: 'Missing', weight: 0, mandatory: true, touched: false, verified: false, hasError: false })
    expect(canPrintMb(input)).toBe(false)
  })
  it.each(['loading', 'category', 'aircraft', 'status', 'notifications'] as const)('invalidates open preview on %s and blocks beforeprint', async change => {
    const input = source()
    const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
    expect(document.body.classList.contains('mb-print-active')).toBe(true)
    await wrapper.get('button').trigger('click')
    expect(document.body.textContent).toContain('500.0 kg')
    if (change === 'loading') input.stations.push({ index: 0, name: 'Added', weight: 10, mandatory: false, touched: true, verified: false, hasError: false })
    if (change === 'category') input.category!.category = 'Utility'
    if (change === 'aircraft') input.aircraft!.registration = 'D-NEXT'
    if (change === 'status') input.state = 'LOADING'
    if (change === 'notifications') input.notifications[0]!.message = 'New warning'
    window.dispatchEvent(new Event('beforeprint'))
    expect(document.querySelector('.mb-print-root')?.getAttribute('data-print-invalid')).toBe('true')
    await nextTick()
    expect(document.body.textContent).not.toContain('500.0 kg')
    expect(document.body.textContent).toContain('Preview invalidated')
    const print = [...document.querySelectorAll('button')].find(b => b.textContent === 'Print Briefing Pack')!
    expect(print.disabled).toBe(true)
    wrapper.unmount()
    expect(document.body.classList.contains('mb-print-active')).toBe(false)
  })
  it.each(['conditions', 'runway', 'units'] as const)('synchronously guards shared Performance %s changes and reopens a current pack', async change => {
    const input = source()
    input.notifications = []
    input.performance = presentPerformance({
      inputKey: 'initial', inputs: [], aircraft: null,
      takeoff: { status: 'ready', massKg: 500, origin: 'current M&B' },
      landing: { status: 'unavailable', reason: 'No actual trip arrival.' },
      assessment: null, pressureAltitudeBasis: '', pendingReason: 'Compute raw distances.',
      runway: { status: 'unavailable', reason: 'No declared runway.' },
      operational: presentOperationalAssessment(null, 'No source.'),
    })
    const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
    await wrapper.get('button').trigger('click')
    expect(document.querySelector('.briefing-chart svg')).not.toBeNull()
    expect(document.body.textContent).not.toContain('Current M&B notifications')
    expect(document.body.textContent).not.toContain('Profile and source status')
    expect(document.body.textContent).not.toContain('Applicable category limits')
    expect(document.body.textContent).toContain('MTOM:')
    input.performance = { ...input.performance, inputKey: change }
    window.dispatchEvent(new Event('beforeprint'))
    expect(document.querySelector('.mb-print-root')?.hasAttribute('data-print-invalid')).toBe(true)
    await nextTick()
    expect(document.body.textContent).not.toContain('500.0 kg')
    document.querySelector<HTMLButtonElement>('.mb-print-controls button')!.click()
    await nextTick()
    await wrapper.get('button').trigger('click')
    expect(document.body.textContent).toContain('500.0 kg')
    expect(document.querySelector('.mb-print-root')?.hasAttribute('data-print-invalid')).toBe(false)
    wrapper.unmount()
  })
  it('prints the calculation basis and performance masses in the selected units and invalidates on a unit change', async () => {
    const input = source()
    input.notifications = []
    const build = (units: Parameters<typeof presentPerformance>[0]['units']) => presentPerformance({
      inputKey: JSON.stringify(units), inputs: [], aircraft: null, units,
      takeoff: { status: 'ready', massKg: 500, origin: 'current M&B' },
      landing: { status: 'ready', massKg: 453.5924, origin: 'trip arrival' },
      assessment: { status: 'assessed', conditions: { pressureAltitudeFt: 1000, temperatureC: 15 },
        takeoff: { status: 'blocked', reason: 'tables', message: 'x', massKg: 500 }, landing: { status: 'blocked', reason: 'tables', message: 'x', massKg: 453.5924 } } as never,
      pressureAltitudeBasis: '1000 ft', pendingReason: '',
      runway: { status: 'unavailable', reason: 'No declared runway.' },
      operational: presentOperationalAssessment(null, 'No source.'),
    })
    input.performance = build({})
    const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
    await wrapper.get('button').trigger('click')
    expect(document.body.textContent).toContain('15.0 °C · Density altitude 1,236 ft')
    input.performance = build({ temperature: '°F', pressureAltitude: 'm', resultMass: 'lb' })
    await nextTick()
    expect(document.querySelector('.mb-print-root')?.hasAttribute('data-print-invalid')).toBe(true)
    document.querySelector<HTMLButtonElement>('.mb-print-controls button')!.click()
    await nextTick()
    await wrapper.get('button').trigger('click')
    const text = document.body.textContent
    expect(text).toContain('59.0 °F · Density altitude 377 m (approximation, not a POH value)')
    expect(text).toContain('500.0 kg (1,102.4 lb) — current M&B')
    expect(text).toContain('453.6 kg (1,000.1 lb) — trip arrival')
    wrapper.unmount()
  })
  it('cancels without changing preparation and rechecks expiry before native Print', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-02'))
    const input = source()
    input.profile!.status = 'verified'
    input.profile!.verification = { verifiedOn: '2026-01-01', verifiedBy: 'T', pohRevision: 'Test', sourceWeighingDate: '2026-01-01' }
    const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    const before = JSON.stringify(input)
    await wrapper.get('button').trigger('click')
    document.querySelectorAll<HTMLButtonElement>('.mb-print-controls button')[1]!.click()
    expect(print).toHaveBeenCalledOnce()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await nextTick()
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(JSON.stringify(input)).toBe(before)
    await wrapper.get('button').trigger('click')
    vi.setSystemTime(new Date('2026-11-14'))
    window.dispatchEvent(new Event('beforeprint'))
    expect(document.querySelector('.mb-print-root')?.getAttribute('data-print-invalid')).toBe('true')
    await nextTick()
    expect(document.body.textContent).not.toContain('500.0 kg')
    wrapper.unmount()
    vi.useRealTimers()
  })
  it.each(['draft', 'verified'] as const)('prints corrected distances for %s profiles without per-row tags', async status => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-02'))
    const input = source()
    input.profile!.status = status
    input.profile!.verification = { verifiedOn: '2026-01-01', verifiedBy: 'T', pohRevision: 'Synthetic', sourceWeighingDate: '2026-01-01' }
    const performance = presentPerformance({ inputKey: 'k', inputs: [], aircraft: null, takeoff: { status: 'unavailable', reason: 'x' }, landing: { status: 'unavailable', reason: 'x' },
      assessment: null, pressureAltitudeBasis: '', pendingReason: 'x', runway: { status: 'unavailable', reason: 'x' }, operational: presentOperationalAssessment(null, 'x') })
    input.performance = { ...performance, corrected: [{ operation: 'takeoff', title: 'Takeoff', status: 'applied', source: 'Synthetic',
      rows: [{ label: 'Ground roll', factored: '300 m ESTIMATED', raw: '200 m', corrected: '250 m ESTIMATED' }],
      safetyFactor: '1.20', safetyFactorWarning: 'Warning', comparison: { status: 'unavailable', reason: 'No runway' }, notes: ['Estimate source'] }] } as never
    const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
    await wrapper.get('button').trigger('click')
    expect(document.body.textContent).toContain('300 m ESTIMATED (raw 200 m, corrected 250 m ESTIMATED)')
    expect(document.body.textContent).not.toContain('[UNVERIFIED]')
    expect(document.body.textContent).toContain('Estimate source')
    expect(document.body.textContent).toContain('Warning')
    wrapper.unmount()
    vi.useRealTimers()
  })
  it('renders the unverified, low-margin and legal disclaimers with their exact wording (REQ-DOC-003, REQ-DOC-004)', async () => {
    const input = source()
    const applied = { operation: 'takeoff', title: 'Takeoff', status: 'applied', source: 'Synthetic', rows: [], safetyFactor: '1.00',
      safetyFactorWarning: 'WARN-PF-002: low', comparison: { status: 'sufficient', summary: '', required: '', availableLabel: '', available: '', margin: '' }, notes: [] }
    const performance = { ...presentPerformance({ inputKey: 'k', inputs: [], aircraft: null, takeoff: { status: 'unavailable', reason: 'x' }, landing: { status: 'unavailable', reason: 'x' },
      assessment: null, pressureAltitudeBasis: '', pendingReason: 'x', runway: { status: 'unavailable', reason: 'x' }, operational: presentOperationalAssessment(null, 'x') }),
      corrected: [applied] }
    input.performance = performance as never
    expect(assembleMbPrint(input, new Date('2026-11-14'))!.lowSafetyMargin).toBe(true)
    const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
    await wrapper.get('button').trigger('click')
    const text = document.body.textContent!
    expect(text).toContain('Calculation based on unverified external data. Pilot in Command assumes full responsibility.')
    expect(text).toContain('Calculation based on low safety margin. Pilot in Command assumes full responsibility.')
    expect(text).toContain('NO CERTIFIED AVIATION DEVICE')
    wrapper.unmount()
    const clean = source()
    clean.performance = { ...performance, corrected: [{ ...applied, safetyFactorWarning: null }] } as never
    expect(assembleMbPrint(clean, new Date('2026-11-14'))!.lowSafetyMargin).toBe(false)
  })
  it('attaches each base warning and safety-factor warning to its corrected value and invalidates on change', async () => {
    const input = source()
    const base = presentPerformance({ inputKey: 'k', inputs: [{ label: 'Takeoff safety factor', value: 'Custom 1.10' }, { label: 'Landing safety factor', value: 'Custom 1.43' }], aircraft: null, takeoff: { status: 'unavailable', reason: 'x' }, landing: { status: 'unavailable', reason: 'x' }, assessment: null, pressureAltitudeBasis: '', pendingReason: 'x', runway: { status: 'unavailable', reason: 'x' }, operational: presentOperationalAssessment(null, 'x') })
    input.performance = { ...base, groups: [
      { id: 'takeoff', title: 'Takeoff', mass: null, status: 'success', reason: null, rows: [{ label: 'Ground roll', value: '100 m', note: 'ESTIMATED — EXTRAPOLATED (+20 % penalty)', warnings: ['QNH advisory', 'Temperature advisory'] }, { label: 'Over 50 ft', value: '200 m', note: null }] },
      { id: 'landing', title: 'Landing', mass: null, status: 'blocked', reason: 'Unavailable', rows: [] },
    ], extrapolation: { acknowledged: true, details: ['Takeoff Ground roll'], warning: 'Extrapolation advisory' }, corrected: [{ operation: 'takeoff', title: 'Takeoff', status: 'applied', source: 'Synthetic', partial: false, pilotEntered: false, withheld: null, finalM: { groundRoll: 120, distanceOver50ft: 220 }, rows: [{ label: 'Ground roll', raw: '100 m', corrected: '110 m', factored: '120 m' }, { label: 'Over 50 ft', raw: '200 m', corrected: '210 m', factored: '220 m' }], safetyFactor: '1.10', safetyFactorWarning: 'WARN-PF-002: Low factor', comparison: { status: 'unavailable', summary: '', required: '', availableLabel: '', available: '', margin: '', difference: '', uncredited: [] }, notes: [] }] }
    const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
    await wrapper.get('button').trigger('click')
    const section = [...document.querySelectorAll('section')].find(s => s.querySelector('h3')?.textContent === 'Takeoff corrected distances')!
    const cells = section.querySelectorAll('td')
    expect(cells[0]!.textContent).toContain('QNH advisory')
    expect(cells[0]!.textContent).toContain('Temperature advisory')
    expect(cells[0]!.textContent).toContain('Low factor')
    expect(cells[0]!.textContent).toContain('Extrapolation advisory')
    expect(cells[0]!.textContent).toContain('ESTIMATED — EXTRAPOLATED')
    expect(cells[1]!.textContent).not.toContain('Extrapolation advisory')
    expect(cells[1]!.textContent).not.toContain('QNH advisory')
    expect(cells[1]!.textContent).toContain('Low factor')
    const inputs = [...document.querySelectorAll('tr')]
    expect(inputs.find(row => row.textContent?.startsWith('Takeoff safety factor'))!.textContent).toContain('Low factor')
    expect(inputs.find(row => row.textContent?.startsWith('Landing safety factor'))!.textContent).not.toContain('Low factor')
    expect(document.querySelector('[aria-label="Current Performance"]')!.textContent).not.toContain('WARN-PF-002')
    input.performance = { ...input.performance, inputKey: 'changed' }
    window.dispatchEvent(new Event('beforeprint'))
    expect(document.querySelector('.mb-print-root')?.hasAttribute('data-print-invalid')).toBe(true)
    wrapper.unmount()
  })
  it('attaches condition warnings to their inputs and available calculation basis', async () => {
    const input = source()
    const base = presentPerformance({ inputKey: 'conditions', warnings: ['WARNING WARN-UI-001: QNH advisory'], inputs: [
      { label: 'QNH', value: '950 hPa', warnings: ['WARNING WARN-UI-001: QNH advisory'] },
      { label: 'Outside air temperature', value: '45 °C', warnings: ['WARNING WARN-UI-001: Temperature advisory'] },
      { label: 'Field elevation', value: '100 ft' },
    ], aircraft: null, takeoff: { status: 'unavailable', reason: 'x' }, landing: { status: 'unavailable', reason: 'x' }, assessment: null, pressureAltitudeBasis: '', pendingReason: 'x', runway: { status: 'unavailable', reason: 'x' }, operational: presentOperationalAssessment(null, 'x') })
    input.performance = { ...base, conditions: { pressureAltitude: '1800 ft', temperature: '45 °C', densityAltitude: '4,000 ft' } }
    const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
    await wrapper.get('button').trigger('click')
    const rows = [...document.querySelectorAll('tr')]
    expect(document.querySelector('[aria-label="Performance notifications"]')).toBeNull()
    expect(rows.find(row => row.textContent?.startsWith('QNH'))!.textContent).toContain('QNH advisory')
    expect(rows.find(row => row.textContent?.startsWith('Outside air temperature'))!.textContent).toContain('Temperature advisory')
    expect(rows.find(row => row.textContent?.startsWith('Field elevation'))!.textContent).not.toContain('advisory')
    expect(document.querySelector('[aria-label="Current Performance"]')!.textContent).toContain('Calculation basis: 1800 ft · 45 °C · Density altitude 4,000 ft · WARNING: QNH advisory · WARNING: Temperature advisory')
    expect(document.querySelector('.mb-print-sheet')!.textContent).not.toContain('WARN-UI-001')
    input.performance = { ...input.performance, conditions: null }
    await nextTick()
    expect(document.querySelector('.mb-print-sheet')!.textContent).not.toContain('Calculation basis:')
    wrapper.unmount()
  })
  it('prints each runway obstacle as an input row, without a gradient, and the climb-estimate method once', async () => {
    const input = source()
    input.performance = presentPerformance({ inputKey: 'obstacles', obstacleActive: true, inputs: [
      { label: 'Unverified obstacle 1', value: 'Tree line: 50 ft above aerodrome elevation, 600 m beyond the end of TORA' },
      { label: 'Unverified obstacle 2', value: 'Mast: 400 ft AMSL, 1200 m beyond the end of TORA' },
      { label: 'Temperature', value: '20 °C' }], aircraft: null, takeoff: { status: 'unavailable', reason: 'x' }, landing: { status: 'unavailable', reason: 'x' }, assessment: null, pressureAltitudeBasis: '', pendingReason: 'x', runway: { status: 'unavailable', reason: 'x' }, operational: presentOperationalAssessment(null, 'x') })
    const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
    await wrapper.get('button').trigger('click')
    const rows = [...document.querySelectorAll('tr')]
    for (const label of ['Unverified obstacle 1', 'Unverified obstacle 2']) {
      expect(rows.some(row => row.querySelector('th')?.textContent === label)).toBe(true)
    }
    const text = document.body.textContent ?? ''
    expect(text).not.toMatch(/geometric gradient|Obstacle clearance is not verified/)
    expect(text.match(/Obstacle heights: the aircraft is 50 ft above the runway/g)).toHaveLength(1)
    wrapper.unmount()
  })
  it('invalidates the briefing when the added reserve changes', async () => {
    const input = source()
    input.energy = { inputKey: 'reserve-0', reason: null, reserveReason: null, reserveWarning: null, enduranceReason: null, warning: null, rows: [{ label: 'Pilot-added reserve duration', value: '0 min' }] }
    const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
    await wrapper.get('button').trigger('click')
    expect(document.body.textContent).toContain('Pilot-added reserve duration0 min')
    expect(document.body.textContent).not.toContain('[UNVERIFIED]')
    input.energy = { ...input.energy, inputKey: 'reserve-15' }
    window.dispatchEvent(new Event('beforeprint'))
    expect(document.querySelector('.mb-print-root')?.getAttribute('data-print-invalid')).toBe('true')
    await nextTick()
    expect(document.body.textContent).not.toContain('0 min [UNVERIFIED]')
    wrapper.unmount()
  })
  it('attaches the energy reserve warning to remaining energy and margin only', async () => {
    const input = source()
    input.energy = { inputKey: 'energy', reason: null, reserveReason: null, reserveWarning: null, enduranceReason: null, warning: 'Remaining energy below reserve.', rows: [{ label: 'Estimated remaining energy', value: '1 kWh' }, { label: 'Difference to reserve floor', value: '-1 kWh' }, { label: 'Reserve floor', value: '2 kWh' }] }
    const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
    await wrapper.get('button').trigger('click')
    const rows = [...document.querySelectorAll('tr')]
    for (const label of ['Estimated remaining energy', 'Difference to reserve floor']) expect(rows.find(row => row.firstElementChild?.textContent === label)?.lastElementChild?.textContent).toContain('Remaining energy below reserve.')
    expect(rows.find(row => row.firstElementChild?.textContent === 'Reserve floor')?.lastElementChild?.textContent).not.toContain('Remaining energy below reserve.')
    wrapper.unmount()
  })
  describe('CRIT-UI-001 export gate', () => {
    const buttonByText = (t: string) => [...document.querySelectorAll('button')].find(b => b.textContent === t)!
    it('requires both acknowledgments before printing a low-factor unverified briefing', async () => {
      const input = source()
      const base = presentPerformance({ inputKey: 'k', inputs: [], aircraft: null, takeoff: { status: 'unavailable', reason: 'x' }, landing: { status: 'unavailable', reason: 'x' }, assessment: null, pressureAltitudeBasis: '', pendingReason: 'x', runway: { status: 'unavailable', reason: 'x' }, operational: presentOperationalAssessment(null, 'x') })
      input.performance = { ...base, corrected: [{ operation: 'takeoff', title: 'Takeoff', status: 'applied', source: 'Synthetic', rows: [], safetyFactor: '1.10', safetyFactorWarning: 'below 1.25', comparison: { status: 'unavailable', reason: 'x' }, notes: [] }] } as never
      const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
      const print = vi.spyOn(window, 'print').mockImplementation(() => {})
      await wrapper.get('button').trigger('click')
      buttonByText('Print Briefing Pack').click()
      await nextTick()
      buttonByText('Acknowledge unverified data and print').click()
      await nextTick()
      expect(document.querySelector('[role="alertdialog"]')?.textContent).toContain('CRITICAL CRIT-UI-002')
      expect(document.querySelector('[role="alertdialog"]')?.textContent).toContain('Takeoff: below 1.25')
      expect(print).not.toHaveBeenCalled()
      buttonByText('Continue with low safety factor').click()
      expect(print).toHaveBeenCalledOnce()
      wrapper.unmount()
    })
    it('blocks print with unverified data, lists fields, and prints after acknowledgment', async () => {
      const wrapper = mount(MbPrintPreview, { props: { source: source() }, attachTo: document.body })
      const print = vi.spyOn(window, 'print').mockImplementation(() => {})
      await wrapper.get('button').trigger('click')
      buttonByText('Print Briefing Pack').click()
      await nextTick()
      expect(print).not.toHaveBeenCalled()
      const gate = document.querySelector('[role="alertdialog"]')!
      expect(gate.textContent).toContain('CRIT-UI-001')
      expect(gate.textContent).toContain('aircraft.profile.status')
      buttonByText('Acknowledge unverified data and print').click()
      await nextTick()
      expect(print).toHaveBeenCalledOnce()
      expect(document.querySelector('[role="alertdialog"]')).toBeNull()
      expect(document.body.textContent).toContain('500.0 kg')
      expect(document.body.textContent).not.toContain('[UNVERIFIED]')
      wrapper.unmount()
    })
    it('lists every unverified value with unit and source without acknowledging', async () => {
      const input = source()
      input.weather = [{ label: 'Temperature', value: '12 °C [UNVERIFIED]', source: 'METAR TEST' }]
      const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
      const print = vi.spyOn(window, 'print').mockImplementation(() => {})
      await wrapper.get('button').trigger('click')
      buttonByText('Print Briefing Pack').click()
      await nextTick()
      const items = unverifiedGate(assembleMbPrint(input, new Date())!)!.items
      expect(items.some(i => i.label === 'Temperature' && i.value === '12' && i.unit === '°C' && i.source === 'METAR TEST')).toBe(true)
      expect(items.every(i => i.value && i.source)).toBe(true)
      buttonByText('Review unverified data').click()
      await nextTick()
      const review = document.querySelector('#unverified-review')!
      expect(review.querySelectorAll('tbody tr')).toHaveLength(items.length)
      expect(review.textContent).toContain('METAR TEST')
      expect(print).not.toHaveBeenCalled()
      expect(document.querySelector('[role="alertdialog"]')).not.toBeNull()
      wrapper.unmount()
    })
    it('blocks native print until acknowledged and keeps the preview closed to cancel', async () => {
      const wrapper = mount(MbPrintPreview, { props: { source: source() }, attachTo: document.body })
      await wrapper.get('button').trigger('click')
      window.dispatchEvent(new Event('beforeprint'))
      expect(document.querySelector('.mb-print-root')?.getAttribute('data-print-invalid')).toBe('true')
      wrapper.unmount()
    })
    it.each([
      ['energy.plan', { energy: { inputKey: 'e', reason: null, reserveReason: null, reserveWarning: null, enduranceReason: null, warning: null, rows: [{ label: 'Estimated remaining energy', value: '1 kWh' }] } }],
      ['performance.corrections', { pilotEntries: [{ parameter: 'performance.corrections' as const, label: 'Take-off headwind component', value: '5', unit: 'kt' }] }],
      ['performance.entries', { pilotEntries: [{ parameter: 'performance.entries' as const, label: 'Pressure altitude', value: '1000', unit: 'ft' }] }],
    ])('gates a verified profile and lists %s', (parameter, extra) => {
      const input = Object.assign(source(), extra)
      input.profile!.status = 'verified'
      input.profile!.verification = { verifiedOn: '2026-01-01', verifiedBy: 'T', pohRevision: 'Test', sourceWeighingDate: '2026-01-01' }
      const gate = unverifiedGate(assembleMbPrint(input, new Date('2026-01-02'))!)!
      expect(gate.parameters).toEqual([parameter])
      expect(gate.items).toHaveLength(1)
    })
    it('marks the typed fuel plan rows, not the loading-derived ones, on a verified profile', () => {
      const input = source()
      input.profile!.status = 'verified'
      input.profile!.verification = { verifiedOn: '2026-01-01', verifiedBy: 'T', pohRevision: 'Test', sourceWeighingDate: '2026-01-01' }
      input.fuel = { inputKey: 'f', reason: null, method: 'direct', sequence: '', warnings: [], pathAssessment: '', cgReason: null,
        rows: [{ label: 'Usable fuel', value: '40.0 kg' }, { label: 'Trip fuel burned', value: '20.0 kg' }, { label: 'Estimated arrival mass', value: '520.0 kg' }] }
      input.pilotEntries = [{ parameter: 'fuel.plan', label: 'Direct trip fuel', value: '20', unit: 'kg' }]
      const snapshot = assembleMbPrint(input, new Date('2026-01-02'))!
      expect(snapshot.fuel!.rows.map(row => row.value)).toEqual(['40.0 kg', '20.0 kg [UNVERIFIED]'])
      expect(unverifiedGate(snapshot)!.parameters).toEqual(['fuel.plan'])
    })
    it('lists unverified destination runway and weather even when the aircraft is verified', () => {
      const input = source()
      input.profile!.status = 'verified'
      input.profile!.verification = { verifiedOn: '2026-01-01', verifiedBy: 'T', pohRevision: 'Test', sourceWeighingDate: '2026-01-01' }
      input.appendix = { fuel: [], fuelNote: '', fuelMethod: '', aircraftSource: '', obstacleMethod: '', pressureBasis: '', aerodromes: [{
        title: 'Destination: TEST runway 09', source: 'pilot', unverified: true, unverifiedWeather: ['wind'],
        rows: [{ id: 'runway', label: 'TORA / TODA / LDA', value: '800 m / 900 m / 700 m' }, { id: 'wind', label: 'Wind', value: '90° 6 kt' }],
      }] }
      const gate = unverifiedGate(assembleMbPrint(input, new Date('2026-01-02'))!)!
      expect(gate.parameters).toContain('airport.runway')
      expect(gate.parameters).toContain('weather.inputs')
      expect(gate.items).toEqual(expect.arrayContaining([
        expect.objectContaining({ section: 'Destination: TEST runway 09', label: 'TORA / TODA / LDA', value: '800 m / 900 m / 700 m' }),
        expect.objectContaining({ section: 'Destination: TEST runway 09', label: 'Wind', value: '90° 6 kt' }),
      ]))
    })
    it('passes without a gate when nothing is unverified', async () => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-01-02'))
      const input = source()
      input.profile!.status = 'verified'
      input.profile!.verification = { verifiedOn: '2026-01-01', verifiedBy: 'T', pohRevision: 'Test', sourceWeighingDate: '2026-01-01' }
      expect(unverifiedGate(assembleMbPrint(input, new Date())!)).toBeNull()
      const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
      const print = vi.spyOn(window, 'print').mockImplementation(() => {})
      await wrapper.get('button').trigger('click')
      buttonByText('Print Briefing Pack').click()
      expect(print).toHaveBeenCalledOnce()
      expect(document.querySelector('[role="alertdialog"]')).toBeNull()
      wrapper.unmount()
      vi.useRealTimers()
    })
  })
  describe('unverified values with a verified profile', () => {
    function verified() {
      const input = source()
      input.profile!.status = 'verified'
      input.profile!.verification = { verifiedOn: new Date().toISOString().slice(0, 10), verifiedBy: 'TEST', pohRevision: 'Synthetic', sourceWeighingDate: '2026-01-01' }
      return input
    }
    const cases: [string, string, (input: MbPrintSource) => void][] = [
      ['energy', 'energy.plan', input => { input.energy = { inputKey: 'e', reason: null, reserveReason: null, reserveWarning: null, enduranceReason: null, warning: null, rows: [{ label: 'Reserve floor', value: '2 kWh' }] } }],
      ['weather', 'weather.inputs', input => { input.weather = [{ label: 'Temperature', value: '12 °C [UNVERIFIED]', source: 'METAR TEST' }] }],
      ['pilot-entered correction factor', 'performance.results', input => {
        const base = presentPerformance({ inputKey: 'k', inputs: [], aircraft: null, takeoff: { status: 'unavailable', reason: 'x' }, landing: { status: 'unavailable', reason: 'x' }, assessment: null, pressureAltitudeBasis: '', pendingReason: 'x', runway: { status: 'unavailable', reason: 'x' }, operational: presentOperationalAssessment(null, 'x') })
        const value = '120 m [UNVERIFIED PILOT-ENTERED WIND FACTOR]'
        input.performance = { ...base, corrected: [{ operation: 'takeoff', title: 'Takeoff', status: 'applied', source: 'Synthetic', rows: [{ label: 'Ground roll', raw: '100 m', corrected: value, factored: value }], safetyFactor: '1.25', safetyFactorWarning: null, comparison: { status: 'unavailable', availableLabel: 'TORA', required: value, available: 'Not available', margin: 'Not available', summary: 'x' }, notes: [] }] } as never
      }],
    ]
    it.each(cases)('gates printing and states the disclaimer for %s', async (_name, parameter, add) => {
      const input = verified()
      add(input)
      const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
      const print = vi.spyOn(window, 'print').mockImplementation(() => {})
      await wrapper.get('button').trigger('click')
      expect(document.body.textContent).toContain('Calculation based on unverified external data. Pilot in Command assumes full responsibility.')
      ;[...document.querySelectorAll('button')].find(b => b.textContent === 'Print Briefing Pack')!.click()
      await nextTick()
      expect(print).not.toHaveBeenCalled()
      expect(document.querySelector('[role="alertdialog"]')?.textContent).toContain('CRIT-UI-001')
      expect(unverifiedGate(assembleMbPrint(input, new Date())!)?.parameters).toEqual([parameter])
      wrapper.unmount()
    })
    it('marks M&B, fuel and distance results derived from imported loading, but no profile limit', async () => {
      const input = verified()
      input.stations.push({ index: 0, name: 'Synthetic load', weight: 10, mandatory: false, touched: true, verified: false, hasError: false, imported: true })
      const base = presentPerformance({ inputKey: 'k', inputs: [], aircraft: null, takeoff: { status: 'unavailable', reason: 'x' }, landing: { status: 'unavailable', reason: 'x' }, assessment: null, pressureAltitudeBasis: '', pendingReason: 'x', runway: { status: 'unavailable', reason: 'x' }, operational: presentOperationalAssessment(null, 'x') })
      input.performance = { ...base, groups: [{ id: 'takeoff', title: 'Takeoff', mass: '900 kg — M&B', status: 'success', reason: null, rows: [{ label: 'Ground roll', value: '100 m', note: null }] }] }
      input.fuel = { inputKey: 'f', reason: null, method: 'direct', sequence: '', warnings: [], pathAssessment: '', cgReason: null, rows: [{ label: 'Trip fuel burned', value: '900 kg' }, { label: 'Fuel density used', value: '0.72 kg/L' }] }
      const snapshot = assembleMbPrint(input, new Date())!
      expect(snapshot.points.every(point => point.mass.endsWith('[UNVERIFIED]') && point.cg.endsWith('[UNVERIFIED]'))).toBe(true)
      expect(snapshot.points.some(point => point.limit.includes('[UNVERIFIED]'))).toBe(false)
      expect(snapshot.mtom).not.toContain('[UNVERIFIED]')
      expect(snapshot.fuel!.rows.map(row => row.value)).toEqual(['900 kg [UNVERIFIED]', '0.72 kg/L'])
      const gate = unverifiedGate(snapshot)!
      expect(gate.parameters).toEqual(['massBalance.results', 'massBalance.loading', 'performance.results'])
      expect(gate.items.filter(item => item.section !== 'Loading').every(item => item.source === 'Imported handover file')).toBe(true)
      const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
      await wrapper.get('button').trigger('click')
      expect(document.querySelector('[aria-label="Current Performance"]')?.textContent ?? document.body.textContent).toContain('100 m')
      wrapper.unmount()
    })
    it('prints wind-component inputs and repeated weather values without per-value tags', async () => {
      const input = verified()
      input.weather = [{ label: 'Temperature', value: '12 °C [UNVERIFIED]', source: 'Manual' }, { label: 'Wind speed', value: '20 kt [UNVERIFIED]', source: 'Manual' }]
      input.pilotEntries = [{ parameter: 'performance.entries', label: 'Wind panel runway heading', value: '270', unit: '°' }]
      const entries = { runwayHeading: '270', windDirection: '330', windSpeed: '20', unit: 'kt', runwayReference: 'magnetic' as const, windReference: 'true' as const, variation: '3', variationDirection: 'E' as const }
      input.wind = { input: entries, result: computeWindComponents(entries) }
      const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
      await wrapper.get('button').trigger('click')
      const text = document.querySelector('[aria-label="Manual wind components"]')!.textContent!
      expect(text).toContain('Runway heading: 270°; wind from: 330; speed: 20 kt.')
      expect(text).toContain('variation 3° E')
      expect(text).not.toContain('[UNVERIFIED]')
      wrapper.unmount()
    })

    it('omits the disclaimer when nothing is unverified', async () => {
      const wrapper = mount(MbPrintPreview, { props: { source: verified() }, attachTo: document.body })
      await wrapper.get('button').trigger('click')
      expect(document.body.textContent).not.toContain('Calculation based on unverified external data')
      wrapper.unmount()
    })
  })
  describe('airport runway verification in the review', () => {
    const declared = (verifiedAt?: string) => ({ status: 'declared' as const, label: 'TEST — runway 09', ...(verifiedAt ? { verifiedAt } : {}), note: 'n',
      rows: [{ label: 'TORA', value: '900 m (900 m)' }, { label: 'Source reference', value: 'Synthetic source (user-declared, unverified)' }, { label: 'Pilot verification', value: verifiedAt ? 'Verified' : 'Not verified' }] })
    function withRunway(verifiedAt?: string) {
      const input = source()
      input.profile!.status = 'verified'
      input.profile!.verification = { verifiedOn: '2026-11-01', verifiedBy: 'TEST', pohRevision: 'Synthetic', sourceWeighingDate: '2026-01-01' }
      const base = presentPerformance({ inputKey: 'k', inputs: [], aircraft: null, takeoff: { status: 'unavailable', reason: 'x' }, landing: { status: 'unavailable', reason: 'x' }, assessment: null, pressureAltitudeBasis: '', pendingReason: 'x', runway: declared(verifiedAt), operational: presentOperationalAssessment(null, 'x') })
      input.performance = base
      return input
    }
    it('prints unverified runway values with the marker, gates and lists them; verified values are plain', () => {
      const now = new Date('2026-11-14T12:00:00Z')
      const open = assembleMbPrint(withRunway(), now)!
      expect(open.runwayUnverified).toBe(true)
      const gate = unverifiedGate(open)!
      expect(gate.parameters).toContain('airport.runway')
      expect(gate.items).toEqual([{ section: 'Airport runway', sectionLabel: 'Airport runway', label: 'TORA', value: '900', unit: 'm (900 m)', source: 'Synthetic source (user-declared, unverified)' }])
      const done = assembleMbPrint(withRunway('2026-11-10T08:00:00.000Z'), now)!
      expect(done.runwayUnverified).toBe(false)
      expect(unverifiedGate(done)).toBeNull()
    })
    it('marks and lists only runway fields still unverified', () => {
      const input = withRunway()
      const runway = input.performance!.runway
      if (runway.status !== 'declared') throw new Error('Expected declared runway')
      input.performance = { ...input.performance!, runway: { ...runway, rows: [
        { label: 'TORA', value: '900 m', verified: true },
        { label: 'LDA', value: '800 m', verified: false },
        { label: 'Surface', value: 'Paved', verified: false },
      ] } }
      const snapshot = assembleMbPrint(input, new Date())!
      expect(snapshot.performance!.runway.status === 'declared' && snapshot.performance!.runway.rows).toEqual([
        { label: 'TORA', value: '900 m', verified: true },
        { label: 'LDA', value: '800 m [UNVERIFIED]', verified: false },
        { label: 'Surface', value: 'Paved [UNVERIFIED]', verified: false },
      ])
      expect(unverifiedGate(snapshot)!.items.map(item => item.label)).toEqual(['LDA', 'Surface'])
    })
    it('marks all as verified only on request, invalidates the preview, never acknowledges, and reports failure', async () => {
      const input = withRunway()
      vi.setSystemTime(new Date('2026-11-14T12:00:00Z'))
      let outcome: string | null = 'Could not save the verification to browser storage. The runway stays unverified.'
      const mark = vi.fn<() => string | null>(() => { if (!outcome) input.performance = withRunway('2026-11-14T12:00:00.000Z').performance; return outcome })
      const wrapper = mount(MbPrintPreview, { props: { source: input, canMarkVerified: true, markVerified: mark }, attachTo: document.body })
      await wrapper.get('button').trigger('click')
      const button = (label: string) => [...document.querySelectorAll('button')].find(b => b.textContent === label)
      button('Print Briefing Pack')!.click()
      await nextTick()
      expect(mark).not.toHaveBeenCalled()
      button('Review unverified data')!.click()
      await nextTick()
      expect(document.querySelector('#unverified-review')!.textContent).toContain('Airport runway')
      button('Mark all as Verified')!.click()
      await nextTick()
      expect(document.querySelector('[role="alert"]')!.textContent).toContain('stays unverified')
      expect(document.querySelector('#crit-ui-001-title')).not.toBeNull()
      outcome = null
      button('Mark all as Verified')!.click()
      await nextTick()
      expect(document.querySelector('#crit-ui-001-title')).toBeNull()
      expect(document.body.textContent).toContain('Preview invalidated')
      expect(button('Print Briefing Pack')!.disabled).toBe(true)
      wrapper.unmount()
      vi.useRealTimers()
    })
    it('hides the action when nothing can be marked', async () => {
      const input = withRunway()
      const wrapper = mount(MbPrintPreview, { props: { source: input, canMarkVerified: false, markVerified: () => null }, attachTo: document.body })
      await wrapper.get('button').trigger('click')
      ;[...document.querySelectorAll('button')].find(b => b.textContent === 'Print Briefing Pack')!.click()
      await nextTick()
      expect(document.body.textContent).not.toContain('Mark all as Verified')
      wrapper.unmount()
    })
  })
})

describe('Briefing Pack fuel volumes', () => {
  afterEach(() => localStorage.clear())

  // Synthetic tank: 50 kg loaded, 10 kg unusable.
  function fuelSource(permissibleFuelTypes: CanonicalFuelType[] = ['AvGas 100LL']) {
    setActivePinia(createPinia())
    localStorage.clear()
    const profile = testPohAircraft()
    profile.status = 'draft'
    profile.loadPoints = [{ name: 'Synthetic tank', arm: 1, armLookup: [], operationalLimit: 100,
      defaultQuantity: 50, unit: 'kg', allowableCategories: null,
      fuelTank: { unusableFuel: 10, permissibleFuelTypes, burnSequences: [] } }]
    const store = useMassBalanceStore()
    store.loadProfile(mapFleetProfileToContext(profile))
    const scope = effectScope()
    const planning = scope.run(() => useFuelPlanning())!
    planning.method.value = 'duration'
    planning.consumption.value = '10'
    planning.trip.value = '120'
    planning.reserve.value = '30'
    const source = computed<MbPrintSource>(() => ({ state: store.uiState, ready: true, profile, aircraft: store.aircraft,
      category: store.activeCategoryDef, result: store.lastResult, chartEnvelope: store.activeEnvelopeSI,
      stations: store.availableStations, notifications: store.notifications, fuel: planning.presentation.value }))
    return { planning, source, scope }
  }
  const values = (source: MbPrintSource) => Object.fromEntries(assembleMbPrint(source, new Date())!.fuel!.rows.map(r => [r.label, r.value]))

  it.each([
    ['L', '55.5 L', '27.8 L', '7.0 L', '20.8 L', '27.7 L', '41.7 L', '34.8 L'],
    ['USG', '14.6 US gal', '7.4 US gal', '1.9 US gal', '5.5 US gal', '7.3 US gal', '11.1 US gal', '9.2 US gal'],
  ] as const)('adds %s volumes in brackets with the fuel card rounding', (unit, usable, trip, reserve, remaining, arrival, shortfall, required) => {
    const { planning, source, scope } = fuelSource()
    const massOnly = values(source.value)
    useLoadedUnitPreferences().set('fuelVolume', unit)
    const expected: Record<string, string> = { ...massOnly,
      'Usable fuel': `40.0 kg (${usable}) [UNVERIFIED]`,
      'Trip fuel': `20.0 kg (${trip}) [UNVERIFIED]`,
      'Required reserve fuel': `5.0 kg (${reserve}) [UNVERIFIED]`,
      'Required fuel': `25.0 kg (${required}) [UNVERIFIED]`,
      'Remaining after required fuel': `15.0 kg (${remaining}) [UNVERIFIED]`,
      'Usable fuel remaining on arrival': `20.0 kg (${arrival}) [UNVERIFIED]` }
    expect(values(source.value)).toEqual(expected)
    planning.reserve.value = '300'
    expect(values(source.value)['Fuel shortfall']).toBe(`30.0 kg (${shortfall}) [UNVERIFIED]`)
    scope.stop()
  })

  it('converts the unrounded mass into the display unit when the entry unit differs', () => {
    const { planning, source, scope } = fuelSource()
    useLoadedUnitPreferences().set('fuelVolume', 'L')
    planning.method.value = 'direct'
    planning.directTripFuelUnit.value = 'USG'
    planning.directTripFuel.value = '2'
    // 2 US gal = 7.5708 L, 5.4510 kg burned from 40 kg usable.
    expect(values(source.value)).toMatchObject({ 'Trip fuel entered': '2 US gal [UNVERIFIED]',
      'Trip fuel': '5.5 kg (7.6 L) [UNVERIFIED]', 'Usable fuel remaining on arrival': '34.5 kg (47.9 L) [UNVERIFIED]' })
    scope.stop()
  })

  it.each([
    ['no selection', undefined, ['AvGas 100LL']],
    ['mixed density', 'L', ['AvGas 100LL', 'Jet A-1']],
  ] as const)('keeps mass only with %s', (_case, unit, types) => {
    const { source, scope } = fuelSource([...types])
    if (unit) useLoadedUnitPreferences().set('fuelVolume', unit)
    expect(values(source.value)).toMatchObject({ 'Usable fuel': '40.0 kg [UNVERIFIED]', 'Trip fuel': '20.0 kg [UNVERIFIED]',
      'Required reserve fuel': '5.0 kg [UNVERIFIED]', 'Remaining after required fuel': '15.0 kg [UNVERIFIED]',
      'Usable fuel remaining on arrival': '20.0 kg [UNVERIFIED]' })
    scope.stop()
  })

  it('invalidates an open preview when the fuel volume unit changes and keeps the export gate', async () => {
    const { source, scope } = fuelSource()
    const before = assembleMbPrint(source.value, new Date())!
    const wrapper = mount(MbPrintPreview, { props: { source: source.value }, attachTo: document.body })
    await wrapper.get('button').trigger('click')
    expect(document.body.textContent).not.toContain('(55.5 L)')
    useLoadedUnitPreferences().set('fuelVolume', 'L')
    await wrapper.setProps({ source: source.value })
    expect(document.querySelector('.mb-print-root')!.getAttribute('data-print-invalid')).toBe('true')
    await wrapper.get('button').trigger('click')
    expect(document.body.textContent).toContain('40.0 kg (55.5 L)')
    const after = assembleMbPrint(source.value, new Date())!
    expect(after.fuel!.warnings).toEqual(before.fuel!.warnings)
    expect(unverifiedGate(after)!.parameters).toEqual(unverifiedGate(before)!.parameters)
    wrapper.unmount()
    scope.stop()
  })
})
