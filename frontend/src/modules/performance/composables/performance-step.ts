import { temperatureC, convertTemperatureText } from '@/core/logic/temperature'
import { rangeText } from '@/modules/weather/range-text'
import { formatWhen } from '@/shared/i18n/date-text'
import { describeSource, observationMisfit } from '@/modules/weather/plan-time'
import type { TemperatureUnit } from '@/core/domain/units'
import { computed, reactive, ref, shallowRef, watch } from 'vue'
import type { AircraftProfile } from '@/core/adapters/aircraft.schema'
import { assessCorrectionSources, OPERATIONS, profileFacts, type ManualConfiguration, type Operation, type RunwayFacts } from '@/core/logic/performance.correction-sources'
import type { ManualRunwayRecord } from '@/core/logic/manual-runway'
import type { MissingInput } from '@/core/logic/decision-view'
import { airacCyclesSinceSave, describeAiracAge, hasManualRunwayDraftContent, daysToDeclaredEffect, daysToDeclaredExpiry, runwayFreshness, validateManualRunway } from '@/core/logic/manual-runway'
import type { MessageKey } from '@/shared/i18n/catalogue'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import { useLoadedUnitPreferences } from '@/modules/performance/stores/unit-preferences.store'
import { plainCopy, useDemoScratch } from '@/shared/composables/useDemoScratch'
import { useWeatherInputsStore } from '@/modules/weather/stores/weather-inputs.store'
import { localDecimal } from '@/modules/weather/weather-text'
import { resolveScalar, resolveWind } from '@/core/logic/weather-inputs'
import type { LegWind } from '@/core/logic/wind-limits'
import { correctionWindComponents, runwayWindReferences, type WindComponentInput } from '@/core/logic/wind-components'
import { usePressureAltitudeInput } from './pressure-altitude-input'
import { useRangeConfirmation } from './range-confirmation'
import { temperatureWarning } from '@/core/logic/entry-checks'
import { assessPerformance, inspectTables, parseLookupNumber, type MassSource, type PerformanceAssessment } from '../services/poh-inspection'
import { OPERATION_LABELS, surfaceTypeLabel, conditionLabel } from '../services/correction-source-messages'
import { formatNumber as formatLocalised, translate } from '@/shared/i18n/translate'
import { useLocale } from '@/shared/i18n/locale'
import { notificationText } from '@/shared/i18n/notification-text'
import { localizeCoreText } from '../services/core-text'
import { defaultSafetyFactors, emptyCorrectionInputs, presentCorrectedOperation, type CorrectedOperationPresentation } from '../services/corrected-distances'
import { describeAssumedConditions } from '../services/assumed-conditions'
import { assessObstacle, describeObstacle, describeRunwayObstacle, emptyObstacleInput, obstacleDistanceBasis, obstacleRowLabel } from '../services/obstacle-constraint'
import type { TakeoffClimbConditions } from '../services/obstacle-climb'
import { useFlightPlanStore } from '@/modules/flight-plan/stores/flight-plan.store'
import { availableDistancesM, legPlace, resolveDestinationLeg, type DestinationLeg } from '../services/destination-leg'
import { rejectedPerformanceEntries } from '../services/performance-input-validation'
import { useValidationNotification, type RejectedField } from '@/shared/composables/useValidationNotification'
import { presentOperationalAssessment, presentPerformance, SHOWN_WITH_VALUE_IDS, type PerformancePresentation, type RunwayPresentation } from '../services/performance-presentation'

/** Everything outside this step that a result depends on. */
export type PerformanceStepContext = {
  /** Fleet loaded and no selection awaiting acknowledgement. */
  revision?: string
  ready: boolean
  notReadyReason: string
  profile: AircraftProfile | null
  category: string | null
  takeoff: MassSource
  landing: MassSource
  /** Mass on arrival at a planned alternate; absent without one. */
  alternateLanding?: MassSource
}

/** Landing at the planned alternate: its own conditions and the mass on arrival there. */
export type AlternateLanding = {
  place: string
  /** The wind component along this runway, negative for a tailwind; null while it cannot be derived. */
  headwindKt: number | null
  /** LDA of the alternate runway, rounded down like the runway display. */
  ldaM: number | null
  /** Set when mass or an alternate input is not available: the one input that would supply it. */
  missing: { label: string; anchor: string; runway?: ManualRunwayRecord } | null
  /** True when only the mass on arrival is missing; the caller names the entry that supplies it. */
  massMissing: boolean
  corrected: CorrectedOperationPresentation | null
  /** The wind component and slope its calculation assumed. */
  conditions?: string | null
}

/** The takeoff on a saved departure direction other than the planned one, without any typed override. */
export type OtherDepartureTakeoff = {
  record: ManualRunwayRecord
  /** "EDXA 08". */
  place: string
  /** The wind component along this runway, negative for a tailwind; null while it cannot be derived. */
  headwindKt: number | null
  available: ReturnType<typeof availableDistancesM>
  /** The one input this direction lacks beyond the mass, pressure altitude and temperature all directions share. */
  missing: MissingInput | null
  corrected: CorrectedOperationPresentation | null
  climbConditions: TakeoffClimbConditions | null
  /** The wind component and slope its calculation assumed. */
  conditions: string | null
}

type ComputedResult = {
  key: string; assessment: PerformanceAssessment; basis: string
  /** Conditions of a landing at another aerodrome. */
  landingBasis?: { place: string; conditions: { pressureAltitudeFt: number; temperatureC: number }; pressureAltitude: string; temperature: string }
}

/**
 * One Performance step: session-only conditions, live calculation and a typed
 * presentation. A result is shown only while its input key equals the current
 * key, so a changed profile, category, mass, runway, condition or unit preference
 * can never display an older result.
 */
