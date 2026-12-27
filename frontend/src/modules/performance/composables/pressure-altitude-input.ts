import { computed, reactive, ref, watch } from 'vue'
import { formatWhen } from '@/shared/i18n/date-text'
import { describeSource, observationMisfit } from '@/modules/weather/plan-time'
import { useFlightPlanStore } from '@/modules/flight-plan/stores/flight-plan.store'
import { qnhWarning } from '@/core/logic/entry-checks'
import { convertQnhText, derivePressureAltitude, type PressureAltitudeDraft } from '@/core/logic/pressure-altitude'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import { useLoadedUnitPreferences } from '@/modules/performance/stores/unit-preferences.store'
import { plainCopy } from '@/shared/composables/useDemoScratch'
import { useWeatherInputsStore } from '@/modules/weather/stores/weather-inputs.store'
import { resolveQnh } from '@/core/logic/weather-inputs'
import { useRangeConfirmation } from './range-confirmation'
import { convertLengthText, isLengthUnit, type LengthUnit } from '@/core/logic/unit-preferences'
import { parseDecimalNumber } from '@/core/logic/decimal-text'
import { FT_TO_M } from '@/core/logic/unit-conversion-constants'
import { translate } from '@/shared/i18n/translate'
import type { MessageKey } from '@/shared/i18n/catalogue'

export type PressureAltitudeMethod = '' | 'direct' | 'qnh-elevation'
export type PressureAltitudeResolution =
  | { status: 'blocked'; message: string }
  // `value` is the unrounded ft text for the lookup; `entered` names what the pilot typed and in which unit.
  | { status: 'ready'; method: 'direct'; value: string; entered: string; displayFt: number | null }
  | { status: 'ready'; method: 'qnh-elevation'; value: number; displayFt: number }

type RunwayCopy = { text: string; unit: string; savedAt: string; label: string }

/**
 * Orchestrates the pilot's explicit pressure-altitude method. State lives in the
 * mounting view; only the raw entries are stored as a per-aircraft draft, so a derived
 * value is always recomputed from restored text and never restored itself. The formula and validation stay in the core.
 */
