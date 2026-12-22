import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import { mount } from '@vue/test-utils'
import { reactive, nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { testPohAircraft } from '../../../tests/fixtures/poh-aircraft'
import { mapFleetProfileToContext } from '@/modules/mass-balance/services/fleet-profile.mapper'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import MbPrintPreview from './MbPrintPreview.vue'
import type { MbPrintSource } from './mb-print'
import { disclaimerBlocks } from './disclaimer-text'
import { usePerformanceStep } from '@/modules/performance/composables/performance-step'
import { presentOperationalAssessment, presentPerformance } from '@/modules/performance/services/performance-presentation'
import { buildPdf, toLatin1, wrap, textWidth } from './briefing-pdf'
import { computeWindComponents } from '@/core/logic/wind-components'

function source(verified = false): MbPrintSource {
  setActivePinia(createPinia())
  const profile = testPohAircraft()
  profile.status = 'draft'
  if (verified) {
    profile.status = 'verified'
    profile.verification = { verifiedOn: '2026-01-01', verifiedBy: 'T', pohRevision: 'Test', sourceWeighingDate: '2026-01-01' }
  }
  const store = useMassBalanceStore()
  store.loadProfile(mapFleetProfileToContext(profile))
  return reactive({ state: store.uiState, ready: true, profile, aircraft: store.aircraft,
    category: store.activeCategoryDef, result: store.lastResult, chartEnvelope: store.activeEnvelopeSI, stations: store.availableStations,
    notifications: store.notifications })
}
const buttonByText = (t: string) => [...document.querySelectorAll('button')].find(b => b.textContent === t)!
const words = (s: string): string[] => toLatin1(s).split(/\s+/).filter(Boolean).sort()
const strip = (s: string) => s.replace(/\s+/g, '')
const readBlob = (blob: Blob) => new Promise<Uint8Array>(resolve => {
  const reader = new FileReader()
  reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer))
  reader.readAsArrayBuffer(blob)
})
// Content streams are uncompressed, so text-show operators can be read back directly.
function pdfText(bytes: Uint8Array): string {
  const raw = [...bytes].map(b => String.fromCharCode(b)).join('')
  return [...raw.matchAll(/\((.*)\) Tj ET/g)].map(m => m[1]!.replace(/\\([\\()])/g, '$1')).join(' ')
}
const expectedText = (): string[] => {
  const sheet = document.querySelector('.mb-print-sheet')!.cloneNode(true) as HTMLElement
  sheet.querySelectorAll('nav, svg, .briefing-gate').forEach(n => n.remove())
  sheet.querySelectorAll('p, li, h1, h2, h3, td, th, figcaption').forEach(n => { n.before(' '); n.append(' ') })
  return words(sheet.textContent ?? '')
}

