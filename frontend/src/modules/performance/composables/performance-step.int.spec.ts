import { createPinia, setActivePinia } from 'pinia'
import { effectScope, reactive } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { NotificationSchema } from '@/core/domain/notification.schema'
import { testPohAircraft } from '../../../../tests/fixtures/poh-aircraft'
import { useWeatherInputsStore } from '@/modules/weather/stores/weather-inputs.store'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import { useUnitPreferencesStore } from '../stores/unit-preferences.store'
import { usePerformanceStep, type PerformanceStepContext } from './performance-step'

beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })
afterEach(() => { vi.restoreAllMocks() })

it('uses saved runway and Weather wind for both corrections and marks an override', () => {
  const scope = effectScope()
  scope.run(() => {
    const runway = useManualRunwayStore(); runway.load()
    Object.assign(runway.draft, { icao: 'TEST', designator: '21', heading: '210', tora: '1000', lda: '900', fieldElevation: '0', surfaceType: 'paved', surfaceCondition: 'dry' })
    expect(runway.save()).toBe(true)
    const wind = reactive({ runwayHeading: '', windDirection: '', windSpeed: '', unit: 'kt', runwayReference: 'true' as const, windReference: 'true' as const })
    Object.assign(useWeatherInputsStore().wind, { windDirection: '240', windSpeed: '12', gustSpeed: '20' })
    const step = usePerformanceStep(() => ({ ready: true, notReadyReason: '', profile: testPohAircraft(), category: 'Normal', takeoff: { status: 'ready', massKg: 900, origin: 'M&B' }, landing: { status: 'ready', massKg: 900, origin: 'M&B' } }), undefined, () => wind)
    expect(step.derivedWind.value).toMatchObject({ status: 'valid', headwind: 10.3, crosswind: 10 })
    for (const phase of ['takeoff', 'landing'] as const) expect(step.windDescription(phase)).toContain('10.3 kt')
    step.corrections.takeoff.headwind = '-5'
    expect(step.windDescription('takeoff')).toContain('-5 kt (pilot-entered override)')
    expect(step.presentation.value.inputs.find(row => row.label === 'Takeoff headwind component')?.value).toContain('-5 kt (pilot-entered override); derived crosswind 10 kt')
    expect(step.windDescription('landing')).toContain('10.3 kt')
  })
  scope.stop()
})

it('includes unknown dates for an unsaved identified runway in the briefing presentation', () => {
  const scope = effectScope()
  scope.run(() => {
    const runway = useManualRunwayStore()
    const step = usePerformanceStep(() => ({ ready: true, notReadyReason: '', profile: null, category: null, takeoff: { status: 'unavailable', reason: '' }, landing: { status: 'unavailable', reason: '' } }))
    expect(step.presentation.value.runway).toEqual({ status: 'unavailable', reason: 'No saved manual runway declaration.' })
    runway.draft.tora = '500'
    expect(step.presentation.value.runway).toMatchObject({ reason: expect.stringContaining('Unsaved declaration date check:') })
    runway.draft.tora = ''
    runway.draft.source = 'Synthetic source'
    expect(step.presentation.value.runway).toMatchObject({ reason: expect.stringContaining('Unsaved source: Synthetic source (user-declared, unverified); effective: Unknown; expiry (inclusive): Unknown') })
    expect(step.presentation.value.runway).toMatchObject({ reason: expect.stringContaining(': unknown; device date') })
    runway.draft.source = ''
    runway.draft.icao = 'TEST'
    expect(step.presentation.value.runway).toMatchObject({ status: 'unavailable', reason: expect.stringContaining('Unsaved declaration date check:') })
    expect(step.presentation.value.runway).toMatchObject({ reason: expect.stringContaining('source currency is unverified and NOTAM/SUP coverage is unknown') })
    expect(step.presentation.value.runway).toMatchObject({ reason: expect.stringContaining(': unknown; device date') })
  })
  scope.stop()
})

it('exposes active QNH and temperature advisories on the corresponding briefing inputs', () => {
  const scope = effectScope()
  scope.run(() => {
    const step = usePerformanceStep(() => ({ ready: true, notReadyReason: '', profile: testPohAircraft(), category: 'Normal', revision: '', takeoff: { status: 'ready', massKg: 900, origin: 'M&B' }, landing: { status: 'unavailable', reason: 'x' } }))
    step.pa.method.value = 'qnh-elevation'
    Object.assign(step.pa.draft, { qnh: '940', qnhUnit: 'hPa', elevation: '0', elevationUnit: 'ft' })
    step.temperature.value = '50.1'
    const inputs = step.presentation.value.inputs
    expect(inputs.find(row => row.label === 'QNH')!.warnings?.[0]).toContain('QNH 940')
    expect(inputs.find(row => row.label === 'Outside air temperature')!.warnings?.[0]).toContain('Temperature 50.1')
    expect(inputs.find(row => row.label === 'Field elevation')!.warnings).toBeUndefined()
    step.pa.draft.qnh = '1013'
    expect(step.presentation.value.inputs.find(row => row.label === 'QNH')!.warnings).toEqual([])
  })
  scope.stop()
})

it('presents the saved source reference as user-declared and unverified', () => {
  const scope = effectScope()
  scope.run(() => {
    const runway = useManualRunwayStore(); runway.load()
    const step = usePerformanceStep(() => ({ ready: true, notReadyReason: '', profile: null, category: null, takeoff: { status: 'unavailable', reason: '' }, landing: { status: 'unavailable', reason: '' } }))
    Object.assign(runway.draft, { icao: 'TEST', designator: '18', tora: '1000', lda: '900', fieldElevation: '0', surfaceType: 'paved', surfaceCondition: 'dry', source: 'Synthetic chart' })
    expect(runway.save()).toBe(true)
    expect(step.presentation.value.runway).toMatchObject({ status: 'declared', rows: expect.arrayContaining([{ label: 'Source reference', value: 'Synthetic chart (user-declared, unverified)' }]) })
    runway.draft.source = ''
    runway.save()
    expect(step.presentation.value.runway).toMatchObject({ rows: expect.arrayContaining([{ label: 'Source reference', value: 'Unknown (user-declared, unverified)' }]) })
  })
  scope.stop()
})

