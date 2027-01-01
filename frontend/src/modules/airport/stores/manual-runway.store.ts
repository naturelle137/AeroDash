import { defineStore } from 'pinia'
import { computed, onScopeDispose, reactive, ref, watch } from 'vue'
import {
  EMPTY_MANUAL_RUNWAY_DRAFT,
  createManualRunwayRecord,
  hasManualRunwayDraftContent,
  normalizeIcaoInput,
  SURFACE_CONDITIONS,
  draftFromManualRunway,
  formatNormalizedManualRunway,
  normalizeManualRunway,
  sameManualRunway,
  canVerifyRunway,
  runwayVerification,
  runwayFieldVerified,
  runwayFreshness,
  type RunwayVerifyField,
  validateManualRunway,
  type ManualRunway,
  type ManualRunwayDraft,
  type ManualRunwayField,
  MAX_RUNWAY_OBSTACLES,
  type ManualRunwayRecord,
  type ObstacleDraft,
  type ObstacleErrors,
} from '@/core/logic/manual-runway'
import {
  applySharedChanges,
  directionKey,
  findAerodrome,
  findDirection,
  isOppositeDirection,
  isSameAerodromeIdentity,
  oppositeDraft,
  reciprocalDesignator,
  weatherStationOf,
  withWeatherStation,
  type Aerodrome,
} from '@/core/logic/aerodrome-library'
import { clearManualRunway, loadManualRunway, saveManualRunway, verifyManualRunway } from '../services/manual-runway.repository'
import { loadAerodromes, loadRecentAirports, markAerodromeUsed, removeRecentAirport, saveAerodromeWeatherStation, saveRecentAirport } from '../services/recent-airports.repository'
import { numericInputCode } from '@/core/logic/input-validation-code'
import { useValidationNotification } from '@/shared/composables/useValidationNotification'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import { useLoadedUnitPreferences } from '@/modules/performance/stores/unit-preferences.store'
import { applyPreferredUnit, convertOnLengthUnitChange } from '@/modules/airport/composables/length-unit-conversion'