describe('Briefing Pack PDF download', () => {
  let blobs: Blob[]
  let clicks: string[]
  beforeEach(() => {
    blobs = []
    clicks = []
    URL.createObjectURL = vi.fn<(b: Blob) => string>((b) => { if (b.type === 'application/pdf') blobs.push(b); return 'blob:test' })
    URL.revokeObjectURL = vi.fn<(u: string) => void>()
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { clicks.push(this.download) })
    // jsdom cannot decode SVG; the chart then degrades to a stated omission.
    vi.stubGlobal('Image', class { onerror?: () => void; set src(_: string) { queueMicrotask(() => this.onerror?.()) } })
  })
  afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); vi.unstubAllGlobals() })

  it('blocks the download until the unverified-data gate is acknowledged, then carries snapshot text without per-value tags (REQ-DOC-002, REQ-DOC-003)', async () => {
    const input = source()
    input.weather = [{ label: 'Temperature', value: '12 °C [UNVERIFIED]', source: 'METAR TEST observed 2026-01-01T12:00Z' }, { label: 'QNH', value: 'Unavailable', source: 'Unavailable' }]
    const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
    await wrapper.get('button').trigger('click')
    buttonByText('Download PDF').click()
    await nextTick()
    expect(blobs).toHaveLength(0)
    const gate = document.querySelector('[role="alertdialog"]')!
    expect(gate.textContent).toContain('CRIT-UI-001')
    expect(gate.textContent).toContain('The PDF download proceeds only after')
    buttonByText('Acknowledge unverified data and download PDF').click()
    await vi.waitFor(() => expect(blobs).toHaveLength(1))
    expect(blobs[0]!.type).toBe('application/pdf')
    expect(clicks[0]).toMatch(/^aerodash-briefing-pack-\d{12}\.pdf$/)
    const bytes = await readBlob(blobs[0]!)
    expect(String.fromCharCode(...bytes.slice(0, 8))).toBe('%PDF-1.4')
    const text = pdfText(bytes)
    // Parity with the print snapshot: the file holds exactly the words of the rendered sheet (table cells are laid
    // out column-wise, hence an order-insensitive comparison) plus the stated chart omission.
    const note = 'Loading envelope chart could not be embedded in this PDF; refer to the M&B results table.'
    expect(words(text)).toEqual([...expectedText(), ...words(note)].sort())
    expect(text).not.toContain('[UNVERIFIED]')
    expect(strip(text)).toContain(strip('METAR TEST observed 2026-01-01T12:00Z'))
    expect(text).toContain('Unavailable')
    expect(strip(text)).not.toContain(strip('Overall status'))
    expect(strip(text)).not.toContain(strip('Advisory preparation status'))
    expect(strip(text)).toContain(strip('Calculation based on unverified external data. Pilot in Command assumes full responsibility.'))
    expect(strip(text)).toContain(strip('NO CERTIFIED AVIATION DEVICE'))
    expect(strip(text)).toContain(strip('Loading envelope chart could not be embedded'))
    const blocks = disclaimerBlocks()
    expect(blocks.length).toBeGreaterThan(10)
    for (const b of blocks) expect(strip(text)).toContain(strip(toLatin1(b.text)))
    expect(strip(text)).toContain(strip('The official handbook always takes precedence.'))
    expect(strip(text)).toContain(strip('Keine Gewährleistung'))
    wrapper.unmount()
  })

  async function pdfFor(input: MbPrintSource): Promise<{ text: string; sheet: string }> {
    const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
    await wrapper.get('button').trigger('click')
    buttonByText('Download PDF').click()
    await nextTick()
    buttonByText('Acknowledge unverified data and download PDF').click()
    await nextTick()
    if (document.querySelector('#crit-ui-002-title')) buttonByText('Continue with low safety factor').click()
    await vi.waitFor(() => expect(blobs).toHaveLength(1))
    const text = pdfText(await readBlob(blobs[0]!))
    const sheet = document.querySelector('.mb-print-sheet')!.textContent!
    wrapper.unmount()
    return { text, sheet }
  }

  it('carries the retrieved report text into the PDF without a tag (REQ-WX-094)', async () => {
    const input = source()
    input.reports = { metar: { raw: 'METAR EDDF 211620Z 17004KT 12/08 Q1013', station: 'EDDF', time: '2026-01-01T12:00:00.000Z' }, taf: null }
    const { text } = await pdfFor(input)
    expect(strip(text)).toContain(strip('METAR EDDF · Observed 2026-01-01T12:00:00.000Z (UTC) · STALE'))
    expect(strip(text)).toContain(strip('METAR EDDF 211620Z 17004KT 12/08 Q1013'))
    expect(strip(text)).toContain(strip('No TAF retrieved'))
  })

  it('carries the density warning beside dependent fuel values in the PDF', async () => {
    const input = source()
    input.notifications.push({ id: 'WARN-FE-002', severity: 'WARNING', message: 'Verify fuel mass', context: 'FuelEndurance.Density', persistent: false, dismissible: true })
    input.fuel = { inputKey: 'synthetic', reason: null, method: 'duration', sequence: '', pathAssessment: 'Inside envelope', cgReason: null, warnings: [], rows: [{ label: 'Usable fuel', value: '40 kg' }, { label: 'Trip fuel', value: '20 kg' }] }
    const { text } = await pdfFor(input)
    expect(strip(text)).toContain(strip('Usable fuel 40 kg Verify fuel mass'))
    expect(strip(text)).not.toContain(strip('Trip fuel 20 kg Verify fuel mass'))
  })

  it('keeps density warnings on the takeoff point and away from zero-fuel endpoints in the PDF', async () => {
    const input = source()
    input.notifications.push({ id: 'WARN-FE-002', severity: 'WARNING', message: 'Verify fuel mass', context: 'FuelEndurance.Density', persistent: false, dismissible: true })
    const { text } = await pdfFor(input)
    const results = text.split('M&B results')[1]!.split('Loading envelope chart')[0]!
    expect(words(results).filter(word => word === 'Verify')).toHaveLength(2)
  })

  it('retains the fuel shortfall warning and affected value without its internal identifier', async () => {
    const input = source()
    const warning = 'WARN-FE-001 — Insufficient fuel for the entered trip plus reserve.'
    input.fuel = { inputKey: 'synthetic', reason: null, method: 'duration', sequence: '', pathAssessment: 'Inside envelope', cgReason: null,
      warnings: [warning], rows: [{ label: 'Fuel shortfall', value: '30 kg', warnings: [warning] }] }
    const { text, sheet } = await pdfFor(input)
    for (const content of [sheet, text]) {
      expect(strip(content)).toContain(strip('30 kg Insufficient fuel for the entered trip plus reserve.'))
      expect(content).not.toContain('WARN-FE-001')
    }
  })

  it.each(['55.5 L', '14.6 US gal'])('carries the fuel volume %s beside the mass in preview and PDF', async (volume) => {
    const input = source()
    input.fuel = { inputKey: 'synthetic', reason: null, method: 'duration', sequence: '', pathAssessment: 'Inside envelope', cgReason: null, warnings: [], rows: [{ label: 'Usable fuel', value: '40.0 kg', volume: ` (${volume})` }] }
    const { text, sheet } = await pdfFor(input)
    for (const content of [sheet, text]) expect(strip(content)).toContain(strip(`40.0 kg (${volume})`))
  })

  it('preserves aggregate CG warnings at trajectory level in the PDF', async () => {
    const input = source()
    input.notifications.push({ id: 'CRIT-MB-003', severity: 'WARNING', message: 'CG Migration Limit Exceeded', context: 'MassBalance.CG', persistent: false, dismissible: true })
    const { text } = await pdfFor(input)
    const results = text.split('M&B results')[1]!.split('Loading envelope chart')[0]!
    expect(results.split('CG trajectory warnings')[0]).not.toContain('CG Migration Limit Exceeded')
    expect(results.split('CG trajectory warnings')[1]).toContain('CG Migration Limit Exceeded')
  })

  it('exports condition and factor warnings beside corrected distances', async () => {
    const input = source()
    const base = presentPerformance({ inputKey: 'k', inputs: [], aircraft: null, takeoff: { status: 'unavailable', reason: 'x' }, landing: { status: 'unavailable', reason: 'x' }, assessment: null, pressureAltitudeBasis: '', pendingReason: 'x', runway: { status: 'unavailable', reason: 'x' }, operational: presentOperationalAssessment(null, 'x') })
    input.performance = { ...base, groups: [{ id: 'takeoff', title: 'Takeoff', mass: null, status: 'success', reason: null, rows: [{ label: 'Ground roll', value: '100 m', note: 'ESTIMATED EXTRAPOLATED', warnings: ['QNH advisory', 'Temperature advisory'] }] }], extrapolation: { acknowledged: true, details: ['Takeoff Ground roll'], warning: 'Extrapolation advisory' }, corrected: [{ operation: 'takeoff', title: 'Takeoff', status: 'applied', source: 'Synthetic', partial: false, pilotEntered: false, withheld: null, finalM: { groundRoll: 120, distanceOver50ft: 220 }, rows: [{ label: 'Ground roll', raw: '100 m', corrected: '110 m', factored: '120 m' }], safetyFactor: '1.10', safetyFactorWarning: 'Low factor', comparison: { status: 'unavailable', summary: '', required: '', availableLabel: '', available: '', margin: '', difference: '', uncredited: [] }, notes: [] }] }
    const { text } = await pdfFor(input)
    const corrected = text.split('Takeoff corrected distances')[1]!.split('Safety factor:')[0]!
    for (const warning of ['QNH advisory', 'Temperature advisory', 'Low factor', 'Extrapolation advisory', 'ESTIMATED EXTRAPOLATED']) expect(corrected).toContain(warning)
    expect(corrected).toContain('120 m')
    const comparison = text.split('Safety factor:')[1]!.split('Operational assessment unavailable')[0]!
    for (const warning of ['QNH advisory', 'Temperature advisory', 'Low factor', 'Extrapolation advisory']) expect(comparison).toContain(warning)
  })
  it('exports the obstacle warning beside both affected inputs', async () => {
    const input = source()
    input.performance = presentPerformance({ inputKey: 'obstacle', inputs: [{ label: 'Unverified obstacle constraint', value: '50 ft at 1000 ft' }, { label: 'Required geometric gradient', value: 'Approximately 5%' }, { label: 'Temperature', value: '20 C' }], aircraft: null, takeoff: { status: 'unavailable', reason: 'x' }, landing: { status: 'unavailable', reason: 'x' }, assessment: null, pressureAltitudeBasis: '', pendingReason: 'x', runway: { status: 'unavailable', reason: 'x' }, operational: presentOperationalAssessment(null, 'x'), notifications: [{ id: 'WARN-PF-001', severity: 'WARNING', context: 'Performance.Obstacles', message: 'Obstacle clearance is not verified.', persistent: true, dismissible: false }] })
    const { text } = await pdfFor(input)
    const entries = text.split('Unverified obstacle constraint')[1]!.split('Temperature')[0]!
    expect(entries.match(/Obstacle clearance is not verified/g)).toHaveLength(2)
  })

  it('exports condition warnings beside their affected inputs', async () => {
    const input = source()
    input.performance = presentPerformance({ inputKey: 'conditions', inputs: [
      { label: 'QNH', value: '950 hPa', warnings: ['WARNING WARN-UI-001: QNH advisory'] },
      { label: 'Outside air temperature', value: '45 C', warnings: ['WARNING WARN-UI-001: Temperature advisory'] },
      { label: 'Field elevation', value: '100 ft' },
    ], aircraft: null, takeoff: { status: 'unavailable', reason: 'x' }, landing: { status: 'unavailable', reason: 'x' }, assessment: null, pressureAltitudeBasis: '', pendingReason: 'x', runway: { status: 'unavailable', reason: 'x' }, operational: presentOperationalAssessment(null, 'x') })
    const { text } = await pdfFor(input)
    expect(strip(text)).toContain(strip('QNH 950 hPa WARNING: QNH advisory'))
    expect(strip(text)).toContain(strip('Outside air temperature 45 C WARNING: Temperature advisory'))
    expect(text).not.toContain('WARN-UI-001')
    expect(strip(text)).not.toContain(strip('Field elevation 100 ft QNH advisory'))
  })

  it('exports the wind-limit warning with its affected crosswind', async () => {
    const input = source()
    const entries = { runwayHeading: '270', windDirection: '330', windSpeed: '20', unit: 'kt' }
    input.profile!.windLimits = [{ component: 'MaxCrosswind', value: 10, classification: 'Limit' }]
    input.wind = { input: entries, result: computeWindComponents(entries) }
    const { text } = await pdfFor(input)
    const wind = text.split('Manual wind components')[1]!.split('Disclaimer')[0]!
    expect(strip(wind)).toContain(strip('Runway heading: 270°; wind from: 330; speed: 20 kt.'))
    expect(strip(wind)).toContain(strip('Headwind: 10.0 kt.'))
    expect(strip(wind)).toContain(strip('Crosswind: 17.4 kt from the right. CRITICAL: Crosswind exceeds Limit 10 kt (manual wind).'))
  })

  it.each([
    ['km/h', '18.5 km/h', '32.1 km/h'],
    ['mph', '11.5 mph', '20.0 mph'],
    ['m/s', '5.1 m/s', '9.0 m/s'],
  ] as const)('exports wind components and the limit with the selected %s value', async (windSpeedUnit, along, across) => {
    const input = source()
    const entries = { runwayHeading: '270', windDirection: '330', windSpeed: '20', unit: 'kt' }
    input.profile!.windLimits = [{ component: 'MaxCrosswind', value: 10, classification: 'Limit' }]
    input.wind = { input: entries, result: computeWindComponents(entries) }
    input.windSpeedUnit = windSpeedUnit
    const { text } = await pdfFor(input)
    const wind = strip(text.split('Manual wind components')[1]!.split('Disclaimer')[0]!)
    expect(wind).toContain(strip(`Headwind: 10.0 kt (${along}).`))
    expect(wind).toContain(strip(`Crosswind: 17.4 kt (${across}) from the right. CRITICAL: Crosswind exceeds Limit 10 kt (${along}) (manual wind).`))
  })

  it('states unreconciled references and keeps the limit warning, never a common reference', async () => {
    const input = source()
    const entries = { runwayHeading: '270', windDirection: '330', windSpeed: '20', unit: 'kt', runwayReference: 'magnetic' as const, windReference: 'true' as const }
    input.profile!.windLimits = [{ component: 'MaxCrosswind', value: 10, classification: 'Limit' }]
    input.wind = { input: entries, result: computeWindComponents(entries) }
    const { text } = await pdfFor(input)
    const wind = strip(text.split('Manual wind components')[1]!.split('Disclaimer')[0]!)
    expect(wind).toContain(strip('Calculated with unreconciled references'))
    expect(wind).toContain(strip('CRITICAL: Crosswind exceeds Limit 10 kt'))
    expect(wind).not.toContain(strip('Heading and wind direction are both declared true by the pilot.'))
    expect(wind).not.toContain(strip('Heading and wind direction are both declared magnetic by the pilot.'))
  })

  it.each([false, true])('carries the extrapolation warning, details and estimate markers (acknowledged: %s)', async (acknowledged) => {
    const input = source()
    const scope = effectScope()
    scope.run(() => {
      const step = usePerformanceStep(() => ({ ready: true, notReadyReason: '', profile: testPohAircraft(), category: 'Normal', revision: '',
        takeoff: { status: 'ready', massKg: 1050, origin: 'M&B' }, landing: { status: 'ready', massKg: 850, origin: 'trip arrival' } }))
      step.pa.method.value = 'direct'; step.pa.direct.value = '1000'; step.temperature.value = '10'
      step.extrapolationAcknowledged.value = acknowledged
      input.performance = JSON.parse(JSON.stringify(step.presentation.value))
    })
    scope.stop()
    const { text, sheet } = await pdfFor(input)
    expect(sheet).toContain('Extrapolated performance data')
    expect(strip(text)).toContain(strip('boundary distance carries a fixed +20 % penalty'))
    expect(strip(text)).toContain(strip('mass 1,050.0 kg is 5.0 % above the table maximum 1,000.0 kg'))
    expect(strip(text)).toContain(strip(acknowledged ? 'Acknowledged by the pilot in command.' : 'Not acknowledged by the pilot in command'))
    expect(strip(text).includes(strip('ESTIMATED - EXTRAPOLATED (+20 % penalty)'))).toBe(acknowledged)
    expect(text.includes('384.0 m')).toBe(acknowledged)
  })

  it('carries the ESTIMATED (CAA SSL 07) marker of a distance row', async () => {
    const input = source()
    const base = presentPerformance({ inputKey: 'k', inputs: [], aircraft: null, takeoff: { status: 'unavailable', reason: 'x' }, landing: { status: 'unavailable', reason: 'x' },
      assessment: null, pressureAltitudeBasis: '', pendingReason: 'x', runway: { status: 'unavailable', reason: 'x' }, operational: presentOperationalAssessment(null, 'x'), notifications: [] })
    input.performance = { ...base, groups: [{ id: base.groups[0]!.id, title: 'Take-off', mass: null, status: 'success', reason: null,
      rows: [{ label: 'Ground roll', value: '300 m', note: 'ESTIMATED (CAA SSL 07)' }] }] }
    const { text, sheet } = await pdfFor(input)
    expect(sheet).toContain('ESTIMATED (CAA SSL 07)')
    expect(strip(text)).toContain(strip('ESTIMATED (CAA SSL 07)'))
  })

  it('carries lower-axis estimate markers from the live performance calculation into the PDF', async () => {
    const input = source()
    const scope = effectScope()
    scope.run(() => {
      const step = usePerformanceStep(() => ({ ready: true, notReadyReason: '', profile: testPohAircraft(), category: 'Normal', revision: '',
        takeoff: { status: 'ready', massKg: 900, origin: 'M&B' }, landing: { status: 'ready', massKg: 850, origin: 'trip arrival' } }))
      step.pa.method.value = 'direct'; step.pa.direct.value = '-1'; step.temperature.value = '-1'
      input.performance = JSON.parse(JSON.stringify(step.presentation.value))
    })
    scope.stop()
    const { text, sheet } = await pdfFor(input)
    expect(sheet).toContain('ESTIMATED (lower-axis table boundary)')
    expect(strip(text)).toContain(strip('ESTIMATED (lower-axis table boundary)'))
  })

  it('exports current unavailable arrival CG, runway and performance reasons with valid arrival mass', async () => {
    const input = source()
    const cgReason = 'Choose an explicit named burn sequence for all category-available tanks.'
    input.fuel = { inputKey: 'synthetic', method: 'direct', sequence: '', reason: null, pathAssessment: 'Unavailable: choose a sequence', cgReason, rows: [{ label: 'Trip fuel burned', value: '570 kg', warnings: [] }], warnings: [] }
    input.performance = presentPerformance({ inputKey: 'k', inputs: [], aircraft: null,
      takeoff: { status: 'unavailable', reason: 'Takeoff mass unavailable.' },
      landing: { status: 'unavailable', reason: 'Arrival performance unavailable.' },
      assessment: null, pressureAltitudeBasis: '', pendingReason: 'Current performance inputs missing.',
      runway: { status: 'unavailable', reason: 'Current runway declaration missing.' },
      operational: presentOperationalAssessment(null, 'Operational assessment unavailable.'), notifications: [] })
    const { text, sheet } = await pdfFor(input)
    for (const message of [cgReason, '570 kg', 'Current runway declaration missing.', 'Arrival performance unavailable.']) {
      expect(strip(sheet)).toContain(strip(message))
      expect(strip(text)).toContain(strip(message))
    }
  })

  it('opens with the decision view, follows it with the appendix and stays within three pages', async () => {
    const input = source()
    input.decision = [
      { id: 'load', title: 'Load', caption: [], rows: [{ id: 'tom', label: 'Takeoff mass', state: 'ok', value: '900.0 kg', limit: 'MTOM 1 000.0 kg', difference: '100.0 kg to spare' }] },
      { id: 'fuel', title: 'Fuel', caption: [], rows: [{ id: 'usable', label: 'Usable on board', state: 'failing', value: '40.0 kg', limit: 'trip + reserve 70.0 kg', difference: 'short by 30.0 kg' }] },
      { id: 'runway', title: 'Runway', caption: ['Takeoff mass 900.0 kg'], rows: [{ id: 'roll', label: 'Ground roll', state: 'missing', input: { label: 'headwind', anchor: 'x' }, text: 'Enter the headwind component' }] },
    ] as never
    input.performance = presentPerformance({ inputKey: 'k', inputs: [{ label: 'Slope', value: 'Not entered' }, { label: 'Safety factor', value: '1.20' }], aircraft: null,
      takeoff: { status: 'unavailable', reason: 'x' }, landing: { status: 'unavailable', reason: 'x' }, assessment: null, pressureAltitudeBasis: '', pendingReason: 'x',
      runway: { status: 'unavailable', reason: 'x' }, operational: presentOperationalAssessment(null, 'x'), notifications: [] })
    const { text, sheet } = await pdfFor(input)
    const raw = [...await readBlob(blobs[0]!)].map(b => String.fromCharCode(b)).join('')
    const pages = [...raw.matchAll(/stream\n([\s\S]*?)\nendstream/g)].map(m => [...m[1]!.matchAll(/\((.*)\) Tj ET/g)].map(t => t[1]).join(' ')).filter(Boolean)
    expect(pages.length).toBeGreaterThan(1)
    expect(pages.length).toBeLessThanOrEqual(3)
    const first = strip(pages[0]!)
    for (const expected of ['Load', 'Takeoff mass', 'MTOM 1 000.0 kg', 'FAILS: short by 30.0 kg', 'Enter the headwind component', 'Pilot in Command assumes full responsibility']) expect(first).toContain(strip(expected))
    const all = strip(pages.join(' '))
    expect(all.indexOf('Appendix')).toBeGreaterThan(all.indexOf(strip('Enter the headwind component')))
    expect(all.indexOf('Currentloading')).toBeGreaterThan(all.indexOf('Appendix'))
    for (const content of [sheet, text]) {
      expect(content).not.toContain('Not entered')
      expect(content).not.toContain('[UNVERIFIED]')
    }
  })

  it('carries the runway-insufficient and low-safety-factor notifications', async () => {
    const input = source()
    input.performance = presentPerformance({ inputKey: 'k', inputs: [], aircraft: null, takeoff: { status: 'unavailable', reason: 'x' }, landing: { status: 'unavailable', reason: 'x' },
      assessment: null, pressureAltitudeBasis: '', pendingReason: 'x', runway: { status: 'unavailable', reason: 'x' }, operational: presentOperationalAssessment(null, 'x'),
      notifications: [
        { id: 'CRIT-PF-002', severity: 'CRITICAL', message: 'Takeoff: CRIT-PF-002: runway insufficient.', context: 'Performance.RunwayLength', persistent: true, dismissible: false },
        { id: 'WARN-PF-002', severity: 'WARNING', message: 'Takeoff: WARN-PF-123: low safety factor.', context: 'Performance.SafetyFactor', persistent: true, dismissible: true },
      ] })
    const { text, sheet } = await pdfFor(input)
    for (const content of [text, sheet]) {
      expect(strip(content)).toContain(strip('CRITICAL: Takeoff: runway insufficient.'))
      expect(strip(content)).toContain(strip('WARNING: Takeoff: low safety factor.'))
      expect(content).not.toContain('CRIT-PF-002')
      expect(content).not.toContain('WARN-PF-123')
    }
  })

  it('retains wind-limit severity and affected values without the identifier', async () => {
    const input = source()
    const entries = { runwayHeading: '270', windDirection: '330', windSpeed: '20', unit: 'kt' }
    input.profile!.windLimits = [{ component: 'MaxCrosswind', value: 10, classification: 'Limit' }]
    input.wind = { input: entries, result: computeWindComponents(entries) }
    const { text, sheet } = await pdfFor(input)
    for (const content of [text, sheet]) {
      expect(strip(content)).toContain(strip('Crosswind: 17.4 kt'))
      expect(content).toContain('CRITICAL')
      expect(content).not.toContain('CRIT-WX-001')
    }
  })

  it('adds the low-safety-margin disclaimer to the PDF only when a corrected value carries a safety-factor warning (REQ-DOC-004)', async () => {
    const low = 'Calculation based on low safety margin. Pilot in Command assumes full responsibility.'
    const applied = { operation: 'takeoff', title: 'Takeoff', status: 'applied', source: 'Synthetic', rows: [], safetyFactor: '1.00',
      safetyFactorWarning: 'WARN-PF-002: low', comparison: { status: 'sufficient', summary: '', required: '', availableLabel: '', available: '', margin: '' }, notes: [] }
    const base = presentPerformance({ inputKey: 'k', inputs: [], aircraft: null, takeoff: { status: 'unavailable', reason: 'x' }, landing: { status: 'unavailable', reason: 'x' },
      assessment: null, pressureAltitudeBasis: '', pendingReason: 'x', runway: { status: 'unavailable', reason: 'x' }, operational: presentOperationalAssessment(null, 'x') })
    const input = source()
    input.performance = { ...base, corrected: [applied] } as never
    expect(strip((await pdfFor(input)).text)).toContain(strip(low))
    blobs.length = 0
    const clean = source()
    clean.performance = { ...base, corrected: [{ ...applied, safetyFactorWarning: null }] } as never
    expect(strip((await pdfFor(clean)).text)).not.toContain(strip(low))
  })

  it('downloads directly when nothing is unverified', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-01-02'))
    const wrapper = mount(MbPrintPreview, { props: { source: source(true) }, attachTo: document.body })
    await wrapper.get('button').trigger('click')
    buttonByText('Download PDF').click()
    await vi.waitFor(() => expect(blobs).toHaveLength(1))
    expect(document.querySelector('[role="alertdialog"]')).toBeNull()
    wrapper.unmount()
    vi.useRealTimers()
  })

  it('includes the unapproved handover label in the local PDF', async () => {
    const wrapper = mount(MbPrintPreview, { props: { source: source() }, attachTo: document.body })
    await wrapper.get('button').trigger('click')
    buttonByText('Prepare unapproved handover copy').click()
    await nextTick()
    expect(document.querySelector('.mb-print-sheet')?.textContent).toContain('Student handover copy — UNAPPROVED')
    const input = document.querySelector<HTMLInputElement>('input[type=text]')!
    input.value = 'A. Student'
    input.dispatchEvent(new Event('input'))
    const note = document.querySelector<HTMLTextAreaElement>('textarea')!
    note.value = 'Check fuel reserve'
    note.dispatchEvent(new Event('input'))
    await nextTick()
    expect(document.querySelector('.mb-print-sheet')?.textContent).toContain('Prepared by (self-declared, unverified): A. Student')
    expect(document.querySelector('.mb-print-sheet')?.textContent).toContain('Signature:')
    expect(document.querySelector('.mb-print-sheet')?.textContent).toContain('Handover note (self-declared, unverified): Check fuel reserve')
    buttonByText('Download PDF').click()
    await nextTick()
    buttonByText('Acknowledge unverified data and download PDF').click()
    await vi.waitFor(() => expect(blobs).toHaveLength(1))
    expect(strip(pdfText(await readBlob(blobs[0]!)))).toContain(strip('Student handover copy - UNAPPROVED. Instructor review and authenticated counter-signature are not recorded by AeroDash.'))
    expect(strip(pdfText(await readBlob(blobs[0]!)))).toContain(strip('Check fuel reserve'))
    wrapper.unmount()
  })

  it('neither stores handover names and note nor keeps them after the preview is reopened', async () => {
    localStorage.clear()
    sessionStorage.clear()
    const wrapper = mount(MbPrintPreview, { props: { source: source() }, attachTo: document.body })
    await wrapper.get('button').trigger('click')
    buttonByText('Prepare unapproved handover copy').click()
    await nextTick()
    const input = document.querySelector<HTMLInputElement>('input[type=text]')!
    input.value = 'A. Student'
    input.dispatchEvent(new Event('input'))
    const note = document.querySelector<HTMLTextAreaElement>('textarea')!
    note.value = 'Check fuel reserve'
    note.dispatchEvent(new Event('input'))
    await nextTick()
    const stored = JSON.stringify({ ...localStorage, ...sessionStorage })
    expect(stored).not.toContain('A. Student')
    expect(stored).not.toContain('Check fuel reserve')
    buttonByText('Back to preparation').click()
    await nextTick()
    await wrapper.get('button').trigger('click')
    buttonByText('Prepare unapproved handover copy').click()
    await nextTick()
    expect(document.querySelector<HTMLInputElement>('input[type=text]')!.value).toBe('')
    expect(document.querySelector<HTMLTextAreaElement>('textarea')!.value).toBe('')
    wrapper.unmount()
  })

  it('creates no file when the snapshot was invalidated', async () => {
    const input = source()
    const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
    await wrapper.get('button').trigger('click')
    input.aircraft!.registration = 'D-NEXT'
    await nextTick()
    expect(buttonByText('Download PDF').disabled).toBe(true)
    buttonByText('Download PDF').click()
    await nextTick()
    expect(blobs).toHaveLength(0)
    expect(clicks).toHaveLength(0)
    wrapper.unmount()
  })

  it('creates no file when inputs change while the PDF is rendered', async () => {
    const input = source()
    const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
    await wrapper.get('button').trigger('click')
    buttonByText('Download PDF').click()
    await nextTick()
    buttonByText('Acknowledge unverified data and download PDF').click()
    input.aircraft!.registration = 'D-NEXT'
    await new Promise(r => setTimeout(r, 20))
    expect(blobs).toHaveLength(0)
    expect(document.body.textContent).toContain('Preview invalidated')
    wrapper.unmount()
  })
})

