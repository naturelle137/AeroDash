import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { reactive } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { testPohAircraft } from '../../../tests/fixtures/poh-aircraft'
import { mapFleetProfileToContext } from '@/modules/mass-balance/services/fleet-profile.mapper'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import { createManualRunwayRecord } from '@/core/logic/manual-runway'
import { CATALOGUE } from '@/shared/i18n/catalogue'
import { useLocale } from '@/shared/i18n/locale'
import MbPrintPreview from './MbPrintPreview.vue'
import { aerodromeAppendix, fuelAppendix } from './briefing-appendix'
import { buildPdf, collectBlocks } from './briefing-pdf'
import { assembleMbPrint, unverifiedItems, type MbPrintSource } from './mb-print'

function source(withAppendix: boolean): MbPrintSource {
  setActivePinia(createPinia())
  const profile = testPohAircraft()
  profile.status = 'draft'
  const store = useMassBalanceStore()
  store.loadProfile(mapFleetProfileToContext(profile))
  const record = createManualRunwayRecord({ aerodrome: 'EDXX', designator: '27', tora: { value: 1000, unit: 'm' }, toda: { value: 1100, unit: 'm' }, lda: { value: 850, unit: 'm' }, fieldElevation: { value: 500, unit: 'ft' }, surface: { type: 'grass', condition: 'dry-short-grass' }, slope: { percent: 1.5, direction: 'down' } }, new Date('2026-01-01T00:00:00Z'))
  const weather = { temperature: '12.5', temperatureUnit: '°C', qnh: { qnh: '1008', qnhUnit: 'hPa' }, wind: { windDirection: '270', windSpeed: '12', unit: 'kt', gustSpeed: '' }, windReference: 'true' }
  const fuel = fuelAppendix({ unit: 'L', density: 0.72, onBoard: 72, consumption: '20.5', trip: 14.4, reserve: 7.2, alternate: 3.6, arrival: 57.6 })
  const appendix = { aerodromes: [aerodromeAppendix('Departure', record, weather, [{ label: 'Start', wind: '12 kt', slope: '-1.5' }])], fuel: fuel.rows, fuelNote: fuel.note, fuelMethod: 'x', aircraftSource: 'D-TEST', correctionNotes: [], obstacleMethod: '', pressureBasis: '' }
  return reactive({ state: store.uiState, ready: true, profile, aircraft: store.aircraft, ...(withAppendix ? { appendix } : {}),
    category: store.activeCategoryDef, result: store.lastResult, chartEnvelope: store.activeEnvelopeSI, stations: store.availableStations,
    notifications: store.notifications }) as MbPrintSource
}
async function sheet(input: MbPrintSource): Promise<Element> {
  const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
  await wrapper.get('button').trigger('click')
  return document.querySelector('.mb-print-sheet')!
}
/** Visible text without the bilingual legal disclaimer. */
function pageText(root: Element): string {
  const copy = root.cloneNode(true) as Element
  copy.querySelectorAll('[aria-label="Disclaimer"], [aria-label="Haftungsausschluss"], nav').forEach(node => node.remove())
  return copy.textContent ?? ''
}
// Words the English pack uses in headings, labels and result lines; none may appear in the German one.
const ENGLISH = ['Briefing Pack', 'Loading', 'Appendix', 'Endpoint', 'Applicable limit', 'Takeoff', 'Zero fuel', 'Generated', 'Pilot in Command', 'Source:', 'Not entered', 'Not specified', 'Unavailable', 'envelope chart', 'notifications', 'Current ', 'Fuel plan', 'Instructor', 'Weather information']
const GERMAN = ['Briefing-Paket', 'Anhang', 'Beladung', 'Geltende Grenze', 'Erstellt:', 'Nicht angegeben', 'Hüllkurven']

describe('Briefing Pack language', () => {
  beforeEach(() => { useLocale().setLocale('de') })
  afterEach(() => { useLocale().setLocale('en'); document.body.innerHTML = ''; vi.restoreAllMocks() })

  it.each([[true], [false]])('is German throughout with the appendix %s', async (withAppendix) => {
    const text = pageText(await sheet(source(withAppendix)))
    for (const word of GERMAN.filter(w => withAppendix || w !== 'Anhang')) expect(text).toContain(word)
    for (const word of ENGLISH) expect({ word, found: text.includes(word) }).toEqual({ word, found: false })
  })

  it('labels the chart axes and caption in German and keeps the printed numbers in decimal comma', async () => {
    const root = await sheet(source(true))
    const chart = root.querySelector('figure.briefing-chart')!
    expect([...chart.querySelectorAll('.axis-label')].map(e => e.textContent!.trim())).toEqual(['Schwerpunkt-Hebelarm (m)', 'Masse (kg)'])
    expect(chart.querySelector('figcaption')!.textContent).toContain('Masse in kg; Schwerpunktarm in m')
    const cells = [...root.querySelectorAll('table td')].map(td => td.textContent ?? '')
    expect(cells.some(cell => /\d,\d+ kg/.test(cell))).toBe(true)
    expect(cells.filter(cell => /\d\.\d+ (kg|m)\b/.test(cell))).toEqual([])
    const appendixText = [...root.querySelectorAll('section[aria-label^="Abflug"] td')].map(td => td.textContent).join('|')
    expect(appendixText).toContain('Gras')
    expect(appendixText).toContain('1,5 % abwärts')
    expect(root.textContent).toContain('20,5 L/h')
    expect(appendixText).toContain('12,5 °C')
    expect(appendixText).toContain('-1,5 % (vom Piloten eingegeben oder übernommen)')
  })

  it('writes the PDF with the German text and the German chart placeholder', async () => {
    const root = await sheet(source(true))
    const { blocks } = collectBlocks(root)
    const bytes = buildPdf(blocks, [null], 'x', CATALOGUE.de['bp.pdf.noChart'])
    const pdf = new TextDecoder('latin1').decode(bytes)
    expect(pdf).toContain('Briefing-Paket zur Flugvorbereitung')
    expect(pdf).toContain('H\xfcllkurvendiagramm konnte nicht')
  })

  it('lists the unverified values with German section and label', () => {
    const snapshot = assembleMbPrint(source(true), new Date('2026-06-01T00:00:00Z'))!
    const items = unverifiedItems(snapshot)
    const results = items.find(item => item.section === 'M&B results')!
    expect(results.sectionLabel).toBe('Masse & Schwerpunkt: Ergebnisse')
    expect(results.label).toMatch(/Masse|Schwerpunkt|Grenze/)
    expect(results.source).toContain('Flugzeugprofil')
  })
})

describe('Briefing Pack in English', () => {
  afterEach(() => { document.body.innerHTML = '' })
  it('has no German catalogue text outside the bilingual disclaimer', async () => {
    const text = pageText(await sheet(source(true)))
    for (const word of ['Briefing-Paket', 'Anhang', 'Beladung', 'Geltende Grenze', 'Hüllkurve', 'Quelle:']) expect(text).not.toContain(word)
    expect(text).toContain('Flight Preparation Briefing Pack')
  })
})