it('carries the selected declared-date check into performance and invalidates its snapshot key', () => {
  const scope = effectScope()
  scope.run(() => {
    const runway = useManualRunwayStore(); runway.load()
    Object.assign(runway.draft, { icao: 'TEST', designator: '18', tora: '1000', lda: '900', fieldElevation: '0', surfaceType: 'paved', surfaceCondition: 'dry', effectiveDate: '2026-01-01', expiryDate: '2026-12-31' })
    expect(runway.save()).toBe(true)
    const step = usePerformanceStep(() => ({ ready: true, notReadyReason: '', profile: null, category: null, takeoff: { status: 'unavailable', reason: '' }, landing: { status: 'unavailable', reason: '' } }))
    runway.selectAssessmentDate('2027-01-01')
    const presentation = step.presentation.value
    expect(presentation.runway).toMatchObject({ status: 'declared' })
    if (presentation.runway.status !== 'declared') throw new Error('missing runway')
    expect(presentation.runway.note).toContain('NOTAM/SUP coverage is unknown')
    expect(presentation.runway.note).toContain('The selected check date does not advance automatically')
    expect(presentation.runway.rows).toContainEqual({ label: 'Declared date check', value: '2027-01-01: expired; source currency unverified' })
    expect(presentation.runway.rows).toContainEqual({ label: 'Days to declared effect', value: '-365' })
    const key = presentation.inputKey
    runway.assessmentDate = ''
    expect(step.presentation.value.inputKey).not.toBe(key)
    expect(step.presentation.value.runway).toMatchObject({ rows: expect.arrayContaining([{ label: 'Declared date check', value: 'Invalid date: unknown; source currency unverified' }]) })
    const invalidKey = step.presentation.value.inputKey
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 10, 26, 12))
    runway.useToday()
    expect(step.presentation.value.inputKey).not.toBe(invalidKey)
    expect(step.presentation.value.runway).toMatchObject({ rows: expect.arrayContaining([{ label: 'Declared date check', value: '2026-11-26: within-declared-dates; source currency unverified' }]) })
    vi.useRealTimers()
    expect(step.presentation.value.runway).toMatchObject({ note: expect.stringContaining('The check date follows the device’s local date') })
    const automaticKey = step.presentation.value.inputKey
    runway.selectAssessmentDate('2026-11-26')
    expect(step.presentation.value.inputKey).not.toBe(automaticKey)
    expect(step.presentation.value.runway).toMatchObject({ note: expect.stringContaining('The selected check date does not advance automatically') })
    expect(step.presentation.value.runway).toMatchObject({ rows: expect.arrayContaining([{ label: 'Device-date check', value: '2026-11-26: within-declared-dates; source currency unverified' }]) })
    const fixedKey = step.presentation.value.inputKey
    runway.today = '2027-01-01'
    expect(step.presentation.value.inputKey).not.toBe(fixedKey)
    expect(step.presentation.value.runway).toMatchObject({ rows: expect.arrayContaining([{ label: 'Device-date check', value: '2027-01-01: expired; source currency unverified' }]), note: expect.stringContaining('The selected and device date checks differ') })
    expect(step.presentation.value.runway).toMatchObject({ rows: expect.arrayContaining([
      { label: 'Device-date days to declared effect', value: '-365' },
      { label: 'Device-date days to declared expiry', value: '-1' },
    ]) })
    runway.draft.designator = '27'
    runway.draft.source = 'Synthetic revised source'
    expect(step.presentation.value.runway).toMatchObject({ status: 'unavailable', reason: expect.stringContaining('Unsaved declaration date check: 2026-11-26: within-declared-dates; device date 2027-01-01: expired') })
    expect(step.presentation.value.runway).toMatchObject({ reason: expect.stringContaining('The selected and device date checks differ') })
    expect(step.presentation.value.runway).toMatchObject({ reason: expect.stringContaining('Unsaved source: Synthetic revised source (user-declared, unverified); effective: 2026-01-01; expiry (inclusive): 2026-12-31') })
    expect(step.presentation.value.runway).toMatchObject({ reason: expect.stringContaining('source currency is unverified and NOTAM/SUP coverage is unknown') })
    runway.draft.expiryDate = '2025-01-01'
    expect(step.presentation.value.runway).toMatchObject({ reason: expect.stringContaining('2026-11-26: unknown; device date 2027-01-01: unknown') })
    expect(step.presentation.value.runway).toMatchObject({ reason: expect.stringContaining('Date check unavailable: Expiry must not precede the effective date.') })
    runway.draft.source = ''
    runway.draft.effectiveDate = ''
    runway.draft.expiryDate = ''
    expect(step.presentation.value.runway).toMatchObject({ reason: expect.stringContaining('Unsaved source: Unknown (user-declared, unverified); effective: Unknown; expiry (inclusive): Unknown') })
    runway.revert()
    expect(step.presentation.value.runway.status).toBe('declared')
  })
  scope.stop()
})

it('looks up a direct pressure altitude entered in metres from its unrounded ft value', () => {
  const scope = effectScope()
  scope.run(() => {
    const context = reactive<PerformanceStepContext>({
      ready: true, notReadyReason: '', profile: testPohAircraft(), category: 'Normal', revision: '',
      takeoff: { status: 'ready', massKg: 900, origin: 'M&B' },
      landing: { status: 'ready', massKg: 850, origin: 'trip arrival' },
    })
    const step = usePerformanceStep(() => context)
    step.pa.method.value = 'direct'; step.temperature.value = '10'
    step.pa.directUnit.value = 'm'; step.pa.direct.value = '304.8'
    expect(step.presentation.value.groups[0]!.rows[0]!.value).toBe('220.0 m')
    expect(step.presentation.value.conditions?.pressureAltitude).toBe('304.8 m (1000 ft, rounded up; unrounded value used), entered directly')
    expect(step.presentation.value.inputs).toContainEqual({ label: 'Entered pressure altitude', value: '304.8 m' })
    // Table limits (0 and 2000 ft) are inside the table after conversion; just above needs extrapolation.
    for (const text of ['0', '609.6']) {
      step.pa.direct.value = text
      expect(step.presentation.value.groups[0]!.status).toBe('success')
      expect(step.presentation.value.extrapolation).toBeNull()
    }
    step.pa.direct.value = '609.7'
    expect(step.presentation.value.extrapolation).not.toBeNull()
    // Ambiguous thousands commas stay rejected in metres.
    step.pa.direct.value = '1,000'
    expect(step.presentation.value.groups[0]!.status).toBe('blocked')
    // Changing the unit keeps the physical altitude.
    step.pa.directUnit.value = 'ft'; step.pa.direct.value = '1000'
    step.pa.directUnit.value = 'm'
    expect(step.pa.direct.value).toBe('304.8')
  })
  scope.stop()
})

