import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { invalidInputViolation } from '@/core/logic/performance.safety-factor'
import { useLocale } from '@/shared/i18n/locale'
import { notificationText } from '@/shared/i18n/notification-text'
import { translate } from '@/shared/i18n/translate'
import type { MessageKey } from '@/shared/i18n/catalogue'
import UnitPreferencesFieldset from './components/UnitPreferencesFieldset.vue'
import PerformanceTableBounds from './components/PerformanceTableBounds.vue'
import { compareWithRunway, comparisonLine } from './services/corrected-distances'
import { coreTextKey, localizeCoreText } from './services/core-text'
import { conditionLabel, reasonMessage, OPERATION_LABELS } from './services/correction-source-messages'
import { describeObstacle, isObstacleRowLabel, obstacleRowLabels, unverifiedObstacleNotification } from './services/obstacle-constraint'
import { flightPrepMassSources } from './services/flight-prep-masses'
import { formatNumber } from './services/performance-presentation'
import { massSourceFromText } from './services/poh-inspection'

const { setLocale } = useLocale()
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); setLocale('en') })
afterEach(() => setLocale('en'))

describe('English text of the core violation key equals its message', () => {
  it('invalid input', () => {
    const violation = invalidInputViolation('base.takeoffRoll', 'REQUIRED')
    expect(translate(violation.messageKey as MessageKey, violation.params, 'en')).toBe(violation.message)
  })
})

describe('Performance in German', () => {
  it('renders the unit preferences in German and back in English', async () => {
    const view = mount(UnitPreferencesFieldset)
    expect(view.get('legend').text()).toBe('Unit preferences')
    setLocale('de')
    await view.vm.$nextTick()
    expect(view.get('legend').text()).toBe('Einheiten')
    expect(view.text()).toContain('Temperatureinheit')
    setLocale('en')
    await view.vm.$nextTick()
    expect(view.get('legend').text()).toBe('Unit preferences')
  })

  it('shows table ranges with a decimal comma', () => {
    const bounds = { mass: { min: 600, max: 650.5 }, pressureAltitude: { min: 0, max: 8000 }, temperature: { min: -20, max: 40 } }
    const tables = { status: 'ready', bounds: { TakeoffRoll: bounds, TakeoffDistance50ft: bounds, LandingRoll: bounds, LandingDistance50ft: bounds } } as never
    expect(mount(PerformanceTableBounds, { props: { tables } }).text()).toContain('600.0 to 650.5 kg')
    setLocale('de')
    const text = mount(PerformanceTableBounds, { props: { tables } }).text()
    expect(text).toContain('Alle vier Tabellen')
    expect(text).toContain('650,5 kg')
    expect(text).toContain('0,0 bis 8000,0 ft')
  })

  it('formats numbers and runway comparisons per language', () => {
    expect(formatNumber(1012.5)).toBe('1,012.5')
    expect(compareWithRunway('takeoff', 500, 300, { tora: 400, lda: 400 }).summary).toBe('Runway insufficient: the final distance over 50 ft exceeds the declared TORA.')
    setLocale('de')
    expect(formatNumber(1012.5)).toBe('1.012,5')
    const comparison = compareWithRunway('takeoff', 500, 300, { tora: 400, lda: 400 })
    expect(comparison.summary).toBe('Piste nicht ausreichend: Die endgültige Strecke über 50 ft überschreitet die deklarierte TORA.')
    expect(comparisonLine(compareWithRunway('landing', 300, 200, { tora: 400, lda: 400 }))).toContain('Erforderlich')
  })

  it('translates labels, reasons and obstacle text', () => {
    expect(OPERATION_LABELS.takeoff).toBe('Takeoff')
    expect(conditionLabel('standing-water')).toBe('Standing water')
    expect(reasonMessage({ code: 'range-undefined' } as never)).toBe('The source states no valid range for this correction.')
    expect(describeObstacle({ status: 'active', height: 50, heightUnit: 'ft', distance: 300, distanceUnit: 'm' })).toBe('50 ft above the runway at 300 m from the runway')
    setLocale('de')
    expect(OPERATION_LABELS.takeoff).toBe('Start')
    expect(conditionLabel('standing-water')).toBe('Stehendes Wasser')
    expect(reasonMessage({ code: 'range-undefined' } as never)).toBe('Die Quelle nennt keinen gültigen Bereich für diese Korrektur.')
    expect(describeObstacle({ status: 'active', height: 50, heightUnit: 'ft', distance: 300, distanceUnit: 'm' })).toContain('über der Piste')
    expect(isObstacleRowLabel(obstacleRowLabels(0).obstacle)).toBe(true)
    setLocale('en')
    expect(isObstacleRowLabel('Ungeprüftes Hindernis 2')).toBe(true)
    expect(isObstacleRowLabel('Something else')).toBe(false)
  })

  it('re-renders a keyed notification in the chosen language while its source text stays English', () => {
    const [note] = unverifiedObstacleNotification(['Mast'])
    expect(note!.message).toBe('Unverified obstacle data in use (Mast). Clearance is not calculated or verified.')
    expect(notificationText(note!)).toBe(note!.message)
    setLocale('de')
    expect(notificationText(note!)).toBe('Ungeprüfte Hindernisdaten in Verwendung (Mast). Die Hindernisfreiheit wird weder berechnet noch geprüft.')
    expect(note!.message).toContain('Unverified obstacle data')
  })

  it('renders core sentences from the catalogue and keeps unknown text', () => {
    const limit = 'Crosswind exceeds Limit 15 kt (manual wind).'
    expect(localizeCoreText(limit)).toBe(limit)
    expect(coreTextKey(limit)?.key).toBe('perf.core.windLimitExceeded')
    setLocale('de')
    expect(localizeCoreText(limit)).toBe('Seitenwind überschreitet den Grenzwert 15 kt (manueller Wind).')
    expect(localizeCoreText('Enter the runway heading.')).toBe('Die Bahnrichtung eingeben.')
    expect(localizeCoreText('runway heading missing, wind speed missing')).toBe('Bahnrichtung fehlt, Windgeschwindigkeit fehlt')
    expect(localizeCoreText('WARNING WARN-UI-001: QNH 900 hPa is outside the standard 950–1050 hPa range. Check the value.')).toBe('WARNUNG WARN-UI-001: QNH 900 hPa liegt außerhalb des Standardbereichs von 950–1050 hPa. Den Wert prüfen.')
    expect(localizeCoreText('Some other sentence.')).toBe('Some other sentence.')
  })

  it('words mass sources in the chosen language', () => {
    const input = { hasAircraft: false, uiState: 'UNCONFIGURED', lastResult: null, hasErrorNotification: false, electric: false, arrival: null, fuelReason: null } as never
    expect(flightPrepMassSources(input).takeoff).toEqual({ status: 'unavailable', reason: 'Select an aircraft in section 01.' })
    setLocale('de')
    expect(flightPrepMassSources(input).takeoff).toEqual({ status: 'unavailable', reason: 'Im Abschnitt 01 ein Flugzeug wählen.' })
    expect(massSourceFromText('', 'x')).toEqual({ status: 'unavailable', reason: 'Eine Masse in kg eingeben.' })
  })
})
