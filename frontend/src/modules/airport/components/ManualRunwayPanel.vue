<script setup lang="ts">
import { formatWhen } from '@/shared/i18n/date-text'
import { computed, nextTick, onScopeDispose, ref, watch } from 'vue'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import InputHelp from '@/modules/performance/components/InputHelp.vue'
import AdvancedSection from '@/shared/components/AdvancedSection.vue'
import DataFileActions from '@/shared/components/DataFileActions.vue'
import { infoTerm, type InfoTermId } from '@/shared/i18n/info-terms'
import { useI18n } from '@/shared/i18n/translate'
import type { MessageKey } from '@/shared/i18n/catalogue'
import { localizeAirportText } from '../airport-text'
import {
  airacCycleStart,
  airacCyclesSinceSave,
  hasManualRunwayDraftContent,
  daysToDeclaredExpiry,
  daysToDeclaredEffect,
  runwayFreshness,
  validateManualRunway,
  normalizeIcaoInput,
  type ManualRunwayRecord,
  MAX_AIRPORT_NAME_LENGTH,
  MAX_DESIGNATOR_LENGTH,
  isDampGrassCondition,
  isDepthCondition,
  isSnowCondition,
  SNOW_TYPES,
  DAMP_GRASS_THUMB_TEST,
  SURFACE_CONDITIONS,
  SURFACE_TYPES,
  MAX_OBSTACLE_DESCRIPTION_LENGTH,
  MAX_RUNWAY_OBSTACLES,
  type ManualRunwayField,
  type ObstacleField,
} from '@/core/logic/manual-runway'
import { findAerodrome, isSameAerodromeIdentity } from '@/core/logic/aerodrome-library'
import { useManualRunwayStore } from '../stores/manual-runway.store'
import { loadAirportSources, saveAirportSources } from '../services/airport-source.repository'

// Compact mode (Flight Prep) hides only the stored airport source records; every REQ-AP library-list string and control stays.
const props = defineProps<{ compact?: boolean }>()

const runway = useManualRunwayStore()
const { t, n, locale } = useI18n()
const info = (id: InfoTermId) => infoTerm(id, locale.value)
/** The stored source id stays; only its shown name follows the language. */
const wxSourceName = (source: string | undefined): string => source === 'manual METAR' ? t('apt.wx.manualMetar') : (source ?? 'METAR')
const loc = (text: string | null | undefined): string => text ? localizeAirportText(text, locale.value) : ''
/** Entered or stored numbers keep their precision; only the decimal separator follows the language. */
const show = (value: number | string | undefined): string => value === undefined ? '' : typeof value === 'number' ? n(value, { maximumFractionDigits: 10 }) : locale.value === 'de' ? value.replace('.', ',') : value
const dEffect = (target: Parameters<typeof daysToDeclaredEffect>[0], date: string) => daysToDeclaredEffect(target, date) ?? t('apt.unknown')
const dExpiry = (target: Parameters<typeof daysToDeclaredExpiry>[0], date: string) => daysToDeclaredExpiry(target, date) ?? t('apt.unknown')
const dateText = (date: string) => formatWhen(date) || t('apt.invalidDate')
const emit = defineEmits<{ entered: [leg: 'destination' | 'alternate', record: NonNullable<ReturnType<typeof runway.saveEntry>>] }>()
const recentStatus = ref('all')
const recentDate = ref('selected')
const recentSearch = ref('')
const recentOrder = ref('recent')
const expiryBy = ref('')
const differingDatesOnly = ref(false)
const incompleteSourceOnly = ref(false)
const missingSourceField = ref('any')
function countRecent(date: string) {
  const counts = { expired: 0, 'not-yet-effective': 0, 'within-declared-dates': 0, unknown: 0 }
  for (const record of runway.recent) counts[runwayFreshness(record.runway, date)]++
  return counts
}
const recentCounts = computed(() => countRecent(runway.assessmentDate))
const deviceCounts = computed(() => countRecent(runway.today))
const aerodromeCount = computed(() => new Set(runway.recent.map((record) => record.runway.aerodrome.toLowerCase())).size)
const filterDate = computed(() => !runway.automaticDate && recentDate.value === 'device' ? runway.today : runway.assessmentDate)
const visibleRecent = computed(() => runway.recent.filter((record) =>
  (recentStatus.value === 'all' || runwayFreshness(record.runway, filterDate.value) === recentStatus.value)
  && (!expiryBy.value || !!record.runway.expiryDate && record.runway.expiryDate <= expiryBy.value)
  && [record.runway.aerodrome, record.runway.designator, record.runway.source ?? ''].some((value) => value.toLowerCase().includes(recentSearch.value.trim().toLowerCase()))
  && (runway.automaticDate || !differingDatesOnly.value || runwayFreshness(record.runway, runway.assessmentDate) !== runwayFreshness(record.runway, runway.today))
  && (!incompleteSourceOnly.value || (missingSourceField.value === 'source' ? !record.runway.source?.trim() : missingSourceField.value === 'effective' ? !record.runway.effectiveDate : missingSourceField.value === 'expiry' ? !record.runway.expiryDate : !record.runway.source?.trim() || !record.runway.effectiveDate || !record.runway.expiryDate)),
).sort((a, b) => recentOrder.value === 'expiry' || recentOrder.value === 'effective'
  ? (a.runway[recentOrder.value === 'expiry' ? 'expiryDate' : 'effectiveDate'] ?? '9999-99-99').localeCompare(b.runway[recentOrder.value === 'expiry' ? 'expiryDate' : 'effectiveDate'] ?? '9999-99-99')
  : 0))
