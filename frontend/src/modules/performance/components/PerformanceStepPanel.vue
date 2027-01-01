<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import { useNotificationsStore } from '@/stores/notifications.store'
import DismissibleWarning from '@/shared/components/DismissibleWarning.vue'
import PressureAltitudeFieldset from './PressureAltitudeFieldset.vue'
import InputHelp from './InputHelp.vue'
import WeatherLink from './WeatherLink.vue'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import AdvancedSection from '@/shared/components/AdvancedSection.vue'
import { useI18n } from '@/shared/i18n/translate'
import { notificationText } from '@/shared/i18n/notification-text'
import { localizeCoreText } from '../services/core-text'
import { OPERATION_LABELS, operationLower } from '../services/correction-source-messages'
import { comparisonLine, SAFETY_FACTOR_PRESETS } from '../services/corrected-distances'
import { SHOWN_WITH_VALUE_IDS } from '../services/performance-presentation'
import type { PerformanceStep } from '../composables/performance-step'

// Without a Weather card on the page (standalone lookup) the override fields start open and carry no Weather link.
const props = defineProps<{ step: PerformanceStep; canCompute: boolean; weatherOnPage?: boolean; legNotes?: Partial<Record<'takeoff' | 'landing', string>> }>()
const { declaredSlopes, effectiveSlope, missingVariationOf, temperature, temperatureUnit, setTemperatureUnit, temperatureProvenance, temperatureResolved, temperatureWarnings, temperatureConfirmation, corrections, windDescription, safetyFactors, presentation, extrapolationAcknowledged, obstacleAssessment, runwayObstacles, legacyObstacle, aircraftId } = props.step
const { t } = useI18n()
const temperaturePlaceholder = computed(() => (temperatureResolved.value.source === 'weather' || temperatureResolved.value.source === 'metar' ? `${temperatureResolved.value.value} ${temperatureResolved.value.unit}` : ''))
const runwayCurrent = computed(() => useManualRunwayStore().current !== null)
const departureRecord = computed(() => useManualRunwayStore().saved)
const validationNotifications = computed(() => useNotificationsStore().byModule.performance.filter(note => note.id === 'ERR-SYS-001'))
const MANUAL_CORRECTION_KEYS = ['windFactor', 'windAddend', 'windSource', 'surfaceFactor', 'surfaceAddend', 'surfaceSource', 'slopeFactor', 'slopeAddend', 'slopeSource'] as const
const hasManualCorrections = (operation: 'takeoff' | 'landing') => MANUAL_CORRECTION_KEYS.some(key => String(corrections[operation][key] ?? '').trim() !== '')
const OPERATIONS = ['takeoff', 'landing'] as const
const usedText = (operation: 'takeoff' | 'landing') => {
  const override = corrections[operation].slope.trim()
  const slope = effectiveSlope(operation)
  return {
    headwind: windDescription(operation),
    slope: slope ? `${slope} %${override ? t('perf.step.slopeOverride') : t('perf.step.slopeDeclared')}` : t('perf.common.notEntered'),
  }
}
// One line while both phases read the same, so an identical fact is not stated twice.
const usedLines = computed(() => {
  const takeoff = usedText('takeoff')
  const landing = usedText('landing')
  return takeoff.headwind === landing.headwind && takeoff.slope === landing.slope
    ? [{ operations: 'takeoff landing', label: t('perf.step.takeoffLandingColon'), ...takeoff }]
    : [{ operations: 'takeoff', label: t('perf.step.takeoffColon'), ...takeoff }, { operations: 'landing', label: t('perf.step.landingColon'), ...landing }]
})
const safetyFactorText = (operation: 'takeoff' | 'landing') => {
  const { preset, custom } = safetyFactors[operation]
  if (preset === 'custom') return t('perf.step.safetyCustom', { value: custom.trim() || t('perf.in.customNotEntered') })
  return preset === 'poh-afm' ? t('perf.step.safetyManual') : SAFETY_FACTOR_PRESETS.find(p => p.value === preset)!.label.replace(/ \(.*\)$/, '')
}
const correctionsActive = computed(() => OPERATIONS.some(op => hasManualCorrections(op) || safetyFactors[op].preset !== 'poh-afm'))
const correctionsHint = computed(() => OPERATIONS.map(op => t('perf.step.correctionsHint', { op: OPERATION_LABELS[op], poh: t(hasManualCorrections(op) ? 'perf.step.pohEntered' : 'perf.step.pohNone'), safety: safetyFactorText(op) })).join(' · '))
// Without a base distance the uncorrected group already states why; repeating it per operation adds only text.
const shownCorrected = computed(() => presentation.value.corrected.filter(item => presentation.value.groups.some(group => group.id === item.operation && group.status === 'success')))
const hasBaseDistances = computed(() => presentation.value.groups.some(group => group.status === 'success'))
// Latched: the fold must not close on the pilot when a later entry withdraws the distances and states why inside.
const distancesSeen = ref(false)
watch(hasBaseDistances, (has) => { if (has) distancesSeen.value = true }, { immediate: true })
// WARN-PF-002 beside each operation's safety factor, and range and extrapolation warnings beside their values.
// With Weather on the page the single used-value line carries the missing-input hint and link.
const missingInWeather = computed(() => !!props.weatherOnPage && temperatureResolved.value.source === 'none')
// Only the Flight Prep surface drops the "No method selected." line, and only while the blocked-reason alert is on screen.
const paAlertShown = computed(() => !!props.weatherOnPage && props.step.pa.resolution.value.status === 'blocked' && presentation.value.status === 'blocked' && presentation.value.reason === props.step.pa.resolution.value.message)
const listedNotifications = computed(() => presentation.value.notifications.filter(note => note.id !== 'WARN-PF-002' && !SHOWN_WITH_VALUE_IDS.includes(note.id)))
</script>