it('keeps phase masses independent and invalidates synchronously on all source changes', () => {
  const scope = effectScope()
  scope.run(() => {
    const context = reactive<PerformanceStepContext>({
      ready: true, notReadyReason: '', profile: testPohAircraft(), category: 'Normal', revision: '',
      takeoff: { status: 'ready', massKg: 900, origin: 'M&B' },
      landing: { status: 'ready', massKg: 850, origin: 'trip arrival' },
    })
    const step = usePerformanceStep(() => context)
    step.pa.method.value = 'direct'; step.pa.direct.value = '1000'; step.temperature.value = '10'
    expect(step.presentation.value.groups[0]!.rows[0]!.value).toBe('220.0 m')
    expect(step.presentation.value.inputs).toContainEqual({ label: 'Entered pressure altitude', value: '1000 ft' })
    expect(step.presentation.value.operational.status).toBe('unavailable')
    expect(step.presentation.value.operational.rows).toHaveLength(6)
    expect(step.presentation.value.operational.rows[0]!.reasons).toContain('Needs your wind component in knots for each operation.')
    expect(step.presentation.value.groups[1]!.rows[0]!.value).toBe('370.0 m')
    const runway = useManualRunwayStore()
    const units = useUnitPreferencesStore()
    const changes = [
      () => { context.landing = { status: 'unavailable', reason: 'invalid trip' } },
      () => { context.revision = 'different payload, same total mass' },
      () => { context.category = 'Utility' },
      () => { context.profile!.model = 'Edited source' },
      () => { step.pa.direct.value = '1100' },
      () => { step.temperature.value = '11' },
      () => { runway.draft.tora = '900' },
      () => { runway.draft.tora = '901' },
      () => { units.set('runwayDistance', 'ft') },
    ]
    for (const change of changes) {
        expect(step.presentation.value.status).toBe('assessed')
      change()
      expect(step.presentation.value.status).toBe('assessed')
      expect(step.presentation.value.groups[0]!.rows).toHaveLength(2)
    }
    expect(step.presentation.value.groups[0]!.status).toBe('success')
    expect(step.presentation.value.groups[1]).toMatchObject({ status: 'blocked', reason: 'invalid trip', rows: [] })
    context.ready = false
    expect(step.presentation.value.groups[0]!.rows).toEqual([])
  })
  scope.stop()
})

it('persists preferences while new sessions clear numeric PA/QNH and preserves runway physical values', () => {
  const scope = effectScope()
  scope.run(() => {
    const runway = useManualRunwayStore(); runway.load()
    Object.assign(runway.draft, { icao: 'TEST', designator: '18', tora: '1000', lda: '900', fieldElevation: '1000', surfaceType: 'paved', surfaceCondition: 'dry' })
    runway.draft.toraUnit = 'ft'
    runway.draft.fieldElevationUnit = 'm'
    expect(runway.draft.tora).toBe('3280.8399')
    expect(runway.draft.fieldElevation).toBe('304.8')
    expect(runway.save()).toBe(true)
    const units = useUnitPreferencesStore(); units.set('runwayDistance', 'ft'); units.set('fieldElevation', 'm')
    setActivePinia(createPinia())
    const reloaded = useManualRunwayStore(); reloaded.load()
    expect(reloaded.draft.tora).toBe('3280.8399')
    expect(reloaded.draft.fieldElevation).toBe('304.8')
    expect(useUnitPreferencesStore().preferences.fieldElevation).toBe('m')
    expect(JSON.stringify(localStorage)).not.toContain('qnhValue')
  })
  scope.stop()
})

it('starts the obstacle entry in the saved units and changes only an empty entry (REQ-SYS-051)', () => {
  const scope = effectScope()
  scope.run(() => {
    const context = reactive<PerformanceStepContext>({
      ready: true, notReadyReason: '', profile: testPohAircraft(), category: 'Normal', revision: '',
      takeoff: { status: 'ready', massKg: 900, origin: 'M&B' }, landing: { status: 'ready', massKg: 850, origin: 'M&B' },
    })
    const prefs = useUnitPreferencesStore(); prefs.set('fieldElevation', 'm'); prefs.set('runwayDistance', 'ft')
    const step = usePerformanceStep(() => context)
    expect(step.obstacle).toMatchObject({ heightUnit: 'm', distanceUnit: 'ft' })
    prefs.set('fieldElevation', 'ft'); prefs.set('runwayDistance', 'm')
    expect(step.obstacle).toMatchObject({ heightUnit: 'ft', distanceUnit: 'm' })
    step.obstacle.height = '50'; step.obstacle.distance = '600'
    prefs.set('fieldElevation', 'm'); prefs.set('runwayDistance', 'ft')
    expect(step.obstacle).toMatchObject({ height: '50', heightUnit: 'ft', distance: '600', distanceUnit: 'm' })
    step.obstacle.height = ''; step.obstacle.distance = ''
    expect(step.obstacle).toMatchObject({ heightUnit: 'm', distanceUnit: 'ft' })
  })
  scope.stop()
})