/** Orchestrates pilot-declared runway inputs; validation and conversion stay in the core. */
export const useManualRunwayStore = defineStore('manualRunway', () => {
  const draft = reactive<ManualRunwayDraft>({ ...EMPTY_MANUAL_RUNWAY_DRAFT, obstacles: [] })
  const saved = ref<ManualRunwayRecord | null>(null)
  const editingLibrary = ref<ManualRunwayRecord | null>(null)
  /** Set while a new aerodrome for another leg is typed; the departure stays the saved runway meanwhile. */
  const enteringLeg = ref<'destination' | 'alternate' | null>(null)
  /** Set while the opposite direction of this saved one is typed; stored only on an explicit save. */
  const oppositeOf = ref<ManualRunwayRecord | null>(null)
  const isEntering = () => !!(editingLibrary.value || enteringLeg.value || oppositeOf.value)
  const recent = ref<ManualRunwayRecord[]>([])
  const recentError = ref(false)
  /** The library grouped by aerodrome; `recent` is its flat list of directions and changes with every write. */
  const aerodromes = computed<Aerodrome[]>(() => recent.value.length ? loadAerodromes() ?? [] : [])
  const storageError = ref<string | null>(null)
  const notice = ref<string | null>(null)
  /** A failed verification write leaves the declaration usable but unverified. */
  const verifyError = ref<string | null>(null)
  const showErrors = ref(false)
  const loaded = ref(false)
  const assessmentDate = ref('')
  const today = ref('')
  const automaticDate = ref(true)
  function refreshToday(): void {
    const now = new Date()
    today.value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    if (automaticDate.value) assessmentDate.value = today.value
  }
  function useToday(): void {
    automaticDate.value = true
    refreshToday()
  }
  function selectAssessmentDate(value: string): void {
    automaticDate.value = false
    assessmentDate.value = value
  }
  refreshToday()
  const dateTimer = setInterval(refreshToday, 60_000)
  window.addEventListener('focus', refreshToday)
  document.addEventListener('visibilitychange', refreshToday)
  onScopeDispose(() => {
    clearInterval(dateTimer)
    window.removeEventListener('focus', refreshToday)
    document.removeEventListener('visibilitychange', refreshToday)
  })
  const units = useLoadedUnitPreferences()
  const massBalance = useMassBalanceStore()
  let filling = false
  let applyingWeather = false
  let pilotSurfaceChoice = false
  const weather = ref<{ station: string; time: string; source?: 'manual METAR'; liquid: boolean; heavy?: boolean } | null>(null)
  const weatherSurface = ref<NonNullable<ManualRunwayRecord['weatherSurface']> | null>(null)

  const forecast = ref<(NonNullable<ManualRunwayRecord['weatherSurface']> & { liquid: boolean; heavy?: boolean }) | null>(null)
  function updateForecast(value: typeof forecast.value): void { forecast.value = value }

  function updateWeather(value: typeof weather.value): void { weather.value = value }
  watch([weather, forecast, () => draft.icao, () => draft.noIcao, () => draft.surfaceType], () => {
    if (weatherSurface.value) {
      applyingWeather = true
      draft.surfaceCondition = ''
      applyingWeather = false
      weatherSurface.value = null
    }
    // Only a validated ICAO indicator may select another aerodrome's weather.
    const station = draft.noIcao ? null : normalizeIcaoInput(draft.icao)
    const candidates = station !== null ? [weather.value, forecast.value].filter(value => value?.station === station) : []
    const observation = (draft.surfaceType === 'grass' ? candidates.find(value => value?.heavy) : undefined) ?? candidates.find(value => value?.liquid)
    if (!observation || (!observation.liquid && !observation.heavy) || draft.surfaceCondition || pilotSurfaceChoice || saved.value) return
    const condition = draft.surfaceType === 'paved' ? 'wet' : draft.surfaceType === 'grass' ? (observation.heavy ? 'soft-ground' : 'wet-grass') : draft.surfaceType === 'unpaved' ? 'wet-unpaved' : ''
    if (!condition) return
    applyingWeather = true
    draft.surfaceCondition = condition
    applyingWeather = false
    const { liquid: _liquid, heavy: _heavy, ...provenance } = observation
    weatherSurface.value = provenance
  }, { flush: 'sync' })
  function chooseSurface(): void { pilotSurfaceChoice = true; weatherSurface.value = null }
  watch(() => draft.surfaceCondition, () => {
    // A depth measured for one condition must not carry over to another.
    if (!filling) { draft.surfaceDepthCm = ''; draft.snowType = ''; draft.surfaceDampConfirmed = false }
    if (!applyingWeather && !filling) { pilotSurfaceChoice = true; weatherSurface.value = null }
  }, { flush: 'sync' })

  const validation = computed(() => validateManualRunway(draft))
  const errors = computed(() => validation.value.status === 'invalid' ? validation.value.errors : {})
  const obstacleErrors = computed<ObstacleErrors>(() => validation.value.status === 'invalid' ? validation.value.obstacleErrors : {})
  let obstacleSequence = 0
  /** A new row starts in the preferred units; height reference and unit choice are left to the pilot. */
  function addObstacle(): void {
    if (draft.obstacles.length >= MAX_RUNWAY_OBSTACLES) return
    const existing = new Set(draft.obstacles.map((row) => row.id))
    let id: string
    do id = `obstacle-${Date.now().toString(36)}-${(obstacleSequence++).toString(36)}`; while (existing.has(id))
    draft.obstacles.push({ id, description: '', height: '', heightUnit: units.preferences.fieldElevation, heightReference: '', distance: '', distanceUnit: units.preferences.runwayDistance, source: '' })
  }
  function removeObstacle(id: string): void {
    const index = draft.obstacles.findIndex((row) => row.id === id)
    if (index >= 0) draft.obstacles.splice(index, 1)
  }
  /** Saves one filled obstacle with the current declaration; on any failure the form is left as it was. */
  function appendObstacleAndSave(row: Omit<ObstacleDraft, 'id'>): boolean {
    if (!current.value || draft.obstacles.length >= MAX_RUNWAY_OBSTACLES) return false
    addObstacle()
    const added = draft.obstacles[draft.obstacles.length - 1]!
    Object.assign(added, row)
    if (save()) return true
    removeObstacle(added.id)
    showErrors.value = false
    return false
  }
  /** Only a saved record identical to the current, valid form is a current declaration. */
  const NUMERIC_FIELDS = new Set<string>(['heading', 'variation', 'tora', 'lda', 'toda', 'asda', 'slope', 'fieldElevation', 'surfaceDepthCm'])
  // Mirrors the inline messages: nothing is reported before the first save attempt.
  const OBSTACLE_NUMERIC = new Set(['height', 'distance'])
  useValidationNotification('runwayInput', 'Runway.Validation', () => !showErrors.value ? [] : [...Object.keys(errors.value).map((field) => ({
    field: `runway.${field}`,
    code: NUMERIC_FIELDS.has(field) ? numericInputCode(String(draft[field as ManualRunwayField]), true) : typeof draft[field as ManualRunwayField] !== 'string' || String(draft[field as ManualRunwayField]).trim() === '' ? 'MISSING' as const : 'INVALID_SELECTION' as const,
  })), ...Object.entries(obstacleErrors.value).flatMap(([id, rowErrors]) => {
    const index = draft.obstacles.findIndex((row) => row.id === id)
    const row = draft.obstacles[index]
    return row ? Object.keys(rowErrors).map((field) => {
      const text = String(row[field as keyof ObstacleDraft])
      return { field: `runway.obstacles.${index + 1}.${field}`, code: OBSTACLE_NUMERIC.has(field) ? numericInputCode(text, true) : text.trim() === '' ? 'MISSING' as const : 'INVALID_SELECTION' as const }
    }) : []
  })])
  const current = computed(() => {
    if (!saved.value) return null
    if (!isEntering() && (validation.value.status !== 'valid' || !sameManualRunway(saved.value.runway, validation.value.runway))) return null
    const normalized = normalizeManualRunway(saved.value.runway)
    return normalized ? { record: saved.value, display: formatNormalizedManualRunway(normalized) } : null
  })
  const hasUnsavedChanges = computed(() => saved.value !== null && current.value === null)
  /** Verification applies to the current declaration only and ends with its declared expiry date. */
  const verification = computed(() => current.value ? runwayVerification(current.value.record, today.value) : { state: 'unverified' as const })
  const canVerify = computed(() => !editingLibrary.value && !oppositeOf.value && !massBalance.isDemoActive && !storageError.value && !!current.value && canVerifyRunway(current.value.record, today.value))
  const draftFields: Record<RunwayVerifyField, (keyof ManualRunwayDraft)[]> = {
    tora: ['tora', 'toraUnit'], lda: ['lda', 'ldaUnit'], toda: ['toda', 'todaUnit'], asda: ['asda', 'asdaUnit'],
    heading: ['heading', 'headingReference', 'variation', 'variationDirection'], slope: ['slope', 'slopeDirection'], fieldElevation: ['fieldElevation', 'fieldElevationUnit'],
    surface: ['surfaceType', 'surfaceCondition', 'surfaceDepthCm', 'snowType', 'surfaceDampConfirmed'],
  }
  for (const [field, keys] of Object.entries(draftFields) as [RunwayVerifyField, (keyof ManualRunwayDraft)[]][]) {
    watch(() => keys.map(key => draft[key]), () => {
      if (filling || isEntering() || massBalance.isDemoActive || !saved.value?.verifiedFields?.[field]) return
      const verifiedFields = { ...saved.value.verifiedFields }
      delete verifiedFields[field]
      saved.value = { ...saved.value, verifiedFields }
      const written = saveManualRunway(saved.value.runway, new Date(saved.value.savedAt), saved.value.weatherSurface, verifiedFields)
      if (written.status === 'error') { storageError.value = written.message; verifyError.value = written.message }
    }, { flush: 'sync' })
  }
  for (const key of ['icao', 'noIcao', 'airportName', 'designator', 'source', 'effectiveDate', 'expiryDate'] as const) {
    watch(() => draft[key], () => {
      if (filling || isEntering() || massBalance.isDemoActive || !saved.value?.verifiedFields) return
      saved.value = { ...saved.value, verifiedFields: {} }
      const written = saveManualRunway(saved.value.runway, new Date(saved.value.savedAt), saved.value.weatherSurface, {})
      if (written.status === 'error') { storageError.value = written.message; verifyError.value = written.message }
    }, { flush: 'sync' })
  }
  function isFieldVerified(field: RunwayVerifyField): boolean {
    return !!current.value && runwayFieldVerified(current.value.record, field, today.value)
  }

  // A condition from the other surface family must never survive a type change.
  watch(() => draft.surfaceType, (type) => {
    const options = type === 'paved' || type === 'unpaved' || type === 'grass' ? SURFACE_CONDITIONS[type] : []
    if (!options.some((option) => option.value === draft.surfaceCondition)) draft.surfaceCondition = ''
    // `snow-ice` exists on grass and unpaved, so a kept condition must not keep the cover declared for the other surface.
    if (!filling) { draft.surfaceDepthCm = ''; draft.snowType = ''; draft.surfaceDampConfirmed = false }
  }, { flush: 'sync' })
  watch(draft, () => { notice.value = null; verifyError.value = null }, { flush: 'sync' })
  for (const [value, unit] of [['tora', 'toraUnit'], ['lda', 'ldaUnit'], ['toda', 'todaUnit'], ['asda', 'asdaUnit'], ['fieldElevation', 'fieldElevationUnit']] as const) {
    convertOnLengthUnitChange(draft, value, unit, () => filling)
  }
  function applyPreferences(): void {
    const { runwayDistance, fieldElevation } = units.preferences
    applyPreferredUnit(draft, 'tora', 'toraUnit', runwayDistance)
    applyPreferredUnit(draft, 'lda', 'ldaUnit', runwayDistance)
    applyPreferredUnit(draft, 'toda', 'todaUnit', runwayDistance)
    applyPreferredUnit(draft, 'asda', 'asdaUnit', runwayDistance)
    applyPreferredUnit(draft, 'fieldElevation', 'fieldElevationUnit', fieldElevation)
  }
  watch(() => units.preferences, applyPreferences, { flush: 'sync' })

  /** A saved record keeps its own explicit units; only a fresh form takes the preferences. */
  function fill(next: ManualRunwayDraft): void {
    filling = true
    pilotSurfaceChoice = false
    try {
      Object.assign(draft, next, { obstacles: next.obstacles.map((row) => ({ ...row })) })
      applyPreferences()
    } finally {
      filling = false
    }
  }

  function load(): void {
    editingLibrary.value = null
    enteringLeg.value = null
    oppositeOf.value = null
    const result = loadManualRunway()
    const history = loadRecentAirports()
    recent.value = history ?? []
    recentError.value = history === null
    loaded.value = true
    showErrors.value = false
    if (result.status === 'loaded') {
      saved.value = result.record
      storageError.value = null
      fill(draftFromManualRunway(result.record.runway))
    } else {
      saved.value = null
      storageError.value = result.status === 'error' ? result.message : null
      fill({ ...EMPTY_MANUAL_RUNWAY_DRAFT })
    }
    notice.value = null
  }

  /**
   * The departure keeps its own copy of the shared values. When another direction of its
   * aerodrome was saved, carry the changes over and withdraw the verification of what changed.
   */
  function syncDeparture(record: ManualRunwayRecord, before: ManualRunway | undefined, aerodromes: Aerodrome[] | null): boolean {
    const active = saved.value
    if (!active || !before || !aerodromes || directionKey(active.runway) === directionKey(record.runway)) return true
    const group = findAerodrome(aerodromes, record.runway)
    if (!group || findAerodrome(aerodromes, active.runway) !== group) return true
    const marker = (runway: ManualRunway) => ({ designator: runway.designator, opposite: group.runways.find((direction) => direction.runway.designator === runway.designator)?.opposite })
    const next = applySharedChanges(active.runway, before, record.runway, isOppositeDirection(marker(record.runway), marker(active.runway)))
    if (sameManualRunway(next, active.runway)) return true
    const changed = (key: keyof ManualRunway) => JSON.stringify(next[key] ?? null) !== JSON.stringify(active.runway[key] ?? null)
    let verifiedFields = { ...active.verifiedFields }
    if (changed('airportName') || changed('source') || changed('effectiveDate') || changed('expiryDate')) verifiedFields = {}
    if (changed('magneticVariation')) delete verifiedFields.heading
    if (changed('fieldElevation')) delete verifiedFields.fieldElevation
    if (changed('surface')) delete verifiedFields.surface
    const written = saveManualRunway(next, new Date(active.savedAt), changed('surface') ? record.weatherSurface : active.weatherSurface, verifiedFields)
    if (written.status === 'error') { storageError.value = written.message; return false }
    saved.value = written.record
    return true
  }

  /** Saves a direction to the library and keeps the departure's shared values in step. */
  function storeInLibrary(record: ManualRunwayRecord, origin?: ManualRunway): ManualRunwayRecord[] | null {
    const existing = loadAerodromes()
    const before = (existing && findDirection(existing, record.runway)?.runway) ?? origin
    const history = saveRecentAirport(record, origin)
    if (history) syncDeparture(record, before, loadAerodromes())
    return history
  }

  const DEMO_BLOCKED = 'Demo / what-if is active: the saved runway cannot be changed. Discard the demo first.'
  // The saved runway is outside the demo; edits made during it are scratch and are dropped afterwards.
  watch(() => massBalance.isDemoActive, (active) => { if (!active && loaded.value) load() }, { flush: 'sync' })

  function save(now = new Date()): boolean {
    if (massBalance.isDemoActive) {
      notice.value = DEMO_BLOCKED
      return false
    }
    showErrors.value = true
    const result = validation.value
    if (result.status !== 'valid') {
      notice.value = null
      return false
    }
    if (editingLibrary.value) {
      const original = editingLibrary.value.runway
      if (result.runway.aerodrome !== original.aerodrome || result.runway.designator !== original.designator) {
        notice.value = 'Keep the aerodrome and runway designator when editing a saved runway.'
        return false
      }
      const history = storeInLibrary(createManualRunwayRecord(result.runway, now))
      if (!history) { recentError.value = true; notice.value = 'The saved runway could not be updated. Browser storage may be full; saved aerodromes are unchanged.'; return false }
      recent.value = history
      editingLibrary.value = null
      fill(saved.value ? draftFromManualRunway(saved.value.runway) : { ...EMPTY_MANUAL_RUNWAY_DRAFT, obstacles: [] })
      showErrors.value = false
      notice.value = 'Saved runway updated on this device; departure selection is unchanged.'
      return true
    }
    const previous = saved.value
    // The form holds no station: it stays with the aerodrome the pilot picked it for.
    const station = weatherStationOf(loadAerodromes() ?? [], result.runway)
      ?? (previous && isSameAerodromeIdentity(previous.runway, result.runway) ? previous.runway.weatherStation : undefined)
    const provenance = weatherSurface.value ?? (!pilotSurfaceChoice && previous?.runway.icao === result.runway.icao && previous?.runway.aerodrome === result.runway.aerodrome && previous.runway.surface.type === result.runway.surface.type && previous.runway.surface.condition === result.runway.surface.condition ? previous.weatherSurface : undefined)
    const written = saveManualRunway(withWeatherStation(result.runway, station), now, provenance, previous?.verifiedFields)
    if (written.status === 'error') {
      storageError.value = written.message
      return false
    }
    weatherSurface.value = null
    saved.value = written.record
    storageError.value = null
    showErrors.value = false
    fill(draftFromManualRunway(result.runway))
    const history = storeInLibrary(written.record!)
    if (history) recent.value = history
    recentError.value = history === null
    notice.value = history ? 'Manual runway inputs saved on this device.' : 'Manual runway inputs saved, but the aerodrome library could not be saved. Browser storage may be full; saved aerodromes are unchanged.'
    return true
  }

  /** The draft as a library edit opened it, to tell an untouched form from typed changes. */
  let openedDraft = ''
  /** Puts this saved runway into the form; false when the form cannot take it without dropping what is typed there. */
  function editLibrary(record: ManualRunwayRecord): boolean {
    const held = editingLibrary.value ?? (enteringLeg.value || oppositeOf.value ? null : saved.value)
    if (held && sameManualRunway(held.runway, record.runway)) return true
    const refuse = () => {
      notice.value = 'Save or discard the current runway edits before editing another runway.'
      return false
    }
    if (massBalance.isDemoActive || oppositeOf.value) return refuse()
    if (editingLibrary.value) {
      if (JSON.stringify(draft) !== openedDraft) return refuse()
      cancelLibraryEdit()
    } else if (enteringLeg.value) {
      if (hasManualRunwayDraftContent(draft)) return refuse()
      cancelEntry()
    }
    if (hasUnsavedChanges.value || (!saved.value && hasManualRunwayDraftContent(draft))) return refuse()
    if (saved.value && sameManualRunway(saved.value.runway, record.runway)) return true
    editingLibrary.value = record
    fill(draftFromManualRunway(record.runway))
    openedDraft = JSON.stringify(draft)
    notice.value = null
    return true
  }
  function startEntry(leg: 'destination' | 'alternate'): boolean {
    if (massBalance.isDemoActive || oppositeOf.value || editingLibrary.value || hasUnsavedChanges.value || (!saved.value && hasManualRunwayDraftContent(draft))) {
      notice.value = 'Save or discard the current runway edits before entering another runway.'
      return false
    }
    enteringLeg.value = leg
    fill({ ...EMPTY_MANUAL_RUNWAY_DRAFT, obstacles: [] })
    showErrors.value = false
    notice.value = null
    return true
  }
  function restoreDeparture(): void {
    enteringLeg.value = null
    oppositeOf.value = null
    fill(saved.value ? draftFromManualRunway(saved.value.runway) : { ...EMPTY_MANUAL_RUNWAY_DRAFT, obstacles: [] })
    showErrors.value = false
  }
  function cancelEntry(): void { restoreDeparture() }
  /** Stores the typed runway in the library without touching the departure; returns it for the caller to assign to its leg. */
  function saveEntry(now = new Date()): ManualRunwayRecord | null {
    const result = validation.value
    if (!enteringLeg.value || massBalance.isDemoActive || result.status !== 'valid') return null
    const record = createManualRunwayRecord(result.runway, now)
    const history = storeInLibrary(record)
    if (!history) { recentError.value = true; notice.value = 'The runway could not be saved to the library. Browser storage may be full; saved aerodromes are unchanged.'; return null }
    recent.value = history
    recentError.value = false
    restoreDeparture()
    return record
  }
  /** True when the library has no opposite direction yet, so it can be added. */
  function canAddOpposite(record: ManualRunwayRecord): boolean {
    const designator = reciprocalDesignator(record.runway.designator)
    if (record.runway.needsReview) return false
    const group = findAerodrome(aerodromes.value, record.runway)
    return !group?.runways.some((direction) => isOppositeDirection({ designator: record.runway.designator }, { designator: direction.runway.designator, opposite: direction.opposite }))
      && !(designator && findDirection(aerodromes.value, { aerodrome: record.runway.aerodrome, designator }))
  }
  function startOpposite(record: ManualRunwayRecord): boolean {
    if (massBalance.isDemoActive || isEntering() || hasUnsavedChanges.value || (!saved.value && hasManualRunwayDraftContent(draft))) {
      notice.value = 'Save or discard the current runway edits before adding the opposite direction.'
      return false
    }
    oppositeOf.value = record
    fill(oppositeDraft(record.runway))
    showErrors.value = false
    notice.value = null
    return true
  }
  /** Stores the opposite direction in the library; the departure selection stays. */
  function saveOpposite(now = new Date()): boolean {
    const origin = oppositeOf.value
    if (!origin || massBalance.isDemoActive) return false
    showErrors.value = true
    const result = validation.value
    if (result.status !== 'valid') return false
    if (!isSameAerodromeIdentity(origin.runway, result.runway)) {
      notice.value = 'The opposite direction belongs to the same aerodrome. Keep the ICAO indicator, or the airport name of a strip without one.'
      return false
    }
    if (findDirection(loadAerodromes() ?? [], result.runway)) {
      notice.value = 'This runway direction is already saved. Choose another designator.'
      return false
    }
    const surface = JSON.stringify(result.runway.surface) === JSON.stringify(origin.runway.surface) ? origin.weatherSurface : undefined
    const record = { ...createManualRunwayRecord(result.runway, now), ...(surface ? { weatherSurface: surface } : {}) }
    const history = storeInLibrary(record, origin.runway)
    if (!history) { recentError.value = true; notice.value = 'The runway could not be saved to the library. Browser storage may be full; saved aerodromes are unchanged.'; return false }
    recent.value = history
    recentError.value = false
    restoreDeparture()
    notice.value = 'Opposite direction saved to the library; departure selection is unchanged.'
    return true
  }

  function cancelLibraryEdit(): void {
    editingLibrary.value = null
    fill(saved.value ? draftFromManualRunway(saved.value.runway) : { ...EMPTY_MANUAL_RUNWAY_DRAFT, obstacles: [] })
    showErrors.value = false
  }

  /** Records the pilot's confirmation of the saved declaration against its entered source; false leaves everything unchanged. */
  function verifyCurrent(now = new Date(), field?: RunwayVerifyField): boolean {
    if (!canVerify.value || !current.value) return false
    const written = verifyManualRunway(current.value.record, now, field)
    if (written.status === 'error') {
      verifyError.value = written.message
      return false
    }
    saved.value = written.record
    verifyError.value = null
    notice.value = 'Runway verification saved against its entered source.'
    return true
  }

  const canToggleFields = computed(() => !editingLibrary.value && !oppositeOf.value && !massBalance.isDemoActive && !storageError.value && !!current.value?.record.runway.source && runwayFreshness(current.value.record.runway, today.value) !== 'expired')
  function toggleField(field: RunwayVerifyField): void {
    if (!current.value || !canToggleFields.value) return
    if (!isFieldVerified(field)) { verifyCurrent(new Date(), field); return }
    const fields = { ...current.value.record.verifiedFields }
    delete fields[field]
    const written = saveManualRunway(current.value.record.runway, new Date(current.value.record.savedAt), current.value.record.weatherSurface, fields)
    if (written.status === 'error') { verifyError.value = written.message; return }
    saved.value = written.record
    verifyError.value = null
  }

  function selectRecent(record: ManualRunwayRecord): void {
    if (editingLibrary.value || oppositeOf.value) { notice.value = 'Finish or cancel the runway edit first.'; return }
    if (massBalance.isDemoActive) {
      notice.value = DEMO_BLOCKED
      return
    }
    const existing = loadManualRunway()
    if (existing.status === 'error') {
      storageError.value = existing.message
      notice.value = 'Saved runway was not selected; the saved entry was preserved.'
      return
    }
    // A runway from a plan file names no station: the one stored here stays with the aerodrome.
    const station = weatherStationOf(loadAerodromes() ?? [], record.runway) ?? record.runway.weatherStation
    const written = saveManualRunway(withWeatherStation(record.runway, station), new Date(record.savedAt), record.weatherSurface)
    if (written.status === 'error') {
      storageError.value = written.message
      return
    }
    weatherSurface.value = null
    saved.value = written.record
    const history = saveRecentAirport(record)
    if (history) recent.value = history
    recentError.value = history === null
    storageError.value = null
    showErrors.value = false
    fill(draftFromManualRunway(record.runway))
    notice.value = history ? 'Saved manual runway selected. Verify its source and current conditions.' : 'Runway selected, but the aerodrome library could not be saved. Verify its source and current conditions.'
  }

  /** A runway chosen for another leg counts as used, so the selects offer its aerodrome first. */
  function markUsed(record: ManualRunwayRecord): void {
    if (massBalance.isDemoActive) return
    const history = markAerodromeUsed(record)
    if (history) recent.value = history
    recentError.value = history === null
  }

  /** Stores or removes (null) the pilot's weather station of an aerodrome; false when nothing changed. */
  function setWeatherStation(runway: Pick<ManualRunway, 'aerodrome' | 'icao'>, station: string | null): boolean {
    if (massBalance.isDemoActive) { notice.value = DEMO_BLOCKED; return false }
    const history = saveAerodromeWeatherStation(runway, station)
    if (!history) { notice.value = 'The weather station could not be saved. Saved aerodromes are unchanged.'; return false }
    recent.value = history
    const active = saved.value
    if (!active || !isSameAerodromeIdentity(active.runway, runway)) return true
    // Not part of the declaration: save time and verification stay.
    const written = saveManualRunway(withWeatherStation(active.runway, station?.trim().toUpperCase()), new Date(active.savedAt), active.weatherSurface, active.verifiedFields)
    if (written.status === 'error') { storageError.value = written.message; return false }
    saved.value = written.record
    return true
  }

  function removeRecent(record: ManualRunwayRecord): void {
    if (massBalance.isDemoActive) { notice.value = DEMO_BLOCKED; return }
    const history = removeRecentAirport(record)
    if (history) recent.value = history
    recentError.value = history === null
    notice.value = history ? 'Removed from the aerodrome library. The current runway is unchanged.' : 'Could not remove the runway from browser storage.'
  }

  function revert(): void {
    if (!saved.value) return
    fill(draftFromManualRunway(saved.value.runway))
    showErrors.value = false
    notice.value = 'Unsaved changes discarded.'
  }

  function clear(): boolean {
    if (editingLibrary.value || oppositeOf.value) { notice.value = 'Finish or cancel the runway edit first.'; return false }
    if (massBalance.isDemoActive) {
      notice.value = DEMO_BLOCKED
      return false
    }
    const written = clearManualRunway()
    if (written.status === 'error') {
      storageError.value = written.message
      return false
    }
    saved.value = null
    storageError.value = null
    showErrors.value = false
    fill({ ...EMPTY_MANUAL_RUNWAY_DRAFT })
    notice.value = 'Manual runway inputs cleared from this device.'
    return true
  }

  return { enteringLeg, startEntry, cancelEntry, oppositeOf, aerodromes, canAddOpposite, startOpposite, saveOpposite, saveEntry, draft, saved, recent, recentError, editingLibrary, editLibrary, cancelLibraryEdit, selectRecent, markUsed, removeRecent, weatherSurface, updateWeather, updateForecast, chooseSurface, storageError, notice, showErrors, loaded, assessmentDate, today, automaticDate, selectAssessmentDate, useToday, validation, errors, obstacleErrors, addObstacle, appendObstacleAndSave, removeObstacle, setWeatherStation, current, hasUnsavedChanges, verifyError, verification, canVerify, verifyCurrent, isFieldVerified, canToggleFields, toggleField, load, save, revert, clear }
})