<template>
  <form class="performance-step" novalidate :aria-label="t('perf.step.formLabel')" @submit.prevent>
    <slot name="masses" />
    <p v-for="note in validationNotifications" :key="note.id" role="alert" :data-notification="note.id"><strong>{{ note.severity }} · {{ note.id }}</strong>: {{ notificationText(note) }}</p>
    <div v-if="!weatherOnPage || missingInWeather" class="used-value">
      <div class="help-head">
        <p id="performance-temperature-used">{{ t('perf.step.temperatureUsed') }} <strong>{{ temperatureResolved.value.trim() ? `${temperatureResolved.value.trim()} ${temperatureResolved.unit}` : t('perf.common.notEntered') }}</strong><template v-if="missingInWeather"> · <WeatherLink target="weather-temperature">{{ t('perf.step.editTemperature') }}</WeatherLink></template></p>
        <InfoPopover term="temperature" />
      </div>
      <p v-if="!missingInWeather" id="performance-temperature-source" class="source-note">{{ temperatureProvenance }}</p>
    </div>
    <div v-for="warning in temperatureWarnings" :key="warning" role="alert" data-warning="WARN-UI-001" class="range-warning">
      <p>{{ localizeCoreText(warning) }}</p>
      <p v-if="temperatureConfirmation.confirmed.value">{{ t('perf.step.temperatureConfirmed') }}</p>
      <button v-else type="button" @click="temperatureConfirmation.confirm()">{{ t('perf.step.temperatureConfirm', { value: temperatureResolved.value.trim(), unit: temperatureResolved.unit }) }}</button>
    </div>
    <p v-for="operation in OPERATIONS.filter(op => weatherOnPage && missingVariationOf(op))" :key="`variation-${operation}`" class="used-headwind" role="alert">
      <WeatherLink target="manual-runway-variation" :runway="(operation === 'landing' ? step.destinationLeg.value?.record : undefined) ?? departureRecord">{{ t('perf.step.enterVariation', { aerodrome: missingVariationOf(operation) ?? '' }) }}</WeatherLink> {{ t('perf.step.toDeriveWind', { op: operationLower(operation) }) }}
    </p>
    <component :is="weatherOnPage ? AdvancedSection : 'div'" v-bind="weatherOnPage ? { summary: t('perf.overrides.summary'), stack: true } : {}" class="step-inputs" :class="weatherOnPage ? 'step-inputs--folded' : 'step-inputs--plain'" :data-testid="weatherOnPage ? 'performance-overrides' : undefined" :data-reveal-active="weatherOnPage ? '' : undefined">
    <AdvancedSection :summary="t('perf.step.temperatureOverride')" :active="temperatureResolved.source === 'manual'" :start-open="!weatherOnPage">
      <label>{{ t('perf.step.temperature', { unit: temperatureUnit }) }}<input id="performance-temperature" v-model="temperature" type="text" inputmode="text" :placeholder="temperaturePlaceholder" aria-describedby="performance-temperature-source" /></label>
      <label>{{ t('perf.step.temperatureUnit') }}<select :value="temperatureUnit" @change="setTemperatureUnit(($event.target as HTMLSelectElement).value as '°C' | '°F')"><option>°C</option><option>°F</option></select></label>
    </AdvancedSection>
    <WeatherLink v-if="weatherOnPage && !missingInWeather" target="weather-temperature">{{ t('perf.step.editTemperature') }}</WeatherLink>
    <PressureAltitudeFieldset :pa="step.pa" :alert-shown="paAlertShown" :hide-derived="weatherOnPage" />
    <fieldset class="fields correction-inputs" :class="{ quiet: weatherOnPage }" aria-labelledby="performance-wind-legend">
      <legend class="help-head" :class="{ 'sr-only': weatherOnPage }"><span id="performance-wind-legend">{{ t('perf.step.windAndSlope') }}</span>
        <InfoPopover v-if="!weatherOnPage" term="performanceCorrections" />
      </legend>
      <p v-for="line in weatherOnPage ? [] : usedLines" :key="line.operations" class="used-headwind">
        <strong>{{ line.label }}</strong> <span :data-headwind-used="line.operations">{{ t('perf.step.headwindUsed') }} <strong>{{ line.headwind }}</strong></span>;
        {{ t('perf.step.slopeLower') }} <strong>{{ line.slope }}</strong>
      </p>
      <p v-for="operation in OPERATIONS.filter(op => !weatherOnPage && missingVariationOf(op))" :key="`variation-${operation}`" class="used-headwind" role="alert">
        <WeatherLink target="manual-runway-variation" :runway="(operation === 'landing' ? step.destinationLeg.value?.record : undefined) ?? departureRecord">{{ t('perf.step.enterVariation', { aerodrome: missingVariationOf(operation) ?? '' }) }}</WeatherLink> {{ t('perf.step.toDeriveWind', { op: operationLower(operation) }) }}
      </p>
      <AdvancedSection :summary="t('perf.step.advancedOverride')" :active="(['takeoff', 'landing'] as const).some(op => !!corrections[op].headwind.trim() || !!corrections[op].slope.trim())">
        <div v-for="operation in (['takeoff', 'landing'] as const)" :key="operation">
          <label>{{ t('perf.step.headwindLabel', { op: OPERATION_LABELS[operation] }) }}<input v-model="corrections[operation].headwind" :id="`performance-${operation}-headwind`" type="text" inputmode="text" /></label>
          <label>{{ t('perf.step.slopeLabel', { op: OPERATION_LABELS[operation] }) }}<input v-model="corrections[operation].slope" :id="`performance-${operation}-slope`" type="text" inputmode="text" /></label>
          <p v-if="declaredSlopes[operation] && !corrections[operation].slope.trim()" class="hint">{{ t('perf.step.countedFromRunway', { slope: declaredSlopes[operation]!.label }) }}</p>
        </div>
        <div><InfoPopover term="runwaySlope" /><InputHelp :label="t('perf.step.windAndSlope')">{{ t('perf.step.windSlopeHelp') }}</InputHelp></div>
      </AdvancedSection>
    </fieldset>
    <component :is="weatherOnPage ? AdvancedSection : 'div'" v-bind="weatherOnPage ? { summary: t('perf.step.correctionsSummary'), hint: correctionsHint, active: correctionsActive, stack: true } : {}" class="corrections-group">
    <fieldset v-for="operation in OPERATIONS" :key="operation" class="fields correction-inputs">
      <legend>{{ t('perf.step.correctionsLegend', { op: OPERATION_LABELS[operation] }) }}</legend>
      <AdvancedSection :summary="t('perf.step.pohFactors')" :active="hasManualCorrections(operation)" :flat="weatherOnPage">
      <label>{{ t('perf.step.f.windFactor') }}<input v-model="corrections[operation].windFactor" :id="`performance-${operation}-wind-factor`" type="text" inputmode="decimal" /></label>
      <label>{{ t('perf.step.f.windAddend') }}<input v-model="corrections[operation].windAddend" :id="`performance-${operation}-wind-addend`" type="text" inputmode="text" /></label>
      <label>{{ t('perf.step.f.windSource') }}<input v-model="corrections[operation].windSource" :id="`performance-${operation}-wind-source`" type="text" /></label>
      <div class="help-head"><p>{{ t('perf.step.notVerified') }}</p><InfoPopover term="windCorrectionInput" /></div>
      <label>{{ t('perf.step.f.surfaceFactor') }}<input v-model="corrections[operation].surfaceFactor" :id="`performance-${operation}-surface-factor`" type="text" inputmode="decimal" /></label>
      <label>{{ t('perf.step.f.surfaceAddend') }}<input v-model="corrections[operation].surfaceAddend" :id="`performance-${operation}-surface-addend`" type="text" inputmode="text" /></label>
      <label>{{ t('perf.step.f.surfaceSource') }}<input v-model="corrections[operation].surfaceSource" :id="`performance-${operation}-surface-source`" type="text" /></label>
      <div class="help-head"><p>{{ t('perf.step.unverifiedSource') }}</p><InfoPopover term="surfaceCorrectionInput" /></div>
        <label>{{ t('perf.step.f.slopeFactor', { op: operationLower(operation) }) }}<input v-model="corrections[operation].slopeFactor" :id="`performance-${operation}-slope-factor`" type="text" inputmode="decimal" /></label>
        <label>{{ t('perf.step.f.slopeAddend', { op: operationLower(operation) }) }}<input v-model="corrections[operation].slopeAddend" :id="`performance-${operation}-slope-addend`" type="text" inputmode="text" /></label>
        <label>{{ t('perf.step.f.slopeSource') }}<input v-model="corrections[operation].slopeSource" :id="`performance-${operation}-slope-source`" type="text" /></label>
        <div class="help-head"><p>{{ t('perf.step.notVerified') }}</p><InfoPopover term="slopeCorrectionInput" /></div>
      <div v-if="(corrections[operation].surfaceFactor || corrections[operation].surfaceAddend) && (corrections[operation].slopeFactor || corrections[operation].slopeAddend)" class="help-head"><label>{{ t('perf.step.groundOrder') }}
        <select v-model="corrections[operation].groundOrder"><option value="surface-first">{{ t('perf.step.surfaceThenSlope') }}</option><option value="slope-first">{{ t('perf.step.slopeThenSurface') }}</option></select></label>
        <InfoPopover term="groundCorrectionOrder" /></div>
      <div v-if="(corrections[operation].windFactor || corrections[operation].windAddend) && (corrections[operation].surfaceFactor || corrections[operation].surfaceAddend || corrections[operation].slopeFactor || corrections[operation].slopeAddend)" class="help-head"><label>{{ t('perf.step.windOrder') }}
        <select v-model="corrections[operation].windOrder"><option value="after-ground">{{ t('perf.step.afterGround') }}</option><option value="before-ground">{{ t('perf.step.beforeGround') }}</option></select></label>
        <InfoPopover term="windCorrectionOrder" /></div>
      </AdvancedSection>
      <AdvancedSection   :summary="t('perf.step.safetyFactor')" :active="safetyFactors[operation].preset !== 'poh-afm'" :flat="weatherOnPage">
      <div><label>{{ t('perf.step.safetyFactor') }}
        <select v-model="safetyFactors[operation].preset" :id="`performance-${operation}-safety-factor`">
          <option v-for="preset in SAFETY_FACTOR_PRESETS" :key="preset.value" :value="preset.value">{{ preset.label }}</option>
        </select></label><InfoPopover term="safetyFactor" :context="operation" /></div>
      <label v-if="safetyFactors[operation].preset === 'custom'">{{ t('perf.step.customFactor') }}<input v-model="safetyFactors[operation].custom" :id="`performance-${operation}-safety-factor-custom`" type="text" inputmode="decimal" /></label>
      </AdvancedSection>
    </fieldset>
    </component>
    <AdvancedSection :summary="t('perf.step.obstacles')" :active="runwayObstacles.length > 0 || !!legacyObstacle" :contained="!legacyObstacle">
    <fieldset class="fields obstacle-inputs">
      <legend>{{ t('perf.step.obstaclesLegend') }}</legend>
      <div><InfoPopover term="obstacle" /> <InfoPopover term="unverified" /></div>
      <p v-if="!runwayObstacles.length && !legacyObstacle" data-obstacles-empty>{{ t('perf.step.noObstacles') }}</p>
      <ul v-if="runwayObstacles.length" class="obstacle-list" :aria-label="t('perf.step.obstacleList')">
        <li v-for="item in runwayObstacles" :key="item.id" data-obstacle-row class="obstacle-active">
          <strong>{{ item.label }}</strong>: {{ item.text }}
        </li>
      </ul>
      <div v-if="legacyObstacle" class="obstacle-legacy" data-obstacle-legacy>
        <p class="obstacle-active" data-obstacle-active><strong>{{ t('perf.step.earlierObstacle') }}</strong>: {{ legacyObstacle.text }}<template v-if="obstacleAssessment.status === 'active'">. {{ t('perf.step.earlierNote') }}</template></p>
        <button type="button" :disabled="obstacleAssessment.status !== 'active' || !runwayCurrent" @click="step.saveLegacyObstacleToRunway()">{{ t('perf.step.saveToRunway') }}</button>
        <button type="button" @click="step.removeLegacyObstacle()">{{ t('perf.step.remove') }}</button>
        <p v-if="obstacleAssessment.status === 'active' && !runwayCurrent">{{ t('perf.step.saveRunwayFirst') }}</p>
      </div>
    </fieldset>
    </AdvancedSection>
    <slot name="overrides" />
    </component>

    <!-- Flight Prep: the runway pairs of the Summary; the derivation is in the Briefing appendix. -->
    <section v-if="weatherOnPage" class="results results--pairs" :aria-label="t('perf.step.results')" :data-status="presentation.status" aria-live="polite">
      <section v-if="listedNotifications.length" :aria-label="t('perf.step.notifications')">
        <p v-for="note in listedNotifications" :key="note.id" role="alert" :data-notification="note.id" :class="{ 'banner--critical banner--flashing': note.severity === 'CRITICAL' }"><strong>{{ note.severity }} · {{ note.id }}</strong>: {{ notificationText(note) }}</p>
      </section>
      <section v-if="presentation.extrapolation" class="extrapolation" :aria-label="t('perf.step.extrapolatedData')" data-extrapolation>
        <p role="alert"><strong>{{ t('perf.step.extrapolatedHeading') }}</strong>: {{ presentation.extrapolation.warning }}</p>
        <label class="acknowledge"><input id="performance-extrapolation-ack" v-model="extrapolationAcknowledged" type="checkbox" />
          {{ t('perf.step.acknowledge') }}</label>
      </section>
      <template v-for="item in shownCorrected" :key="item.operation">
        <p v-if="item.status === 'unavailable'" role="status" :data-corrected="item.operation">{{ item.title }}: {{ t('perf.step.notCorrected', { reason: item.reason }) }}</p>
        <p v-if="item.status === 'applied' && item.comparison.status === 'insufficient'" class="comparison banner--critical banner--flashing" data-comparison="insufficient" role="alert">
          <strong>{{ t('perf.step.criticalPrefix') }}</strong> <strong>{{ t('perf.step.insufficient') }}</strong>: {{ item.title }}. {{ item.comparison.summary }} {{ comparisonLine(item.comparison) }}</p>
        <DismissibleWarning v-if="item.status === 'applied' && item.safetyFactorWarning" :key="`${aircraftId} ${item.safetyFactorWarning}`" data-warning="WARN-PF-002"
          :message="`${item.title}: ${item.safetyFactorWarning}`" :dismiss-label="t('perf.step.dismissSafety', { op: operationLower(item.operation) })" />
      </template>
    </section>
    <section v-else class="results" :aria-label="presentation.status === 'assessed' ? t('perf.step.baseDistances') : t('perf.step.results')" :data-status="presentation.status" aria-live="polite">
      <section v-if="listedNotifications.length" :aria-label="t('perf.step.notifications')">
        <p v-for="note in listedNotifications" :key="note.id" role="alert" :data-notification="note.id" :class="{ 'banner--critical banner--flashing': note.severity === 'CRITICAL' }"><strong>{{ note.severity }} · {{ note.id }}</strong>: {{ notificationText(note) }}</p>
      </section>
      <p v-if="presentation.status !== 'assessed'" :role="presentation.status === 'blocked' ? 'alert' : 'status'">
        {{ presentation.reason }}</p>
      <section v-if="presentation.extrapolation" class="extrapolation" :aria-label="t('perf.step.extrapolatedData')" data-extrapolation>
        <p role="alert"><strong>{{ t('perf.step.extrapolatedHeading') }}</strong>: {{ presentation.extrapolation.warning }}</p>
        <InfoPopover term="boundedExtrapolation" />
        <ul class="scope"><li v-for="line in presentation.extrapolation.details" :key="line">{{ line }}</li></ul>
        <label class="acknowledge"><input id="performance-extrapolation-ack" v-model="extrapolationAcknowledged" type="checkbox" />
          {{ t('perf.step.acknowledge') }}</label>
      </section>
      <div v-if="presentation.conditions">
        <div class="help-head">
          <p>{{ t('perf.step.paUsed', { pa: presentation.conditions.pressureAltitude, temperature: presentation.conditions.temperature }) }}</p>
          <InfoPopover term="pressureAltitude" />
        </div>
        <div class="help-head">
          <p>{{ t('perf.step.densityAltitude', { value: presentation.conditions.densityAltitude }) }}</p>
          <InfoPopover term="densityAltitude" />
        </div>
        <p v-if="presentation.conditions.landing" data-landing-conditions>{{ t('perf.step.landingConditions', { place: presentation.conditions.landing.place, pa: presentation.conditions.landing.pressureAltitude, temperature: presentation.conditions.landing.temperature, da: presentation.conditions.landing.densityAltitude }) }}</p>
      </div>
      <section v-for="item in shownCorrected" :key="item.operation" class="group corrected" :data-corrected="item.operation"
        :aria-label="t('perf.step.correctedAria', { title: item.title })">
        <h3>{{ t(item.status === 'applied' && item.partial ? 'perf.step.partiallyCorrected' : 'perf.step.corrected', { title: item.title }) }} <InfoPopover term="distanceBasis" :context="item.title" /></h3>
        <p v-if="legNotes?.[item.operation]" class="leg-note" :data-testid="`leg-note-${item.operation}`">{{ legNotes[item.operation] }}</p>
        <p v-if="item.status === 'unavailable'" role="status">{{ t('perf.step.notCorrected', { reason: item.reason }) }}</p>
        <template v-else>
          <p>{{ t('perf.step.source', { source: item.source }) }}</p>
          <dl class="distances">
            <div v-for="row in item.rows" :key="row.label">
              <dt>{{ row.label }}</dt>
              <dd>{{ row.factored }}<InfoPopover v-if="row.factored.includes('ESTIMATED (FSM 3/75)')" term="fsmEstimate" :context="`${item.title}: ${row.label}`" /><InfoPopover v-if="row.factored.includes('ESTIMATED (CAA SSL 07)')" term="caaEstimate" :context="`${item.title}: ${row.label}`" /><small class="note">{{ t('perf.step.rowNote', { raw: row.raw, corrected: row.corrected }) }}</small></dd>
            </div>
          </dl>
          <p>{{ t('perf.step.safetyFactorLine', { value: item.safetyFactor }) }}</p>
          <DismissibleWarning v-if="item.safetyFactorWarning" :key="`${aircraftId} ${item.safetyFactorWarning}`" data-warning="WARN-PF-002"
            :message="`${item.title}: ${item.safetyFactorWarning}`" :dismiss-label="t('perf.step.dismissSafety', { op: operationLower(item.operation) })" />
          <p class="comparison" :class="{ 'banner--critical banner--flashing': item.comparison.status === 'insufficient' }" :data-comparison="item.comparison.status" :role="item.comparison.status === 'insufficient' ? 'alert' : 'status'">
            <strong v-if="item.comparison.status === 'insufficient'">{{ t('perf.step.criticalPrefix') }}</strong>
            <strong>{{ item.comparison.status === 'insufficient' ? t('perf.step.insufficient') : item.comparison.status === 'sufficient' ? t('perf.step.sufficient') : t('perf.step.withheld') }}</strong>:
            {{ item.comparison.summary }} {{ comparisonLine(item.comparison) }}</p>
          <InfoPopover term="runwayMargin" :context="item.title" />
          <ul class="scope"><li v-for="note in item.notes" :key="note">{{ note }}</li></ul>
        </template>
      </section>
      <!-- Flight Prep only: nothing to show before the first distances. The key re-applies start-open when they appear. -->
      <AdvancedSection :key="String(!!weatherOnPage && distancesSeen)" :summary="t('perf.step.uncorrected')" :start-open="(!weatherOnPage || distancesSeen) && !presentation.corrected.some(item => item.status === 'applied')">
      <p v-if="hasBaseDistances">{{ t('perf.step.baseNote') }}</p>
      <div v-for="(group, index) in presentation.groups" :key="group.id" class="group" :data-group="group.id"
        :aria-label="t('perf.step.rawAria', { title: group.title })" role="group">
        <h3>{{ t('perf.step.baseHeading', { title: group.title }) }} <InfoPopover term="baseDistances" :context="group.title" /></h3>
        <p v-if="legNotes?.[group.id]" class="leg-note">{{ legNotes[group.id] }}</p>
        <p v-if="group.mass">{{ t('perf.step.massLine', { mass: group.mass }) }}</p>
        <div v-if="group.status !== 'success'" :class="{ 'help-head': presentation.status !== 'assessed' && index === presentation.groups.length - 1 }">
          <p v-if="group.status === 'blocked'" :role="presentation.status === 'blocked' ? undefined : 'alert'">{{ group.massUnavailable && $slots.masses ? t('perf.step.unavailableSeeMasses', { title: group.title }) : t('perf.step.unavailableReason', { title: group.title, reason: group.reason ?? '' }) }}</p>
          <p v-else>{{ t('perf.step.notComputed') }}</p>
          <!-- Without a result no group has rows, so the scope help closes the last group's line. -->
          <InputHelp v-if="presentation.status !== 'assessed' && index === presentation.groups.length - 1" :label="t('perf.step.scopeLabel')">{{ presentation.scope.join(' ') }}</InputHelp>
        </div>
        <dl v-else class="distances">
          <div v-for="row in group.rows" :key="row.label">
            <dt>{{ row.label }}</dt>
            <dd :class="{ warned: row.warnings?.length }">{{ row.value }}<small v-for="warning in row.warnings" :key="warning" class="note">{{ warning }}</small><small v-if="row.note" class="note">{{ row.note }}<InfoPopover v-if="row.note.includes('ESTIMATED (CAA SSL 07)')" term="caaEstimate" :context="`${group.title}: ${row.label} raw`" /></small></dd>
          </div>
        </dl>
      </div>
        <ul v-if="presentation.status === 'assessed'" class="scope">
          <li v-for="line in presentation.scope" :key="line">{{ line }}</li>
        </ul>
      </AdvancedSection>
    </section>
  </form>