it('withholds extrapolated results until acknowledged and revokes the acknowledgment on every input change (REQ-PF-012)', () => {
  const scope = effectScope()
  scope.run(() => {
    const context = reactive<PerformanceStepContext>({
      ready: true, notReadyReason: '', profile: testPohAircraft(), category: 'Normal', revision: '',
      takeoff: { status: 'ready', massKg: 1050, origin: 'M&B' },
      landing: { status: 'ready', massKg: 850, origin: 'trip arrival' },
    })
    const step = usePerformanceStep(() => context)
    const runway = useManualRunwayStore()
    const units = useUnitPreferencesStore()
    step.pa.method.value = 'direct'; step.pa.direct.value = '1000'; step.temperature.value = '10'
    const groups = () => step.presentation.value.groups
    expect(groups()[0]).toMatchObject({ status: 'blocked', rows: [] })
    expect(groups()[0]!.reason).toContain('withheld')
    expect(groups()[1]).toMatchObject({ status: 'success' })
    expect(step.presentation.value.extrapolation).toMatchObject({ acknowledged: false })
    expect(step.presentation.value.extrapolation!.details[0]).toContain('mass 1,050.0 kg is 5.0 % above the table maximum 1,000.0 kg')
    expect(step.presentation.value.corrected.every((item) => item.status === 'unavailable')).toBe(true)

    step.extrapolationAcknowledged.value = true
    expect(step.presentation.value.extrapolation).toMatchObject({ acknowledged: true })
    expect(groups()[0]!.rows.map((row) => [row.value, row.note])).toEqual([
      ['384.0 m', 'ESTIMATED — EXTRAPOLATED (+20 % penalty)'], ['504.0 m', 'ESTIMATED — EXTRAPOLATED (+20 % penalty)'],
    ])

    const changes = [
      () => { context.takeoff = { status: 'ready', massKg: 1060, origin: 'M&B' } },
      () => { context.landing = { status: 'ready', massKg: 860, origin: 'trip arrival' } },
      () => { context.revision = 'different payload, same total mass' },
      () => { context.category = 'Utility' },
      () => { context.profile!.model = 'Edited source' },
      () => { step.pa.direct.value = '1100' },
      () => { step.temperature.value = '11' },
      () => { step.corrections.takeoff.headwind = '5' },
      () => { step.safetyFactors.takeoff.preset = 'easa-standard' },
      () => { runway.draft.tora = '900' },
      () => { units.set('runwayDistance', 'ft') },
    ]
    for (const change of changes) {
      step.extrapolationAcknowledged.value = true
      expect(step.extrapolationAcknowledged.value).toBe(true)
      change()
      expect(step.extrapolationAcknowledged.value).toBe(false)
      expect(groups()[0]!.rows).toEqual([])
    }
    // Returning to an earlier input does not resurrect an old acknowledgment.
    step.temperature.value = '10'
    step.extrapolationAcknowledged.value = true
    step.temperature.value = '12'
    step.temperature.value = '10'
    expect(step.extrapolationAcknowledged.value).toBe(false)
  })
  scope.stop()
})

it('emits range and extrapolation warnings as shared notifications once and withdraws them on input change (REQ-UI-008, REQ-PF-093)', () => {
  const scope = effectScope()
  scope.run(() => {
    const context = reactive<PerformanceStepContext>({
      ready: true, notReadyReason: '', profile: testPohAircraft(), category: 'Normal', revision: '',
      takeoff: { status: 'ready', massKg: 1050, origin: 'M&B' },
      landing: { status: 'ready', massKg: 850, origin: 'trip arrival' },
    })
    const step = usePerformanceStep(() => context)
    const note = (id: string) => step.presentation.value.notifications.filter(n => n.id === id)
    step.pa.method.value = 'direct'; step.pa.direct.value = '1000'; step.temperature.value = '10'
    expect(note('WARN-UI-001')).toEqual([])
    expect(note('WARN-PF-004')).toHaveLength(1)
    expect(NotificationSchema.parse(note('WARN-PF-004')[0])).toMatchObject({ severity: 'WARNING', persistent: true, dismissible: false })
    step.extrapolationAcknowledged.value = true
    expect(note('WARN-PF-004')).toHaveLength(1)
    expect(step.annotationWarnings.value.filter(w => w.includes('extrapolated'))).toHaveLength(1)
    context.takeoff = { status: 'ready', massKg: 900, origin: 'M&B' }
    expect(note('WARN-PF-004')).toEqual([])

    // Range warnings do not depend on a computed result; both inputs share one notification.
    step.pa.method.value = 'qnh-elevation'
    Object.assign(step.pa.draft, { qnh: '940', qnhUnit: 'hPa', elevation: '0', elevationUnit: 'ft' })
    step.temperature.value = '55'
    expect(note('WARN-UI-001')).toHaveLength(1)
    expect(NotificationSchema.parse(note('WARN-UI-001')[0])).toMatchObject({ severity: 'WARNING' })
    expect(note('WARN-UI-001')[0]!.message).toMatch(/^QNH 940 hPa .* Temperature 55 °C /)
    expect(note('WARN-UI-001')[0]!.message).not.toContain('WARN-UI-001')
    expect(step.annotationWarnings.value.filter(w => w.includes('940 hPa'))).toHaveLength(1)
    step.pa.draft.qnh = '1013'
    expect(note('WARN-UI-001')[0]!.message).toMatch(/^Temperature 55 °C /)
    step.temperature.value = ''
    expect(note('WARN-UI-001')).toEqual([])
  })
  scope.stop()
})

it('blocks beyond the extrapolation limit with no acknowledgment path (REQ-PF-010)', () => {
  const scope = effectScope()
  scope.run(() => {
    const context = reactive<PerformanceStepContext>({
      ready: true, notReadyReason: '', profile: testPohAircraft(), category: 'Normal', revision: '',
      takeoff: { status: 'ready', massKg: 1101, origin: 'M&B' },
      landing: { status: 'ready', massKg: 850, origin: 'trip arrival' },
    })
    const step = usePerformanceStep(() => context)
    step.pa.method.value = 'direct'; step.pa.direct.value = '1000'; step.temperature.value = '10'
    expect(step.presentation.value.groups[0]).toMatchObject({ status: 'blocked', rows: [] })
    expect(step.presentation.value.groups[0]!.reason).toContain('fixed 10 % extrapolation limit')
    expect(step.presentation.value.extrapolation).toBeNull()
    step.extrapolationAcknowledged.value = true
    expect(step.presentation.value.groups[0]).toMatchObject({ status: 'blocked', rows: [] })
  })
  scope.stop()
})

