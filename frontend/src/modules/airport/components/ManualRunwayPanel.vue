<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from 'vue'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import InputHelp from '@/modules/performance/components/InputHelp.vue'
import AdvancedSection from '@/shared/components/AdvancedSection.vue'
import { infoTerm } from '@/shared/i18n/info-terms'
import {
  airacCycleStart,
  airacCyclesSinceSave,
  describeAiracAge,
  hasManualRunwayDraftContent,
  daysToDeclaredExpiry,
  daysToDeclaredEffect,
  runwayFreshness,
  validateManualRunway,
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
import { useManualRunwayStore } from '../stores/manual-runway.store'
import { loadAirportSources, saveAirportSources } from '../services/airport-source.repository'

// Compact mode (Flight Prep) hides only the stored airport source records; every REQ-AP recent-list string and control stays.
const props = defineProps<{ compact?: boolean }>()

const runway = useManualRunwayStore()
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
const sourceRevision = ref(0)
const sourceText = ref('')
const sourceSaveStatus = ref<'saved' | 'invalid' | 'unavailable' | 'cancelled' | null>(null)
const storedSources = computed(() => {
  void sourceRevision.value
  return loadAirportSources(runway.assessmentDate)
})
const sourceStatusLabels = ({
	unknown: 'Unknown: declared dates are incomplete.',
	'not-yet-effective': 'Not yet effective according to the declared date.',
	expired: 'Expired according to the declared date.',
	'within-declared-dates': 'Within the declared dates.',
	superseded: 'Marked superseded by the supplied record.'
})
function importSources(): void {
  const result = saveAirportSources(sourceText.value, runway.assessmentDate, () => window.confirm('Replace all stored airport source records with this import? Existing records will be removed.'))
  sourceSaveStatus.value = result.status
  if (result.status === 'saved') { sourceText.value = ''; sourceRevision.value++ }
}
const freshness = computed(() => runway.current ? runwayFreshness(runway.current.record.runway, runway.assessmentDate) : 'unknown')
const draftDateError = computed(() => {
  if (runway.current) return undefined
  const result = validateManualRunway(runway.draft)
  return result.status === 'invalid' ? result.errors.effectiveDate || result.errors.expiryDate : undefined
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
const freshnessLabels = { unknown: 'Unknown: declared dates are incomplete or the assessment date is invalid.', 'not-yet-effective': 'Not yet effective according to the declared date.', expired: 'Expired according to the declared date.', 'within-declared-dates': 'Within the declared dates; source currency remains unverified.' }
const surfaceTypeLabels = { paved: 'Paved', unpaved: 'Other / legacy unpaved', grass: 'Grass' } as const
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
  return SURFACE_CONDITIONS[record.runway.surface.type].find((option) => option.value === record.runway.surface.condition)?.label ?? ''
})
const savedAt = computed(() => {
  if (!runway.saved) return ''
  const time = new Date(runway.saved.savedAt)
  return Number.isNaN(time.getTime()) ? 'unavailable' : `${time.toISOString().slice(0, 16).replace('T', ' ')} UTC`
})
const errorCount = computed(() => Object.keys(runway.errors).length + Object.values(runway.obstacleErrors).reduce((sum, row) => sum + Object.keys(row).length, 0))
const obstacleError = (id: string, field: ObstacleField): string | undefined => runway.showErrors ? runway.obstacleErrors[id]?.[field] : undefined
const obstacleErrorId = (id: string, field: ObstacleField) => `obstacle-${id}-${field}-error`

function selectRecent(record: (typeof runway.recent)[number]): void {
  const selected = `${runway.assessmentDate}: ${freshnessLabels[runwayFreshness(record.runway, runway.assessmentDate)]}`
  const device = runway.automaticDate ? '' : `\nDevice date ${runway.today}: ${freshnessLabels[runwayFreshness(record.runway, runway.today)]}`
  if (window.confirm(`Replace the current runway form with ${record.runway.aerodrome} ${record.runway.designator}? Unsaved changes will be lost.\nDeclared date check ${selected}${device}\nThe source remains unverified; check current restrictions.`)) runway.selectRecent(record)
}

function error(field: ManualRunwayField): string | undefined {
  return runway.showErrors ? runway.errors[field] : undefined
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
  // Leaving Flight Prep right after typing must not lose the entry.
  onScopeDispose(flushAutoSave)
}

// Synchronous local storage: restore before first render so no empty form flashes.
if (!runway.loaded) runway.load()
</script>

<template>
  <form class="panel manual-runway" novalidate aria-labelledby="manual-runway-heading" @submit.prevent="runway.save()">
    <h2 id="manual-runway-heading">Manual runway</h2>
    <p v-if="runway.editingLibrary" role="status">Editing saved runway {{ runway.editingLibrary.runway.aerodrome }} {{ runway.editingLibrary.runway.designator }}. The departure remains unchanged. <button type="button" @click="runway.cancelLibraryEdit()">Cancel runway edit</button></p>
    <p v-if="runway.enteringLeg" role="status">New aerodrome and runway for the {{ runway.enteringLeg }}; the departure stays unchanged. <button type="button" @click="runway.cancelEntry()">Cancel new runway</button></p>
    <p class="provenance"><strong>User-entered — not validated against airport data.</strong></p>
    <InputHelp :label="infoTerm('runwaySource').label">{{ infoTerm('runwaySource').explanation }}</InputHelp>
    <p v-if="runway.storageError" role="alert" class="storage-error">{{ runway.storageError }}</p>
    <p v-if="runway.recentError" role="alert" class="storage-error">Recent runway declarations could not be read or saved. Existing data was not replaced; manual runway entry remains available.</p>

    <AdvancedSection summary="Runway date check" :active="!runway.automaticDate">
    <section aria-label="Runway date check">
      <div class="field"><label for="runway-assessment-date">Check date</label><input id="runway-assessment-date" :value="runway.assessmentDate" type="date" @input="runway.selectAssessmentDate(($event.target as HTMLInputElement).value)" /></div>
      <button type="button" @click="runway.useToday()">Use today’s local date</button>
      <p class="hint">{{ runway.automaticDate ? 'Today updates with the device’s local date.' : 'The selected date stays fixed.' }} Check your device date.</p>
      <p v-if="!runway.automaticDate && runway.current">Device date {{ runway.today }}: {{ freshnessLabels[runwayFreshness(runway.current.record.runway, runway.today)] }} This is a declared date check, not source verification.</p>
      <p v-if="dateCheckDiffers" role="status">The selected and device date checks differ. Confirm the intended date and verify the source.</p>
      <p v-if="draftDateError" role="alert">Unsaved declaration date check unavailable: {{ draftDateError }}</p>
      <p v-if="draftCheck" role="status"><strong>Unsaved declaration date check:</strong> {{ freshnessLabels[draftCheck] }} Source and currency remain unverified; NOTAM/SUP coverage is unknown.</p>
      <p v-if="draftCheck && !runway.automaticDate">Unsaved declaration on device date {{ runway.today }}: {{ freshnessLabels[runwayFreshness({ effectiveDate: runway.draft.effectiveDate || undefined, expiryDate: runway.draft.expiryDate || undefined }, runway.today)] }}</p>
      <template v-if="draftCheck">
        <p>Days to declared effect: {{ daysToDeclaredEffect(runway.draft, runway.assessmentDate) ?? 'Unknown' }} (negative means after the declared effective date).</p>
        <p>Days to declared expiry: {{ daysToDeclaredExpiry(runway.draft, runway.assessmentDate) ?? 'Unknown' }} (negative means past inclusive expiry).</p>
        <p v-if="!runway.automaticDate">Unsaved declaration from device date {{ runway.today }}: days to declared effect: {{ daysToDeclaredEffect(runway.draft, runway.today) ?? 'Unknown' }} · days to inclusive expiry: {{ daysToDeclaredExpiry(runway.draft, runway.today) ?? 'Unknown' }}. Source remains unverified.</p>
      </template>
    </section>
    </AdvancedSection>
    <AdvancedSection v-if="!props.compact" summary="Stored airport source records">
    <section aria-label="Stored airport source records">
      <h3>Stored airport source records</h3>
      <p class="hint">Records you import are kept apart from the manual runway and never fill its fields. Dates are rechecked on every load; distances and currency remain unverified. No data source is built in.</p>
      <p v-if="storedSources.status === 'unavailable' || storedSources.status === 'invalid'" role="alert" class="storage-error">Stored airport source records could not be read. Existing data was not replaced; manual runway entry remains available.</p>
      <p v-else-if="storedSources.status === 'empty'">No airport source records stored.</p>
      <ul v-else-if="storedSources.status === 'parsed'">
        <li v-for="(record, index) in storedSources.records" :key="index">
          <template v-if="record.status === 'restored'">
            <strong>{{ record.source.aerodrome }} — {{ record.source.runway }}</strong>:
            {{ sourceStatusLabels[record.temporalStatus] }} Unverified. Source {{ record.source.provider }} / {{ record.source.dataset }} {{ record.source.version }}, retrieved {{ record.retrievedAt }}.
          </template>
        </li>
      </ul>
      <label for="airport-source-import">Import airport source file (JSON)</label>
      <textarea id="airport-source-import" v-model="sourceText" rows="3"></textarea>
      <button type="button" :disabled="!sourceText.trim()" @click="importSources()">Store airport source records</button>
      <p v-if="sourceSaveStatus === 'saved'" role="status">Airport source records stored as unverified.</p>
      <p v-else-if="sourceSaveStatus === 'cancelled'" role="status">Import cancelled; stored airport source records were not changed.</p>
      <p v-else-if="sourceSaveStatus === 'invalid'" role="alert">The file is not a valid airport source file; nothing was stored.</p>
      <p v-else-if="sourceSaveStatus === 'unavailable'" role="alert">Airport source records could not be stored; existing data was not replaced.</p>
    </section>
    </AdvancedSection>
    <AdvancedSection v-if="runway.recent.length && !runway.editingLibrary" :summary="`Recently used airports (${runway.recent.length})`">
    <section aria-label="Recently used airports">
      <h3>Recently used airports</h3>
      <label for="recent-search">Search aerodrome, runway or source reference</label>
      <input id="recent-search" v-model="recentSearch" type="search" />
      <label for="recent-expiry-by">Declared expiry on or before</label>
      <input id="recent-expiry-by" v-model="expiryBy" type="date" />
      <p v-if="expiryBy" class="hint">Declarations with unknown expiry are excluded. Dates and source remain unverified.</p>
      <p><label><input id="incomplete-source-only" v-model="incompleteSourceOnly" type="checkbox" /> Only show declarations missing a source reference, effective date or expiry date</label></p>
      <template v-if="incompleteSourceOnly">
        <label for="missing-source-field">Missing detail</label>
        <select id="missing-source-field" v-model="missingSourceField">
          <option value="any">Any source detail</option>
          <option value="source">Source reference</option>
          <option value="effective">Effective date</option>
          <option value="expiry">Expiry date</option>
        </select>
      </template>
      <p v-if="incompleteSourceOnly" class="hint">Complete details do not verify the source or its currency.</p>
      <label for="recent-order">Order declarations</label>
      <select id="recent-order" v-model="recentOrder">
        <option value="recent">Most recently used</option>
        <option value="expiry">Expiry date (unknown last)</option>
        <option value="effective">Effective date (unknown last)</option>
      </select>
      <p>Declared date check for {{ runway.assessmentDate || 'an invalid date' }}. Source and currency remain unverified; NOTAM/SUP coverage is unknown.</p>
      <p aria-label="Recent declaration date check totals">All recent declarations: {{ runway.recent.length }} · Expired: {{ recentCounts.expired }} · Not yet effective: {{ recentCounts['not-yet-effective'] }} · Within declared dates: {{ recentCounts['within-declared-dates'] }} · Unknown: {{ recentCounts.unknown }}</p>
      <p v-if="!runway.automaticDate" aria-label="Recent device date check totals">Device date {{ runway.today }} — all recent declarations: {{ runway.recent.length }} · Expired: {{ deviceCounts.expired }} · Not yet effective: {{ deviceCounts['not-yet-effective'] }} · Within declared dates: {{ deviceCounts['within-declared-dates'] }} · Unknown: {{ deviceCounts.unknown }}</p>
      <template v-if="!runway.automaticDate">
        <label for="recent-date">Filter date</label>
        <select id="recent-date" v-model="recentDate">
          <option value="selected">Selected check date ({{ runway.assessmentDate || 'invalid' }})</option>
          <option value="device">Device date ({{ runway.today }})</option>
        </select>
      </template>
      <label for="recent-status">Filter by declared date check</label>
      <select id="recent-status" v-model="recentStatus">
        <option value="all">All declarations</option>
        <option value="expired">Expired</option>
        <option value="not-yet-effective">Not yet effective</option>
        <option value="within-declared-dates">Within declared dates</option>
        <option value="unknown">Unknown</option>
      </select>
      <p v-if="!visibleRecent.length">No declarations match the current filters.</p>
      <p v-if="!runway.automaticDate"><label><input id="differing-dates-only" v-model="differingDatesOnly" type="checkbox" /> Only show declarations with different selected and device date checks</label></p>
      <p v-if="recentStatus !== 'all'">Filter uses {{ filterDate || 'an invalid date' }}; each entry still shows the selected date check.</p>
      <ul class="recent-runways"><li v-for="record in visibleRecent" :key="JSON.stringify([record.runway.aerodrome, record.runway.designator])">
        <button type="button" class="select-recent" @click="selectRecent(record)">{{ record.runway.aerodrome }} — {{ record.runway.designator }}: {{ freshnessLabels[runwayFreshness(record.runway, runway.assessmentDate)] }}</button>
        <button type="button" :aria-label="`Remove ${record.runway.aerodrome} runway ${record.runway.designator} from recent airports`" @click="runway.removeRecent(record)">Remove from recents</button>
        <p v-if="!runway.automaticDate">Device date {{ runway.today }}: {{ freshnessLabels[runwayFreshness(record.runway, runway.today)] }}</p>
        <p v-if="!runway.automaticDate && runwayFreshness(record.runway, runway.assessmentDate) !== runwayFreshness(record.runway, runway.today)"><strong>Selected and device date checks differ.</strong> Confirm the intended date and verify the source.</p>
        <p>Source: {{ record.runway.source || 'Unknown' }} (user-declared, unverified) · Effective: {{ record.runway.effectiveDate || 'Unknown' }} · Expiry (inclusive): {{ record.runway.expiryDate || 'Unknown' }}</p>
        <p>Days to declared effect: {{ daysToDeclaredEffect(record.runway, runway.assessmentDate) ?? 'Unknown' }} (negative means after the declared effective date; source remains unverified).</p>
        <p>Days to declared expiry: {{ daysToDeclaredExpiry(record.runway, runway.assessmentDate) ?? 'Unknown' }} (negative means past expiry; source remains unverified).</p>
        <p v-if="!runway.automaticDate">From device date {{ runway.today }}: days to declared effect: {{ daysToDeclaredEffect(record.runway, runway.today) ?? 'Unknown' }} · days to inclusive expiry: {{ daysToDeclaredExpiry(record.runway, runway.today) ?? 'Unknown' }}. Source remains unverified.</p>
      </li></ul>
    </section>
    </AdvancedSection>
    <div class="fields">
      <div class="field">
        <label for="manual-runway-icao">ICAO location indicator</label>
        <input id="manual-runway-icao" :value="runway.draft.icao" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false"
          maxlength="4" :disabled="runway.draft.noIcao" :aria-invalid="!!error('icao')" :aria-describedby="describedBy('icao')"
          @input="runway.draft.icao = ($event.target as HTMLInputElement).value.replace(/[a-z]/g, (c) => c.toUpperCase())" />
      </div>
      <div class="field">
        <label for="manual-runway-designator">Runway designator</label>
        <input id="manual-runway-designator" v-model="runway.draft.designator" type="text" autocomplete="off"
          :maxlength="MAX_DESIGNATOR_LENGTH" :aria-invalid="!!error('designator')" :aria-describedby="describedBy('designator')" />
      </div>
    </div>
    <p v-if="runway.saved?.runway.needsReview" class="field-error" role="alert">This saved runway was stored as “{{ runway.saved.runway.aerodrome }}” beside the airport name “{{ runway.saved.runway.airportName }}”. Enter its ICAO location indicator or choose “No ICAO indicator”, then save.</p>
    <AdvancedSection summary="Airport name, bearing and variation" :active="!!(runway.draft.airportName || runway.draft.noIcao || runway.saved?.runway.needsReview || error('icao') || runway.draft.heading || runway.draft.headingReference || runway.draft.variation || error('airportName') || error('heading') || error('headingReference') || error('variation') || error('variationDirection'))">
      <div class="field">
        <label class="inline-check"><input id="manual-runway-no-icao" v-model="runway.draft.noIcao" type="checkbox" @change="runway.draft.icao = ''" /> No ICAO indicator</label>
      </div>
      <div class="field">
        <label for="manual-runway-airport-name">{{ runway.draft.noIcao ? 'Airport name' : 'Airport name (optional)' }}</label>
        <input id="manual-runway-airport-name" v-model="runway.draft.airportName" type="text" autocomplete="off"
          :maxlength="MAX_AIRPORT_NAME_LENGTH" :aria-invalid="!!error('airportName')" :aria-describedby="describedBy('airportName')" />
      </div>
      <div class="field">
        <label for="manual-runway-bearing">Bearing of this runway (optional, °, 1–360)</label>
        <input id="manual-runway-bearing" v-model="runway.draft.heading" type="text" inputmode="decimal" autocomplete="off"
          :aria-invalid="!!error('heading')" :aria-describedby="describedBy('heading')" />
      </div>
      <div class="field">
        <div class="help-head"><label for="manual-runway-bearing-reference">Bearing reference</label><InfoPopover term="windReference" /></div>
        <select id="manual-runway-bearing-reference" v-model="runway.draft.headingReference" :aria-invalid="!!error('headingReference')" :aria-describedby="describedBy('headingReference')">
          <option value="">Not stated</option><option value="magnetic">Magnetic</option><option value="true">True</option>
        </select>
      </div>
      <div class="field">
        <div class="help-head"><label for="manual-runway-variation">Magnetic variation of this aerodrome (optional, °)</label><InfoPopover term="magneticVariation" /></div>
        <input id="manual-runway-variation" v-model="runway.draft.variation" type="text" inputmode="decimal" autocomplete="off"
          :aria-invalid="!!error('variation')" :aria-describedby="describedBy('variation')" />
      </div>
      <div class="field">
        <div class="help-head"><label for="manual-runway-variation-direction">Variation direction</label><InfoPopover term="variationDirection" /></div>
        <select id="manual-runway-variation-direction" v-model="runway.draft.variationDirection" :aria-invalid="!!error('variationDirection')" :aria-describedby="describedBy('variationDirection')">
          <option value="">Select E or W</option><option value="E">East (E)</option><option value="W">West (W)</option>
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
      <legend>Declared available distances</legend>
      <div class="value-unit">
        <div class="field">
          <label for="manual-runway-tora">TORA — takeoff run available</label>
          <InputHelp :label="infoTerm('tora').label">{{ infoTerm('tora').explanation }}</InputHelp>
          <input id="manual-runway-tora" v-model="runway.draft.tora" type="text" inputmode="decimal"
            :aria-invalid="!!error('tora')" :aria-describedby="describedBy('tora')" />
        </div>
        <div class="field">
          <label class="sr-only" for="manual-runway-tora-unit">TORA unit</label>
          <select id="manual-runway-tora-unit" v-model="runway.draft.toraUnit" :aria-invalid="!!error('toraUnit')" :aria-describedby="describedBy('toraUnit')">
            <option value="">Select unit</option><option value="m">m</option><option value="ft">ft</option>
          </select>
        </div>
      </div>
      <p v-if="error('tora')" :id="describedBy('tora')" class="field-error">{{ error('tora') }}</p>
      <p v-if="error('toraUnit')" :id="describedBy('toraUnit')" class="field-error">{{ error('toraUnit') }}</p>
      <div class="value-unit">
        <div class="field">
          <label for="manual-runway-lda">LDA — landing distance available</label>
          <InputHelp :label="infoTerm('lda').label">{{ infoTerm('lda').explanation }}</InputHelp>
          <input id="manual-runway-lda" v-model="runway.draft.lda" type="text" inputmode="decimal"
            :aria-invalid="!!error('lda')" :aria-describedby="describedBy('lda')" />
        </div>
        <div class="field">
          <label class="sr-only" for="manual-runway-lda-unit">LDA unit</label>
          <select id="manual-runway-lda-unit" v-model="runway.draft.ldaUnit" :aria-invalid="!!error('ldaUnit')" :aria-describedby="describedBy('ldaUnit')">
            <option value="">Select unit</option><option value="m">m</option><option value="ft">ft</option>
          </select>
        </div>
      </div>
      <p v-if="error('lda')" :id="describedBy('lda')" class="field-error">{{ error('lda') }}</p>
      <p v-if="error('ldaUnit')" :id="describedBy('ldaUnit')" class="field-error">{{ error('ldaUnit') }}</p>
      <AdvancedSection summary="TODA, ASDA and slope (optional)" stack :active="!!(runway.draft.toda || runway.draft.asda || runway.draft.slope || runway.draft.slopeDirection || error('toda') || error('asda') || error('slope') || error('slopeDirection'))">
      <div class="value-unit">
        <div class="field">
          <label for="manual-runway-toda">TODA — takeoff distance available (optional)</label>
          <InputHelp :label="infoTerm('toda').label">{{ infoTerm('toda').explanation }}</InputHelp>
          <input id="manual-runway-toda" v-model="runway.draft.toda" type="text" inputmode="decimal"
            :aria-invalid="!!error('toda')" :aria-describedby="describedBy('toda')" />
        </div>
        <div class="field">
          <label class="sr-only" for="manual-runway-toda-unit">TODA unit</label>
          <select id="manual-runway-toda-unit" v-model="runway.draft.todaUnit" :aria-invalid="!!error('todaUnit')" :aria-describedby="describedBy('todaUnit')">
            <option value="">Select unit</option><option value="m">m</option><option value="ft">ft</option>
          </select>
        </div>
      </div>
      <p v-if="error('toda')" :id="describedBy('toda')" class="field-error">{{ error('toda') }}</p>
      <p v-if="error('todaUnit')" :id="describedBy('todaUnit')" class="field-error">{{ error('todaUnit') }}</p>
      <div class="value-unit">
        <div class="field">
          <label for="manual-runway-asda">ASDA — accelerate-stop distance available (optional)</label>
          <InfoPopover term="asda" />
          <input id="manual-runway-asda" v-model="runway.draft.asda" type="text" inputmode="decimal"
            :aria-invalid="!!error('asda')" :aria-describedby="describedBy('asda')" />
        </div>
        <div class="field">
          <label class="sr-only" for="manual-runway-asda-unit">ASDA unit</label>
          <select id="manual-runway-asda-unit" v-model="runway.draft.asdaUnit" :aria-invalid="!!error('asdaUnit')" :aria-describedby="describedBy('asdaUnit')">
            <option value="">Select unit</option><option value="m">m</option><option value="ft">ft</option>
          </select>
        </div>
      </div>
      <p v-if="error('asda')" :id="describedBy('asda')" class="field-error">{{ error('asda') }}</p>
      <p v-if="error('asdaUnit')" :id="describedBy('asdaUnit')" class="field-error">{{ error('asdaUnit') }}</p>
      <InputHelp :label="infoTerm('asda').label">{{ infoTerm('asda').explanation }}</InputHelp>
      <div class="value-unit">
        <div class="field">
          <label for="manual-runway-slope">Declared runway slope (optional, %; 0 = level)</label>
          <InfoPopover term="runwaySlope" context="Declared" />
          <input id="manual-runway-slope" v-model="runway.draft.slope" type="text" inputmode="decimal"
            :aria-invalid="!!error('slope')" :aria-describedby="describedBy('slope')" />
        </div>
        <div class="field">
          <label for="manual-runway-slope-direction">Slope direction in the direction of this runway (not needed at 0 %)</label>
          <select id="manual-runway-slope-direction" v-model="runway.draft.slopeDirection" :aria-invalid="!!error('slopeDirection')" :aria-describedby="describedBy('slopeDirection')">
            <option value="">Select direction</option><option value="up">Up (uphill)</option><option value="down">Down (downhill)</option>
          </select>
        </div>
      </div>
      <p v-if="error('slope')" :id="describedBy('slope')" class="field-error">{{ error('slope') }}</p>
      <p v-if="error('slopeDirection')" :id="describedBy('slopeDirection')" class="field-error">{{ error('slopeDirection') }}</p>
      </AdvancedSection>
    </fieldset>

    <AdvancedSection summary="Field elevation (optional)" stack :active="!!(runway.draft.fieldElevation || error('fieldElevation') || error('fieldElevationUnit'))">
    <fieldset>
      <legend>Field elevation</legend>
      <div class="value-unit">
        <div class="field">
          <label for="manual-runway-elevation">Field elevation</label>
          <input id="manual-runway-elevation" v-model="runway.draft.fieldElevation" type="text" inputmode="text"
            :aria-invalid="!!error('fieldElevation')" :aria-describedby="describedBy('fieldElevation')" />
        </div>
        <div class="field">
          <label class="sr-only" for="manual-runway-elevation-unit">Field elevation unit</label>
          <select id="manual-runway-elevation-unit" v-model="runway.draft.fieldElevationUnit" :aria-invalid="!!error('fieldElevationUnit')" :aria-describedby="describedBy('fieldElevationUnit')">
            <option value="">Select unit</option><option value="m">m</option><option value="ft">ft</option>
          </select>
        </div>
      </div>
      <p v-if="error('fieldElevation')" :id="describedBy('fieldElevation')" class="field-error">{{ error('fieldElevation') }}</p>
      <p v-if="error('fieldElevationUnit')" :id="describedBy('fieldElevationUnit')" class="field-error">{{ error('fieldElevationUnit') }}</p>
      <InputHelp :label="infoTerm('runwayFieldElevation').label">{{ infoTerm('runwayFieldElevation').explanation }}</InputHelp>
    </fieldset>
    </AdvancedSection>

    <fieldset>
      <legend>Runway surface</legend>
      <div class="fields">
        <div class="field">
          <label for="manual-runway-surface-type">Surface type</label>
          <select id="manual-runway-surface-type" v-model="runway.draft.surfaceType" :aria-invalid="!!error('surfaceType')" :aria-describedby="describedBy('surfaceType')">
            <option value="">Select surface type</option>
            <option v-for="type in SURFACE_TYPES" :key="type" :value="type">{{ surfaceTypeLabels[type] }}</option>
          </select>
        </div>
        <div class="field">
          <label for="manual-runway-surface-condition">Surface condition</label>
          <select id="manual-runway-surface-condition" v-model="runway.draft.surfaceCondition" @change="runway.chooseSurface()" :disabled="!conditionOptions.length"
            :aria-invalid="!!error('surfaceCondition')" :aria-describedby="describedBy('surfaceCondition')">
            <option value="">Select surface condition</option>
            <option v-for="option in conditionOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
          </select>
          <InputHelp :label="infoTerm('surfaceCondition').label">{{ infoTerm('surfaceCondition').explanation }}</InputHelp>
        </div>
        <div v-if="showSnowType" class="field">
          <label for="manual-runway-snow-type">Snow type</label>
          <select id="manual-runway-snow-type" v-model="runway.draft.snowType" :aria-invalid="!!error('snowType')" :aria-describedby="describedBy('snowType')">
            <option value="">{{ grassSnow ? 'Ice or not stated (no estimate)' : 'Select snow type' }}</option>
            <option v-for="option in SNOW_TYPES" :key="option.value" :value="option.value">{{ grassSnow ? `Snow, not ice: ${option.label.toLowerCase()}` : option.label }}</option>
          </select>
          <p v-if="grassSnow" class="hint">Choose a snow type only if the cover is snow, not ice.</p>
        </div>
        <div v-if="showDamp" class="field">
          <label for="manual-runway-damp-confirmed">
            <input id="manual-runway-damp-confirmed" v-model="runway.draft.surfaceDampConfirmed" type="checkbox" />
            Damp grass, no standing water
          </label>
          <p class="hint">Thumb test (LBA FSM 3/75): “{{ DAMP_GRASS_THUMB_TEST }}” Only after this confirmation is the take-off estimate for damp grass applied; unconfirmed, Wet stays unapplied.</p>
        </div>
        <div v-if="showDepth" class="field">
          <label for="manual-runway-surface-depth">Depth (cm), optional</label>
          <input id="manual-runway-surface-depth" v-model="runway.draft.surfaceDepthCm" inputmode="decimal" autocomplete="off"
            :aria-invalid="!!error('surfaceDepthCm')" :aria-describedby="describedBy('surfaceDepthCm')" />
          <p class="hint">Measured depth only. Take-off estimate from LBA FSM 3/75 applies for more than 0 and up to {{ showSnowType ? '5 cm (normal / moist snow) or 8 cm (powder snow), with the snow type selected' : '1 cm' }}; blank, no snow type or deeper leaves it unapplied.</p>
        </div>
      </div>
      <p v-if="runway.weatherSurface" role="status">{{ runway.draft.surfaceCondition === 'soft-ground' ? 'Soft ground' : 'Wet' }} suggested by {{ runway.weatherSurface.source ?? 'METAR' }} {{ runway.weatherSurface.station }} · {{ runway.weatherSurface.time }}<span v-if="runway.weatherSurface.source === 'TAF'"> · valid {{ runway.weatherSurface.validFrom }} to {{ runway.weatherSurface.validTo }}</span>. Verify the actual surface and select another condition if needed. Saving confirms your surface declaration.</p>
      <p v-if="error('surfaceType')" :id="describedBy('surfaceType')" class="field-error">{{ error('surfaceType') }}</p>
      <p v-if="error('surfaceCondition')" :id="describedBy('surfaceCondition')" class="field-error">{{ error('surfaceCondition') }}</p>
      <p v-if="error('snowType')" :id="describedBy('snowType')" class="field-error">{{ error('snowType') }}</p>
      <p v-if="error('surfaceDepthCm')" :id="describedBy('surfaceDepthCm')" class="field-error">{{ error('surfaceDepthCm') }}</p>
    </fieldset>

    <AdvancedSection summary="Climb-out obstacles (optional)" stack :active="runway.draft.obstacles.length > 0">
    <fieldset class="obstacles">
      <legend>Climb-out obstacles (optional, unverified)</legend>
      <p>Enter obstacles in the take-off direction of this runway once; every flight from it lists them. Distance counts from the end of TODA (TORA if no TODA is declared). Take values from the AIP (AD 2.10) or the aerodrome chart; AeroDash supplies none.</p>
      <p v-if="error('obstacles')" class="field-error">{{ error('obstacles') }}</p>
      <div v-for="(row, index) in runway.draft.obstacles" :key="row.id" class="obstacle-row" data-obstacle-editor role="group" :aria-label="`Obstacle ${index + 1}`">
        <div class="field"><label :for="`${row.id}-description`">Obstacle {{ index + 1 }} description</label><input :id="`${row.id}-description`" v-model="row.description" :maxlength="MAX_OBSTACLE_DESCRIPTION_LENGTH" :aria-invalid="!!obstacleError(row.id, 'description')" :aria-describedby="obstacleError(row.id, 'description') ? obstacleErrorId(row.id, 'description') : undefined" /><p v-if="obstacleError(row.id, 'description')" :id="obstacleErrorId(row.id, 'description')" class="field-error">{{ obstacleError(row.id, 'description') }}</p></div>
        <div class="value-unit">
          <div class="field"><label :for="`${row.id}-height`">Obstacle {{ index + 1 }} height</label><input :id="`${row.id}-height`" v-model="row.height" type="text" inputmode="decimal" :aria-invalid="!!obstacleError(row.id, 'height')" :aria-describedby="obstacleError(row.id, 'height') ? obstacleErrorId(row.id, 'height') : undefined" /></div>
          <div class="field"><label class="sr-only" :for="`${row.id}-height-unit`">Obstacle {{ index + 1 }} height unit</label><select :id="`${row.id}-height-unit`" v-model="row.heightUnit" :aria-invalid="!!obstacleError(row.id, 'heightUnit')"><option value="">Select unit</option><option value="ft">ft</option><option value="m">m</option></select></div>
        </div>
        <p v-if="obstacleError(row.id, 'height')" :id="obstacleErrorId(row.id, 'height')" class="field-error">{{ obstacleError(row.id, 'height') }}</p>
        <p v-if="obstacleError(row.id, 'heightUnit')" class="field-error">{{ obstacleError(row.id, 'heightUnit') }}</p>
        <div class="field"><label :for="`${row.id}-reference`">Obstacle {{ index + 1 }} height reference</label><select :id="`${row.id}-reference`" v-model="row.heightReference" :aria-invalid="!!obstacleError(row.id, 'heightReference')"><option value="">Select reference</option><option value="aerodrome">Above aerodrome elevation</option><option value="amsl">Above mean sea level (AMSL)</option></select><p v-if="obstacleError(row.id, 'heightReference')" class="field-error">{{ obstacleError(row.id, 'heightReference') }}</p></div>
        <div class="value-unit">
          <div class="field"><label :for="`${row.id}-distance`">Obstacle {{ index + 1 }} distance from end of TODA/TORA</label><input :id="`${row.id}-distance`" v-model="row.distance" type="text" inputmode="decimal" :aria-invalid="!!obstacleError(row.id, 'distance')" :aria-describedby="obstacleError(row.id, 'distance') ? obstacleErrorId(row.id, 'distance') : undefined" /></div>
          <div class="field"><label class="sr-only" :for="`${row.id}-distance-unit`">Obstacle {{ index + 1 }} distance unit</label><select :id="`${row.id}-distance-unit`" v-model="row.distanceUnit" :aria-invalid="!!obstacleError(row.id, 'distanceUnit')"><option value="">Select unit</option><option value="ft">ft</option><option value="m">m</option></select></div>
        </div>
        <p v-if="obstacleError(row.id, 'distance')" :id="obstacleErrorId(row.id, 'distance')" class="field-error">{{ obstacleError(row.id, 'distance') }}</p>
        <p v-if="obstacleError(row.id, 'distanceUnit')" class="field-error">{{ obstacleError(row.id, 'distanceUnit') }}</p>
        <div class="field"><label :for="`${row.id}-source`">Obstacle {{ index + 1 }} source (e.g. AIP AD 2.10)</label><input :id="`${row.id}-source`" v-model="row.source" maxlength="200" :aria-invalid="!!obstacleError(row.id, 'source')" /><p v-if="obstacleError(row.id, 'source')" class="field-error">{{ obstacleError(row.id, 'source') }}</p></div>
        <button type="button" class="secondary" @click="runway.removeObstacle(row.id)">Delete obstacle {{ index + 1 }}</button>
      </div>
      <div class="actions"><button type="button" :disabled="runway.draft.obstacles.length >= MAX_RUNWAY_OBSTACLES" @click="runway.addObstacle()">Add obstacle</button></div>
    </fieldset>
    </AdvancedSection>

    <AdvancedSection summary="Source details (optional)">
    <fieldset>
      <legend>Source details (optional)</legend>
      <div class="field"><label for="runway-source">Source reference</label><input id="runway-source" v-model="runway.draft.source" maxlength="200" :aria-invalid="!!error('source')" :aria-describedby="describedBy('source')" /><p v-if="error('source')" :id="describedBy('source')" class="field-error">{{ error('source') }}</p></div>
      <p>Enter dates only when stated by your source. The expiry date is inclusive.</p>
      <div class="fields">
        <div class="field"><label for="runway-effective">Effective date</label><input id="runway-effective" v-model="runway.draft.effectiveDate" type="date" :aria-invalid="!!error('effectiveDate')" :aria-describedby="describedBy('effectiveDate')" /><p v-if="error('effectiveDate')" :id="describedBy('effectiveDate')" class="field-error">{{ error('effectiveDate') }}</p></div>
        <div class="field"><label for="runway-expiry">Expiry date</label><input id="runway-expiry" v-model="runway.draft.expiryDate" type="date" :aria-invalid="!!error('expiryDate')" :aria-describedby="describedBy('expiryDate')" /><p v-if="error('expiryDate')" :id="describedBy('expiryDate')" class="field-error">{{ error('expiryDate') }}</p></div>
      </div>
    </fieldset>
    </AdvancedSection>

    <p v-if="runway.showErrors && errorCount" role="alert">Runway inputs {{ props.compact ? 'incomplete' : 'not saved' }}: correct {{ errorCount }}
      {{ errorCount === 1 ? 'field' : 'fields' }}.</p>
    <div v-if="draftCheck || draftDateError" aria-label="Date check before saving">
      <p v-if="draftDateError">Date check unavailable: {{ draftDateError }}</p>
      <template v-else-if="draftCheck">
        <p>Selected date {{ runway.assessmentDate || 'invalid' }}: {{ freshnessLabels[draftCheck] }}</p>
        <p v-if="!runway.automaticDate">Device date {{ runway.today }}: {{ freshnessLabels[runwayFreshness({ effectiveDate: runway.draft.effectiveDate || undefined, expiryDate: runway.draft.expiryDate || undefined }, runway.today)] }}</p>
        <p>Source and currency remain unverified; check current restrictions.</p>
      </template>
    </div>
    <div class="actions">
      <button v-if="!props.compact || runway.editingLibrary" type="submit">Save runway inputs</button>
      <button v-if="runway.hasUnsavedChanges" type="button" @click="runway.revert()">Discard changes</button>
      <button v-if="!runway.editingLibrary" type="button" class="secondary" @click="runway.clear()">Clear runway inputs</button>
    </div>
    <p v-if="runway.notice" role="status">{{ runway.notice }}</p>
    <p v-if="runway.hasUnsavedChanges" role="status" class="unsaved">Unsaved changes: the saved runway
      ({{ runway.saved?.runway.aerodrome }} {{ runway.saved?.runway.designator }}) is not shown as current until you save or discard.</p>

    <section v-if="runway.current && !runway.editingLibrary" aria-label="Saved manual runway" class="summary">
      <h3>{{ runway.current.record.runway.aerodrome }}<span v-if="runway.current.record.runway.airportName && runway.current.record.runway.airportName !== runway.current.record.runway.aerodrome"> ({{ runway.current.record.runway.airportName }})</span> — runway {{ runway.current.record.runway.designator }}</h3>
      <p class="provenance">User-entered, not airport-validated · saved {{ savedAt }}</p>
      <dl>
        <div><dt>Source reference</dt><dd>{{ runway.current.record.runway.source || 'Unknown' }} (user-declared, unverified)</dd></div>
        <div><dt>Declared effective date</dt><dd>{{ runway.current.record.runway.effectiveDate || 'Unknown' }}</dd></div>
        <div><dt>Declared expiry date (inclusive)</dt><dd>{{ runway.current.record.runway.expiryDate || 'Unknown' }}</dd></div>
        <div v-if="runway.current.record.runway.heading"><dt>Heading <button type="button" class="verify-field" :aria-pressed="runway.isFieldVerified('heading')" :disabled="!runway.canToggleFields" @click="runway.toggleField('heading')">{{ runway.isFieldVerified('heading') ? 'Verified' : 'Unverified' }}<span class="sr-only"> Heading</span></button></dt><dd>{{ runway.current.record.runway.heading }}° {{ runway.current.record.runway.headingReference ?? 'reference not stated' }}</dd></div>
        <div><dt>Magnetic variation</dt><dd>{{ runway.current.record.runway.magneticVariation ? `${runway.current.record.runway.magneticVariation.degrees}° ${runway.current.record.runway.magneticVariation.direction} (pilot-declared)` : 'Not stated' }}</dd></div>
        <div><dt>TORA <button type="button" class="verify-field" :aria-pressed="runway.isFieldVerified('tora')" :disabled="!runway.canToggleFields" @click="runway.toggleField('tora')">{{ runway.isFieldVerified('tora') ? 'Verified' : 'Unverified' }}<span class="sr-only"> TORA</span></button></dt><dd>{{ runway.current.record.runway.tora.value }} {{ runway.current.record.runway.tora.unit }}
          <span class="normalized">({{ runway.current.display.toraM }} m)</span></dd></div>
        <div><dt>LDA <button type="button" class="verify-field" :aria-pressed="runway.isFieldVerified('lda')" :disabled="!runway.canToggleFields" @click="runway.toggleField('lda')">{{ runway.isFieldVerified('lda') ? 'Verified' : 'Unverified' }}<span class="sr-only"> LDA</span></button></dt><dd>{{ runway.current.record.runway.lda.value }} {{ runway.current.record.runway.lda.unit }}
          <span class="normalized">({{ runway.current.display.ldaM }} m)</span></dd></div>
        <div v-if="runway.current.record.runway.toda"><dt>TODA <button type="button" class="verify-field" :aria-pressed="runway.isFieldVerified('toda')" :disabled="!runway.canToggleFields" @click="runway.toggleField('toda')">{{ runway.isFieldVerified('toda') ? 'Verified' : 'Unverified' }}<span class="sr-only"> TODA</span></button></dt><dd>{{ runway.current.record.runway.toda.value }} {{ runway.current.record.runway.toda.unit }}
          <span class="normalized">({{ runway.current.display.todaM }} m)</span></dd></div>
        <div v-if="runway.current.record.runway.asda"><dt>ASDA (as declared) <button type="button" class="verify-field" :aria-pressed="runway.isFieldVerified('asda')" :disabled="!runway.canToggleFields" @click="runway.toggleField('asda')">{{ runway.isFieldVerified('asda') ? 'Verified' : 'Unverified' }}<span class="sr-only"> ASDA (as declared)</span></button></dt><dd>{{ runway.current.record.runway.asda.value }} {{ runway.current.record.runway.asda.unit }}</dd></div>
        <div v-if="runway.current.record.runway.slope"><dt>Declared slope <button type="button" class="verify-field" :aria-pressed="runway.isFieldVerified('slope')" :disabled="!runway.canToggleFields" @click="runway.toggleField('slope')">{{ runway.isFieldVerified('slope') ? 'Verified' : 'Unverified' }}<span class="sr-only"> Declared slope</span></button></dt><dd>{{ runway.current.record.runway.slope.percent }} % {{ runway.current.record.runway.slope.percent === 0 ? '(level)' : runway.current.record.runway.slope.direction === 'up' ? 'up' : 'down' }} (pilot-declared)</dd></div>
        <div><dt>Field elevation <button type="button" class="verify-field" :aria-pressed="runway.isFieldVerified('fieldElevation')" :disabled="!runway.canToggleFields" @click="runway.toggleField('fieldElevation')">{{ runway.isFieldVerified('fieldElevation') ? 'Verified' : 'Unverified' }}<span class="sr-only"> Field elevation</span></button></dt><dd>{{ runway.current.record.runway.fieldElevation.value }} {{ runway.current.record.runway.fieldElevation.unit }}
          <span class="normalized">({{ runway.current.record.runway.fieldElevation.unit === 'ft' ? `${runway.current.display.fieldElevationM} m` : `${runway.current.display.fieldElevationFt} ft` }})</span></dd></div>
        <div><dt>Surface <button type="button" class="verify-field" :aria-pressed="runway.isFieldVerified('surface')" :disabled="!runway.canToggleFields" @click="runway.toggleField('surface')">{{ runway.isFieldVerified('surface') ? 'Verified' : 'Unverified' }}<span class="sr-only"> Surface</span></button></dt><dd>{{ surfaceTypeLabels[runway.current.record.runway.surface.type] }} · {{ conditionLabel }}<span v-if="runway.current.record.runway.surface.snowType"> · {{ runway.current.record.runway.surface.snowType === 'powder' ? 'powder' : 'normal / moist' }} snow</span><span v-if="runway.current.record.runway.surface.dampConfirmed"> · damp grass confirmed by pilot (no standing water)</span><span v-if="runway.current.record.runway.surface.depthCm !== undefined"> · depth {{ runway.current.record.runway.surface.depthCm }} cm (pilot-entered)</span><span v-if="runway.current.record.weatherSurface"> · {{ runway.current.record.weatherSurface.source ?? 'METAR' }}{{ runway.current.record.weatherSurface.source === 'manual METAR' ? '' : ' via wxdecoder.com' }} {{ runway.current.record.weatherSurface.station }} · {{ runway.current.record.weatherSurface.time }} <span v-if="runway.current.record.weatherSurface.source === 'TAF'"> · valid {{ runway.current.record.weatherSurface.validFrom }} to {{ runway.current.record.weatherSurface.validTo }}</span> (saved weather; verify current conditions)</span></dd></div>
      </dl>
      <p role="status" data-testid="runway-verification">
        <strong>Pilot verification:</strong>
        <template v-if="runway.verification.state === 'verified'">Verified against the entered source on {{ runway.verification.verifiedAt }} (UTC). Editing a field ends its verification; expiry ends all verification.</template>
        <template v-else-if="runway.verification.state === 'expired'">Expired with the declared expiry date ({{ runway.verification.verifiedAt }} UTC). Unverified.</template>
        <template v-else>Not verified.</template>
      </p>
      <p v-if="runway.canVerify"><button type="button" @click="runway.verifyCurrent()">Mark declaration as verified against its source</button></p>
      <p v-else-if="runway.verification.state === 'unverified' && !runway.current.record.runway.source">Enter and save a source reference to verify this declaration against it.</p>
      <p v-if="runway.verifyError" role="alert">{{ runway.verifyError }}</p>
      <p role="status"><strong>Source date check:</strong> {{ freshnessLabels[freshness] }}</p>
      <p>Days to declared effect: {{ daysToDeclaredEffect(runway.current.record.runway, runway.assessmentDate) ?? 'Unknown' }} (negative means after the declared effective date; source remains unverified).</p>
      <p>Days to declared expiry: {{ daysToDeclaredExpiry(runway.current.record.runway, runway.assessmentDate) ?? 'Unknown' }} (negative means past expiry; source remains unverified).</p>
      <p v-if="!runway.automaticDate">From device date {{ runway.today }}: days to declared effect: {{ daysToDeclaredEffect(runway.current.record.runway, runway.today) ?? 'Unknown' }} · days to inclusive expiry: {{ daysToDeclaredExpiry(runway.current.record.runway, runway.today) ?? 'Unknown' }}. Source remains unverified.</p>
      <p v-if="cycle">AIRAC cycle starting {{ cycle }} (calendar date only).</p>
      <p v-else>AIRAC cycle unavailable for this date; consult the published calendar.</p>
      <p>AIRAC age of saved declaration: {{ describeAiracAge(airacCyclesSinceSave(runway.current.record.savedAt, runway.assessmentDate)) }}.</p>
      <p class="hint">A cycle change does not expire or verify a record. NOTAM/SUP coverage is unknown; check dates and restrictions against official sources.</p>
      <p class="hint">Converted values use 1 ft = 0.3048 m; available distances are rounded down.</p>
    </section>
    <p role="status" class="assessment"><strong>Manual runway declaration.</strong>
      Verify distances against the POH/AFM; no Go/No-Go decision.</p>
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
