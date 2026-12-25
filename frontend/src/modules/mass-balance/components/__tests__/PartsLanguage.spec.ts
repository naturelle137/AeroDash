import { afterEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { decisionView, type DecisionViewInput } from '@/core/logic/decision-view'
import { massLimitDifference, massLimitDifferenceText } from '../../utils/mass-limit-difference'
import { describeDecisionBlocks } from '../../services/decision-view-format'
import ResultSummary from '../ResultSummary.vue'
import CGEnvelopeChart from '../CGEnvelopeChart.vue'
import DecisionView from '../DecisionView.vue'
import MassStationInput from '../MassStationInput.vue'
import DecimalInput from '@/shared/components/DecimalInput.vue'
import ConfirmDialog from '@/shared/components/ConfirmDialog.vue'
import UndoToast from '@/shared/components/UndoToast.vue'
import DismissibleWarning from '@/shared/components/DismissibleWarning.vue'
import AdvancedSection from '@/shared/components/AdvancedSection.vue'
import NewPreparationAction from '@/shared/components/NewPreparationAction.vue'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import { useLocale } from '@/shared/i18n/locale'
import { localizeNumberText } from '@/shared/i18n/number-text'
import type { MathCoreResult } from '@/modules/mass-balance/stores/mass-balance.types'

const result: MathCoreResult = {
  success: true,
  violations: [],
  zeroFuelCenterOfGravityPoint: { arm: 1.9, mass: 500, moment: 950 },
  takeoffCenterOfGravityPoint: { arm: 1.91, mass: 530.5, moment: 1012.3 },
  landingCenterOfGravityPoint: { arm: 1.9, mass: 500, moment: 950 },
  migrationPath: [],
  loadStations: [{ kind: 'pilot', index: 0, mass: 80.5, arm: 0.5, moment: 40.25 }],
} as unknown as MathCoreResult

const ok = <T extends object>(value: T) => ({ status: 'ok' as const, ...value })
const input: DecisionViewInput = {
  load: {
    takeoff: ok({ point: { massKg: 1058, armM: 1.0, momentKgM: 1058 } }),
    landing: { status: 'missing', input: { label: 'fuel planning method', anchor: 'fe-method' } },
    mtomKg: 1000, mlmKg: null, burnPathInside: ok({ inside: true }), graphType: 'arm',
    envelope: [
      { armOrMoment: 0.8, mass: 500 }, { armOrMoment: 0.8, mass: 700 }, { armOrMoment: 1.0, mass: 1100 },
      { armOrMoment: 1.2, mass: 1100 }, { armOrMoment: 1.2, mass: 500 },
    ],
  },
  fuel: { usable: ok({ usableKg: 80 }), required: ok({ requiredKg: 60, reserveMinutes: 45 }) },
  runways: [{
    id: 'runway', title: 'Runway: EDDF 07L · landing: EDDM', caption: ['Takeoff mass 1,058.0 kg · PA 1,200 ft · surface Paved, dry'],
    takeoffRoll: ok({ distanceM: 300 }), takeoffDistance: ok({ distanceM: 480 }),
    landingDistance: ok({ distanceM: 450 }), landingRoll: ok({ distanceM: 250 }),
    tora: ok({ distanceM: 600 }), toda: null, lda: ok({ distanceM: 500 }),
  }],
}
const blocks = () => describeDecisionBlocks(decisionView(input).blocks, { mass: 'kg', arm: 'm', runwayDistance: 'm', fuel: { unit: 'kg' } })

afterEach(() => useLocale().setLocale('en'))

describe('Flight Prep parts in English', () => {
  it('keeps the decision text', () => {
    const [load, fuel, runway] = blocks()
    expect(load!.title).toBe('Load')
    expect(load!.rows[0]).toMatchObject({ label: 'Takeoff mass (TOM)', limit: 'MTOM 1,000.0 kg', difference: 'exceeds by 58.0 kg' })
    expect(load!.rows[1]).toMatchObject({ text: 'missing: fuel planning method' })
    expect(fuel!.caption).toEqual(['Reserve: 45 min'])
    expect(runway!.title).toBe('Runway: EDDF 07L · landing: EDDM')
    expect(runway!.caption).toEqual(['Takeoff mass 1,058.0 kg · PA 1,200 ft · surface Paved, dry'])
  })
  it('keeps the result and station text', () => {
    const wrapper = mount(ResultSummary, { props: { result, limits: { maxTakeoffMass: 630, maxZeroFuelMass: 600 }, canExport: false } })
    expect(wrapper.text()).toContain('Takeoff Mass')
    expect(wrapper.text()).toContain('Below MTOM by 99.5 kg')
    expect(wrapper.get('tbody th').text()).toBe('Station 1')
  })
})

describe('Flight Prep parts in German', () => {
  it('translates decision rows, blocks and the decimal comma', () => {
    useLocale().setLocale('de')
    const [load, fuel, runway] = blocks()
    expect(load!.title).toBe('Beladung')
    expect(load!.rows[0]).toMatchObject({ label: 'Startmasse (TOM)', value: '1.058,0 kg', limit: 'MTOM 1.000,0 kg', difference: 'überschritten um 58,0 kg' })
    expect(load!.rows[1]).toMatchObject({ text: 'fehlt: Kraftstoffplanungsmethode' })
    expect(load!.rows[2]).toMatchObject({ label: 'Schwerpunkt beim Start, 1.058,0 kg', limit: 'vorn 0,979 m – hinten 1,200 m' })
    expect(fuel!.title).toBe('Kraftstoff')
    expect(fuel!.rows[0]).toMatchObject({ limit: 'Strecke + Reserve 60,0 kg', difference: '20,0 kg übrig' })
    expect(runway!.title).toBe('Bahn: EDDF 07L · Landung: EDDM')
    expect(runway!.caption).toEqual(['Startmasse 1.058,0 kg · Druckhöhe 1.200 ft · Oberfläche Befestigt, dry'])
  })
  it('renders the decision view note and title', () => {
    useLocale().setLocale('de')
    const wrapper = mount(DecisionView, { props: { blocks: blocks() } })
    expect(wrapper.get('h2').text()).toBe('Entscheidungsansicht')
    expect(wrapper.get('.decision-view__note').text()).toContain('Nicht verifizierte Daten')
  })
  it('renders the results with decimal comma and German labels', () => {
    useLocale().setLocale('de')
    const wrapper = mount(ResultSummary, { props: { result, limits: { maxTakeoffMass: 630, maxZeroFuelMass: 600 }, canExport: false } })
    expect(wrapper.attributes('aria-label')).toBe('Berechnungsergebnisse')
    expect(wrapper.text()).toContain('Startmasse')
    expect(wrapper.text()).toContain('530,5')
    expect(wrapper.text()).toContain('Unter MTOM um 99,5 kg')
    expect(wrapper.get('tbody th').text()).toBe('Station 1')
    expect(wrapper.findAll('th[scope=col]').map((h) => h.text())).toEqual(['Station', 'Masse (kg)', 'Hebelarm (m)', 'Moment (kg·m)'])
    expect(wrapper.text()).not.toMatch(/Takeoff|Results|Zero Fuel/)
  })
  it('words the limit difference in German', () => {
    useLocale().setLocale('de')
    expect(massLimitDifferenceText(massLimitDifference(530, 530)!, 'MTOM')).toBe('Genau bei MTOM')
    expect(massLimitDifferenceText(massLimitDifference(530, 530.05)!, 'MTOM')).toBe('Unter MTOM um weniger als 0,1 kg')
    expect(massLimitDifferenceText(massLimitDifference(640.25, 630)!, 'MTOM')).toBe('Über MTOM um 10,3 kg')
  })
  it('translates the chart labels', () => {
    useLocale().setLocale('de')
    const wrapper = mount(CGEnvelopeChart, {
      props: { result, envelope: [{ armOrMoment: 1.8, mass: 400 }, { armOrMoment: 2, mass: 700 }], graphType: 'arm', severity: 'critical', tripArrival: { arm: 1.9, moment: 1, mass: 500 } },
    })
    expect(wrapper.get('svg').attributes('aria-label')).toContain('Schwerpunkt-Hüllkurvendiagramm — KRITISCH')
    expect(wrapper.text()).toContain('Schwerpunkt-Hebelarm (m)')
    expect(wrapper.text()).toContain('Masse (kg)')
    expect(wrapper.text()).toContain('Geschätzte Ankunft')
    const empty = mount(CGEnvelopeChart, { props: { result: null, envelope: [], graphType: 'arm', severity: null } })
    expect(empty.text()).toBe('Kein Flugzeug ausgewählt')
  })
  it('translates the station input', async () => {
    useLocale().setLocale('de')
    const station = { index: 0, name: 'Pilot', weight: 80, verified: false, mandatory: true, touched: true, hasError: false }
    const wrapper = mount(MassStationInput, { props: { station, unit: 'kg', unusableFuel: 2.5, maxCapacity: 100, presets: [75], optionalOccupant: true } })
    expect(wrapper.find('[aria-label="Verringern"]').exists()).toBe(true)
    expect(wrapper.find('[aria-label="Um 5 erhöhen"]').exists()).toBe(true)
    expect(wrapper.find('[aria-label="Pilot auf 75 kg setzen"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('2,5 kg nicht ausfliegbar – Mindestmenge')
    expect(wrapper.text()).toContain('Optionaler Passagier')
    await wrapper.get('input[type="text"]').setValue('1e2')
    expect(wrapper.get('[role=alert]').text()).toContain('Nur Ziffern eingeben')
  })
})

describe('shared components', () => {
  it('shows the decimal input errors in the app language', async () => {
    useLocale().setLocale('de')
    const wrapper = mount(DecimalInput, { props: { modelValue: 5, min: 0, max: 9.5, preserveInvalid: true, thousandsAmbiguous: true, ambiguityLabel: 'Masse' } })
    await wrapper.get('input').setValue('1,200')
    expect(JSON.stringify(wrapper.emitted('reject'))).toContain('für Masse mehrdeutig')
  })
  it('localises default dialog labels', () => {
    useLocale().setLocale('de')
    const dialog = mount(ConfirmDialog, { props: { open: true, title: 'T', message: 'M' }, attachTo: document.body })
    expect(document.body.textContent).toContain('Abbrechen')
    expect(document.body.textContent).toContain('Bestätigen')
    dialog.unmount()
    const toast = mount(UndoToast, { props: { open: true, message: 'x' }, attachTo: document.body })
    expect(document.body.textContent).toContain('Rückgängig')
    expect(document.body.querySelector('.undo-toast__dismiss')?.getAttribute('aria-label')).toBe('Schließen')
    toast.unmount()
  })
  it('localises warning, advanced section, new-preparation prompt and info popover', async () => {
    useLocale().setLocale('de')
    expect(mount(DismissibleWarning, { props: { message: 'm', dismissLabel: 'd' } }).text()).toContain('WARNUNG')
    expect(mount(AdvancedSection, { props: { summary: 's', active: true } }).text()).toContain('· aktiv')
    const action = mount(NewPreparationAction, { props: { registration: 'D-EABC', clear: () => () => undefined }, attachTo: document.body })
    expect(action.text()).toBe('Neue Vorbereitung')
    await action.get('button').trigger('click')
    expect(document.body.textContent).toContain('Neue Vorbereitung beginnen?')
    expect(document.body.textContent).toContain('für D-EABC löschen?')
    action.unmount()
    const info = mount(InfoPopover, { props: { term: 'lookupMass' } })
    expect(info.get('button').attributes('aria-label')).toBe('Abfragemasse info')
    expect(info.get('[role=note]').text()).toContain('Eine Flugzeugmasse in kg eingeben')
  })
  it('leaves English numbers alone', () => {
    expect(localizeNumberText('1,000.5 kg')).toBe('1,000.5 kg')
    expect(localizeNumberText('1,000.5 kg', 'de')).toBe('1.000,5 kg')
  })
})
