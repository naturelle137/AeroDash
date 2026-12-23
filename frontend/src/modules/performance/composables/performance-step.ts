import { temperatureC, convertTemperatureText } from '@/core/logic/temperature'
import type { TemperatureUnit } from '@/core/domain/units'
import { computed, reactive, ref, shallowRef, watch } from 'vue'
import type { AircraftProfile } from '@/core/adapters/aircraft.schema'
import { assessCorrectionSources, OPERATIONS, profileFacts, type ManualConfiguration, type Operation, type RunwayFacts } from '@/core/logic/performance.correction-sources'
import type { ManualRunwayRecord } from '@/core/logic/manual-runway'
import { airacCyclesSinceSave, describeAiracAge, hasManualRunwayDraftContent, daysToDeclaredEffect, daysToDeclaredExpiry, runwayFreshness, SURFACE_CONDITIONS, validateManualRunway } from '@/core/logic/manual-runway'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import { useLoadedUnitPreferences } from '@/modules/performance/stores/unit-preferences.store'
import { plainCopy, useDemoScratch } from '@/shared/composables/useDemoScratch'
import { useWeatherInputsStore } from '@/modules/weather/stores/weather-inputs.store'
import { resolveScalar, resolveWind } from '@/core/logic/weather-inputs'
import { correctionWindComponents, missingVariationText, runwayWindReferences, type WindComponentInput } from '@/core/logic/wind-components'
import { usePressureAltitudeInput } from './pressure-altitude-input'
import { useRangeConfirmation } from './range-confirmation'
import { temperatureWarning } from '@/core/logic/entry-checks'
import { assessPerformance, inspectTables, parseLookupNumber, type MassSource, type PerformanceAssessment } from '../services/poh-inspection'
import { describeAssumedConditions } from '../services/assumed-conditions'
import { OPERATION_LABELS } from '../services/correction-source-messages'
import { defaultSafetyFactors, emptyCorrectionInputs, presentCorrectedOperation, type CorrectedOperationPresentation } from '../services/corrected-distances'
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
    if (source === 'manual') return 'Manual entry here overrides the Weather value.'
    if (source === 'metar' && temperatureResolved.value.source === 'metar') return `METAR ${temperatureResolved.value.station} via wxdecoder.com, observed ${temperatureResolved.value.time} (retrieved, unverified).`
    if (source === 'none') return 'Not entered. Enter temperature here or in Weather.'
    return `From Weather (${weather.sourceOf('temperature') ?? 'manual entry'}${weather.sourceOf('temperature') ? weather.verified.temperature ? '; retrieved, verified by pilot' : '; retrieved, unverified' : ''}).`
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
      qnh: store.qnh, temperature: store.temperature, temperatureUnit: store.temperatureUnit, wind: store.wind, windReference: store.effectiveWindReference,
    })
  })
  /** The planned alternate with its own saved runway, QNH, temperature and wind; null without one. */
  const alternateLeg = computed<DestinationLeg | null>(() => {
    if (!flightPlan || runway.storageError) return null
    const record = flightPlan.alternate
    if (!record) return null
    const store = flightPlan.weatherOf('alternate')
    return resolveDestinationLeg(record, {
      qnh: store.qnh, temperature: store.temperature, temperatureUnit: store.temperatureUnit, wind: store.wind, windReference: store.effectiveWindReference,
    }, 'alternate')
  })
  /** Set when the flight is not local but no destination is chosen: landing must not silently use the departure. */
  const destinationUnset = computed(() => !!flightPlan && !flightPlan.local && !destinationLeg.value)
  const departureRecord = computed(() => !runway.storageError ? runway.current?.record ?? null : null)
  /** The aerodrome and runway an operation is calculated for. */
  const legRecord = (operation: Operation) => operation === 'landing' && destinationLeg.value ? destinationLeg.value.record : departureRecord.value
  const places = computed(() => destinationLeg.value && departureRecord.value ? { takeoff: legPlace(departureRecord.value), landing: destinationLeg.value.place } : undefined)
  const derivedWind = computed(() => {
    const input = windInput()
    const saved = !runway.storageError ? runway.current?.record.runway : undefined
    const entered = resolveWind({ ...input, gustSpeed: input.gustSpeed ?? '' }, weather.wind)
    const metar = weather.currentMetarWind
    const fallback = entered.source === 'none' && metar && saved?.icao === metar.station ? metar : null
    const wind = fallback ? { windDirection: fallback.wind.direction, windSpeed: fallback.wind.speed, unit: fallback.wind.unit, gustSpeed: input.gustSpeed?.trim() || fallback.wind.gust || '' } : entered.value
    const retrieved = !!fallback || (entered.source === 'weather' && !!weather.windFieldSource('windDirection'))
    return correctionWindComponents({ ...wind, runwayHeading: input.runwayHeading.trim() || (saved?.heading === undefined ? '' : String(saved.heading)), ...(saved ? runwayWindReferences(saved) : {}), ...(input.runwayHeading.trim() ? { runwayReference: 'not-stated' as const } : {}), windReference: retrieved ? 'true' : weather.windReference })
  })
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
    const where = operation === 'landing' && destinationLeg.value ? ` (destination ${destinationLeg.value.place})` : ''
    const override = corrections[operation].headwind.trim()
    const crosswind = wind.status === 'valid' ? `${override ? '; derived crosswind' : '; crosswind'} ${wind.crosswind} kt${wind.bounded ? ` (unstated reference bounded by stored variation ±${wind.bound}°)` : ''}` : ''
    if (override) return `${override} kt (pilot-entered override)${crosswind}${where}`
    if (wind.status === 'missing-variation') return `${missingVariationText(missingVariationOf(operation) ?? 'the aerodrome')}${where}`
    if (wind.status !== 'valid') return 'Not entered'
    return `${wind.headwind >= 0 ? 'headwind' : 'tailwind'} ${Math.abs(wind.headwind)} kt${crosswind}${wind.bounded ? '' : ' (derived from wind and runway)'}${where}`
  }
  // A saved slope counts as entered, 0 % included; a typed value overrides it.
  const declaredSlopeOf = (operation: Operation, record = legRecord(operation)) => {
    const slope = record?.runway.slope
    return slope ? { text: `${slope.direction === 'down' && slope.percent > 0 ? '-' : ''}${slope.percent}`, label: slope.percent === 0 ? '0 % (level)' : `${slope.percent} % ${slope.direction}` } : null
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
  /** The earlier per-flight entry stays as one row until it is saved to the runway or removed. */
  const legacyObstacle = computed(() => obstacleAssessment.value.status === 'none' ? null : { assessment: obstacleAssessment.value, text: describeObstacle(obstacleAssessment.value) })
  function removeLegacyObstacle(): void { obstacle.height = ''; obstacle.distance = '' }
  /** Moves the earlier entry onto the saved runway; false leaves both unchanged. */
  function saveLegacyObstacleToRunway(): boolean {
    const assessment = obstacleAssessment.value
    if (assessment.status !== 'active' || !runway.current) return false
    const saved = runway.appendObstacleAndSave({
      description: 'Earlier per-flight obstacle', height: String(assessment.height), heightUnit: assessment.heightUnit, heightReference: 'aerodrome',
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
    if (!profile) return block('profile', 'Select an aircraft profile before computing.')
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
      if (!leg) blockLanding('Landing: choose the destination aerodrome in the Flight section; the departure runway is not used for another destination.')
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
      ? `${resolved.entered}${resolved.displayFt === null ? '' : ` (${resolved.displayFt} ft, rounded up; unrounded value used)`}, entered directly`
      : `${resolved.displayFt} ft, derived from QNH and field elevation (unrounded value used)`
    result.value = { key, assessment, basis, landingBasis }
  }

  // Synchronous recomputation also covers incomplete edits before a native print event.
  watch(inputKey, compute, { flush: 'sync', immediate: true })

  const runwayPresentation = computed<RunwayPresentation>(() => {
    if (runway.storageError) return { status: 'unavailable', reason: runway.storageError }
    const declared = runway.current
    if (!declared) {
      const reason = runway.hasUnsavedChanges ? 'Manual runway has unsaved changes. Save or discard them to use a current declaration.' : 'No saved manual runway declaration.'
      const { effectiveDate, expiryDate, source } = runway.draft
      if (!runway.hasUnsavedChanges && !hasManualRunwayDraftContent(runway.draft)) return { status: 'unavailable', reason }
      const selected = runwayFreshness(runway.draft, runway.assessmentDate)
      const device = runwayFreshness(runway.draft, runway.today)
      const validation = validateManualRunway(runway.draft)
      const dateError = validation.status === 'invalid' ? validation.errors.effectiveDate || validation.errors.expiryDate : undefined
      return { status: 'unavailable', reason: `${reason} Unsaved source: ${source.trim() || 'Unknown'} (user-declared, unverified); effective: ${effectiveDate || 'Unknown'}; expiry (inclusive): ${expiryDate || 'Unknown'}. Unsaved declaration date check: ${runway.assessmentDate || 'Invalid date'}: ${selected}; device date ${runway.today}: ${device}.${dateError ? ` Date check unavailable: ${dateError}` : ''}${!runway.automaticDate && selected !== device ? ' The selected and device date checks differ; confirm the intended date.' : ''} Pilot-declared dates only; source currency is unverified and NOTAM/SUP coverage is unknown.` }
    }
    const { aerodrome, airportName, designator, heading, tora, lda, toda, asda, slope, fieldElevation, surface, source, effectiveDate, expiryDate } = declared.record.runway
    const dateChecksDiffer = !runway.automaticDate && runwayFreshness(declared.record.runway, runway.assessmentDate) !== runwayFreshness(declared.record.runway, runway.today)
    const condition = SURFACE_CONDITIONS[surface.type].find((option) => option.value === surface.condition)?.label ?? surface.condition
    const elevationOther = fieldElevation.unit === 'ft' ? `${declared.display.fieldElevationM} m` : `${declared.display.fieldElevationFt} ft`
    return {
      status: 'declared',
      ...(runway.verification.state === 'verified' ? { verifiedAt: runway.verification.verifiedAt } : {}),
      label: `${aerodrome}${airportName && airportName !== aerodrome ? ` (${airportName})` : ''} — runway ${designator}`,
      rows: [
        ...(heading ? [{ label: 'Heading', verified: runway.isFieldVerified('heading'), value: `${heading}°` }] : []),
        { label: 'TORA', verified: runway.isFieldVerified('tora'), value: `${tora.value} ${tora.unit} (${declared.display.toraM} m)` },
        { label: 'LDA', verified: runway.isFieldVerified('lda'), value: `${lda.value} ${lda.unit} (${declared.display.ldaM} m)` },
        ...(toda ? [{ label: 'TODA', verified: runway.isFieldVerified('toda'), value: `${toda.value} ${toda.unit} (${declared.display.todaM} m)` }] : []),
        ...(asda ? [{ label: 'ASDA (as declared)', verified: runway.isFieldVerified('asda'), value: `${asda.value} ${asda.unit}` }] : []),
        ...(slope ? [{ label: 'Declared slope', verified: runway.isFieldVerified('slope'), value: `${slope.percent} % ${slope.direction} (pilot-declared)` }] : []),
        { label: 'Field elevation', verified: runway.isFieldVerified('fieldElevation'), value: `${fieldElevation.value} ${fieldElevation.unit} (${elevationOther})` },
        { label: 'Source reference', value: `${source ?? 'Unknown'} (user-declared, unverified)` },
        { label: 'Pilot verification', value: runway.verification.state === 'verified' ? `Verified against the entered source on ${runway.verification.verifiedAt} (UTC)` : runway.verification.state === 'expired' ? `Expired with the declared expiry date (verified ${runway.verification.verifiedAt} UTC)` : 'Not verified' },
        { label: 'Declared effective date', value: effectiveDate ?? 'Unknown' },
        { label: 'Declared expiry date (inclusive)', value: expiryDate ?? 'Unknown' },
        { label: 'Declared date check', value: `${runway.assessmentDate || 'Invalid date'}: ${runwayFreshness(declared.record.runway, runway.assessmentDate)}; source currency unverified` },
        ...(!runway.automaticDate ? [{ label: 'Device-date check', value: `${runway.today}: ${runwayFreshness(declared.record.runway, runway.today)}; source currency unverified` }] : []),
        { label: 'AIRAC age of saved declaration', value: describeAiracAge(airacCyclesSinceSave(declared.record.savedAt, runway.assessmentDate)) },
        { label: 'Days to declared effect', value: daysToDeclaredEffect(declared.record.runway, runway.assessmentDate)?.toString() ?? 'Unknown' },
        { label: 'Days to declared expiry', value: daysToDeclaredExpiry(declared.record.runway, runway.assessmentDate)?.toString() ?? 'Unknown' },
        ...(!runway.automaticDate ? [
          { label: 'Device-date days to declared effect', value: daysToDeclaredEffect(declared.record.runway, runway.today)?.toString() ?? 'Unknown' },
          { label: 'Device-date days to declared expiry', value: daysToDeclaredExpiry(declared.record.runway, runway.today)?.toString() ?? 'Unknown' },
        ] : []),
        { label: 'Surface', verified: runway.isFieldVerified('surface'), value: `${surface.type === 'paved' ? 'Paved' : surface.type === 'grass' ? 'Grass' : 'Other / legacy unpaved'} · ${condition}${surface.snowType === undefined ? '' : ` · ${surface.snowType === 'powder' ? 'powder' : 'normal / moist'} snow`}${surface.depthCm === undefined ? '' : ` · depth ${surface.depthCm} cm (pilot-entered)`}${surface.dampConfirmed ? ' · damp grass confirmed by pilot (no standing water)' : ''}` },
      ],
      note: `User-entered, not airport-validated. ${runway.automaticDate ? 'The check date follows the device’s local date; check the device date.' : 'The selected check date does not advance automatically; confirm it for your flight.'} ${dateChecksDiffer ? 'The selected and device date checks differ; confirm the intended date. ' : ''}NOTAM/SUP coverage is unknown; check declared dates and restrictions against official sources. Converted available distances are rounded down.`,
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
  const alternateLanding = computed<AlternateLanding | null>(() => {
    const leg = alternateLeg.value
    if (!leg) return null
    const { profile, ready, alternateLanding: mass } = ctx.value
    const place = leg.place
    const available = availableDistancesM(leg.record)
    const base = { place, ldaM: available?.lda ?? null, corrected: null, massMissing: false }
    const missing = (label: string, anchor: string): AlternateLanding => ({ ...base, missing: { label, anchor } })
    if (!ready || !profile) return { ...base, missing: null, massMissing: true }
    if (!mass || mass.status !== 'ready') return { ...base, missing: null, massMissing: true }
    if (leg.pressureAltitude.status === 'missing') return missing('alternate QNH', 'weather-alternate-qnh')
    if (leg.temperature.status === 'missing') return missing('alternate temperature', 'weather-alternate-temperature')
    if (leg.wind.status === 'missing-variation') return { ...base, missing: { label: `magnetic variation of ${leg.record.runway.aerodrome}`, anchor: 'manual-runway-variation', runway: leg.record } }
    if (leg.wind.status !== 'valid') return missing('alternate wind and runway heading', 'weather-alternate-wind-direction')
    const slope = declaredSlopeOf('landing', leg.record)
    if (!slope) return missing('declared slope of the alternate runway', 'flight-alternate')
    const assessed = assessPerformance(profile, { takeoff: { status: 'unavailable', reason: '' }, landing: mass, pressureAltitude: String(leg.pressureAltitude.ft), temperature: String(leg.temperature.c) }, new Date())
    if (assessed.status !== 'assessed') return missing('aircraft performance data', 'prep-card-performance')
    const group = assessed.landing
    // An extrapolated result needs the pilot's acknowledgment, which the alternate has no place for: it is withheld.
    if (group.status !== 'success' || group.extrapolated) return missing('alternate conditions inside the POH table range', 'weather-alternate-qnh')
    const facts = factsOf('landing', leg.record)
    const corrected = presentCorrectedOperation('landing', group, sourcesOf(facts), facts, { ...emptyCorrectionInputs().landing, headwind: String(leg.wind.headwind), slope: slope.text }, available, safetyFactors.landing, units.preferences.runwayDistance, place)
    const conditions = describeAssumedConditions({
      headwind: String(leg.wind.headwind), slope: slope.text, wind: leg.wind, override: false,
      uncredited: corrected.status === 'applied' ? corrected.comparison.uncredited : [],
    })
    return { ...base, missing: null, corrected, conditions }
  })
  const groupOf = (operation: Operation) => {
    const assessment = current.value?.assessment
    const group = assessment?.status === 'assessed' ? assessment[operation] : null
    // An unacknowledged extrapolated result is not accepted, so no correction or comparison may build on it.
    return group?.status === 'success' && group.extrapolated && !extrapolationAcknowledged.value ? null : group
  }

  const corrected = computed(() => current.value ? OPERATIONS.map((operation) => presentCorrectedOperation(
    operation, groupOf(operation), operation === 'landing' ? landingSources.value : sources.value, operation === 'landing' ? landingFacts.value : runwayFacts.value, { ...corrections[operation], headwind: effectiveHeadwind(operation), slope: effectiveSlope(operation) }, operation === 'landing' ? landingAvailableM.value : availableM.value, safetyFactors[operation], units.preferences.runwayDistance, places.value?.[operation])) : [])

  /** The wind component and slope each calculation used, taken from the very values passed to it. */
  const assumedConditions = computed(() => Object.fromEntries(OPERATIONS.map((operation) => {
    const item = corrected.value.find((c) => c.operation === operation)
    return [operation, describeAssumedConditions({
      headwind: effectiveHeadwind(operation), slope: effectiveSlope(operation), wind: legWind(operation),
      override: !!corrections[operation].headwind.trim(), uncredited: item?.status === 'applied' ? item.comparison.uncredited : [],
    })]
  })) as Record<Operation, string | null>)

  /** The takeoff mass, conditions and wind component of the distance calculation; null until all are known. */
  const takeoffClimbConditions = computed<TakeoffClimbConditions | null>(() => {
    const assessment = current.value?.assessment
    const { takeoff } = ctx.value
    if (assessment?.status !== 'assessed' || takeoff.status !== 'ready') return null
    const headwindKt = parseLookupNumber(effectiveHeadwind('takeoff'))
    return headwindKt === null ? null : { massKg: takeoff.massKg, ...assessment.conditions, headwindKt }
  })

  /** The alternate's runway and conditions, for the appendix of the Briefing Pack. */
  const alternateInputs = computed(() => {
    const leg = alternateLeg.value
    const landing = alternateLanding.value
    if (!leg || !landing) return []
    const mass = ctx.value.alternateLanding
    return [
      { label: 'Alternate aerodrome and runway', value: `${leg.place} (alternate, Flight section)` },
      { label: 'Alternate landing mass', value: mass?.status === 'ready' ? `${mass.massKg} kg — ${mass.origin}` : `Unavailable${mass?.status === 'unavailable' ? `: ${mass.reason}` : ''}` },
      { label: 'Alternate pressure altitude', value: leg.pressureAltitude.status === 'ready' ? leg.pressureAltitude.basis : leg.pressureAltitude.message },
      { label: 'Alternate outside air temperature', value: leg.temperature.status === 'ready' ? leg.temperature.text : leg.temperature.message },
      { label: 'Alternate wind component', value: leg.wind.status === 'valid' ? `headwind ${leg.wind.headwind} kt, crosswind ${leg.wind.crosswind} kt` : 'Not entered' },
      { label: 'Alternate runway slope', value: declaredSlopeOf('landing', leg.record)?.label ?? 'Not declared' },
      { label: 'Alternate LDA', value: landing.ldaM === null ? 'Not available' : `${landing.ldaM} m` },
    ]
  })

  const presentation = computed<PerformancePresentation>(() => {
    const { ready, notReadyReason, profile, category, takeoff, landing } = ctx.value
    return presentPerformance({
      inputKey: inputKey.value,
      warnings: [...pa.warnings.value, ...temperatureWarnings.value],
      inputs: [
        { label: 'Pressure altitude method', value: pa.effectiveMethod.value === 'direct' ? 'Direct entry' : pa.effectiveMethod.value === 'qnh-elevation' ? 'Derived from QNH and field elevation' : 'Not selected' },
        ...(pa.effectiveMethod.value === 'direct' ? [{ label: 'Entered pressure altitude', value: `${pa.direct.value.trim() || 'Not entered'} ${pa.directUnit.value}` }]
          : pa.effectiveMethod.value === 'qnh-elevation' ? [
            { label: 'QNH', value: `${pa.effectiveDraft.value.qnh.trim() || 'Not entered'} ${pa.effectiveDraft.value.qnhUnit}`, warnings: pa.warnings.value },
            { label: 'QNH source', value: pa.qnhProvenance.value },
            { label: 'Field elevation', value: `${pa.effectiveDraft.value.elevation.trim() || 'Not entered'} ${pa.effectiveDraft.value.elevationUnit}` },
            { label: 'Field elevation source', value: pa.elevationProvenance.value },
          ] : []),
        { label: 'Outside air temperature', value: `${temperatureResolved.value.value.trim() || 'Not entered'} ${temperatureResolved.value.unit}`, warnings: temperatureWarnings.value },
        { label: 'Outside air temperature source', value: temperatureProvenance.value },
        ...(destinationLeg.value ? [
          { label: 'Landing aerodrome and runway', value: `${destinationLeg.value.place} (destination, Flight section)` },
          { label: 'Landing pressure altitude', value: destinationLeg.value.pressureAltitude.status === 'ready' ? destinationLeg.value.pressureAltitude.basis : destinationLeg.value.pressureAltitude.message },
          { label: 'Landing outside air temperature', value: destinationLeg.value.temperature.status === 'ready' ? destinationLeg.value.temperature.text : destinationLeg.value.temperature.message },
        ] : []),
        ...alternateInputs.value,
        ...OPERATIONS.flatMap((operation) => [
          { label: `${OPERATION_LABELS[operation]} headwind component`, value: windDescription(operation) },
          { label: `${OPERATION_LABELS[operation]} runway slope`, value: `${effectiveSlope(operation) || 'Not entered'} %${!corrections[operation].slope.trim() && declaredSlopes.value[operation] ? ' (declared runway slope; unverified)' : corrections[operation].slope.trim() ? ' (pilot-entered override)' : ''}` },
          { label: `${OPERATION_LABELS[operation]} pilot-entered surface multiplier`, value: corrections[operation].surfaceFactor ? `${corrections[operation].surfaceFactor} · ${corrections[operation].surfaceSource || 'source and section not entered'} (unverified)` : 'Not entered' },
          { label: `${OPERATION_LABELS[operation]} pilot-entered additive surface correction`, value: corrections[operation].surfaceAddend ? `${corrections[operation].surfaceAddend} m · ${corrections[operation].surfaceSource || 'source and section not entered'} (unverified)` : 'Not entered' },
          { label: `${OPERATION_LABELS[operation]} pilot-entered slope multiplier`, value: corrections[operation].slopeFactor ? `${corrections[operation].slopeFactor} · ${corrections[operation].slopeSource || 'source not entered'} (unverified)` : 'Not entered' },
          { label: `${OPERATION_LABELS[operation]} pilot-entered additive slope correction`, value: corrections[operation].slopeAddend ? `${corrections[operation].slopeAddend} m · ${corrections[operation].slopeSource || 'source not entered'} (unverified)` : 'Not entered' },
          { label: `${OPERATION_LABELS[operation]} pilot-entered wind multiplier`, value: corrections[operation].windFactor ? `${corrections[operation].windFactor} · ${corrections[operation].windSource || 'source not entered'} (unverified)` : 'Not entered' },
          { label: `${OPERATION_LABELS[operation]} pilot-entered additive wind correction`, value: corrections[operation].windAddend ? `${corrections[operation].windAddend} m · ${corrections[operation].windSource || 'source not entered'} (unverified)` : 'Not entered' },
          { label: `${OPERATION_LABELS[operation]} safety factor`, value: safetyFactors[operation].preset === 'custom' ? `Custom ${safetyFactors[operation].custom.trim() || 'not entered'}` : safetyFactors[operation].preset },
        ]),
        ...runwayObstacles.value.map((item) => ({ label: item.label, value: item.text })),
        ...(legacyObstacle.value || !runwayObstacles.value.length ? [{ label: 'Unverified obstacle constraint', value: describeObstacle(obstacleAssessment.value) }] : []),
      ],
      obstacleActive: runwayObstacles.value.length > 0 || obstacleAssessment.value.status === 'active',
      aircraft: profile ? { registration: profile.registration, model: `${profile.manufacturer} ${profile.model}`, category } : null,
      takeoff,
      landing,
      assessment: current.value?.assessment ?? null,
      extrapolationAcknowledged: extrapolationAcknowledged.value,
      pressureAltitudeBasis: current.value?.basis ?? '',
      pendingReason: !ready ? notReadyReason
        : !profile ? 'Select an aircraft profile.'
          : 'Choose the pressure-altitude method and enter the current conditions.',
      units: units.preferences,
      runway: runwayPresentation.value,
      operational: presentOperationalAssessment(sources.value, !ready ? notReadyReason : 'Select an aircraft profile.'),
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
    ...presentation.value.notifications.filter(n => n.severity !== 'INFO' && !SHOWN_WITH_VALUE_IDS.includes(n.id)).map(n => `${n.id} · ${n.message}`),
    ...(presentation.value.extrapolation ? [presentation.value.extrapolation.warning] : []),
    ...presentation.value.corrected.flatMap(item => item.status === 'applied' ? [
      ...(item.safetyFactorWarning ? [`${item.title}: ${item.safetyFactorWarning}`] : []),
      ...(item.comparison.status === 'insufficient' ? [`${item.title}: ${item.comparison.summary}`] : []),
    ] : []),
  ])])

  const aircraftId = computed(() => ctx.value.profile?.id ?? null)

  return { aircraftId, destinationLeg, destinationUnset, alternateLeg, alternateLanding, declaredSlopes, pa, temperatureConfirmation, temperature, temperatureUnit, setTemperatureUnit, temperatureResolved, temperatureProvenance, temperatureWarnings, annotationWarnings, extrapolationAcknowledged, corrections, derivedWind, assumedConditions, windDescription, declaredSlope, effectiveSlope, missingVariationOf, safetyFactors, obstacle, applyObstacleUnits, obstacleAssessment, runwayObstacles, legacyObstacle, removeLegacyObstacle, saveLegacyObstacleToRunway, manualConfiguration, tables, rangeAttention, inputKey, compute, presentation, availableM, landingAvailableM, runwayFacts, takeoffClimbConditions }
}
export type PerformanceStep = ReturnType<typeof usePerformanceStep>