it('blocks upper excursions when the source prohibits extrapolation', () => {
  const scope = effectScope()
  scope.run(() => {
    const context = reactive<PerformanceStepContext>({
      ready: true, notReadyReason: '', profile: testPohAircraft(), category: 'Normal', revision: '',
      takeoff: { status: 'ready', massKg: 1050, origin: 'M&B' },
      landing: { status: 'ready', massKg: 850, origin: 'trip arrival' },
    })
    context.profile!.performanceProfiles![0]!.extrapolation = 'prohibited'
    const step = usePerformanceStep(() => context)
    step.pa.method.value = 'direct'; step.pa.direct.value = '1000'; step.temperature.value = '10'
    expect(step.presentation.value.groups[0]).toMatchObject({ status: 'blocked', rows: [] })
    expect(step.presentation.value.groups[0]!.reason).toContain('above the table maximum')
    expect(step.presentation.value.groups[1]!.status).toBe('success')
    expect(step.presentation.value.extrapolation).toBeNull()
    step.extrapolationAcknowledged.value = true
    expect(step.presentation.value.groups[0]).toMatchObject({ status: 'blocked', rows: [] })
  })
  scope.stop()
})

it('records an unverified obstacle, shows its geometric gradient, invalidates on edit and drops it when cleared (REQ-PF-008, REQ-PF-009)', () => {
  const scope = effectScope()
  scope.run(() => {
    const context = reactive<PerformanceStepContext>({
      ready: true, notReadyReason: '', profile: testPohAircraft(), category: 'Normal', revision: '',
      takeoff: { status: 'ready', massKg: 900, origin: 'M&B' }, landing: { status: 'ready', massKg: 850, origin: 'M&B' },
    })
    const step = usePerformanceStep(() => context)
    step.pa.method.value = 'direct'; step.pa.direct.value = '1000'; step.temperature.value = '10'
    const ids = () => step.presentation.value.notifications.map((n) => n.id)
    expect(ids()).not.toContain('WARN-PF-001')
    const keyBefore = step.presentation.value.inputKey
    step.obstacle.height = '50'; step.obstacle.distance = '600'; step.obstacle.distanceUnit = 'ft'
    expect(ids()).toContain('WARN-PF-001')
    expect(step.presentation.value.inputKey).not.toBe(keyBefore)
    expect(step.presentation.value.inputs).toContainEqual({ label: 'Unverified obstacle constraint', value: '50 ft above the runway at 600 ft from the runway' })
    expect(step.presentation.value.inputs).toContainEqual({ label: 'Required geometric gradient', value: 'Approximately 8.334%' })
    expect(step.presentation.value.scope.join(' ')).toContain('clearance cannot be determined')
    step.obstacle.distance = '-1'
    expect(ids()).not.toContain('WARN-PF-001')
    step.obstacle.height = ''; step.obstacle.distance = ''
    expect(step.presentation.value.inputKey).toBe(keyBefore)
    expect(step.presentation.value.inputs).toContainEqual({ label: 'Unverified obstacle constraint', value: 'None' })
  })
  scope.stop()
})


it('uses current matching METAR fields independently without replacing pilot entries', () => {
  const scope = effectScope()
  scope.run(() => {
    const runway = useManualRunwayStore(); runway.load()
    Object.assign(runway.draft, { icao: 'EDDF', designator: '18', tora: '1000', lda: '900', fieldElevation: '0', surfaceType: 'paved', surfaceCondition: 'dry' })
    expect(runway.save()).toBe(true)
    const weather = useWeatherInputsStore()
    const step = usePerformanceStep(() => ({ ready: true, notReadyReason: '', profile: null, category: null, takeoff: { status: 'unavailable', reason: '' }, landing: { status: 'unavailable', reason: '' } }))
    step.pa.method.value = 'qnh-elevation'
    step.pa.draft.elevation = '0'
    const emptyKey = step.inputKey.value
    weather.currentMetar = { station: 'EDDF', time: '2026-11-21T16:20:00Z', values: { temperature: '12', qnh: '1013.21' } }
    expect(step.temperatureResolved.value.value).toBe('12')
    expect(step.pa.effectiveDraft.value).toMatchObject({ qnh: '1013.21', qnhUnit: 'hPa' })
    expect(step.temperatureProvenance.value).toContain('EDDF via wxdecoder.com, observed 2026-11-21T16:20:00Z (retrieved, unverified)')
    expect(step.pa.qnhProvenance.value).toContain('retrieved, unverified')
    expect(step.inputKey.value).not.toBe(emptyKey)
    expect(step.temperature.value).toBe('')
    expect(step.pa.draft.qnh).toBe('')
    weather.temperature = '7'
    Object.assign(weather.qnh, { qnh: '29.90', qnhUnit: 'inHg' })
    expect(step.temperatureResolved.value.value).toBe('7')
    expect(step.pa.effectiveDraft.value).toMatchObject({ qnh: '29.90', qnhUnit: 'inHg' })
    step.temperature.value = '8'
    step.pa.draft.qnh = '1000'
    expect(step.temperatureResolved.value.value).toBe('8')
    expect(step.pa.effectiveDraft.value.qnh).toBe('1000')
    step.temperature.value = ''; step.pa.draft.qnh = ''; weather.clear()
    weather.currentMetar = { station: 'EDDF', time: 'later', values: { qnh: '1000' } }
    expect(step.temperatureResolved.value.source).toBe('none')
    expect(step.pa.effectiveDraft.value.qnh).toBe('1000')
    weather.currentMetar = { station: 'EDDM', time: 'later', values: { qnh: '1000', temperature: '10' } }
    expect(step.pa.effectiveDraft.value.qnh).toBe('')
    expect(step.temperatureResolved.value.source).toBe('none')
  })
  scope.stop()
})