/** The station belongs to the aerodrome, so it is shown with its first listed direction only. */
const stationRows = computed(() => new Set(visibleRecent.value.filter((record, index, list) => list.findIndex((other) => isSameAerodromeIdentity(other.runway, record.runway)) === index)))
const stationDrafts = ref<Record<string, string>>({})
const stationRejected = ref('')
function saveStation(record: ManualRunwayRecord): void {
  const key = record.runway.aerodrome
  const typed = stationDrafts.value[key] ?? ''
  const value = normalizeIcaoInput(typed)
  if (value === null || value === record.runway.icao || !runway.setWeatherStation(record.runway, value)) {
    stationRejected.value = key
    return
  }
  stationRejected.value = ''
  delete stationDrafts.value[key]
}
function removeStation(record: ManualRunwayRecord): void {
  if (runway.setWeatherStation(record.runway, null)) delete stationDrafts.value[record.runway.aerodrome]
  stationRejected.value = ''
}
const sourceRevision = ref(0)
const sourceText = ref('')
const sourceSaveStatus = ref<'saved' | 'invalid' | 'unavailable' | 'cancelled' | null>(null)
const storedSources = computed(() => {
  void sourceRevision.value
  return loadAirportSources(runway.assessmentDate)
})
const sourceStatusLabels = computed(() => ({
  unknown: t('apt.sstatus.unknown'),
  'not-yet-effective': t('apt.sstatus.not-yet-effective'),
  expired: t('apt.sstatus.expired'),
  'within-declared-dates': t('apt.sstatus.within-declared-dates'),
  superseded: t('apt.sstatus.superseded'),
}))
function importSources(): void {
  const result = saveAirportSources(sourceText.value, runway.assessmentDate, () => window.confirm(t('apt.sources.confirmReplace')))
  sourceSaveStatus.value = result.status
  if (result.status === 'saved') { sourceText.value = ''; sourceRevision.value++ }
}
const freshness = computed(() => runway.current ? runwayFreshness(runway.current.record.runway, runway.assessmentDate) : 'unknown')
const draftDateError = computed(() => {
  if (runway.current) return undefined
  const result = validateManualRunway(runway.draft)
  return result.status === 'invalid' ? loc(result.errors.effectiveDate || result.errors.expiryDate) || undefined : undefined
})
const draftCheck = computed(() => {
  const result = validateManualRunway(runway.draft)
  const { effectiveDate, expiryDate } = runway.draft
  if (runway.current || !hasManualRunwayDraftContent(runway.draft)) return null
  if (result.status === 'invalid' && (result.errors.effectiveDate || result.errors.expiryDate)) return null
  return runwayFreshness({ effectiveDate: effectiveDate || undefined, expiryDate: expiryDate || undefined }, runway.assessmentDate)
})
const dateCheckDiffers = computed(() => {
  const declaration = runway.current?.record.runway ?? (draftCheck.value ? runway.draft : null)
  return !runway.automaticDate && declaration !== null && runwayFreshness(declaration, runway.assessmentDate) !== runwayFreshness(declaration, runway.today)
})
const cycle = computed(() => airacCycleStart(runway.assessmentDate))
const freshnessLabels = computed(() => ({ unknown: t('apt.fresh.unknown'), 'not-yet-effective': t('apt.fresh.not-yet-effective'), expired: t('apt.fresh.expired'), 'within-declared-dates': t('apt.fresh.within-declared-dates') }))
const surfaceTypeLabels = computed(() => ({ paved: t('apt.type.paved'), unpaved: t('apt.type.unpaved'), grass: t('apt.type.grass') }))
const conditionText = (value: string) => t(`apt.cond.${value}` as MessageKey)
const snowText = (value: string, grass: boolean) => t(`apt.snow.${grass ? 'grass.' : ''}${value}` as MessageKey)
const wxSuggestionKey = computed<MessageKey>(() => runway.draft.surfaceCondition === 'soft-ground' ? 'apt.wx.suggestedSoft' : 'apt.wx.suggestedWet')
const depthLimit = computed(() => t(showSnowType.value ? 'apt.depthLimitSnow' : 'apt.depthLimitOther'))
const snowTypeEmpty = computed(() => t(grassSnow.value ? 'apt.snowIceOrNone' : 'apt.selectSnowType'))
const dateHint = computed(() => t(runway.automaticDate ? 'apt.dateCheck.hintAuto' : 'apt.dateCheck.hintFixed'))
const airacAge = (cycles: number | null) => t(cycles === null ? 'apt.airac.unknown' : cycles === 0 ? 'apt.airac.current' : cycles === 1 ? 'apt.airac.one' : 'apt.airac.many', { cycles: cycles ?? 0 })
const conditionOptions = computed(() => {
  const type = runway.draft.surfaceType
  return type === 'paved' || type === 'unpaved' || type === 'grass' ? SURFACE_CONDITIONS[type] : []
})
const showSnowType = computed(() => isSnowCondition(runway.draft.surfaceType, runway.draft.surfaceCondition))
const grassSnow = computed(() => showSnowType.value && runway.draft.surfaceType === 'grass')
const showDamp = computed(() => isDampGrassCondition(runway.draft.surfaceType, runway.draft.surfaceCondition))
const showDepth = computed(() => isDepthCondition(runway.draft.surfaceType, runway.draft.surfaceCondition))
const conditionLabel = computed(() => {
  const record = runway.current?.record
  if (!record) return ''
  return SURFACE_CONDITIONS[record.runway.surface.type].some((option) => option.value === record.runway.surface.condition) ? conditionText(record.runway.surface.condition) : ''
})
const savedAt = computed(() => {
  if (!runway.saved) return ''
  const time = new Date(runway.saved.savedAt)
  return Number.isNaN(time.getTime()) ? t('apt.unavailable') : formatWhen(time.toISOString())
})
const errorCount = computed(() => Object.keys(runway.errors).length + Object.values(runway.obstacleErrors).reduce((sum, row) => sum + Object.keys(row).length, 0))
const obstacleError = (id: string, field: ObstacleField): string | undefined => runway.showErrors ? loc(runway.obstacleErrors[id]?.[field]) || undefined : undefined
const obstacleErrorId = (id: string, field: ObstacleField) => `obstacle-${id}-${field}-error`

function selectRecent(record: (typeof runway.recent)[number]): void {
  const selected = `${formatWhen(runway.assessmentDate)}: ${freshnessLabels.value[runwayFreshness(record.runway, runway.assessmentDate)]}`
  const device = runway.automaticDate ? '' : t('apt.recent.confirmDevice', { today: formatWhen(runway.today), status: freshnessLabels.value[runwayFreshness(record.runway, runway.today)] })
  if (window.confirm(t('apt.recent.confirm', { aerodrome: record.runway.aerodrome, designator: record.runway.designator, selected, device }))) runway.selectRecent(record)
}

/** Designators that share values with the direction in the form. */
const sharedWith = computed(() => {
  const target = runway.oppositeOf ?? runway.editingLibrary ?? (runway.enteringLeg ? null : runway.current?.record)
  if (!target) return ''
  const own = runway.oppositeOf ? null : target.runway.designator.toLowerCase()
  return findAerodrome(runway.aerodromes, target.runway)?.runways.map((direction) => direction.runway.designator).filter((designator) => designator.toLowerCase() !== own).join(', ') ?? ''
})

function addOpposite(record: (typeof runway.recent)[number]): void {
  if (!runway.startOpposite(record)) return
  void nextTick(() => document.getElementById('manual-runway-tora')?.focus())
}

function error(field: ManualRunwayField): string | undefined {
  return runway.showErrors ? loc(runway.errors[field]) || undefined : undefined
}
function describedBy(field: ManualRunwayField): string | undefined {
  return error(field) ? `manual-runway-${field}-error` : undefined
}

// Flight Prep has no save step: a complete, valid declaration is stored after a short pause in typing, which also puts it into the library.
// An incomplete one reports its missing values at the fields once the pilot has started typing.
const AUTO_SAVE_DELAY_MS = 600
let autoSaveTimer: ReturnType<typeof setTimeout> | undefined
let pendingSave: (() => void) | null = null
function flushAutoSave(): void {
  clearTimeout(autoSaveTimer)
  const run = pendingSave
  pendingSave = null
  run?.()
}
if (props.compact) {
  watch(() => JSON.stringify(runway.draft), () => {
    clearTimeout(autoSaveTimer)
    pendingSave = null
    // The opposite direction is stored only by its own button, so optional distances are not cut off.
    if (runway.oppositeOf) return
    if (!hasManualRunwayDraftContent(runway.draft)) { runway.showErrors = false; return }
    runway.showErrors = true
    if (runway.editingLibrary || runway.validation.status !== 'valid') return
    if (runway.enteringLeg) {
      pendingSave = () => {
        const leg = runway.enteringLeg
        const record = leg ? runway.saveEntry() : null
        if (leg && record) emit('entered', leg, record)
      }
    } else if (!runway.current) {
      pendingSave = () => { if (!runway.current && runway.validation.status === 'valid') runway.save() }
    } else return
    autoSaveTimer = setTimeout(flushAutoSave, AUTO_SAVE_DELAY_MS)
  }, { flush: 'sync' })
  // Leaving Flight Prep, or reloading, right after typing must not lose the entry.
  window.addEventListener('pagehide', flushAutoSave)
  onScopeDispose(() => {
    window.removeEventListener('pagehide', flushAutoSave)
    flushAutoSave()
  })
}

// Synchronous local storage: restore before first render so no empty form flashes.
if (!runway.loaded) runway.load()
</script>