export function usePressureAltitudeInput(aircraftId: () => string | null = () => null) {
  const runway = useManualRunwayStore()
  if (!runway.loaded) runway.load()
  const units = useLoadedUnitPreferences()
  const weather = useWeatherInputsStore()

  const method = ref<PressureAltitudeMethod>('')
  // Kept while the derived method is active so switching back never overwrites it.
  const direct = ref('')
  const directUnit = ref<LengthUnit>(units.preferences.pressureAltitude)
  // Only units come from preferences; the numbers start blank every session.
  const draft = reactive<PressureAltitudeDraft>({
    qnh: '', qnhUnit: units.preferences.qnh, elevation: '', elevationUnit: units.preferences.fieldElevation,
  })
  const runwayCopy = ref<RunwayCopy | null>(null)
  /** Catalogue key of the notice, rendered by the component so it follows the language. */
  const notice = ref<MessageKey | null>(null)
  let copying = false

  // The QNH field is an override; blank means the shared Weather value is used, unit included.
  const qnhResolved = computed(() => {
    const entered = resolveQnh({ qnh: draft.qnh, qnhUnit: draft.qnhUnit }, weather.qnh)
    const metar = weather.currentMetar
    if (entered.source !== 'none' || !metar?.values.qnh || runway.current?.record.runway.icao !== metar.station) return entered
    return { value: { qnh: metar.values.qnh, qnhUnit: 'hPa' }, source: 'metar' as const, station: metar.station, time: metar.time }
  })
  // The departure's saved runway supplies the elevation; a typed elevation is an override.
  const departureElevation = computed(() => {
    const record = runway.current?.record
    return record ? { text: String(record.runway.fieldElevation.value), unit: record.runway.fieldElevation.unit as string, label: `${record.runway.aerodrome} ${record.runway.designator}` } : null
  })
  const fromDeparture = computed(() => !draft.elevation.trim() && departureElevation.value !== null)
  // With a departure and no explicit choice, pressure altitude derives from its QNH and elevation without any second input.
  const effectiveMethod = computed<PressureAltitudeMethod>(() => method.value || (departureElevation.value ? 'qnh-elevation' : ''))
  const effectiveDraft = computed<PressureAltitudeDraft>(() => ({
    ...draft,
    ...(fromDeparture.value ? { elevation: departureElevation.value!.text, elevationUnit: departureElevation.value!.unit } : {}),
    ...qnhResolved.value.value,
  }))
  const qnhProvenance = computed(() => {
    const { source } = qnhResolved.value
    if (source === 'manual') return translate('perf.prov.manual')
    if (source === 'metar' && qnhResolved.value.source === 'metar') return translate('perf.prov.metar', { station: qnhResolved.value.station, time: formatWhen(qnhResolved.value.time) }) + observationMisfit(qnhResolved.value.time, useFlightPlanStore().departureTime)
    if (source === 'none') return translate('perf.prov.noneQnh')
    return translate('perf.prov.weather', { source: describeSource(weather.sourceOf('qnh'), useFlightPlanStore().departureTime) ?? translate('perf.prov.manualEntry'), state: weather.sourceOf('qnh') ? translate(weather.verified.qnh ? 'perf.prov.verified' : 'perf.prov.unverified') : '' })
  })
  const derivation = computed(() => derivePressureAltitude(effectiveDraft.value))
  const copiedFromRunway = computed(() => runwayCopy.value !== null
    && draft.elevation === runwayCopy.value.text && draft.elevationUnit === runwayCopy.value.unit)
  const elevationProvenance = computed(() => fromDeparture.value
    ? translate('perf.prov.elevDeparture', { label: departureElevation.value!.label })
    : copiedFromRunway.value
    ? translate('perf.prov.elevCopied', { label: runwayCopy.value!.label })
    : translate('perf.prov.elevEntered'))
  const savedRunway = computed(() => runway.current?.record ?? null)

  function useRunwayElevation(): boolean {
    const record = savedRunway.value
    if (!record) return false
    const { aerodrome, designator, fieldElevation } = record.runway
    const copy = { text: String(fieldElevation.value), unit: fieldElevation.unit, savedAt: record.savedAt, label: `${aerodrome} ${designator}` }
    copying = true
    try {
      draft.elevation = copy.text
      draft.elevationUnit = copy.unit
    } finally {
      copying = false
    }
    runwayCopy.value = copy
    notice.value = null
    return true
  }

  // Changing the unit converts the same physical elevation; a converted copy keeps its runway provenance.
  watch(() => draft.elevationUnit, (to, from) => {
    if (copying || !isLengthUnit(from) || !isLengthUnit(to)) return
    const wasCopied = runwayCopy.value !== null && draft.elevation === runwayCopy.value.text && from === runwayCopy.value.unit
    const converted = convertLengthText(draft.elevation, from, to)
    if (converted === null) return
    draft.elevation = converted
    if (wasCopied) runwayCopy.value = { ...runwayCopy.value!, text: converted, unit: to }
  }, { flush: 'sync' })
  // Same for the directly entered pressure altitude; the draft restore sets the unit first and skips this.
  watch(directUnit, (to, from) => {
    if (copying) return
    const converted = convertLengthText(direct.value, from, to)
    if (converted !== null) direct.value = converted
  }, { flush: 'sync' })
  // Same for QNH: the entered pressure keeps its meaning when the unit changes.
  watch(() => draft.qnhUnit, (to, from) => {
    if (copying) return
    const converted = convertQnhText(draft.qnh, from, to)
    if (converted !== null) draft.qnh = converted
  }, { flush: 'sync' })
  // A preference change only sets the unit of a blank field; typed text is never converted.
  watch(() => units.preferences.pressureAltitude, (unit) => {
    if (direct.value.trim() === '') { copying = true; directUnit.value = unit; copying = false }
  }, { flush: 'sync' })
  watch(() => units.preferences.fieldElevation, (unit) => {
    if (draft.elevation.trim() === '') draft.elevationUnit = unit
  }, { flush: 'sync' })

  // A copied elevation belongs to exactly one saved runway declaration.
  watch(() => savedRunway.value?.savedAt ?? null, (savedAt) => {
    const copy = runwayCopy.value
    if (!copy || savedAt === copy.savedAt) return
    if (copiedFromRunway.value) {
      draft.elevation = ''
      draft.elevationUnit = units.preferences.fieldElevation
      notice.value = 'perf.pa.noticeEdited'
    }
    runwayCopy.value = null
  }, { flush: 'sync' })

  const resolution = computed<PressureAltitudeResolution>(() => {
    if (effectiveMethod.value === 'direct') {
      const entered = direct.value.trim()
      // Unparseable or ambiguous text is passed on unchanged so the lookup rejects it with its own message.
      const entry = parseDecimalNumber(entered, true)
      if (entry === null) return { status: 'ready', method: 'direct', value: direct.value, entered: `${entered} ${directUnit.value}`, displayFt: null }
      if (directUnit.value === 'ft') return { status: 'ready', method: 'direct', value: direct.value, entered: `${entered} ft`, displayFt: null }
      const ft = entry / FT_TO_M
      return { status: 'ready', method: 'direct', value: String(ft), entered: `${entered} m`, displayFt: Math.ceil(ft) }
    }
    if (effectiveMethod.value !== 'qnh-elevation') {
      return { status: 'blocked', message: translate('perf.pa.chooseSource') }
    }
    const result = derivation.value
    if (result.status !== 'valid') {
      return { status: 'blocked', message: translate('perf.pa.derivedUnavailable') }
    }
    return { status: 'ready', method: 'qnh-elevation', value: result.pressureAltitudeFt, displayFt: result.displayPressureAltitudeFt }
  })

  const warnings = computed(() => {
    const result = derivation.value
    const warning = effectiveMethod.value === 'qnh-elevation' && result.status === 'valid' ? qnhWarning(result.qnh.value, result.qnh.unit) : null
    return warning ? [warning] : []
  })

  const qnhConfirmation = useRangeConfirmation(() => {
    const result = derivation.value
    return effectiveMethod.value === 'qnh-elevation' && result.status === 'valid' && result.warnings.qnhOutsideAdvisoryRange
      ? JSON.stringify([aircraftId(), qnhResolved.value]) : null
  })

  /** Any change of method, source text, unit or provenance makes prior results stale. */
  const revision = computed(() => JSON.stringify([effectiveMethod.value, direct.value, directUnit.value, effectiveDraft.value, qnhResolved.value, copiedFromRunway.value, fromDeparture.value]))

  /** Plain copy of every pilot-entered field, for demo scratch restore. */
  function snapshot() {
    return plainCopy({ method: method.value, direct: direct.value, directUnit: directUnit.value, draft: { ...draft }, runwayCopy: runwayCopy.value, notice: notice.value })
  }
  /** Writes the copy back without the unit-change conversion running on it. */
  function restore(saved: ReturnType<typeof snapshot>): void {
    copying = true
    qnhConfirmation.clear()
    try {
      method.value = saved.method
      directUnit.value = saved.directUnit ?? 'ft'
      direct.value = saved.direct
      Object.assign(draft, saved.draft)
      // Provenance is only valid while it still names the current saved runway declaration.
      const stale = saved.runwayCopy !== null && saved.runwayCopy.savedAt !== savedRunway.value?.savedAt
      if (stale && draft.elevation === saved.runwayCopy!.text && draft.elevationUnit === saved.runwayCopy!.unit) {
        draft.elevation = ''
        draft.elevationUnit = units.preferences.fieldElevation
      }
      runwayCopy.value = stale ? null : saved.runwayCopy
      notice.value = stale ? 'perf.pa.noticeChanged' : (saved.notice as MessageKey | null)
    } finally {
      copying = false
    }
  }

  return {
    qnhResolved, warnings, qnhConfirmation, method, effectiveMethod, fromDeparture, departureElevation, direct, directUnit, draft, effectiveDraft, qnhProvenance, notice, derivation, savedRunway, copiedFromRunway, elevationProvenance, resolution, revision, useRunwayElevation, snapshot, restore }
}