</template>

<style scoped>
.results--pairs { order: -1; }
.step-inputs--plain { display: contents; }
.step-inputs--folded { order: 1; }
.quiet { border: 0; padding: 0; }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
.leg-note { margin: 0; font-weight: 600; overflow-wrap: anywhere; }
.performance-step { display: grid; gap: .75rem; min-width: 0; }
.fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); gap: 1rem; }
fieldset { border: 1px solid var(--color-border); border-radius: 8px; margin: 0; min-width: 0; }
label { display: grid; gap: .5rem; }
input, select, button { font: inherit; padding: .75rem; min-height: 44px; border-radius: 6px; border: 1px solid var(--color-border); background: var(--color-surface); color: inherit; min-width: 0; }
button { cursor: pointer; font-weight: 600; justify-self: start; }
button:disabled { opacity: .5; cursor: default; }
p { margin: 0; line-height: 1.6; overflow-wrap: anywhere; }
.results { display: grid; gap: .75rem; }
.used-value { display: grid; gap: .25rem; justify-items: start; }
.used-value > .help-head { justify-self: stretch; }
.used-headwind { grid-column: 1 / -1; }
.group { border: 1px solid var(--color-border); border-radius: 8px; padding: .75rem 1rem; display: grid; gap: .5rem; }
h3 { margin: 0; }
.distances { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); gap: .75rem; margin: 0; }
dt { font-weight: 600; }
dd { margin: .25rem 0; font-size: 1.4rem; font-weight: 700; }
.extrapolation { border: 2px solid var(--color-warning); border-radius: 8px; padding: .75rem 1rem; display: grid; gap: .5rem; }
.acknowledge { display: flex; align-items: center; gap: .75rem; }
.acknowledge input { min-width: 24px; min-height: 24px; }
.obstacle-list { list-style: none; padding: 0; margin: 0; display: grid; gap: .5rem; grid-column: 1 / -1; }
.obstacle-legacy { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: .5rem; }
.obstacle-active { border-left: 4px solid var(--color-warning); padding-left: .5rem; font-weight: 600; }
.obstacle-warning { grid-column: 1 / -1; border: 2px solid var(--color-warning); border-radius: 8px; padding: .75rem; background: var(--color-warning-bg); }
input.field-warned { border: 2px solid var(--color-warning); }
.comparison:not(.banner--critical) { border-left: 4px solid var(--color-border); padding-left: .5rem; }
.comparison.banner--critical { padding: .75rem; font-weight: 600; }
.warned { border-left: 4px solid var(--color-warning); padding-left: .5rem; color: var(--color-warning-text); }
.note { display: block; font-size: .9rem; font-weight: 400; }
.scope { margin: 0; padding-left: 1.25rem; font-size: .95rem; }
[role="alert"] p { margin: 0; }
.range-warning { display: grid; gap: .5rem; }
[role="alert"]:not(.banner--critical) { border-left: 4px solid var(--color-warning, #ba7b24); }
[role="alert"] { padding: .75rem; }
</style>