<template>
  <form class="panel manual-runway" novalidate aria-labelledby="manual-runway-heading" @submit.prevent="runway.oppositeOf ? runway.saveOpposite() : runway.save()">
    <h2 id="manual-runway-heading">{{ t('apt.title') }}</h2>
    <p v-if="runway.editingLibrary" role="status">{{ t('apt.editing', { aerodrome: runway.editingLibrary.runway.aerodrome, designator: runway.editingLibrary.runway.designator }) }} <button type="button" @click="runway.cancelLibraryEdit()">{{ t('apt.cancelEdit') }}</button></p>
    <p v-if="runway.enteringLeg" role="status">{{ t(runway.enteringLeg === 'alternate' ? 'apt.enteringAlternate' : 'apt.enteringDestination') }} <button type="button" @click="runway.cancelEntry()">{{ t('apt.cancelEntry') }}</button></p>
    <p v-if="runway.oppositeOf" role="status" data-testid="opposite-entry">{{ t('apt.opposite.entering', { aerodrome: runway.oppositeOf.runway.aerodrome, designator: runway.oppositeOf.runway.designator }) }} <button type="button" @click="runway.cancelEntry()">{{ t('apt.opposite.cancel') }}</button></p>
    <p v-if="sharedWith" class="hint" data-testid="shared-with">{{ t('apt.opposite.sharedWith', { designators: sharedWith }) }}</p>
    <p class="provenance"><strong>{{ t('apt.provenance') }}</strong></p>
    <InputHelp :label="info('runwaySource').label">{{ info('runwaySource').explanation }}</InputHelp>
    <p v-if="runway.storageError" role="alert" class="storage-error">{{ loc(runway.storageError) }}</p>
    <p v-if="runway.recentError" role="alert" class="storage-error">{{ t('apt.recent.readError') }}</p>

    <AdvancedSection :summary="t('apt.dateCheck.title')" :active="!runway.automaticDate">
    <section :aria-label="t('apt.dateCheck.title')">
      <div class="field"><label for="runway-assessment-date">{{ t('apt.dateCheck.label') }}</label><input id="runway-assessment-date" :value="runway.assessmentDate" type="date" @input="runway.selectAssessmentDate(($event.target as HTMLInputElement).value)" /></div>
      <button type="button" @click="runway.useToday()">{{ t('apt.dateCheck.useToday') }}</button>
      <p class="hint">{{ dateHint }}</p>
      <p v-if="!runway.automaticDate && runway.current">{{ t('apt.dateCheck.deviceNote', { today: formatWhen(runway.today), status: freshnessLabels[runwayFreshness(runway.current.record.runway, runway.today)] }) }}</p>
      <p v-if="dateCheckDiffers" role="status">{{ t('apt.dateCheck.differ') }}</p>
      <p v-if="draftDateError" role="alert">{{ t('apt.dateCheck.draftUnavailable', { error: draftDateError }) }}</p>
      <p v-if="draftCheck" role="status"><strong>{{ t('apt.dateCheck.draftLabel') }}</strong> {{ freshnessLabels[draftCheck] }} {{ t('apt.dateCheck.draftTail') }}</p>
      <p v-if="draftCheck && !runway.automaticDate">{{ t('apt.dateCheck.draftDevice', { today: formatWhen(runway.today), status: freshnessLabels[runwayFreshness({ effectiveDate: runway.draft.effectiveDate || undefined, expiryDate: runway.draft.expiryDate || undefined }, runway.today)] }) }}</p>
      <template v-if="draftCheck">
        <p>{{ t('apt.days.effectDraft', { days: dEffect(runway.draft, runway.assessmentDate) }) }}</p>
        <p>{{ t('apt.days.expiryDraft', { days: dExpiry(runway.draft, runway.assessmentDate) }) }}</p>
        <p v-if="!runway.automaticDate">{{ t('apt.days.deviceDraft', { today: formatWhen(runway.today), effect: dEffect(runway.draft, runway.today), expiry: dExpiry(runway.draft, runway.today) }) }}</p>
      </template>
    </section>
    </AdvancedSection>
    <AdvancedSection v-if="!props.compact" :summary="t('apt.sources.title')">
    <section :aria-label="t('apt.sources.title')">
      <h3>{{ t('apt.sources.title') }}</h3>
      <p class="hint">{{ t('apt.sources.hint') }}</p>
      <p v-if="storedSources.status === 'unavailable' || storedSources.status === 'invalid'" role="alert" class="storage-error">{{ t('apt.sources.readError') }}</p>
      <p v-else-if="storedSources.status === 'empty'">{{ t('apt.sources.empty') }}</p>
      <ul v-else-if="storedSources.status === 'parsed'">
        <li v-for="(record, index) in storedSources.records" :key="index">
          <template v-if="record.status === 'restored'">
            <strong>{{ record.source.aerodrome }} — {{ record.source.runway }}</strong>:
            {{ t('apt.sources.record', { status: sourceStatusLabels[record.temporalStatus], provider: record.source.provider, dataset: record.source.dataset, version: record.source.version, retrievedAt: formatWhen(record.retrievedAt) }) }}
          </template>
        </li>
      </ul>
      <label for="airport-source-import">{{ t('apt.sources.import') }}</label>
      <textarea id="airport-source-import" v-model="sourceText" rows="3"></textarea>
      <button type="button" :disabled="!sourceText.trim()" @click="importSources()">{{ t('apt.sources.store') }}</button>
      <p v-if="sourceSaveStatus === 'saved'" role="status">{{ t('apt.sources.saved') }}</p>
      <p v-else-if="sourceSaveStatus === 'cancelled'" role="status">{{ t('apt.sources.cancelled') }}</p>
      <p v-else-if="sourceSaveStatus === 'invalid'" role="alert">{{ t('apt.sources.invalid') }}</p>
      <p v-else-if="sourceSaveStatus === 'unavailable'" role="alert">{{ t('apt.sources.unavailable') }}</p>
    </section>
    </AdvancedSection>
    <AdvancedSection v-if="runway.recent.length && !runway.editingLibrary && !runway.oppositeOf" :summary="t('apt.recent.summary', { count: aerodromeCount })">
    <section :aria-label="t('apt.recent.title')">
      <h3>{{ t('apt.recent.title') }}</h3>
      <label for="recent-search">{{ t('apt.recent.search') }}</label>
      <input id="recent-search" v-model="recentSearch" type="search" />
      <label for="recent-expiry-by">{{ t('apt.recent.expiryBy') }}</label>
      <input id="recent-expiry-by" v-model="expiryBy" type="date" />
      <p v-if="expiryBy" class="hint">{{ t('apt.recent.expiryHint') }}</p>
      <p><label><input id="incomplete-source-only" v-model="incompleteSourceOnly" type="checkbox" /> {{ t('apt.recent.incompleteOnly') }}</label></p>
      <template v-if="incompleteSourceOnly">
        <label for="missing-source-field">{{ t('apt.recent.missing') }}</label>
        <select id="missing-source-field" v-model="missingSourceField">
          <option value="any">{{ t('apt.recent.missingAny') }}</option>
          <option value="source">{{ t('apt.recent.missingSource') }}</option>
          <option value="effective">{{ t('apt.recent.missingEffective') }}</option>
          <option value="expiry">{{ t('apt.recent.missingExpiry') }}</option>
        </select>
      </template>
      <p v-if="incompleteSourceOnly" class="hint">{{ t('apt.recent.completeHint') }}</p>
      <label for="recent-order">{{ t('apt.recent.order') }}</label>
      <select id="recent-order" v-model="recentOrder">
        <option value="recent">{{ t('apt.recent.orderRecent') }}</option>
        <option value="expiry">{{ t('apt.recent.orderExpiry') }}</option>
        <option value="effective">{{ t('apt.recent.orderEffective') }}</option>
      </select>
      <p>{{ t('apt.recent.checkFor', { date: dateText(runway.assessmentDate) }) }}</p>
      <p :aria-label="t('apt.recent.totalsLabel')">{{ t('apt.recent.totals', { total: runway.recent.length, expired: recentCounts.expired, notYet: recentCounts['not-yet-effective'], within: recentCounts['within-declared-dates'], unknown: recentCounts.unknown }) }}</p>
      <p v-if="!runway.automaticDate" :aria-label="t('apt.recent.deviceTotalsLabel')">{{ t('apt.recent.deviceTotals', { today: formatWhen(runway.today), total: runway.recent.length, expired: deviceCounts.expired, notYet: deviceCounts['not-yet-effective'], within: deviceCounts['within-declared-dates'], unknown: deviceCounts.unknown }) }}</p>
      <template v-if="!runway.automaticDate">
        <label for="recent-date">{{ t('apt.recent.filterDate') }}</label>
        <select id="recent-date" v-model="recentDate">
          <option value="selected">{{ t('apt.recent.filterSelected', { date: formatWhen(runway.assessmentDate) || t('apt.invalid') }) }}</option>
          <option value="device">{{ t('apt.recent.filterDevice', { today: formatWhen(runway.today) }) }}</option>
        </select>
      </template>
      <label for="recent-status">{{ t('apt.recent.filterStatus') }}</label>
      <select id="recent-status" v-model="recentStatus">
        <option value="all">{{ t('apt.recent.all') }}</option>
        <option value="expired">{{ t('apt.recent.expired') }}</option>
        <option value="not-yet-effective">{{ t('apt.recent.notYet') }}</option>
        <option value="within-declared-dates">{{ t('apt.recent.within') }}</option>
        <option value="unknown">{{ t('apt.recent.unknown') }}</option>
      </select>
      <p v-if="!visibleRecent.length">{{ t('apt.recent.none') }}</p>
      <p v-if="!runway.automaticDate"><label><input id="differing-dates-only" v-model="differingDatesOnly" type="checkbox" /> {{ t('apt.recent.differOnly') }}</label></p>
      <p v-if="recentStatus !== 'all'">{{ t('apt.recent.filterUses', { date: dateText(filterDate) }) }}</p>
      <ul class="recent-runways"><li v-for="record in visibleRecent" :key="JSON.stringify([record.runway.aerodrome, record.runway.designator])">
        <button type="button" class="select-recent" @click="selectRecent(record)">{{ t('apt.recent.select', { aerodrome: record.runway.aerodrome, designator: record.runway.designator, status: freshnessLabels[runwayFreshness(record.runway, runway.assessmentDate)] }) }}</button>
        <button v-if="runway.canAddOpposite(record)" type="button" :aria-label="t('apt.opposite.addFor', { aerodrome: record.runway.aerodrome, designator: record.runway.designator })" @click="addOpposite(record)">{{ t('apt.opposite.add') }}</button>
        <button type="button" :aria-label="t('apt.recent.removeLabel', { aerodrome: record.runway.aerodrome, designator: record.runway.designator })" @click="runway.removeRecent(record)">{{ t('apt.recent.remove') }}</button>
        <p v-if="!runway.automaticDate">{{ t('apt.recent.deviceStatus', { today: formatWhen(runway.today), status: freshnessLabels[runwayFreshness(record.runway, runway.today)] }) }}</p>
        <p v-if="!runway.automaticDate && runwayFreshness(record.runway, runway.assessmentDate) !== runwayFreshness(record.runway, runway.today)"><strong>{{ t('apt.recent.differBold') }}</strong> {{ t('apt.recent.differTail') }}</p>
        <p>{{ t('apt.recent.sourceLine', { source: record.runway.source || t('apt.unknown'), effective: formatWhen(record.runway.effectiveDate ?? '') || t('apt.unknown'), expiry: formatWhen(record.runway.expiryDate ?? '') || t('apt.unknown') }) }}</p>
        <details v-if="stationRows.has(record)" class="weather-station">
          <summary>{{ record.runway.weatherStation ? t('apt.station.summary', { station: record.runway.weatherStation }) : t('apt.station.none') }}</summary>
          <form @submit.prevent="saveStation(record)">
            <label>{{ t('apt.station.label', { aerodrome: record.runway.aerodrome }) }}<input v-model="stationDrafts[record.runway.aerodrome]" type="text" maxlength="4" autocomplete="off" @input="stationRejected = ''" /></label>
            <button type="submit">{{ t('apt.station.save') }}</button>
            <button v-if="record.runway.weatherStation" type="button" @click="removeStation(record)">{{ t('apt.station.remove') }}</button>
          </form>
          <p v-if="stationRejected === record.runway.aerodrome" class="field-error" role="alert">{{ t('wx.station.invalid') }}</p>
        </details>
        <p>{{ t('apt.days.effect', { days: dEffect(record.runway, runway.assessmentDate) }) }}</p>
        <p>{{ t('apt.days.expiry', { days: dExpiry(record.runway, runway.assessmentDate) }) }}</p>
        <p v-if="!runway.automaticDate">{{ t('apt.days.device', { today: formatWhen(runway.today), effect: dEffect(record.runway, runway.today), expiry: dExpiry(record.runway, runway.today) }) }}</p>
      </li></ul>
      <DataFileActions />
    </section>
    </AdvancedSection>
    <!-- A new device has no library yet and restores it from here. -->
    <AdvancedSection v-else-if="!runway.recent.length && !runway.editingLibrary && !runway.oppositeOf" :summary="t('data.title')">
      <DataFileActions />
    </AdvancedSection>
    <div class="fields">
      <div class="field">
        <label for="manual-runway-icao">{{ t('apt.icao') }}</label>
        <input id="manual-runway-icao" :value="runway.draft.icao" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false"
          maxlength="4" :disabled="runway.draft.noIcao" :aria-invalid="!!error('icao')" :aria-describedby="describedBy('icao')"
          @input="runway.draft.icao = ($event.target as HTMLInputElement).value.replace(/[a-z]/g, (c) => c.toUpperCase())" />
      </div>
      <div class="field">
        <label for="manual-runway-designator">{{ t('apt.designator') }}</label>
        <input id="manual-runway-designator" v-model="runway.draft.designator" type="text" autocomplete="off"
          :maxlength="MAX_DESIGNATOR_LENGTH" :aria-invalid="!!error('designator')" :aria-describedby="describedBy('designator')" />
      </div>
    </div>
    <p v-if="runway.saved?.runway.needsReview" class="field-error" role="alert">{{ t('apt.needsReview', { aerodrome: runway.saved.runway.aerodrome, airportName: runway.saved.runway.airportName ?? '' }) }}</p>
    <AdvancedSection :summary="t('apt.nameBearing')" :active="!!(runway.draft.airportName || runway.draft.noIcao || runway.saved?.runway.needsReview || error('icao') || runway.draft.heading || runway.draft.headingReference || runway.draft.variation || error('airportName') || error('heading') || error('headingReference') || error('variation') || error('variationDirection'))">
      <div class="field">
        <label class="inline-check"><input id="manual-runway-no-icao" v-model="runway.draft.noIcao" type="checkbox" @change="runway.draft.icao = ''" /> {{ t('apt.noIcao') }}</label>
      </div>
      <div class="field">
        <label for="manual-runway-airport-name">{{ runway.draft.noIcao ? t('apt.airportName') : t('apt.airportNameOptional') }}</label>
        <input id="manual-runway-airport-name" v-model="runway.draft.airportName" type="text" autocomplete="off"
          :maxlength="MAX_AIRPORT_NAME_LENGTH" :aria-invalid="!!error('airportName')" :aria-describedby="describedBy('airportName')" />
      </div>
      <div class="field">
        <label for="manual-runway-bearing">{{ t('apt.bearing') }}</label>
        <input id="manual-runway-bearing" v-model="runway.draft.heading" type="text" inputmode="decimal" autocomplete="off"
          :aria-invalid="!!error('heading')" :aria-describedby="describedBy('heading')" />
      </div>
      <div class="field">
        <div class="help-head"><label for="manual-runway-bearing-reference">{{ t('apt.bearingReference') }}</label><InfoPopover term="windReference" /></div>
        <select id="manual-runway-bearing-reference" v-model="runway.draft.headingReference" :aria-invalid="!!error('headingReference')" :aria-describedby="describedBy('headingReference')">
          <option value="">{{ t('perf.wind.refNotStated') }}</option><option value="magnetic">{{ t('perf.wind.refMagnetic') }}</option><option value="true">{{ t('perf.wind.refTrue') }}</option>
        </select>
      </div>
      <div class="field">
        <div class="help-head"><label for="manual-runway-variation">{{ t('apt.variationLabel') }}</label><InfoPopover term="magneticVariation" /></div>
        <input id="manual-runway-variation" v-model="runway.draft.variation" type="text" inputmode="decimal" autocomplete="off"
          :aria-invalid="!!error('variation')" :aria-describedby="describedBy('variation')" />
      </div>
      <div class="field">
        <div class="help-head"><label for="manual-runway-variation-direction">{{ t('perf.wind.variationDirection') }}</label><InfoPopover term="variationDirection" /></div>
        <select id="manual-runway-variation-direction" v-model="runway.draft.variationDirection" :aria-invalid="!!error('variationDirection')" :aria-describedby="describedBy('variationDirection')">
          <option value="">{{ t('perf.wind.selectEW') }}</option><option value="E">{{ t('perf.wind.east') }}</option><option value="W">{{ t('perf.wind.west') }}</option>
        </select>
      </div>
    </AdvancedSection>
    <p v-if="error('icao')" :id="describedBy('icao')" class="field-error">{{ error('icao') }}</p>
    <p v-if="error('airportName')" :id="describedBy('airportName')" class="field-error">{{ error('airportName') }}</p>
    <p v-if="error('heading')" :id="describedBy('heading')" class="field-error">{{ error('heading') }}</p>
    <p v-if="error('headingReference')" :id="describedBy('headingReference')" class="field-error">{{ error('headingReference') }}</p>
    <p v-if="error('variation')" :id="describedBy('variation')" class="field-error">{{ error('variation') }}</p>
    <p v-if="error('variationDirection')" :id="describedBy('variationDirection')" class="field-error">{{ error('variationDirection') }}</p>
    <p v-if="error('designator')" :id="describedBy('designator')" class="field-error">{{ error('designator') }}</p>

    <fieldset>
      <legend>{{ t('apt.distances') }}</legend>
      <div class="value-unit">
        <div class="field">
          <label for="manual-runway-tora">{{ t('apt.tora') }}</label>
          <InputHelp :label="info('tora').label">{{ info('tora').explanation }}</InputHelp>
          <input id="manual-runway-tora" v-model="runway.draft.tora" type="text" inputmode="decimal"
            :aria-invalid="!!error('tora')" :aria-describedby="describedBy('tora')" />
        </div>
        <div class="field">
          <label class="sr-only" for="manual-runway-tora-unit">{{ t('apt.toraUnit') }}</label>
          <select id="manual-runway-tora-unit" v-model="runway.draft.toraUnit" :aria-invalid="!!error('toraUnit')" :aria-describedby="describedBy('toraUnit')">
            <option value="">{{ t('apt.selectUnit') }}</option><option value="m">m</option><option value="ft">ft</option>
          </select>
        </div>
      </div>
      <p v-if="error('tora')" :id="describedBy('tora')" class="field-error">{{ error('tora') }}</p>
      <p v-if="error('toraUnit')" :id="describedBy('toraUnit')" class="field-error">{{ error('toraUnit') }}</p>
      <div class="value-unit">
        <div class="field">
          <label for="manual-runway-lda">{{ t('apt.lda') }}</label>
          <InputHelp :label="info('lda').label">{{ info('lda').explanation }}</InputHelp>
          <input id="manual-runway-lda" v-model="runway.draft.lda" type="text" inputmode="decimal"
            :aria-invalid="!!error('lda')" :aria-describedby="describedBy('lda')" />
        </div>
        <div class="field">
          <label class="sr-only" for="manual-runway-lda-unit">{{ t('apt.ldaUnit') }}</label>
          <select id="manual-runway-lda-unit" v-model="runway.draft.ldaUnit" :aria-invalid="!!error('ldaUnit')" :aria-describedby="describedBy('ldaUnit')">
            <option value="">{{ t('apt.selectUnit') }}</option><option value="m">m</option><option value="ft">ft</option>
          </select>
        </div>
      </div>
      <p v-if="error('lda')" :id="describedBy('lda')" class="field-error">{{ error('lda') }}</p>
      <p v-if="error('ldaUnit')" :id="describedBy('ldaUnit')" class="field-error">{{ error('ldaUnit') }}</p>
      <AdvancedSection :summary="t('apt.todaAsdaSlope')" stack :active="!!(runway.draft.toda || runway.draft.asda || runway.draft.slope || runway.draft.slopeDirection || error('toda') || error('asda') || error('slope') || error('slopeDirection'))">
      <div class="value-unit">
        <div class="field">
          <label for="manual-runway-toda">{{ t('apt.toda') }}</label>
          <InputHelp :label="info('toda').label">{{ info('toda').explanation }}</InputHelp>
          <input id="manual-runway-toda" v-model="runway.draft.toda" type="text" inputmode="decimal"
            :aria-invalid="!!error('toda')" :aria-describedby="describedBy('toda')" />
        </div>
        <div class="field">
          <label class="sr-only" for="manual-runway-toda-unit">{{ t('apt.todaUnit') }}</label>
          <select id="manual-runway-toda-unit" v-model="runway.draft.todaUnit" :aria-invalid="!!error('todaUnit')" :aria-describedby="describedBy('todaUnit')">
            <option value="">{{ t('apt.selectUnit') }}</option><option value="m">m</option><option value="ft">ft</option>
          </select>
        </div>
      </div>
      <p v-if="error('toda')" :id="describedBy('toda')" class="field-error">{{ error('toda') }}</p>
      <p v-if="error('todaUnit')" :id="describedBy('todaUnit')" class="field-error">{{ error('todaUnit') }}</p>
      <div class="value-unit">
        <div class="field">
          <label for="manual-runway-asda">{{ t('apt.asda') }}</label>
          <InfoPopover term="asda" />
          <input id="manual-runway-asda" v-model="runway.draft.asda" type="text" inputmode="decimal"
            :aria-invalid="!!error('asda')" :aria-describedby="describedBy('asda')" />
        </div>
        <div class="field">
          <label class="sr-only" for="manual-runway-asda-unit">{{ t('apt.asdaUnit') }}</label>
          <select id="manual-runway-asda-unit" v-model="runway.draft.asdaUnit" :aria-invalid="!!error('asdaUnit')" :aria-describedby="describedBy('asdaUnit')">
            <option value="">{{ t('apt.selectUnit') }}</option><option value="m">m</option><option value="ft">ft</option>
          </select>
        </div>
      </div>
      <p v-if="error('asda')" :id="describedBy('asda')" class="field-error">{{ error('asda') }}</p>
      <p v-if="error('asdaUnit')" :id="describedBy('asdaUnit')" class="field-error">{{ error('asdaUnit') }}</p>
      <InputHelp :label="info('asda').label">{{ info('asda').explanation }}</InputHelp>
      <div class="value-unit">
        <div class="field">
          <label for="manual-runway-slope">{{ t('apt.slope') }}</label>
          <InfoPopover term="runwaySlope" context="Declared" />
          <input id="manual-runway-slope" v-model="runway.draft.slope" type="text" inputmode="decimal"
            :aria-invalid="!!error('slope')" :aria-describedby="describedBy('slope')" />
        </div>
        <div class="field">
          <label for="manual-runway-slope-direction">{{ t('apt.slopeDirection') }}</label>
          <select id="manual-runway-slope-direction" v-model="runway.draft.slopeDirection" :aria-invalid="!!error('slopeDirection')" :aria-describedby="describedBy('slopeDirection')">
            <option value="">{{ t('apt.selectDirection') }}</option><option value="up">{{ t('apt.slopeUp') }}</option><option value="down">{{ t('apt.slopeDown') }}</option>
          </select>
        </div>
      </div>
      <p v-if="error('slope')" :id="describedBy('slope')" class="field-error">{{ error('slope') }}</p>
      <p v-if="error('slopeDirection')" :id="describedBy('slopeDirection')" class="field-error">{{ error('slopeDirection') }}</p>
      </AdvancedSection>
    </fieldset>

    <AdvancedSection :summary="t('apt.elevationOptional')" stack :active="!!(runway.draft.fieldElevation || error('fieldElevation') || error('fieldElevationUnit'))">
    <fieldset>
      <legend>{{ t('apt.elevation') }}</legend>
      <div class="value-unit">
        <div class="field">
          <label for="manual-runway-elevation">{{ t('apt.elevation') }}</label>
          <input id="manual-runway-elevation" v-model="runway.draft.fieldElevation" type="text" inputmode="text"
            :aria-invalid="!!error('fieldElevation')" :aria-describedby="describedBy('fieldElevation')" />
        </div>
        <div class="field">
          <label class="sr-only" for="manual-runway-elevation-unit">{{ t('apt.elevationUnit') }}</label>
          <select id="manual-runway-elevation-unit" v-model="runway.draft.fieldElevationUnit" :aria-invalid="!!error('fieldElevationUnit')" :aria-describedby="describedBy('fieldElevationUnit')">
            <option value="">{{ t('apt.selectUnit') }}</option><option value="m">m</option><option value="ft">ft</option>
          </select>
        </div>
      </div>
      <p v-if="error('fieldElevation')" :id="describedBy('fieldElevation')" class="field-error">{{ error('fieldElevation') }}</p>
      <p v-if="error('fieldElevationUnit')" :id="describedBy('fieldElevationUnit')" class="field-error">{{ error('fieldElevationUnit') }}</p>
      <InputHelp :label="info('runwayFieldElevation').label">{{ info('runwayFieldElevation').explanation }}</InputHelp>
    </fieldset>
    </AdvancedSection>

    <fieldset>
      <legend>{{ t('apt.surface') }}</legend>
      <div class="fields">
        <div class="field">
          <label for="manual-runway-surface-type">{{ t('apt.surfaceType') }}</label>
          <select id="manual-runway-surface-type" v-model="runway.draft.surfaceType" :aria-invalid="!!error('surfaceType')" :aria-describedby="describedBy('surfaceType')">
            <option value="">{{ t('apt.selectSurfaceType') }}</option>
            <option v-for="type in SURFACE_TYPES" :key="type" :value="type">{{ surfaceTypeLabels[type] }}</option>
          </select>
        </div>
        <div class="field">
          <label for="manual-runway-surface-condition">{{ t('apt.surfaceCondition') }}</label>
          <select id="manual-runway-surface-condition" v-model="runway.draft.surfaceCondition" @change="runway.chooseSurface()" :disabled="!conditionOptions.length"
            :aria-invalid="!!error('surfaceCondition')" :aria-describedby="describedBy('surfaceCondition')">
            <option value="">{{ t('apt.selectSurfaceCondition') }}</option>
            <option v-for="option in conditionOptions" :key="option.value" :value="option.value">{{ conditionText(option.value) }}</option>
          </select>
          <InputHelp :label="info('surfaceCondition').label">{{ info('surfaceCondition').explanation }}</InputHelp>
        </div>
        <div v-if="showSnowType" class="field">
          <label for="manual-runway-snow-type">{{ t('apt.snowType') }}</label>
          <select id="manual-runway-snow-type" v-model="runway.draft.snowType" :aria-invalid="!!error('snowType')" :aria-describedby="describedBy('snowType')">
            <option value="">{{ snowTypeEmpty }}</option>
            <option v-for="option in SNOW_TYPES" :key="option.value" :value="option.value">{{ snowText(option.value, grassSnow) }}</option>
          </select>
          <p v-if="grassSnow" class="hint">{{ t('apt.snowHint') }}</p>
        </div>
        <div v-if="showDamp" class="field">
          <label for="manual-runway-damp-confirmed">
            <input id="manual-runway-damp-confirmed" v-model="runway.draft.surfaceDampConfirmed" type="checkbox" />
            {{ t('apt.damp') }}
          </label>
          <p class="hint">{{ t('apt.dampHint', { test: DAMP_GRASS_THUMB_TEST }) }}</p>
        </div>
        <div v-if="showDepth" class="field">
          <label for="manual-runway-surface-depth">{{ t('apt.depth') }}</label>
          <input id="manual-runway-surface-depth" v-model="runway.draft.surfaceDepthCm" inputmode="decimal" autocomplete="off"
            :aria-invalid="!!error('surfaceDepthCm')" :aria-describedby="describedBy('surfaceDepthCm')" />
          <p class="hint">{{ t('apt.depthHint', { limit: depthLimit }) }}</p>
        </div>
      </div>
      <p v-if="runway.weatherSurface" role="status">{{ t(wxSuggestionKey, { source: wxSourceName(runway.weatherSurface.source), station: runway.weatherSurface.station, time: formatWhen(runway.weatherSurface.time) }) }}<span v-if="runway.weatherSurface.source === 'TAF'"> · {{ t('apt.wx.valid', { from: formatWhen(runway.weatherSurface.validFrom ?? ''), to: formatWhen(runway.weatherSurface.validTo ?? '') }) }}</span>{{ t('apt.wx.tail') }}</p>
      <p v-if="error('surfaceType')" :id="describedBy('surfaceType')" class="field-error">{{ error('surfaceType') }}</p>
      <p v-if="error('surfaceCondition')" :id="describedBy('surfaceCondition')" class="field-error">{{ error('surfaceCondition') }}</p>
      <p v-if="error('snowType')" :id="describedBy('snowType')" class="field-error">{{ error('snowType') }}</p>
      <p v-if="error('surfaceDepthCm')" :id="describedBy('surfaceDepthCm')" class="field-error">{{ error('surfaceDepthCm') }}</p>
    </fieldset>

    <AdvancedSection :summary="t('apt.obst.summary')" stack :active="runway.draft.obstacles.length > 0">
    <fieldset class="obstacles">
      <legend>{{ t('apt.obst.legend') }}</legend>
      <p>{{ t('apt.obst.intro') }}</p>
      <p v-if="error('obstacles')" class="field-error">{{ error('obstacles') }}</p>
      <div v-for="(row, index) in runway.draft.obstacles" :key="row.id" class="obstacle-row" data-obstacle-editor role="group" :aria-label="t('apt.obst.group', { n: index + 1 })">
        <div class="field"><label :for="`${row.id}-description`">{{ t('apt.obst.description', { n: index + 1 }) }}</label><input :id="`${row.id}-description`" v-model="row.description" :maxlength="MAX_OBSTACLE_DESCRIPTION_LENGTH" :aria-invalid="!!obstacleError(row.id, 'description')" :aria-describedby="obstacleError(row.id, 'description') ? obstacleErrorId(row.id, 'description') : undefined" /><p v-if="obstacleError(row.id, 'description')" :id="obstacleErrorId(row.id, 'description')" class="field-error">{{ obstacleError(row.id, 'description') }}</p></div>
        <div class="value-unit">
          <div class="field"><label :for="`${row.id}-height`">{{ t('apt.obst.height', { n: index + 1 }) }}</label><input :id="`${row.id}-height`" v-model="row.height" type="text" inputmode="decimal" :aria-invalid="!!obstacleError(row.id, 'height')" :aria-describedby="obstacleError(row.id, 'height') ? obstacleErrorId(row.id, 'height') : undefined" /></div>
          <div class="field"><label class="sr-only" :for="`${row.id}-height-unit`">{{ t('apt.obst.heightUnit', { n: index + 1 }) }}</label><select :id="`${row.id}-height-unit`" v-model="row.heightUnit" :aria-invalid="!!obstacleError(row.id, 'heightUnit')"><option value="">{{ t('apt.selectUnit') }}</option><option value="ft">ft</option><option value="m">m</option></select></div>
        </div>
        <p v-if="obstacleError(row.id, 'height')" :id="obstacleErrorId(row.id, 'height')" class="field-error">{{ obstacleError(row.id, 'height') }}</p>
        <p v-if="obstacleError(row.id, 'heightUnit')" class="field-error">{{ obstacleError(row.id, 'heightUnit') }}</p>
        <div class="field"><label :for="`${row.id}-reference`">{{ t('apt.obst.reference', { n: index + 1 }) }}</label><select :id="`${row.id}-reference`" v-model="row.heightReference" :aria-invalid="!!obstacleError(row.id, 'heightReference')"><option value="">{{ t('apt.obst.selectReference') }}</option><option value="aerodrome">{{ t('apt.obst.aerodrome') }}</option><option value="amsl">{{ t('apt.obst.amsl') }}</option></select><p v-if="obstacleError(row.id, 'heightReference')" class="field-error">{{ obstacleError(row.id, 'heightReference') }}</p></div>
        <div class="value-unit">
          <div class="field"><label :for="`${row.id}-distance`">{{ t('apt.obst.distance', { n: index + 1 }) }}</label><input :id="`${row.id}-distance`" v-model="row.distance" type="text" inputmode="decimal" :aria-invalid="!!obstacleError(row.id, 'distance')" :aria-describedby="obstacleError(row.id, 'distance') ? obstacleErrorId(row.id, 'distance') : undefined" /></div>
          <div class="field"><label class="sr-only" :for="`${row.id}-distance-unit`">{{ t('apt.obst.distanceUnit', { n: index + 1 }) }}</label><select :id="`${row.id}-distance-unit`" v-model="row.distanceUnit" :aria-invalid="!!obstacleError(row.id, 'distanceUnit')"><option value="">{{ t('apt.selectUnit') }}</option><option value="ft">ft</option><option value="m">m</option></select></div>
        </div>
        <p v-if="obstacleError(row.id, 'distance')" :id="obstacleErrorId(row.id, 'distance')" class="field-error">{{ obstacleError(row.id, 'distance') }}</p>
        <p v-if="obstacleError(row.id, 'distanceUnit')" class="field-error">{{ obstacleError(row.id, 'distanceUnit') }}</p>
        <div class="field"><label :for="`${row.id}-source`">{{ t('apt.obst.source', { n: index + 1 }) }}</label><input :id="`${row.id}-source`" v-model="row.source" maxlength="200" :aria-invalid="!!obstacleError(row.id, 'source')" /><p v-if="obstacleError(row.id, 'source')" class="field-error">{{ obstacleError(row.id, 'source') }}</p></div>
        <button type="button" class="secondary" @click="runway.removeObstacle(row.id)">{{ t('apt.obst.delete', { n: index + 1 }) }}</button>
      </div>
      <div class="actions"><button type="button" :disabled="runway.draft.obstacles.length >= MAX_RUNWAY_OBSTACLES" @click="runway.addObstacle()">{{ t('apt.obst.add') }}</button></div>
    </fieldset>
    </AdvancedSection>

    <AdvancedSection :summary="t('apt.source.title')">
    <fieldset>
      <legend>{{ t('apt.source.title') }}</legend>
      <div class="field"><label for="runway-source">{{ t('apt.source.reference') }}</label><input id="runway-source" v-model="runway.draft.source" maxlength="200" :aria-invalid="!!error('source')" :aria-describedby="describedBy('source')" /><p v-if="error('source')" :id="describedBy('source')" class="field-error">{{ error('source') }}</p></div>
      <p>{{ t('apt.source.datesHint') }}</p>
      <div class="fields">
        <div class="field"><label for="runway-effective">{{ t('apt.source.effective') }}</label><input id="runway-effective" v-model="runway.draft.effectiveDate" type="date" :aria-invalid="!!error('effectiveDate')" :aria-describedby="describedBy('effectiveDate')" /><p v-if="error('effectiveDate')" :id="describedBy('effectiveDate')" class="field-error">{{ error('effectiveDate') }}</p></div>
        <div class="field"><label for="runway-expiry">{{ t('apt.source.expiry') }}</label><input id="runway-expiry" v-model="runway.draft.expiryDate" type="date" :aria-invalid="!!error('expiryDate')" :aria-describedby="describedBy('expiryDate')" /><p v-if="error('expiryDate')" :id="describedBy('expiryDate')" class="field-error">{{ error('expiryDate') }}</p></div>
      </div>
    </fieldset>
    </AdvancedSection>

    <p v-if="runway.showErrors && errorCount" role="alert">{{ t(props.compact ? (errorCount === 1 ? 'apt.save.incompleteOne' : 'apt.save.incompleteMany') : (errorCount === 1 ? 'apt.save.errorsOne' : 'apt.save.errorsMany'), { count: errorCount }) }}</p>
    <div v-if="draftCheck || draftDateError" :aria-label="t('apt.preSave.label')">
      <p v-if="draftDateError">{{ t('apt.preSave.unavailable', { error: draftDateError }) }}</p>
      <template v-else-if="draftCheck">
        <p>{{ t('apt.preSave.selected', { date: formatWhen(runway.assessmentDate) || t('apt.invalid'), status: freshnessLabels[draftCheck] }) }}</p>
        <p v-if="!runway.automaticDate">{{ t('apt.recent.deviceStatus', { today: formatWhen(runway.today), status: freshnessLabels[runwayFreshness({ effectiveDate: runway.draft.effectiveDate || undefined, expiryDate: runway.draft.expiryDate || undefined }, runway.today)] }) }}</p>
        <p>{{ t('apt.preSave.tail') }}</p>
      </template>
    </div>
    <div class="actions">
      <button v-if="runway.oppositeOf" type="submit">{{ t('apt.opposite.save') }}</button>
      <button v-else-if="!props.compact || runway.editingLibrary" type="submit">{{ t('apt.save') }}</button>
      <button v-if="runway.hasUnsavedChanges" type="button" @click="runway.revert()">{{ t('apt.discard') }}</button>
      <button v-if="runway.current && !runway.editingLibrary && !runway.oppositeOf && !runway.enteringLeg && runway.canAddOpposite(runway.current.record)" type="button" class="secondary" data-testid="add-opposite" @click="addOpposite(runway.current.record)">{{ t('apt.opposite.add') }}</button>
      <button v-if="!runway.editingLibrary && !runway.oppositeOf" type="button" class="secondary" @click="runway.clear()">{{ t('apt.clear') }}</button>
    </div>
    <p v-if="runway.notice" id="manual-runway-notice" role="status">{{ loc(runway.notice) }}</p>
    <p v-if="runway.hasUnsavedChanges" role="status" class="unsaved">{{ t('apt.unsaved', { aerodrome: runway.saved?.runway.aerodrome ?? '', designator: runway.saved?.runway.designator ?? '' }) }}</p>

    <section v-if="runway.current && !runway.editingLibrary && !runway.oppositeOf" :aria-label="t('apt.sum.label')" class="summary">
      <h3>{{ runway.current.record.runway.aerodrome }}<span v-if="runway.current.record.runway.airportName && runway.current.record.runway.airportName !== runway.current.record.runway.aerodrome"> ({{ runway.current.record.runway.airportName }})</span> — {{ t('apt.sum.runway', { designator: runway.current.record.runway.designator }) }}</h3>
      <p class="provenance">{{ t('apt.sum.provenance', { time: savedAt }) }}</p>
      <dl>
        <div><dt>{{ t('apt.sum.source') }}</dt><dd>{{ t('apt.sum.sourceValue', { source: runway.current.record.runway.source || t('apt.unknown') }) }}</dd></div>
        <div><dt>{{ t('apt.sum.effective') }}</dt><dd>{{ runway.current.record.runway.effectiveDate || t('apt.unknown') }}</dd></div>
        <div><dt>{{ t('apt.sum.expiry') }}</dt><dd>{{ runway.current.record.runway.expiryDate || t('apt.unknown') }}</dd></div>
        <div v-if="runway.current.record.runway.heading"><dt>{{ t('apt.sum.heading') }} <button type="button" class="verify-field" :aria-pressed="runway.isFieldVerified('heading')" :disabled="!runway.canToggleFields" @click="runway.toggleField('heading')">{{ runway.isFieldVerified('heading') ? t('apt.verified') : t('apt.unverified') }}<span class="sr-only"> {{ t('apt.sum.heading') }}</span></button></dt><dd>{{ show(runway.current.record.runway.heading) }}°</dd></div>
        <div><dt>{{ t('apt.sum.variation') }}</dt><dd>{{ runway.current.record.runway.magneticVariation ? t('apt.sum.variationValue', { degrees: show(runway.current.record.runway.magneticVariation.degrees), direction: runway.current.record.runway.magneticVariation.direction }) : t('apt.sum.notStated') }}</dd></div>
        <div><dt>TORA <button type="button" class="verify-field" :aria-pressed="runway.isFieldVerified('tora')" :disabled="!runway.canToggleFields" @click="runway.toggleField('tora')">{{ runway.isFieldVerified('tora') ? t('apt.verified') : t('apt.unverified') }}<span class="sr-only"> TORA</span></button></dt><dd>{{ show(runway.current.record.runway.tora.value) }} {{ runway.current.record.runway.tora.unit }}
          <span class="normalized">({{ `${show(runway.current.display.toraM)} m` }})</span></dd></div>
        <div><dt>LDA <button type="button" class="verify-field" :aria-pressed="runway.isFieldVerified('lda')" :disabled="!runway.canToggleFields" @click="runway.toggleField('lda')">{{ runway.isFieldVerified('lda') ? t('apt.verified') : t('apt.unverified') }}<span class="sr-only"> LDA</span></button></dt><dd>{{ show(runway.current.record.runway.lda.value) }} {{ runway.current.record.runway.lda.unit }}
          <span class="normalized">({{ `${show(runway.current.display.ldaM)} m` }})</span></dd></div>
        <div v-if="runway.current.record.runway.toda"><dt>TODA <button type="button" class="verify-field" :aria-pressed="runway.isFieldVerified('toda')" :disabled="!runway.canToggleFields" @click="runway.toggleField('toda')">{{ runway.isFieldVerified('toda') ? t('apt.verified') : t('apt.unverified') }}<span class="sr-only"> TODA</span></button></dt><dd>{{ show(runway.current.record.runway.toda.value) }} {{ runway.current.record.runway.toda.unit }}
          <span class="normalized">({{ `${show(runway.current.display.todaM)} m` }})</span></dd></div>
        <div v-if="runway.current.record.runway.asda"><dt>{{ t('apt.sum.asda') }} <button type="button" class="verify-field" :aria-pressed="runway.isFieldVerified('asda')" :disabled="!runway.canToggleFields" @click="runway.toggleField('asda')">{{ runway.isFieldVerified('asda') ? t('apt.verified') : t('apt.unverified') }}<span class="sr-only"> {{ t('apt.sum.asda') }}</span></button></dt><dd>{{ show(runway.current.record.runway.asda.value) }} {{ runway.current.record.runway.asda.unit }}</dd></div>
        <div v-if="runway.current.record.runway.slope"><dt>{{ t('apt.sum.slope') }} <button type="button" class="verify-field" :aria-pressed="runway.isFieldVerified('slope')" :disabled="!runway.canToggleFields" @click="runway.toggleField('slope')">{{ runway.isFieldVerified('slope') ? t('apt.verified') : t('apt.unverified') }}<span class="sr-only"> {{ t('apt.sum.slope') }}</span></button></dt><dd>{{ t(runway.current.record.runway.slope.direction === 'up' ? 'apt.sum.slopeUp' : 'apt.sum.slopeDown', { percent: show(runway.current.record.runway.slope.percent) }) }}</dd></div>
        <div><dt>{{ t('apt.elevation') }} <button type="button" class="verify-field" :aria-pressed="runway.isFieldVerified('fieldElevation')" :disabled="!runway.canToggleFields" @click="runway.toggleField('fieldElevation')">{{ runway.isFieldVerified('fieldElevation') ? t('apt.verified') : t('apt.unverified') }}<span class="sr-only"> {{ t('apt.elevation') }}</span></button></dt><dd>{{ show(runway.current.record.runway.fieldElevation.value) }} {{ runway.current.record.runway.fieldElevation.unit }}
          <span class="normalized">({{ runway.current.record.runway.fieldElevation.unit === 'ft' ? `${show(runway.current.display.fieldElevationM)} m` : `${show(runway.current.display.fieldElevationFt)} ft` }})</span></dd></div>
        <div><dt>{{ t('apt.sum.surface') }} <button type="button" class="verify-field" :aria-pressed="runway.isFieldVerified('surface')" :disabled="!runway.canToggleFields" @click="runway.toggleField('surface')">{{ runway.isFieldVerified('surface') ? t('apt.verified') : t('apt.unverified') }}<span class="sr-only"> {{ t('apt.sum.surface') }}</span></button></dt><dd>{{ surfaceTypeLabels[runway.current.record.runway.surface.type] }} · {{ conditionLabel }}<span v-if="runway.current.record.runway.surface.snowType"> · {{ t(runway.current.record.runway.surface.snowType === 'powder' ? 'apt.sum.snowPowder' : 'apt.sum.snowNormal') }}</span><span v-if="runway.current.record.runway.surface.dampConfirmed"> · {{ t('apt.sum.damp') }}</span><span v-if="runway.current.record.runway.surface.depthCm !== undefined"> · {{ t('apt.sum.depth', { depth: show(runway.current.record.runway.surface.depthCm) }) }}</span><span v-if="runway.current.record.weatherSurface"> · {{ wxSourceName(runway.current.record.weatherSurface.source) }}{{ runway.current.record.weatherSurface.source === 'manual METAR' ? '' : ' via wxdecoder.com' }} {{ runway.current.record.weatherSurface.station }} · {{ formatWhen(runway.current.record.weatherSurface.time) }} <span v-if="runway.current.record.weatherSurface.source === 'TAF'"> · {{ t('apt.wx.valid', { from: formatWhen(runway.current.record.weatherSurface.validFrom ?? ''), to: formatWhen(runway.current.record.weatherSurface.validTo ?? '') }) }}</span> {{ t('apt.sum.wxTail') }}</span></dd></div>

      </dl>
      <p role="status" data-testid="runway-verification">
        <strong>{{ t('apt.ver.label') }}</strong>
        <template v-if="runway.verification.state === 'verified'">{{ t('apt.ver.verified', { at: formatWhen(runway.verification.verifiedAt) }) }}</template>
        <template v-else-if="runway.verification.state === 'expired'">{{ t('apt.ver.expired', { at: formatWhen(runway.verification.verifiedAt) }) }}</template>
        <template v-else>{{ t('apt.ver.none') }}</template>
      </p>
      <p v-if="runway.canVerify"><button type="button" @click="runway.verifyCurrent()">{{ t('apt.ver.mark') }}</button></p>
      <p v-else-if="runway.verification.state === 'unverified' && !runway.current.record.runway.source">{{ t('apt.ver.needSource') }}</p>
      <p v-if="runway.verifyError" role="alert">{{ loc(runway.verifyError) }}</p>
      <p role="status"><strong>{{ t('apt.sum.sourceCheck') }}</strong> {{ freshnessLabels[freshness] }}</p>
      <p>{{ t('apt.days.effect', { days: dEffect(runway.current.record.runway, runway.assessmentDate) }) }}</p>
      <p>{{ t('apt.days.expiry', { days: dExpiry(runway.current.record.runway, runway.assessmentDate) }) }}</p>
      <p v-if="!runway.automaticDate">{{ t('apt.days.device', { today: formatWhen(runway.today), effect: dEffect(runway.current.record.runway, runway.today), expiry: dExpiry(runway.current.record.runway, runway.today) }) }}</p>
      <p v-if="cycle">{{ t('apt.airac.cycle', { cycle: formatWhen(cycle) }) }}</p>
      <p v-else>{{ t('apt.airac.unavailable') }}</p>
      <p>{{ t('apt.airac.age', { text: airacAge(airacCyclesSinceSave(runway.current.record.savedAt, runway.assessmentDate)) }) }}</p>
      <p class="hint">{{ t('apt.sum.cycleHint') }}</p>
      <p class="hint">{{ t('apt.sum.convHint') }}</p>
    </section>
    <p role="status" class="assessment"><strong>{{ t('apt.assess.bold') }}</strong>
      {{ t('apt.assess.tail') }}</p>
  </form>