export function usePerformanceStep(context: () => PerformanceStepContext,
  /** Rejected entries owned by the mounting view, published with the step's own. */
  viewRejected: () => readonly RejectedField[] = () => [],
  windInput: () => WindComponentInput = () => ({ runwayHeading: '', windDirection: '', windSpeed: '', unit: 'kt' }),
  /** Flight Prep only: landing then uses the Flight section's destination when the flight is not local. */
  options: { destinationLeg?: boolean } = {}) {
  const ctx = computed(context)
  const { locale } = useLocale()
  const pa = usePressureAltitudeInput(() => ctx.value.profile?.id ?? null)
  const runway = useManualRunwayStore()
  const units = useLoadedUnitPreferences()
  const weather = useWeatherInputsStore()
  // The field is an override; blank means the shared Weather temperature is used.
  const temperature = ref('')
  const temperatureUnit = ref<TemperatureUnit>(units.preferences.temperature)
  watch(() => units.preferences.temperature, (unit) => {
    if (temperature.value.trim() === '') temperatureUnit.value = unit
  }, { flush: 'sync' })
  function setTemperatureUnit(unit: TemperatureUnit): void {
    const converted = convertTemperatureText(temperature.value, temperatureUnit.value, unit)
    temperatureUnit.value = unit
    if (converted !== null) temperature.value = converted
  }
  const temperatureResolved = computed(() => {
    const entered = resolveScalar(temperature.value, weather.temperature)
    const metar = weather.currentMetar
    if (entered.source !== 'none' || !metar?.values.temperature || runway.current?.record.runway.icao !== metar.station) return { ...entered, unit: entered.source === 'weather' ? weather.temperatureUnit : temperatureUnit.value }
    return { value: metar.values.temperature, unit: '°C' as const, source: 'metar' as const, station: metar.station, time: metar.time }
  })
  const temperatureProvenance = computed(() => {
    const { source } = temperatureResolved.value
    if (source === 'manual') return translate('perf.prov.manual')
    if (source === 'metar' && temperatureResolved.value.source === 'metar') return translate('perf.prov.metar', { station: temperatureResolved.value.station, time: formatWhen(temperatureResolved.value.time) }) + observationMisfit(temperatureResolved.value.time, useFlightPlanStore().departureTime)
    if (source === 'none') return translate('perf.prov.noneTemperature')
    return translate('perf.prov.weather', { source: describeSource(weather.sourceOf('temperature'), useFlightPlanStore().departureTime) ?? translate('perf.prov.manualEntry'), state: weather.sourceOf('temperature') ? translate(weather.verified.temperature ? 'perf.prov.verified' : 'perf.prov.unverified') : '' })
  })
  // Only a valid, explicitly entered value is judged; blank or invalid text keeps the existing input validation.
  const temperatureWarnings = computed(() => {
    const value = parseLookupNumber(temperatureResolved.value.value)
    const warning = value === null ? null : temperatureWarning(value, temperatureResolved.value.unit)
    return warning ? [warning] : []
  })
  const temperatureConfirmation = useRangeConfirmation(() => temperatureWarnings.value.length
    ? JSON.stringify([ctx.value.profile?.id ?? null, temperatureResolved.value]) : null)
  const corrections = reactive(emptyCorrectionInputs())
  const flightPlan = options.destinationLeg ? useFlightPlanStore() : null
  /** Landing at another aerodrome: its runway, elevation, QNH, temperature and wind; null for a local flight. */
  const destinationLeg = computed<DestinationLeg | null>(() => {
    if (!flightPlan || flightPlan.local || runway.storageError) return null
    const record = flightPlan.destination
    if (!record) return null
    const store = flightPlan.weatherOf('destination')
    return resolveDestinationLeg(record, {
      qnh: store.qnh, temperature: store.temperature, temperatureUnit: store.temperatureUnit, wind: store.wind, windReference: store.effectiveWindReference, otherWinds: store.otherWinds, gustRetrieved: !!store.windFieldSource('gustSpeed'),
    })
  })
  /** The planned alternate with its own saved runway, QNH, temperature and wind; null without one. */
  const alternateLeg = computed<DestinationLeg | null>(() => {
    if (!flightPlan || runway.storageError) return null
    const record = flightPlan.alternate
    if (!record) return null
    const store = flightPlan.weatherOf('alternate')
    return resolveDestinationLeg(record, {
      qnh: store.qnh, temperature: store.temperature, temperatureUnit: store.temperatureUnit, wind: store.wind, windReference: store.effectiveWindReference, otherWinds: store.otherWinds, gustRetrieved: !!store.windFieldSource('gustSpeed'),
    }, 'alternate')
  })
  /** Destination and alternate winds for the aircraft's wind limits; a local flight lands where the departure wind applies. */
  const windLimitLegs = computed<LegWind[]>(() => {
    if (!flightPlan || runway.storageError) return []
    const legs: LegWind[] = []
    const add = (role: LegWind['role'], leg: DestinationLeg | null, ref: { aerodrome: string; designator: string } | null) => legs.push({
      role, place: leg?.place ?? (ref ? `${ref.aerodrome} ${ref.designator}` : ''), input: leg?.windInput ?? null, gustSource: leg?.gustSource ?? 'pilot',
    })
    if (!flightPlan.local) add('destination', destinationLeg.value, flightPlan.destinationRef)
    if (flightPlan.alternateRef) add('alternate', alternateLeg.value, flightPlan.alternateRef)
    return legs
  })
  /** Set when the flight is not local but no destination is chosen: landing must not silently use the departure. */
  const destinationUnset = computed(() => !!flightPlan && !flightPlan.local && !destinationLeg.value)
  const departureRecord = computed(() => !runway.storageError ? runway.current?.record ?? null : null)
  /** The aerodrome and runway an operation is calculated for. */
  const legRecord = (operation: Operation) => operation === 'landing' && destinationLeg.value ? destinationLeg.value.record : departureRecord.value
  const places = computed(() => destinationLeg.value && departureRecord.value ? { takeoff: legPlace(departureRecord.value), landing: destinationLeg.value.place } : undefined)
  /** The one departure wind entry, resolved against a saved direction of the departure. */
  const departureWindOn = (saved: ManualRunwayRecord['runway'] | undefined, typedHeading: string) => {
    const input = windInput()
    const entered = resolveWind({ ...input, gustSpeed: input.gustSpeed ?? '' }, weather.wind)
    const metar = weather.currentMetarWind
    const fallback = entered.source === 'none' && metar && saved?.icao === metar.station ? metar : null
    const wind = fallback ? { windDirection: fallback.wind.direction, windSpeed: fallback.wind.speed, unit: fallback.wind.unit, gustSpeed: input.gustSpeed?.trim() || fallback.wind.gust || '', directionRange: fallback.wind.range } : entered.value
    const retrieved = !!fallback || (entered.source === 'weather' && !!weather.windFieldSource('windDirection'))
    return correctionWindComponents({ ...wind, runwayHeading: typedHeading || (saved?.heading === undefined ? '' : String(saved.heading)), ...(saved ? runwayWindReferences(saved) : {}), ...(typedHeading ? { runwayReference: 'not-stated' as const } : {}), windReference: retrieved ? 'true' : weather.windReference, ...(entered.source === 'weather' ? { otherWinds: weather.otherWinds } : {}) })
  }
  const derivedWind = computed(() => departureWindOn(!runway.storageError ? runway.current?.record.runway : undefined, windInput().runwayHeading.trim()))
  const legWind = (operation: Operation) => operation === 'landing' && destinationLeg.value ? destinationLeg.value.wind : derivedWind.value
  const effectiveHeadwind = (operation: Operation) => {
    const wind = legWind(operation)
    return corrections[operation].headwind.trim() || (wind.status === 'valid' ? String(wind.headwind) : '')
  }
  /** Names the aerodrome whose stored variation a wind component needs, or null when nothing is missing. */
  const missingVariationOf = (operation: Operation): string | null => {
    if (legWind(operation).status !== 'missing-variation') return null
    return legRecord(operation)?.runway.aerodrome ?? null
  }
  const windDescription = (operation: Operation) => {
    const wind = legWind(operation)
    const where = operation === 'landing' && destinationLeg.value ? translate('perf.wind.destination', { place: destinationLeg.value.place }) : ''
    const override = corrections[operation].headwind.trim()
    const plain = (value: number) => formatLocalised(value, { maximumFractionDigits: 20 })
    const crosswind = wind.status === 'valid' ? translate(override ? 'perf.wind.crosswindDerivedPart' : 'perf.wind.crosswindPart', { value: plain(wind.crosswind), bounded: wind.bounded ? translate('perf.wind.boundedPart', { bound: plain(wind.bound) }) : '' }) : ''
    if (override) return translate('perf.wind.override', { value: override, crosswind, where })
    if (wind.status === 'missing-variation') return `${translate('perf.wind.missingVariation', { aerodrome: missingVariationOf(operation) ?? translate('perf.wind.theAerodrome') })}${where}`
    if (wind.status !== 'valid') return translate('perf.common.notEntered')
    return translate('perf.wind.derived', { value: `${translate(wind.headwind >= 0 ? 'perf.wind.headwindWord' : 'perf.wind.tailwindWord')} ${plain(Math.abs(wind.headwind))}`, crosswind, derived: wind.bounded ? '' : translate('perf.wind.derivedFrom'), where }) + (wind.range ? ` (${rangeText(wind.range)})` : '')
  }
  // A saved slope counts as entered, 0 % included; a typed value overrides it.
  const declaredSlopeOf = (operation: Operation, record = legRecord(operation)) => {
    const slope = record?.runway.slope
    return slope ? { text: `${slope.direction === 'down' && slope.percent > 0 ? '-' : ''}${slope.percent}`, label: slope.percent === 0 ? translate('perf.step.slopeLevel') : `${localDecimal(slope.percent)} % ${translate(slope.direction === 'up' ? 'bp.ap.up' : 'bp.ap.down')}` } : null
  }
  const declaredSlopes = computed(() => ({ takeoff: declaredSlopeOf('takeoff'), landing: declaredSlopeOf('landing') }))
  const declaredSlope = computed(() => declaredSlopes.value.takeoff ?? declaredSlopes.value.landing)
  const effectiveSlope = (operation: Operation) => corrections[operation].slope.trim() || declaredSlopes.value[operation]?.text || ''
  const safetyFactors = reactive(defaultSafetyFactors())
  const obstacle = reactive(emptyObstacleInput(units.preferences))
  // A preference (or a cleared entry) sets only the unit of an empty field; typed text keeps its unit.
  function applyObstacleUnits(): void {
    if (obstacle.height.trim() === '') obstacle.heightUnit = units.preferences.fieldElevation
    if (obstacle.distance.trim() === '') obstacle.distanceUnit = units.preferences.runwayDistance
  }
  watch(() => [units.preferences.fieldElevation, units.preferences.runwayDistance, obstacle.height.trim() === '', obstacle.distance.trim() === ''], applyObstacleUnits, { flush: 'sync' })
  const obstacleAssessment = computed(() => assessObstacle(obstacle))
  // Obstacles belong to the saved runway; only the declaration that matches the form is used, like every other runway value.
  const runwayObstacles = computed(() => {
    const declared = !runway.storageError && runway.current ? runway.current.record.runway : null
    if (!declared?.obstacles) return []
    const basis = obstacleDistanceBasis(declared)
    return declared.obstacles.map((item, index) => ({
      id: item.id, raw: item, description: item.description, label: obstacleRowLabel(index),
      text: describeRunwayObstacle(item, basis),
    }))
  })
  /** The takeoff mass, conditions and wind component of the distance calculation; null until all are known. */
  const takeoffClimbConditions = computed<TakeoffClimbConditions | null>(() => {
    const assessment = current.value?.assessment
    const { takeoff } = ctx.value
    if (assessment?.status !== 'assessed' || takeoff.status !== 'ready') return null
    const headwindKt = parseLookupNumber(effectiveHeadwind('takeoff'))
    return headwindKt === null ? null : { massKg: takeoff.massKg, ...assessment.conditions, headwindKt }
  })

  /** The earlier per-flight entry stays as one row until it is saved to the runway or removed. */
  const legacyObstacle = computed(() => obstacleAssessment.value.status === 'none' ? null : { assessment: obstacleAssessment.value, text: describeObstacle(obstacleAssessment.value) })
  function removeLegacyObstacle(): void { obstacle.height = ''; obstacle.distance = '' }
  /** Moves the earlier entry onto the saved runway; false leaves both unchanged. */
  function saveLegacyObstacleToRunway(): boolean {
    const assessment = obstacleAssessment.value
    if (assessment.status !== 'active' || !runway.current) return false
    const saved = runway.appendObstacleAndSave({
      description: translate('perf.step.earlierObstacle'), height: String(assessment.height), heightUnit: assessment.heightUnit, heightReference: 'aerodrome',
      distance: String(assessment.distance), distanceUnit: assessment.distanceUnit, source: '',
    })
    if (saved) removeLegacyObstacle()
    return saved
  }
  const manualConfiguration = ref<ManualConfiguration>('')
  watch(() => JSON.stringify(ctx.value.profile), () => { manualConfiguration.value = '' }, { flush: 'sync' })

  useDemoScratch(
    () => plainCopy({ pa: pa.snapshot(), temperature: temperature.value, temperatureUnit: temperatureUnit.value, corrections, safetyFactors, obstacle, manualConfiguration: manualConfiguration.value }),
    (saved) => {
      pa.restore(saved.pa)
      temperatureConfirmation.clear()
      temperature.value = saved.temperature
      temperatureUnit.value = saved.temperatureUnit
      Object.assign(corrections, saved.corrections)
      Object.assign(safetyFactors, saved.safetyFactors)
      Object.assign(obstacle, saved.obstacle)
      manualConfiguration.value = saved.manualConfiguration
    },
  )

  const profileKey = computed(() => JSON.stringify(ctx.value.profile))
  const inputKey = computed(() => JSON.stringify([
    ctx.value.revision, ctx.value.ready, profileKey.value, ctx.value.category, ctx.value.takeoff, ctx.value.landing,
    pa.revision.value, temperatureResolved.value, derivedWind.value, corrections, safetyFactors, obstacle, units.preferences, manualConfiguration.value,
    runway.saved, runway.draft, runway.storageError, runway.hasUnsavedChanges, runway.assessmentDate, runway.today, runway.automaticDate,
    destinationLeg.value, destinationUnset.value, alternateLeg.value, ctx.value.alternateLanding,
  ]))
  // A pilot-derived factor belongs only to the exact conditions for which it was entered.
  for (const operation of OPERATIONS) {
    watch(() => JSON.stringify([ctx.value, pa.revision.value, temperatureResolved.value, effectiveHeadwind(operation), effectiveSlope(operation), runway.saved, runway.draft, manualConfiguration.value, destinationLeg.value?.record]), () => {
      corrections[operation].windFactor = ''
      corrections[operation].windAddend = ''
      corrections[operation].windSource = ''
      corrections[operation].surfaceFactor = ''
      corrections[operation].surfaceAddend = ''
      corrections[operation].surfaceSource = ''
      corrections[operation].slopeFactor = ''
      corrections[operation].slopeAddend = ''
      corrections[operation].slopeSource = ''
    }, { flush: 'sync' })
  }
  const result = shallowRef<ComputedResult | null>(null)
  // Bound to the exact input key: any later input, profile, mass or runway change leaves the key behind.
  const acknowledgedKey = ref<string | null>(null)
  // Forget it on any change, so returning to an earlier input never restores an old acknowledgment.
  watch(inputKey, () => { acknowledgedKey.value = null }, { flush: 'sync' })
  const extrapolationAcknowledged = computed({
    get: () => acknowledgedKey.value === inputKey.value,
    set: (value: boolean) => { acknowledgedKey.value = value ? inputKey.value : null },
  })
  const current = computed(() => result.value?.key === inputKey.value ? result.value : null)
  const tables = computed(() => ctx.value.profile ? inspectTables(ctx.value.profile) : null)
  // 'input' and 'profile' mean no lookup was attempted yet.
  const rangeAttention = computed(() => {
    const assessment = current.value?.assessment
    if (assessment?.status === 'blocked') return assessment.reason === 'draft' || assessment.reason === 'tables'
    return !!assessment && [assessment.takeoff, assessment.landing].some(group =>
      group.status === 'success' ? group.extrapolated : group.massKg !== null)
  })

  function compute(): void {
    const key = inputKey.value
    const { ready, notReadyReason, profile, takeoff, landing } = ctx.value
    const block = (reason: 'profile' | 'input', message: string) => {
      result.value = { key, assessment: { status: 'blocked', reason, message }, basis: '' }
    }
    if (!ready) return block('profile', notReadyReason)
    if (!profile) return block('profile', translate('perf.step.selectBeforeCompute'))
    const resolved = pa.resolution.value
    if (resolved.status === 'blocked') return block('input', resolved.message)
    const now = new Date()
    let assessment = assessPerformance(profile, { takeoff, landing, pressureAltitude: resolved.value, temperature: (() => { const n = parseLookupNumber(temperatureResolved.value.value); return n === null ? temperatureResolved.value.value : String(temperatureC(n, temperatureResolved.value.unit)) })() }, now)
    let landingBasis: ComputedResult['landingBasis']
    if (assessment.status === 'assessed' && (destinationLeg.value || destinationUnset.value)) {
      // Landing is a separate leg: its own conditions, or a named reason; takeoff keeps the departure result.
      const leg = destinationLeg.value
      const blockLanding = (message: string): void => {
        assessment = { ...(assessment as Extract<typeof assessment, { status: 'assessed' }>), landing: { status: 'blocked', massKg: null, reason: 'mass', message } }
      }
      if (!leg) blockLanding(translate('perf.step.landingChooseDestination'))
      else if (leg.pressureAltitude.status === 'missing') blockLanding(leg.pressureAltitude.message)
      else if (leg.temperature.status === 'missing') blockLanding(leg.temperature.message)
      else {
        const landed = assessPerformance(profile, { takeoff: { status: 'unavailable', reason: '' }, landing, pressureAltitude: String(leg.pressureAltitude.ft), temperature: String(leg.temperature.c) }, now)
        if (landed.status === 'assessed') {
          assessment = { ...assessment, landing: landed.landing }
          landingBasis = { place: leg.place, conditions: landed.conditions, pressureAltitude: leg.pressureAltitude.basis, temperature: leg.temperature.text }
        } else blockLanding(landed.message)
      }
    }
    const basis = resolved.method === 'direct'
      ? translate('perf.step.basisDirect', { entered: resolved.entered, rounded: resolved.displayFt === null ? '' : translate('perf.step.basisRounded', { ft: formatLocalised(resolved.displayFt) }) })
      : translate('perf.step.basisDerived', { ft: formatLocalised(resolved.displayFt) })
    result.value = { key, assessment, basis, landingBasis }
  }

  // Synchronous recomputation also covers incomplete edits before a native print event.
  watch(inputKey, compute, { flush: 'sync', immediate: true })
  // Messages inside the result are written in the chosen language, so a switch recomputes them without touching the key.
  watch(locale, compute, { flush: 'sync' })

  const runwayPresentation = computed<RunwayPresentation>(() => {
    if (runway.storageError) return { status: 'unavailable', reason: runway.storageError }
    const declared = runway.current
    const unknown = () => translate('perf.common.unknown')
    const plain = (value: number) => formatLocalised(value, { maximumFractionDigits: 20 })
    const freshness = (value: ReturnType<typeof runwayFreshness>) => translate(`perf.fresh.${value}` as MessageKey)
    if (!declared) {
      const reason = translate(runway.hasUnsavedChanges ? 'perf.rwy.unsaved' : 'perf.rwy.none')
      const { effectiveDate, expiryDate, source } = runway.draft
      if (!runway.hasUnsavedChanges && !hasManualRunwayDraftContent(runway.draft)) return { status: 'unavailable', reason }
      const selected = runwayFreshness(runway.draft, runway.assessmentDate)
      const device = runwayFreshness(runway.draft, runway.today)
      const validation = validateManualRunway(runway.draft)
      const dateError = validation.status === 'invalid' ? validation.errors.effectiveDate || validation.errors.expiryDate : undefined
      return { status: 'unavailable', reason: `${reason} ${translate('perf.rwy.unsavedDetail', {
        source: source.trim() || unknown(), effective: effectiveDate ? formatWhen(effectiveDate) : unknown(), expiry: expiryDate ? formatWhen(expiryDate) : unknown(),
        date: formatWhen(runway.assessmentDate) || translate('perf.rwy.invalidDate'), selected: freshness(selected), today: formatWhen(runway.today), device: freshness(device),
      })}${dateError ? ` ${translate('perf.rwy.dateUnavailable', { error: dateError })}` : ''}${!runway.automaticDate && selected !== device ? ` ${translate('perf.rwy.datesDiffer')}` : ''} ${translate('perf.rwy.pilotDeclared')}` }
    }
    const { aerodrome, airportName, designator, heading, tora, lda, toda, asda, slope, fieldElevation, surface, source, effectiveDate, expiryDate } = declared.record.runway
    const dateChecksDiffer = !runway.automaticDate && runwayFreshness(declared.record.runway, runway.assessmentDate) !== runwayFreshness(declared.record.runway, runway.today)
    const condition = conditionLabel(surface.condition)
    const elevationOther = fieldElevation.unit === 'ft' ? `${declared.display.fieldElevationM} m` : `${declared.display.fieldElevationFt} ft`
    const days = (value: number | null) => (value === null ? unknown() : String(value))
    const L = (key: MessageKey) => translate(key)
    return {
      status: 'declared',
      ...(runway.verification.state === 'verified' ? { verifiedAt: runway.verification.verifiedAt } : {}),
      label: translate('perf.rwy.label', { aerodrome: `${aerodrome}${airportName && airportName !== aerodrome ? ` (${airportName})` : ''}`, designator }),
      rows: [
        ...(heading ? [{ label: L('perf.rwy.heading'), verified: runway.isFieldVerified('heading'), value: `${heading}°` }] : []),
        { label: 'TORA', verified: runway.isFieldVerified('tora'), value: `${plain(tora.value)} ${tora.unit} (${declared.display.toraM} m)` },
        { label: 'LDA', verified: runway.isFieldVerified('lda'), value: `${plain(lda.value)} ${lda.unit} (${declared.display.ldaM} m)` },
        ...(toda ? [{ label: 'TODA', verified: runway.isFieldVerified('toda'), value: `${plain(toda.value)} ${toda.unit} (${declared.display.todaM} m)` }] : []),
        ...(asda ? [{ label: L('perf.rwy.asda'), verified: runway.isFieldVerified('asda'), value: `${plain(asda.value)} ${asda.unit}` }] : []),
        ...(slope ? [{ label: L('perf.rwy.slope'), verified: runway.isFieldVerified('slope'), value: translate('perf.rwy.slopeValue', { percent: plain(slope.percent), direction: slope.direction }) }] : []),
        { label: L('perf.rwy.elevation'), verified: runway.isFieldVerified('fieldElevation'), value: `${plain(fieldElevation.value)} ${fieldElevation.unit} (${elevationOther})` },
        { label: L('perf.rwy.sourceRef'), value: translate('perf.rwy.sourceValue', { source: source ?? unknown() }) },
        { label: L('perf.rwy.verification'), value: runway.verification.state === 'verified' ? translate('perf.rwy.verifiedOn', { at: formatWhen(runway.verification.verifiedAt) }) : runway.verification.state === 'expired' ? translate('perf.rwy.expiredVerif', { at: formatWhen(runway.verification.verifiedAt) }) : L('perf.rwy.notVerified') },
        { label: L('perf.rwy.effective'), value: effectiveDate ? formatWhen(effectiveDate) : unknown() },
        { label: L('perf.rwy.expiry'), value: expiryDate ? formatWhen(expiryDate) : unknown() },
        { label: L('perf.rwy.dateCheck'), value: translate('perf.rwy.dateCheckValue', { date: formatWhen(runway.assessmentDate) || translate('perf.rwy.invalidDate'), state: freshness(runwayFreshness(declared.record.runway, runway.assessmentDate)) }) },
        ...(!runway.automaticDate ? [{ label: L('perf.rwy.deviceCheck'), value: translate('perf.rwy.deviceCheckValue', { date: formatWhen(runway.today), state: freshness(runwayFreshness(declared.record.runway, runway.today)) }) }] : []),
        { label: L('perf.rwy.airac'), value: localizeCoreText(describeAiracAge(airacCyclesSinceSave(declared.record.savedAt, runway.assessmentDate))) },
        { label: L('perf.rwy.daysEffect'), value: days(daysToDeclaredEffect(declared.record.runway, runway.assessmentDate)) },
        { label: L('perf.rwy.daysExpiry'), value: days(daysToDeclaredExpiry(declared.record.runway, runway.assessmentDate)) },
        ...(!runway.automaticDate ? [
          { label: L('perf.rwy.deviceDaysEffect'), value: days(daysToDeclaredEffect(declared.record.runway, runway.today)) },
          { label: L('perf.rwy.deviceDaysExpiry'), value: days(daysToDeclaredExpiry(declared.record.runway, runway.today)) },
        ] : []),
        { label: L('perf.rwy.surface'), verified: runway.isFieldVerified('surface'), value: `${surfaceTypeLabel(surface.type)} · ${condition}${surface.snowType === undefined ? '' : ` · ${translate('perf.rwy.snowType', { type: translate(surface.snowType === 'powder' ? 'perf.snow.powder' : 'perf.snow.normal') })}`}${surface.depthCm === undefined ? '' : ` · ${translate('perf.rwy.depth', { depth: plain(surface.depthCm) })}`}${surface.dampConfirmed ? ` · ${translate('perf.rwy.damp')}` : ''}` },
      ],
      note: `${translate('perf.rwy.noteUser')} ${translate(runway.automaticDate ? 'perf.rwy.noteAuto' : 'perf.rwy.noteManual')} ${dateChecksDiffer ? `${translate('perf.rwy.datesDiffer')} ` : ''}${translate('perf.rwy.noteNotam')}`,
    }
  })

  const factsOf = (operation: Operation, leg = legRecord(operation)): RunwayFacts | null => {
    const record = leg
    return record ? { label: `${record.runway.aerodrome} ${record.runway.designator}`, surface: record.runway.surface } : null
  }
  const runwayFacts = computed<RunwayFacts | null>(() => factsOf('takeoff'))
  const landingFacts = computed<RunwayFacts | null>(() => factsOf('landing'))
  const availableOf = (operation: Operation) => { const record = legRecord(operation); return record ? availableDistancesM(record) : null }
  const availableM = computed(() => availableOf('takeoff'))
  const landingAvailableM = computed(() => availableOf('landing'))
  const sourcesOf = (facts: RunwayFacts | null) => ctx.value.ready && ctx.value.profile
    ? assessCorrectionSources({ ...profileFacts(ctx.value.profile, tables.value?.status === 'ready'), manualConfiguration: manualConfiguration.value }, facts) : null
  const sources = computed(() => sourcesOf(runwayFacts.value))
  const landingSources = computed(() => destinationLeg.value ? sourcesOf(landingFacts.value) : sources.value)
  /** The first condition a landing direction still needs, whatever the loading. */
  function openLandingInput(leg: DestinationLeg, role: 'destination' | 'alternate'): AlternateLanding['missing'] {
    if (leg.pressureAltitude.status === 'missing') return { label: `${role} QNH`, anchor: `weather-${role}-qnh` }
    if (leg.temperature.status === 'missing') return { label: `${role} temperature`, anchor: `weather-${role}-temperature` }
    if (leg.wind.status === 'missing-variation') return { label: `magnetic variation of ${leg.record.runway.aerodrome}`, anchor: 'manual-runway-variation', runway: leg.record }
    if (leg.wind.status !== 'valid') return { label: `${role} wind and runway heading`, anchor: `weather-${role}-wind-direction` }
    return declaredSlopeOf('landing', leg.record) ? null : { label: `declared slope of the ${role} runway`, anchor: `flight-${role}` }
  }
  /** Landing on one runway direction with its own conditions, wind component, declared slope and LDA. */
  function landingAt(leg: DestinationLeg, role: 'destination' | 'alternate', mass: MassSource | undefined, extrapolationAccepted: boolean): AlternateLanding {
    const { profile, ready } = ctx.value
    const place = leg.place
    const available = availableDistancesM(leg.record)
    const base = { place, headwindKt: leg.wind.status === 'valid' ? leg.wind.headwind : null, ldaM: available?.lda ?? null, corrected: null, massMissing: false }
    const missing = (label: string, anchor: string): AlternateLanding => ({ ...base, missing: { label, anchor } })
    if (!ready || !profile) return { ...base, missing: null, massMissing: true }
    if (!mass || mass.status !== 'ready') return { ...base, missing: null, massMissing: true }
    const open = openLandingInput(leg, role)
    if (open || leg.pressureAltitude.status !== 'ready' || leg.temperature.status !== 'ready' || leg.wind.status !== 'valid') return { ...base, missing: open }
    const slope = declaredSlopeOf('landing', leg.record)!
    const assessed = assessPerformance(profile, { takeoff: { status: 'unavailable', reason: '' }, landing: mass, pressureAltitude: String(leg.pressureAltitude.ft), temperature: String(leg.temperature.c) }, new Date())
    if (assessed.status !== 'assessed') return missing('aircraft performance data', 'prep-card-performance')
    const group = assessed.landing
    if (group.status !== 'success' || (group.extrapolated && !extrapolationAccepted)) return missing(`${role} conditions inside the POH table range`, `weather-${role}-qnh`)
    const facts = factsOf('landing', leg.record)
    const corrected = presentCorrectedOperation('landing', group, sourcesOf(facts), facts, { ...emptyCorrectionInputs().landing, headwind: String(leg.wind.headwind), slope: slope.text }, available, safetyFactors.landing, units.preferences.runwayDistance, place)
    const conditions = describeAssumedConditions({
      headwind: String(leg.wind.headwind), slope: slope.text, wind: leg.wind, override: false,
      uncredited: corrected.status === 'applied' ? corrected.comparison.uncredited : [],
    })
    return { ...base, missing: null, corrected, conditions }
  }
  /** An extrapolated alternate result needs the pilot's acknowledgment, which the alternate has no place for: it is withheld. */
  const alternateLanding = computed<AlternateLanding | null>(() => alternateLeg.value
    ? landingAt(alternateLeg.value, 'alternate', ctx.value.alternateLanding, false) : null)
  const otherLegs = (role: 'destination' | 'alternate') => {
    if (!flightPlan || runway.storageError) return []
    const store = flightPlan.weatherOf(role)
    const weatherOfLeg = { qnh: store.qnh, temperature: store.temperature, temperatureUnit: store.temperatureUnit, wind: store.wind, windReference: store.effectiveWindReference, otherWinds: store.otherWinds, gustRetrieved: !!store.windFieldSource('gustSpeed') }
    return (role === 'destination' ? flightPlan.destinationOthers : flightPlan.alternateOthers).map(record => resolveDestinationLeg(record, weatherOfLeg, role))
  }
  /** The destination's other runway directions; the selected one is the Performance step's own landing. */
  const otherDestinationLegs = computed(() => otherLegs('destination'))
  const otherAlternateLegs = computed(() => otherLegs('alternate'))
  // Mass, pressure altitude and temperature are the same on every direction, so one acknowledgment covers them.
  const otherDestinationLandings = computed(() => otherDestinationLegs.value.map(leg => landingAt(leg, 'destination', ctx.value.landing, extrapolationAcknowledged.value)))
  const otherAlternateLandings = computed(() => otherAlternateLegs.value.map(leg => landingAt(leg, 'alternate', ctx.value.alternateLanding, false)))
  /** Takeoff on another saved departure direction: the departure's conditions, that runway's wind component, slope and distances, no typed override. */
  function takeoffOn(record: ManualRunwayRecord): OtherDepartureTakeoff {
    const { profile, ready, takeoff } = ctx.value
    const place = legPlace(record)
    const wind = departureWindOn(record.runway, '')
    const slope = declaredSlopeOf('takeoff', record)
    const available = availableDistancesM(record)
    const headwindKt = wind.status === 'valid' ? wind.headwind : null
    const open: MissingInput | null = record.runway.heading === undefined ? { label: 'runway heading', anchor: 'manual-runway-bearing', runway: record }
      : wind.status === 'missing-variation' ? { label: `magnetic variation of ${record.runway.aerodrome}`, anchor: 'manual-runway-variation', runway: record }
      : wind.status !== 'valid' ? { label: 'departure wind and runway heading', anchor: 'weather-wind-direction' }
      : !slope ? { label: 'runway slope', anchor: 'manual-runway-slope', runway: record }
      : null
    const base = { record, place, headwindKt, available, missing: open, corrected: null, climbConditions: null, conditions: null }
    const resolved = pa.resolution.value
    const temperatureText = temperatureResolved.value.value.trim()
    if (open || !ready || !profile || takeoff.status !== 'ready' || resolved.status === 'blocked' || !temperatureText || wind.status !== 'valid') return base
    const entered = parseLookupNumber(temperatureText)
    const assessed = assessPerformance(profile, { takeoff, landing: { status: 'unavailable', reason: '' }, pressureAltitude: resolved.value, temperature: entered === null ? temperatureText : String(temperatureC(entered, temperatureResolved.value.unit)) }, new Date())
    if (assessed.status !== 'assessed') return { ...base, missing: { label: 'aircraft performance data', anchor: 'prep-card-performance' } }
    const group = assessed.takeoff
    // Mass, pressure altitude and temperature are those of the planned direction, so one acknowledgment covers them.
    if (group.status !== 'success' || (group.extrapolated && !extrapolationAcknowledged.value)) return { ...base, missing: { label: 'takeoff conditions inside the POH table range', anchor: 'prep-card-performance' } }
    const facts = factsOf('takeoff', record)
    const corrected = presentCorrectedOperation('takeoff', group, sourcesOf(facts), facts, { ...emptyCorrectionInputs().takeoff, headwind: String(wind.headwind), slope: slope!.text }, available, safetyFactors.takeoff, units.preferences.runwayDistance, place)
    return {
      ...base, corrected,
      climbConditions: { massKg: takeoff.massKg, ...assessed.conditions, headwindKt: wind.headwind },
      conditions: describeAssumedConditions({ headwind: String(wind.headwind), slope: slope!.text, wind, override: false, uncredited: corrected.status === 'applied' ? corrected.comparison.uncredited : [] }),
    }
  }
  const otherDepartureTakeoffs = computed(() => !flightPlan || runway.storageError ? [] : flightPlan.departureOthers.map(takeoffOn))
  /** True while a typed entry of Takeoff & landing changes the planned direction's takeoff; the others never use it. */
  const takeoffTyped = computed(() => !!windInput().runwayHeading.trim() || [corrections.takeoff.headwind, corrections.takeoff.slope, corrections.takeoff.windFactor, corrections.takeoff.windAddend, corrections.takeoff.surfaceFactor, corrections.takeoff.surfaceAddend, corrections.takeoff.slopeFactor, corrections.takeoff.slopeAddend].some(value => !!value?.trim()))
  /** Entries typed for one runway direction end with it when another is planned; a landing elsewhere keeps its own. */
  function clearDirectionEntries(): void {
    for (const operation of destinationLeg.value || destinationUnset.value ? ['takeoff'] as const : OPERATIONS) {
      corrections[operation].headwind = ''
      corrections[operation].slope = ''
    }
  }
  /** The wind component the selected landing direction is calculated with, a typed one included. */
  const takeoffHeadwindKt = computed(() => parseLookupNumber(effectiveHeadwind('takeoff')))
  const landingHeadwindKt = computed(() => parseLookupNumber(effectiveHeadwind('landing')))
  /** True while a runway, weather or slope entry of any leg is still open; masses are not looked at. */
  const conditionsOpen = computed(() => !runway.current || !!runway.storageError || destinationUnset.value
    || pa.resolution.value.status !== 'ready' || !temperatureResolved.value.value.trim()
    || OPERATIONS.some(op => (op === 'takeoff' ? takeoffHeadwindKt : landingHeadwindKt).value === null || !effectiveSlope(op).trim())
    || [destinationLeg.value, ...otherDestinationLegs.value].some(leg => !!leg && !!openLandingInput(leg, 'destination'))
    || [alternateLeg.value, ...otherAlternateLegs.value].some(leg => !!leg && !!openLandingInput(leg, 'alternate')))
  const groupOf = (operation: Operation) => {
    const assessment = current.value?.assessment
    const group = assessment?.status === 'assessed' ? assessment[operation] : null
    // An unacknowledged extrapolated result is not accepted, so no correction or comparison may build on it.
    return group?.status === 'success' && group.extrapolated && !extrapolationAcknowledged.value ? null : group
  }

  const corrected = computed(() => current.value ? OPERATIONS.map((operation) => presentCorrectedOperation(
    operation, groupOf(operation), operation === 'landing' ? landingSources.value : sources.value, operation === 'landing' ? landingFacts.value : runwayFacts.value, { ...corrections[operation], headwind: effectiveHeadwind(operation), slope: effectiveSlope(operation) }, operation === 'landing' ? landingAvailableM.value : availableM.value, safetyFactors[operation], units.preferences.runwayDistance, places.value?.[operation])) : [])

  const notEntered = () => translate('perf.common.notEntered')

  /** The wind component and slope each calculation used, taken from the very values passed to it. */
  const assumedConditions = computed(() => Object.fromEntries(OPERATIONS.map((operation) => {
    const item = corrected.value.find((c) => c.operation === operation)
    return [operation, describeAssumedConditions({
      headwind: effectiveHeadwind(operation), slope: effectiveSlope(operation), wind: legWind(operation),
      override: !!corrections[operation].headwind.trim(), uncredited: item?.status === 'applied' ? item.comparison.uncredited : [],
    })]
  })) as Record<Operation, string | null>)

  /** The alternate's runway and conditions, for the appendix of the Briefing Pack. */
  const alternateInputs = computed(() => {
    const leg = alternateLeg.value
    const landing = alternateLanding.value
    if (!leg || !landing) return []
    const mass = ctx.value.alternateLanding
    return [
      { label: translate('perf.in.altPlace'), value: translate('perf.in.altPlaceValue', { place: leg.place }) },
      { label: translate('perf.in.altMass'), value: mass?.status === 'ready' ? `${formatLocalised(mass.massKg, { maximumFractionDigits: 20 })} kg — ${mass.origin}` : mass?.status === 'unavailable' ? translate('perf.in.altUnavailableReason', { reason: mass.reason }) : translate('perf.in.altUnavailable') },
      { label: translate('perf.in.altPa'), value: leg.pressureAltitude.status === 'ready' ? leg.pressureAltitude.basis : leg.pressureAltitude.message },
      { label: translate('perf.in.altOat'), value: leg.temperature.status === 'ready' ? leg.temperature.text : leg.temperature.message },
      { label: translate('perf.in.altWind'), value: leg.wind.status === 'valid' ? translate('perf.in.altWindValue', { headwind: formatLocalised(leg.wind.headwind, { maximumFractionDigits: 20 }), crosswind: formatLocalised(leg.wind.crosswind, { maximumFractionDigits: 20 }) }) : notEntered() },
      { label: translate('perf.in.altSlope'), value: declaredSlopeOf('landing', leg.record)?.label ?? translate('perf.in.altNotDeclared') },
      { label: translate('perf.in.altLda'), value: landing.ldaM === null ? translate('perf.in.altNotAvailable') : `${formatLocalised(landing.ldaM, { maximumFractionDigits: 20 })} m` },
    ]
  })

  const presentation = computed<PerformancePresentation>(() => {
    const { ready, notReadyReason, profile, category, takeoff, landing } = ctx.value
    return presentPerformance({
      inputKey: inputKey.value,
      warnings: [...pa.warnings.value, ...temperatureWarnings.value],
      inputs: [
        { label: translate('perf.in.method'), value: pa.effectiveMethod.value === 'direct' ? translate('perf.in.methodDirect') : pa.effectiveMethod.value === 'qnh-elevation' ? translate('perf.in.methodDerived') : translate('perf.in.methodNone') },
        ...(pa.effectiveMethod.value === 'direct' ? [{ label: translate('perf.in.enteredPa'), value: `${pa.direct.value.trim() || notEntered()} ${pa.directUnit.value}` }]
          : pa.effectiveMethod.value === 'qnh-elevation' ? [
            { label: 'QNH', value: `${pa.effectiveDraft.value.qnh.trim() || notEntered()} ${pa.effectiveDraft.value.qnhUnit}`, warnings: pa.warnings.value },
            { label: translate('perf.in.qnhSource'), value: pa.qnhProvenance.value },
            { label: translate('perf.in.elevation'), value: `${pa.effectiveDraft.value.elevation.trim() || notEntered()} ${pa.effectiveDraft.value.elevationUnit}` },
            { label: translate('perf.in.elevationSource'), value: pa.elevationProvenance.value },
          ] : []),
        { label: translate('perf.in.oat'), value: `${temperatureResolved.value.value.trim() || notEntered()} ${temperatureResolved.value.unit}`, warnings: temperatureWarnings.value },
        { label: translate('perf.in.oatSource'), value: temperatureProvenance.value },
        ...(destinationLeg.value ? [
          { label: translate('perf.in.landingPlace'), value: translate('perf.in.landingPlaceValue', { place: destinationLeg.value.place }) },
          { label: translate('perf.in.landingPa'), value: destinationLeg.value.pressureAltitude.status === 'ready' ? destinationLeg.value.pressureAltitude.basis : destinationLeg.value.pressureAltitude.message },
          { label: translate('perf.in.landingOat'), value: destinationLeg.value.temperature.status === 'ready' ? destinationLeg.value.temperature.text : destinationLeg.value.temperature.message },
        ] : []),
        ...alternateInputs.value,
        ...OPERATIONS.flatMap((operation) => {
          const op = OPERATION_LABELS[operation]
          const c = corrections[operation]
          const unverified = (value: string) => `${value} (${translate('perf.in.unverified')})`
          return [
            { label: translate('perf.in.headwind', { op }), value: windDescription(operation) },
            { label: translate('perf.in.slope', { op }), value: `${localDecimal(effectiveSlope(operation)) || notEntered()} %${!c.slope.trim() && declaredSlopes.value[operation] ? ` ${translate('perf.in.slopeDeclared')}` : c.slope.trim() ? ` ${translate('perf.in.slopeOverride')}` : ''}` },
            { label: translate('perf.in.surfaceFactor', { op }), value: c.surfaceFactor ? unverified(`${c.surfaceFactor} · ${c.surfaceSource || translate('perf.in.noSourceSection')}`) : notEntered() },
            { label: translate('perf.in.surfaceAddend', { op }), value: c.surfaceAddend ? unverified(`${c.surfaceAddend} m · ${c.surfaceSource || translate('perf.in.noSourceSection')}`) : notEntered() },
            { label: translate('perf.in.slopeFactor', { op }), value: c.slopeFactor ? unverified(`${c.slopeFactor} · ${c.slopeSource || translate('perf.in.noSource')}`) : notEntered() },
            { label: translate('perf.in.slopeAddend', { op }), value: c.slopeAddend ? unverified(`${c.slopeAddend} m · ${c.slopeSource || translate('perf.in.noSource')}`) : notEntered() },
            { label: translate('perf.in.windFactor', { op }), value: c.windFactor ? unverified(`${c.windFactor} · ${c.windSource || translate('perf.in.noSource')}`) : notEntered() },
            { label: translate('perf.in.windAddend', { op }), value: c.windAddend ? unverified(`${c.windAddend} m · ${c.windSource || translate('perf.in.noSource')}`) : notEntered() },
            { label: translate('perf.in.safetyFactor', { op }), value: safetyFactors[operation].preset === 'custom' ? translate('perf.in.customFactor', { value: safetyFactors[operation].custom.trim() || translate('perf.in.customNotEntered') }) : safetyFactors[operation].preset },
          ]
        }),
        ...runwayObstacles.value.map((item) => ({ label: item.label, value: item.text })),
        ...(legacyObstacle.value || !runwayObstacles.value.length ? [{ label: translate('perf.obstacle.rowConstraint'), value: describeObstacle(obstacleAssessment.value) }] : []),
      ],
      obstacleActive: runwayObstacles.value.length > 0 || obstacleAssessment.value.status === 'active',
      aircraft: profile ? { registration: profile.registration, model: `${profile.manufacturer} ${profile.model}`, category } : null,
      takeoff,
      landing,
      assessment: current.value?.assessment ?? null,
      extrapolationAcknowledged: extrapolationAcknowledged.value,
      pressureAltitudeBasis: current.value?.basis ?? '',
      pendingReason: !ready ? notReadyReason
        : !profile ? translate('perf.step.selectProfile')
          : translate('perf.step.chooseMethod'),
      units: units.preferences,
      runway: runwayPresentation.value,
      operational: presentOperationalAssessment(sources.value, !ready ? notReadyReason : translate('perf.step.selectProfile')),
      corrected: corrected.value,
      places: places.value,
      landingBasis: current.value?.landingBasis,
    })
  })

  useValidationNotification('performance', 'Performance.Validation', () => [...viewRejected(), ...rejectedPerformanceEntries({
    temperature: temperatureResolved.value.value,
    method: pa.effectiveMethod.value,
    direct: pa.direct.value,
    draft: pa.draft,
    effectiveDraft: pa.effectiveDraft.value,
    derivation: pa.derivation.value,
    corrections: { takeoff: { ...corrections.takeoff, headwind: effectiveHeadwind('takeoff'), slope: effectiveSlope('takeoff') }, landing: { ...corrections.landing, headwind: effectiveHeadwind('landing'), slope: effectiveSlope('landing') } },
    missingVariation: { takeoff: missingVariationOf('takeoff') !== null, landing: missingVariationOf('landing') !== null },
    correctionRequired: { takeoff: !!runwayFacts.value && sources.value?.status === 'assessed' && groupOf('takeoff')?.status === 'success', landing: !!landingFacts.value && landingSources.value?.status === 'assessed' && groupOf('landing')?.status === 'success' },
    safetyFactors,
    obstacle,
    obstacleAssessment: obstacleAssessment.value,
  }), ...corrected.value.flatMap((item) => item.status === 'unavailable' && item.rejected ? [{ field: `performance.${item.operation}.${item.rejected}`, code: 'OUT_OF_RANGE' as const }] : [])], () => presentation.value.notifications)

  const annotationWarnings = computed(() => [...new Set([
    ...pa.warnings.value, ...temperatureWarnings.value,
    ...presentation.value.notifications.filter(n => n.severity !== 'INFO' && !SHOWN_WITH_VALUE_IDS.includes(n.id)).map(n => `${n.id} · ${notificationText(n)}`),
    ...(presentation.value.extrapolation ? [presentation.value.extrapolation.warning] : []),
    ...presentation.value.corrected.flatMap(item => item.status === 'applied' ? [
      ...(item.safetyFactorWarning ? [`${item.title}: ${item.safetyFactorWarning}`] : []),
      ...(item.comparison.status === 'insufficient' ? [`${item.title}: ${item.comparison.summary}`] : []),
    ] : []),
  ])])

  const aircraftId = computed(() => ctx.value.profile?.id ?? null)

  return { aircraftId, otherDepartureTakeoffs, takeoffTyped, clearDirectionEntries, destinationLeg, destinationUnset, windLimitLegs, alternateLeg, alternateLanding, otherDestinationLegs, otherAlternateLegs, otherDestinationLandings, otherAlternateLandings, takeoffHeadwindKt, landingHeadwindKt, conditionsOpen, declaredSlopes, pa, temperatureConfirmation, temperature, temperatureUnit, setTemperatureUnit, temperatureResolved, temperatureProvenance, temperatureWarnings, annotationWarnings, extrapolationAcknowledged, corrections, derivedWind, assumedConditions, windDescription, declaredSlope, effectiveHeadwind, effectiveSlope, missingVariationOf, safetyFactors, obstacle, applyObstacleUnits, obstacleAssessment, runwayObstacles, legacyObstacle, removeLegacyObstacle, saveLegacyObstacleToRunway, manualConfiguration, tables, rangeAttention, inputKey, compute, presentation, availableM, landingAvailableM, runwayFacts, takeoffClimbConditions }
}
export type PerformanceStep = ReturnType<typeof usePerformanceStep>