describe('PDF writer', () => {
  it('maps non-Latin-1 glyphs visibly and wraps within the line width', () => {
    expect(toLatin1('≤ 5 kg → ok · 20°')).toBe('<= 5 kg -> ok · 20°')
    expect(toLatin1('日')).toBe('?')
    expect(toLatin1('€ œ Š ž ™')).toBe('\x80 \x9c \x8a \x9e \x99')
    const lines = wrap('word '.repeat(60), 10, 200)
    expect(lines.length).toBeGreaterThan(1)
    expect(lines.every(l => textWidth(l, 10) <= 200)).toBe(true)
    expect(wrap('x'.repeat(200), 10, 100).every(l => textWidth(l, 10) <= 100)).toBe(true)
  })
  it('splits a row taller than a page without losing any line', () => {
    const long = Array.from({ length: 500 }, (_, i) => `Station${i}`).join(' ')
    const bytes = buildPdf([{ kind: 'row', cells: [long, 'WARN-END'] }], [], 'T')
    const raw = [...bytes].map(b => String.fromCharCode(b)).join('')
    expect(raw).toMatch(/\/Count [2-9]/)
    const ys = [...raw.matchAll(/ Td \(/g)].length
    expect(ys).toBeGreaterThan(50)
    for (const m of raw.matchAll(/BT \/F\d [\d.]+ Tf [\d.]+ (-?[\d.]+) Td/g)) expect(Number(m[1])).toBeGreaterThanOrEqual(42)
    const text = pdfText(bytes)
    for (let i = 0; i < 500; i++) expect(text).toContain(`Station${i}`)
    expect(text).toContain('WARN-END')
  })
  it('paginates, escapes parentheses and writes a consistent xref', () => {
    const blocks = Array.from({ length: 120 }, (_, i) => ({ kind: 'text' as const, text: `Line (${i}) \\ end` }))
    const bytes = buildPdf(blocks, [], 'T')
    const raw = [...bytes].map(b => String.fromCharCode(b)).join('')
    expect(raw).toMatch(/\/Count [2-9]/)
    expect(raw).toContain('Line \\(0\\) \\\\ end')
    const start = Number(/startxref\n(\d+)/.exec(raw)![1])
    expect(raw.slice(start, start + 4)).toBe('xref')
    const entries = [...raw.slice(start).matchAll(/(\d{10}) 00000 n/g)]
    for (const [i, e] of entries.entries()) expect(raw.slice(Number(e[1]), Number(e[1]) + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`)
  })
})