</template>

<style scoped>
.panel { padding: 1.25rem; border: 1px solid var(--color-border); border-radius: 12px; background: var(--color-surface-card); min-width: 0; display: grid; gap: .75rem; }
.panel > section { min-width: 0; }
h2, h3 { margin: 0; }
p { margin: 0; line-height: 1.6; }
fieldset { border: 1px solid var(--color-border); border-radius: 8px; padding: .75rem 1rem 1rem; margin: 0; display: grid; gap: .5rem; min-width: 0; }
legend { font-weight: 700; padding: 0 .25rem; }
.fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); gap: 1rem; }
.value-unit > * { min-width: 0; }
.value-unit input, .value-unit select { width: 100%; box-sizing: border-box; }
.value-unit label { overflow-wrap: anywhere; }
.value-unit { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: .5rem; align-items: end; }
.value-unit > :last-child { max-width: 6rem; }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
.field { display: grid; gap: .5rem; align-content: start; }
input, select, button { font: inherit; padding: .75rem; min-height: 44px; border-radius: 6px; border: 1px solid var(--color-border); background: var(--color-surface); color: inherit; min-width: 0; }
input[type="checkbox"] { width: 44px; }
select:disabled { opacity: .6; }
[aria-invalid="true"] { border-color: var(--color-critical, #c0392b); border-width: 2px; }
.field-error { color: var(--color-critical, #c0392b); font-weight: 600; }
.field-error::before { content: '⚠ '; }
.obstacle-row { display: grid; gap: .5rem; padding-bottom: .75rem; border-bottom: 1px dashed var(--color-border); }
.actions { display: flex; flex-wrap: wrap; gap: .75rem; }
.weather-station { margin-bottom: .5rem; }
.weather-station summary { min-height: 44px; display: flex; align-items: center; }
.weather-station form { display: flex; flex-wrap: wrap; align-items: flex-end; gap: .5rem; }
.weather-station label { display: grid; gap: .25rem; min-width: 0; }
.weather-station input { width: 7rem; text-transform: uppercase; }
.weather-station button { margin: 0; }
.recent-runways { list-style: none; padding: 0; display: grid; gap: .75rem; overflow-wrap: anywhere; }
#recent-order { max-width: 100%; }
button { cursor: pointer; font-weight: 600; }
.provenance, .unsaved { overflow-wrap: anywhere; }
.summary { border-left: 4px solid var(--color-primary); padding-left: .75rem; display: grid; gap: .5rem; overflow-wrap: anywhere; }
dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr)); gap: .75rem; margin: 0; }
dt { font-weight: 600; }
.verify-field { display: block; font-size: .85rem; margin-top: .25rem; }
dd { margin: .25rem 0 0; font-size: 1.25rem; font-weight: 700; }
.normalized { font-size: 1rem; font-weight: 400; }
.hint { font-size: .95rem; }
[role="alert"] { padding: .75rem; border-left: 4px solid var(--color-warning, #ba7b24); }
.assessment { padding: .75rem; border: 1px dashed var(--color-border); border-radius: 8px; }
</style>