it('confirms an out-of-range QNH or temperature for that exact value and aircraft only, without touching warnings or results', () => {
  const scope = effectScope()
  scope.run(() => {
    const context = reactive<PerformanceStepContext>({ ready: true, notReadyReason: '', profile: testPohAircraft(), category: 'Normal', revision: '', takeoff: { status: 'unavailable', reason: '' }, landing: { status: 'unavailable', reason: '' } })
    const step = usePerformanceStep(() => context)
    step.pa.method.value = 'qnh-elevation'
    Object.assign(step.pa.draft, { qnh: '940', qnhUnit: 'hPa', elevation: '0', elevationUnit: 'ft' })
    step.temperature.value = '55'
    expect(step.pa.qnhConfirmation.confirmed.value).toBe(false)
    expect(step.temperatureConfirmation.confirmed.value).toBe(false)
    const warningsBefore = step.annotationWarnings.value
    step.pa.qnhConfirmation.confirm()
    step.temperatureConfirmation.confirm()
    expect(step.pa.qnhConfirmation.confirmed.value).toBe(true)
    expect(step.temperatureConfirmation.confirmed.value).toBe(true)
    expect(step.annotationWarnings.value).toEqual(warningsBefore)
    // Same value again, or a new value, or another unit, clears it for good.
    step.pa.draft.qnh = '941'
    expect(step.pa.qnhConfirmation.confirmed.value).toBe(false)
    step.pa.draft.qnh = '940'
    expect(step.pa.qnhConfirmation.confirmed.value).toBe(false)
    step.temperature.value = '56'
    step.temperature.value = '55'
    expect(step.temperatureConfirmation.confirmed.value).toBe(false)
    step.temperatureConfirmation.confirm()
    context.profile = { ...testPohAircraft(), id: '00000000-0000-4000-8000-000000000001' }
    expect(step.temperatureConfirmation.confirmed.value).toBe(false)
    context.profile = testPohAircraft()
    expect(step.temperatureConfirmation.confirmed.value).toBe(false)
    // Back in range, nothing can be confirmed.
    step.temperature.value = '15'
    step.temperatureConfirmation.confirm()
    expect(step.temperatureConfirmation.confirmed.value).toBe(false)
  })
  scope.stop()
})

it('uses unrounded Fahrenheit input and retains its unit in warnings and briefing', () => {
  const scope = effectScope()
  scope.run(() => {
    const weather = useWeatherInputsStore()
    const step = usePerformanceStep(() => ({ ready: true, notReadyReason: '', profile: testPohAircraft(), category: 'Normal', takeoff: { status: 'ready', massKg: 900, origin: 'M&B' }, landing: { status: 'ready', massKg: 900, origin: 'M&B' } }))
    step.pa.method.value = 'direct'; step.pa.direct.value = '1000'
    weather.temperature = '59'; weather.temperatureUnit = '°F'
    expect(step.temperatureResolved.value).toMatchObject({ value: '59', unit: '°F', source: 'weather' })
    expect(step.presentation.value.inputs.find(row => row.label === 'Outside air temperature')?.value).toBe('59 °F')
    expect(step.presentation.value.conditions?.temperature).toBe('15.0 °C')
    weather.temperature = '122.1'
    expect(step.temperatureWarnings.value[0]).toContain('122.1 °F')
    weather.temperature = '122'
    expect(step.temperatureWarnings.value).toEqual([])
    step.temperature.value = 'bad'
    step.setTemperatureUnit('°F')
    expect(step.temperature.value).toBe('bad')
    step.temperature.value = '59'
    step.setTemperatureUnit('°C')
    expect(step.temperature.value).toBe('15')
  })
  scope.stop()
})

it('shows the calculation basis and masses in the selected units without changing lookups or the advisory threshold (REQ-SYS-051)', () => {
  const scope = effectScope()
  scope.run(() => {
    const preferences = useUnitPreferencesStore()
    const step = usePerformanceStep(() => ({ ready: true, notReadyReason: '', profile: testPohAircraft(), category: 'Normal', takeoff: { status: 'ready', massKg: 900, origin: 'M&B' }, landing: { status: 'ready', massKg: 850.00001, origin: 'M&B' } }))
    step.pa.method.value = 'direct'; step.pa.direct.value = '1000'; step.temperature.value = '15'
    const basis = () => step.presentation.value.conditions!
    const highDa = () => step.presentation.value.notifications.find(item => item.id === 'WARN-PF-003')?.message
    const rows = () => step.presentation.value.groups.map(group => group.rows.map(row => row.value))
    const key = step.inputKey.value
    const distances = rows()
    // DA = 1000 + 118.8 × (15 − 13.02) = 1235.224 ft = 376.496… m
    expect(basis()).toMatchObject({ temperature: '15.0 °C', densityAltitude: '1,236 ft (approximation, not a POH value)' })
    expect(step.presentation.value.groups.map(group => group.mass)).toEqual(['900.0 kg — M&B', '850.1 kg — M&B'])

    preferences.set('temperature', '°F')
    preferences.set('pressureAltitude', 'm')
    preferences.set('resultMass', 'lb')
    expect(step.inputKey.value).not.toBe(key)
    expect(basis()).toMatchObject({ temperature: '59.0 °F', densityAltitude: '377 m (approximation, not a POH value)' })
    expect(step.presentation.value.groups.map(group => group.mass)).toEqual(['900.0 kg (1,984.2 lb) — M&B', '850.1 kg (1,874.0 lb) — M&B'])
    expect(rows()).toEqual(distances)
    expect(highDa()).toBeUndefined()

    // Threshold stays 5000 ft (1524 m): PA 3000 ft crosses it at about 25.9 °C.
    step.pa.direct.value = '3000'; step.temperature.value = '25.8'
    expect(highDa()).toBeUndefined()
    step.temperature.value = '26'
    expect(highDa()).toContain('about 1,528 m (advisory from 1,524 m)')
    preferences.set('pressureAltitude', 'ft')
    expect(highDa()).toContain('about 5,013 ft (advisory from 5,000 ft)')
  })
  scope.stop()
})

it('copies the declared slope only on request and withdraws it when the runway changes', () => {
  const scope = effectScope()
  scope.run(() => {
    const runway = useManualRunwayStore(); runway.load()
    Object.assign(runway.draft, { icao: 'TEST', designator: '18', tora: '1000', toraUnit: 'm', lda: '900', ldaUnit: 'm', fieldElevation: '0', fieldElevationUnit: 'm', surfaceType: 'paved', surfaceCondition: 'dry', slope: '1.5', slopeDirection: 'down', asda: '950', asdaUnit: 'm' })
    expect(runway.save()).toBe(true)
    const step = usePerformanceStep(() => ({ ready: true, notReadyReason: '', profile: null, category: null, takeoff: { status: 'unavailable', reason: '' }, landing: { status: 'unavailable', reason: '' } }))
    expect(step.declaredSlope.value).toMatchObject({ text: '-1.5' })
    expect(step.corrections.takeoff.slope).toBe('')
    expect(step.corrections.landing.slope).toBe('')
    expect(step.presentation.value.runway).toMatchObject({ rows: expect.arrayContaining([expect.objectContaining({ label: 'ASDA (as declared)', value: '950 m' }), expect.objectContaining({ label: 'Declared slope' })]) })
    step.applyDeclaredSlope('takeoff')
    expect(step.corrections.takeoff.slope).toBe('-1.5')
    expect(step.corrections.landing.slope).toBe('')
    expect(step.presentation.value.inputs.find((row) => row.label === 'Takeoff runway slope')!.value).toContain('copied from the declared runway slope')
    runway.draft.designator = '36'
    expect(step.corrections.takeoff.slope).toBe('')
    expect(step.declaredSlope.value).toBeNull()
  })
  scope.stop()
})

it('keeps a slope the pilot typed when the runway changes', () => {
  const scope = effectScope()
  scope.run(() => {
    const runway = useManualRunwayStore(); runway.load()
    Object.assign(runway.draft, { icao: 'TEST', designator: '18', tora: '1000', toraUnit: 'm', lda: '900', ldaUnit: 'm', fieldElevation: '0', fieldElevationUnit: 'm', surfaceType: 'paved', surfaceCondition: 'dry', slope: '1', slopeDirection: 'up' })
    runway.save()
    const step = usePerformanceStep(() => ({ ready: true, notReadyReason: '', profile: null, category: null, takeoff: { status: 'unavailable', reason: '' }, landing: { status: 'unavailable', reason: '' } }))
    step.applyDeclaredSlope('landing')
    step.corrections.landing.slope = '2'
    runway.draft.designator = '36'
    expect(step.corrections.landing.slope).toBe('2')
  })
  scope.stop()
})

it('yields no distances for invalid Fahrenheit, slope or ASDA entries and recovers with valid ones', () => {
  const scope = effectScope()
  scope.run(() => {
    const runway = useManualRunwayStore(); runway.load()
    const valid = { icao: 'TEST', designator: '18', tora: '1000', toraUnit: 'm', lda: '900', ldaUnit: 'm', fieldElevation: '0', fieldElevationUnit: 'm', surfaceType: 'paved', surfaceCondition: 'dry', slope: '1', slopeDirection: 'up', asda: '950', asdaUnit: 'm' }
    Object.assign(runway.draft, valid)
    expect(runway.save()).toBe(true)
    const step = usePerformanceStep(() => ({ ready: true, notReadyReason: '', profile: testPohAircraft(), category: 'Normal', takeoff: { status: 'ready', massKg: 900, origin: 'M&B' }, landing: { status: 'ready', massKg: 900, origin: 'M&B' } }))
    step.pa.method.value = 'direct'; step.pa.direct.value = '1000'
    step.setTemperatureUnit('°F'); step.temperature.value = '59'
    expect(step.presentation.value.status).toBe('assessed')
    for (const bad of ['', 'abc', '5,9,1', 'NaN', 'Infinity', '1e999']) {
      step.temperature.value = bad
      expect([bad, step.presentation.value.status]).not.toContain('assessed')
    }
    step.temperature.value = '59'
    expect(step.presentation.value.status).toBe('assessed')
    step.applyDeclaredSlope('takeoff')
    expect(step.corrections.takeoff.slope).toBe('1')
    for (const bad of [{ slope: '1e999' }, { slope: '-1' }, { slope: '1,200' }, { slope: 'NaN' }, { slopeDirection: '' }, { asda: '1,200' }, { asda: '0' }, { asda: 'NaN' }, { asdaUnit: '' }]) {
      Object.assign(runway.draft, valid, bad)
      expect([bad, runway.save()]).toEqual([bad, false])
      expect(step.declaredSlope.value).toBeNull()
      expect(step.corrections.takeoff.slope).toBe('')
      expect(step.presentation.value.runway.status).toBe('unavailable')
    }
  })
  scope.stop()
})

it('uses the saved temperature and pressure altitude units only for empty fields and keeps results unchanged', () => {
  const scope = effectScope()
  scope.run(() => {
    const units = useUnitPreferencesStore(); units.load()
    const run = () => {
      const step = usePerformanceStep(() => ({ ready: true, notReadyReason: '', profile: testPohAircraft(), category: 'Normal', takeoff: { status: 'ready', massKg: 900, origin: 'M&B' }, landing: { status: 'ready', massKg: 900, origin: 'M&B' } }))
      step.pa.method.value = 'direct'
      return step
    }
    const step = run()
    expect(step.temperatureUnit.value).toBe('°C'); expect(step.pa.directUnit.value).toBe('ft')
    units.set('temperature', '°F'); units.set('pressureAltitude', 'm')
    expect(step.temperatureUnit.value).toBe('°F'); expect(step.pa.directUnit.value).toBe('m')
    step.temperature.value = '59'; step.pa.direct.value = '304.8'
    const fahrenheit = JSON.stringify(step.temperatureResolved.value)
    units.set('temperature', '°C'); units.set('pressureAltitude', 'ft')
    expect(step.temperatureUnit.value).toBe('°F'); expect(step.temperature.value).toBe('59')
    expect(step.pa.directUnit.value).toBe('m'); expect(step.pa.direct.value).toBe('304.8')
    expect(fahrenheit).toContain('59')
    expect(step.pa.resolution.value).toMatchObject({ status: 'ready', entered: '304.8 m' })
    step.temperature.value = ''; step.pa.direct.value = ''
    units.set('temperature', '°F'); units.set('pressureAltitude', 'm')
    expect(run().temperatureUnit.value).toBe('°F')
  })
  scope.stop()
})

it('asks for the supported ranges only while a lookup is blocked or extrapolated', () => {
  const scope = effectScope()
  scope.run(() => {
    const context = reactive<PerformanceStepContext>({ ready: true, notReadyReason: '', profile: testPohAircraft(), category: 'Normal', revision: '', takeoff: { status: 'ready', massKg: 900, origin: 'M&B' }, landing: { status: 'ready', massKg: 900, origin: 'M&B' } })
    const step = usePerformanceStep(() => context)
    expect(step.rangeAttention.value).toBe(false)
    step.pa.method.value = 'direct'
    step.pa.direct.value = '1000'; step.temperature.value = '10'
    expect(step.rangeAttention.value).toBe(false)
    step.pa.direct.value = '2100'
    expect(step.rangeAttention.value).toBe(true)
    step.pa.direct.value = '9000'
    expect(step.rangeAttention.value).toBe(true)
    step.pa.direct.value = ''
    expect(step.rangeAttention.value).toBe(false)
    for (const profile of [{ ...testPohAircraft(), status: 'draft' as const }, { ...testPohAircraft(), performanceProfiles: [] }]) {
      context.profile = profile
      expect(step.rangeAttention.value).toBe(true)
    }
    expect(usePerformanceStep(() => context).rangeAttention.value).toBe(false)
  })
  scope.stop()
})

it('lists the saved runway obstacles on every flight from it without per-flight entry, and moves an earlier per-flight entry onto the runway', () => {
  const scope = effectScope()
  scope.run(() => {
    const runway = useManualRunwayStore(); runway.load()
    const context = reactive<PerformanceStepContext>({
      ready: true, notReadyReason: '', profile: testPohAircraft(), category: 'Normal', revision: '',
      takeoff: { status: 'ready', massKg: 900, origin: 'M&B' }, landing: { status: 'ready', massKg: 850, origin: 'M&B' },
    })
    const step = usePerformanceStep(() => context)
    const ids = () => step.presentation.value.notifications.map((n) => n.id)
    Object.assign(runway.draft, { icao: 'TEST', designator: '18', tora: '1000', toraUnit: 'm', lda: '900', ldaUnit: 'm', fieldElevation: '100', fieldElevationUnit: 'ft', surfaceType: 'paved', surfaceCondition: 'dry' })
    runway.addObstacle(); runway.addObstacle()
    Object.assign(runway.draft.obstacles[0]!, { description: 'Tree line', height: '50', heightUnit: 'ft', heightReference: 'aerodrome', distance: '600', distanceUnit: 'm' })
    Object.assign(runway.draft.obstacles[1]!, { description: 'Mast', height: '400', heightUnit: 'ft', heightReference: 'amsl', distance: '1200', distanceUnit: 'm' })
    // Unsaved obstacles are not used, like every other unsaved runway value.
    expect(step.runwayObstacles.value).toEqual([])
    expect(runway.save()).toBe(true)
    expect(step.runwayObstacles.value.map(item => item.description)).toEqual(['Tree line', 'Mast'])
    const inputs = step.presentation.value.inputs
    expect(inputs.find(row => row.label === 'Unverified obstacle 1')!.value).toBe('Tree line: 50 ft above aerodrome elevation, 600 m beyond the end of TORA')
    expect(inputs.find(row => row.label === 'Required geometric gradient 1')!.value).toBe('Approximately 2.540%')
    expect(inputs.find(row => row.label === 'Unverified obstacle 2')!.value).toContain('400 ft AMSL')
    expect(inputs.find(row => row.label === 'Required geometric gradient 2')!.value).toBe('Approximately 7.620%')
    expect(inputs.some(row => row.label === 'Unverified obstacle constraint')).toBe(false)
    expect(ids()).toContain('WARN-PF-001')
    expect(step.presentation.value.scope.join(' ')).toContain('clearance cannot be determined')

    // A new preparation (empty per-flight state) on the same runway still lists them.
    step.removeLegacyObstacle()
    expect(step.runwayObstacles.value).toHaveLength(2)

    // Earlier per-flight entry: one legacy row until saved to the runway.
    Object.assign(step.obstacle, { height: '30', heightUnit: 'ft', distance: '300', distanceUnit: 'm' })
    expect(step.legacyObstacle.value).not.toBeNull()
    expect(step.saveLegacyObstacleToRunway()).toBe(true)
    expect(step.legacyObstacle.value).toBeNull()
    expect(step.runwayObstacles.value).toHaveLength(3)
    expect(runway.current?.record.runway.obstacles?.[2]).toMatchObject({ height: { value: 30, unit: 'ft', reference: 'aerodrome' }, distance: { value: 300, unit: 'm' } })
  })
  scope.stop()
})

it('keeps an earlier per-flight obstacle until the runway can take it', () => {
  const scope = effectScope()
  scope.run(() => {
    useManualRunwayStore().load()
    const step = usePerformanceStep(() => ({ ready: true, notReadyReason: '', profile: testPohAircraft(), category: 'Normal', revision: '', takeoff: { status: 'ready', massKg: 900, origin: 'M&B' }, landing: { status: 'ready', massKg: 850, origin: 'M&B' } }))
    Object.assign(step.obstacle, { height: '30', distance: '300' })
    expect(step.saveLegacyObstacleToRunway()).toBe(false)
    expect(step.legacyObstacle.value).not.toBeNull()
    step.removeLegacyObstacle()
    expect(step.legacyObstacle.value).toBeNull()
  })
  scope.stop()
})
