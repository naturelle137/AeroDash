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
import { describeGradient, OBSTACLE_SCOPE } from '../services/obstacle-constraint'
import { SAFETY_FACTOR_PRESETS } from '../services/corrected-distances'
import { SHOWN_WITH_VALUE_IDS } from '../services/performance-presentation'
import type { PerformanceStep } from '../composables/performance-step'

// Without a Weather card on the page (standalone lookup) the override fields start open and carry no Weather link.
const props = defineProps<{ step: PerformanceStep; canCompute: boolean; weatherOnPage?: boolean; legNotes?: Partial<Record<'takeoff' | 'landing', string>> }>()
const { declaredSlope, declaredSlopes, appliedSlope, applyDeclaredSlope, temperature, temperatureUnit, setTemperatureUnit, temperatureProvenance, temperatureResolved, temperatureWarnings, temperatureConfirmation, corrections, windDescription, safetyFactors, presentation, extrapolationAcknowledged, obstacleAssessment, runwayObstacles, legacyObstacle, aircraftId } = props.step
const runwayCurrent = computed(() => useManualRunwayStore().current !== null)
const validationNotifications = computed(() => useNotificationsStore().byModule.performance.filter(note => note.id === 'ERR-SYS-001'))
const MANUAL_CORRECTION_KEYS = ['windFactor', 'windAddend', 'windSource', 'surfaceFactor', 'surfaceAddend', 'surfaceSource', 'slopeFactor', 'slopeAddend', 'slopeSource'] as const
const hasManualCorrections = (operation: 'takeoff' | 'landing') => MANUAL_CORRECTION_KEYS.some(key => String(corrections[operation][key] ?? '').trim() !== '')
const OPERATIONS = ['takeoff', 'landing'] as const
const OPERATION_TITLES = { takeoff: 'Takeoff', landing: 'Landing' } as const
const usedText = (operation: 'takeoff' | 'landing') => {
  const slope = corrections[operation].slope.trim()
  const declared = appliedSlope[operation] !== null && corrections[operation].slope === appliedSlope[operation]
  return {
    headwind: windDescription(operation),
    slope: slope ? `${slope} %${declared ? ' (declared runway slope, unverified)' : ' (override)'}` : 'Not entered',
  }
}
// One line while both phases read the same, so an identical fact is not stated twice.
const usedLines = computed(() => {
  const takeoff = usedText('takeoff')
  const landing = usedText('landing')
  return takeoff.headwind === landing.headwind && takeoff.slope === landing.slope
    ? [{ operations: 'takeoff landing', label: 'Takeoff and landing:', ...takeoff }]
    : [{ operations: 'takeoff', label: 'Takeoff:', ...takeoff }, { operations: 'landing', label: 'Landing:', ...landing }]
})
const safetyFactorText = (operation: 'takeoff' | 'landing') => {
  const { preset, custom } = safetyFactors[operation]
  if (preset === 'custom') return `custom ${custom.trim() || 'not entered'}`
  return preset === 'poh-afm' ? 'manual' : SAFETY_FACTOR_PRESETS.find(p => p.value === preset)!.label.replace(/ \(.*\)$/, '')
}
const correctionsActive = computed(() => OPERATIONS.some(op => hasManualCorrections(op) || safetyFactors[op].preset !== 'poh-afm'))
const correctionsHint = computed(() => OPERATIONS.map(op => `${OPERATION_TITLES[op]}: POH ${hasManualCorrections(op) ? 'entered' : 'none'}, safety ${safetyFactorText(op)}`).join(' · '))
// Without a base distance the uncorrected group already states why; repeating it per operation adds only text.
const shownCorrected = computed(() => presentation.value.corrected.filter(item => presentation.value.groups.some(group => group.id === item.operation && group.status === 'success')))
const hasBaseDistances = computed(() => presentation.value.groups.some(group => group.status === 'success'))
// Latched: the fold must not close on the pilot when a later entry withdraws the distances and states why inside.
const distancesSeen = ref(false)
watch(hasBaseDistances, (has) => { if (has) distancesSeen.value = true }, { immediate: true })
const obstacleWarning = computed(() => presentation.value.notifications.find(note => note.id === 'WARN-PF-001'))
// WARN-PF-001 renders at the obstacle entry, WARN-PF-002 beside each operation's safety factor, and range and extrapolation warnings beside their values.
// With Weather on the page the single used-value line carries the missing-input hint and link.
const missingInWeather = computed(() => !!props.weatherOnPage && temperatureResolved.value.source === 'none')
// Only the Flight Prep surface drops the "No method selected." line, and only while the blocked-reason alert is on screen.
const paAlertShown = computed(() => !!props.weatherOnPage && props.step.pa.resolution.value.status === 'blocked' && presentation.value.status === 'blocked' && presentation.value.reason === props.step.pa.resolution.value.message)
const listedNotifications = computed(() => presentation.value.notifications.filter(note => note.id !== 'WARN-PF-001' && note.id !== 'WARN-PF-002' && !SHOWN_WITH_VALUE_IDS.includes(note.id)))
</script>

<template>
  <form class="performance-step" novalidate aria-label="Performance lookup conditions" @submit.prevent>
    <slot name="masses" />
    <p v-for="note in validationNotifications" :key="note.id" role="alert" :data-notification="note.id"><strong>{{ note.severity }} · {{ note.id }}</strong>: {{ note.message }}</p>
    <div class="used-value">
      <div class="help-head">
        <p id="performance-temperature-used">Temperature used: <strong>{{ temperatureResolved.value.trim() ? `${temperatureResolved.value.trim()} ${temperatureResolved.unit}` : 'Not entered' }}</strong><template v-if="missingInWeather"> · <WeatherLink target="weather-temperature">Edit temperature in Weather</WeatherLink></template></p>
        <InfoPopover term="temperature" />
      </div>
      <p v-if="!missingInWeather" id="performance-temperature-source" class="source-note">{{ temperatureProvenance }}</p>
      <WeatherLink v-if="weatherOnPage && !missingInWeather" target="weather-temperature">Edit temperature in Weather</WeatherLink>
    </div>
    <div v-for="warning in temperatureWarnings" :key="warning" role="alert" data-warning="WARN-UI-001" class="range-warning">
      <p>{{ warning }}</p>
      <p v-if="temperatureConfirmation.confirmed.value">Confirmed by pilot: this temperature entry is kept. The warning stays active.</p>
      <button v-else type="button" @click="temperatureConfirmation.confirm()">Confirm temperature {{ temperatureResolved.value.trim() }} {{ temperatureResolved.unit }} entry</button>
    </div>
    <AdvancedSection summary="Temperature override (optional)" :active="temperatureResolved.source === 'manual'" :start-open="!weatherOnPage">
      <label>Temperature ({{ temperatureUnit }})<input id="performance-temperature" v-model="temperature" type="text" inputmode="text" :placeholder="temperatureResolved.source === 'weather' || temperatureResolved.source === 'metar' ? `${temperatureResolved.value} ${temperatureResolved.unit}` : ''" aria-describedby="performance-temperature-source" /></label>
      <label>Performance temperature unit<select :value="temperatureUnit" @change="setTemperatureUnit(($event.target as HTMLSelectElement).value as '°C' | '°F')"><option>°C</option><option>°F</option></select></label>
    </AdvancedSection>
    <PressureAltitudeFieldset :pa="step.pa" :alert-shown="paAlertShown" />
    <fieldset class="fields correction-inputs" aria-labelledby="performance-wind-legend">
      <legend class="help-head"><span id="performance-wind-legend">Wind and slope</span>
        <InfoPopover term="performanceCorrections" />
      </legend>
      <p v-for="line in usedLines" :key="line.operations" class="used-headwind">
        <strong>{{ line.label }}</strong> <span :data-headwind-used="line.operations">Headwind used: <strong>{{ line.headwind }}</strong></span>;
        slope: <strong>{{ line.slope }}</strong>
      </p>
      <AdvancedSection summary="Advanced override" :active="!!declaredSlope || (['takeoff', 'landing'] as const).some(op => !!corrections[op].headwind.trim() || !!corrections[op].slope.trim())">
        <div v-for="operation in (['takeoff', 'landing'] as const)" :key="operation">
          <label>{{ operation === 'takeoff' ? 'Takeoff' : 'Landing' }} headwind component (kt, negative = tailwind)<input v-model="corrections[operation].headwind" :id="`performance-${operation}-headwind`" type="text" inputmode="text" /></label>
          <label>{{ operation === 'takeoff' ? 'Takeoff' : 'Landing' }} runway slope (%, positive = uphill)<input v-model="corrections[operation].slope" :id="`performance-${operation}-slope`" type="text" inputmode="text" /></label>
          <template v-if="declaredSlopes[operation]">
            <button type="button" :id="`performance-${operation}-apply-declared-slope`" @click="applyDeclaredSlope(operation)">Use declared slope {{ declaredSlopes[operation]!.label }} for {{ operation }}</button>
            <p class="hint">Declared in the direction of the saved runway; unverified. Check it matches your direction of use.<span v-if="appliedSlope[operation] !== null && corrections[operation].slope === appliedSlope[operation]"> Copied from the declared runway slope.</span></p>
          </template>
        </div>
        <div><InfoPopover term="runwaySlope" /><InputHelp label="Wind and slope">Enter the wind component along the runway in knots: positive for headwind, negative for tailwind, and zero for calm. Enter runway slope in percent in the direction of use: positive uphill, negative downhill, and zero for level.</InputHelp></div>
      </AdvancedSection>
    </fieldset>
    <component :is="weatherOnPage ? AdvancedSection : 'div'" v-bind="weatherOnPage ? { summary: 'Corrections and safety factors', hint: correctionsHint, active: correctionsActive, stack: true } : {}" class="corrections-group">
    <fieldset v-for="operation in OPERATIONS" :key="operation" class="fields correction-inputs">
      <legend>{{ operation === 'takeoff' ? 'Takeoff' : 'Landing' }} corrections</legend>
      <AdvancedSection summary="POH correction factors (optional)" :active="hasManualCorrections(operation)" :flat="weatherOnPage">
      <label>Manual POH wind multiplier (optional)<input v-model="corrections[operation].windFactor" :id="`performance-${operation}-wind-factor`" type="text" inputmode="decimal" /></label>
      <label>Manual additive wind correction to both distances (m, optional)<input v-model="corrections[operation].windAddend" :id="`performance-${operation}-wind-addend`" type="text" inputmode="text" /></label>
      <label>Wind factor source and section<input v-model="corrections[operation].windSource" :id="`performance-${operation}-wind-source`" type="text" /></label>
      <div class="help-head"><p>Source and applicability are not verified.</p><InfoPopover term="windCorrectionInput" /></div>
      <label>Manual ground-roll surface multiplier (optional)<input v-model="corrections[operation].surfaceFactor" :id="`performance-${operation}-surface-factor`" type="text" inputmode="decimal" /></label>
      <label>Manual additive surface correction to ground roll (m, optional)<input v-model="corrections[operation].surfaceAddend" :id="`performance-${operation}-surface-addend`" type="text" inputmode="text" /></label>
      <label>Surface factor source and section<input v-model="corrections[operation].surfaceSource" :id="`performance-${operation}-surface-source`" type="text" /></label>
      <div class="help-head"><p>Source and applicability are unverified.</p><InfoPopover term="surfaceCorrectionInput" /></div>
        <label>Manual POH {{ operation }} slope ground-roll multiplier (optional)<input v-model="corrections[operation].slopeFactor" :id="`performance-${operation}-slope-factor`" type="text" inputmode="decimal" /></label>
        <label>Manual additive {{ operation }} slope correction to ground roll (m, optional)<input v-model="corrections[operation].slopeAddend" :id="`performance-${operation}-slope-addend`" type="text" inputmode="text" /></label>
        <label>Slope factor source and section<input v-model="corrections[operation].slopeSource" :id="`performance-${operation}-slope-source`" type="text" /></label>
        <div class="help-head"><p>Source and applicability are not verified.</p><InfoPopover term="slopeCorrectionInput" /></div>
      <div v-if="(corrections[operation].surfaceFactor || corrections[operation].surfaceAddend) && (corrections[operation].slopeFactor || corrections[operation].slopeAddend)" class="help-head"><label>Pilot-entered ground correction order
        <select v-model="corrections[operation].groundOrder"><option value="surface-first">Surface then slope</option><option value="slope-first">Slope then surface</option></select></label>
        <InfoPopover term="groundCorrectionOrder" /></div>
      <div v-if="(corrections[operation].windFactor || corrections[operation].windAddend) && (corrections[operation].surfaceFactor || corrections[operation].surfaceAddend || corrections[operation].slopeFactor || corrections[operation].slopeAddend)" class="help-head"><label>Pilot-entered wind correction order
        <select v-model="corrections[operation].windOrder"><option value="after-ground">After ground corrections</option><option value="before-ground">Before ground corrections</option></select></label>
        <InfoPopover term="windCorrectionOrder" /></div>
      </AdvancedSection>
      <AdvancedSection summary="Safety factor" :active="safetyFactors[operation].preset !== 'poh-afm'" :flat="weatherOnPage">
      <div><label>Safety factor
        <select v-model="safetyFactors[operation].preset" :id="`performance-${operation}-safety-factor`">
          <option v-for="preset in SAFETY_FACTOR_PRESETS" :key="preset.value" :value="preset.value">{{ preset.label }}</option>
        </select></label><InfoPopover term="safetyFactor" :context="operation" /></div>
      <label v-if="safetyFactors[operation].preset === 'custom'">Custom safety factor (1.00–3.00)<input v-model="safetyFactors[operation].custom" :id="`performance-${operation}-safety-factor-custom`" type="text" inputmode="decimal" /></label>
      </AdvancedSection>
    </fieldset>
    </component>
    <AdvancedSection summary="Climb-out obstacles" :active="runwayObstacles.length > 0 || !!legacyObstacle">
    <fieldset class="fields obstacle-inputs">
      <legend>Climb-out obstacles (unverified)</legend>
      <div><InfoPopover term="obstacle" /> <InfoPopover term="unverified" /></div>
      <p v-if="!runwayObstacles.length && !legacyObstacle" data-obstacles-empty>No obstacles saved with this runway. Add them once under Manual runway (from the AIP AD 2.10 or the aerodrome chart); they then show on every flight from it.</p>
      <ul v-if="runwayObstacles.length" class="obstacle-list" aria-label="Obstacles saved with the runway">
        <li v-for="item in runwayObstacles" :key="item.id" data-obstacle-row class="obstacle-active">
          <strong>{{ item.labels.obstacle }}</strong>: {{ item.text }}<br />Required geometric gradient: {{ item.gradient }}
        </li>
      </ul>
      <div v-if="legacyObstacle" class="obstacle-legacy" data-obstacle-legacy>
        <p class="obstacle-active" data-obstacle-active><strong>Earlier per-flight obstacle</strong>: {{ legacyObstacle.text }}<template v-if="obstacleAssessment.status === 'active'">. Required geometric gradient: {{ describeGradient(obstacleAssessment) }}. Its distance was counted from the runway, not necessarily from the end of TODA: check it before saving it to the runway.</template></p>
        <button type="button" :disabled="obstacleAssessment.status !== 'active' || !runwayCurrent" @click="step.saveLegacyObstacleToRunway()">Save to runway</button>
        <button type="button" @click="step.removeLegacyObstacle()">Remove</button>
        <p v-if="obstacleAssessment.status === 'active' && !runwayCurrent">Save the manual runway first to keep this obstacle with it.</p>
      </div>
      <p v-if="obstacleWarning" id="performance-obstacle-warning" class="obstacle-warning" role="status" data-notification="WARN-PF-001"><strong>{{ obstacleWarning.severity }} · {{ obstacleWarning.id }}</strong>: {{ obstacleWarning.message }}</p>
      <p v-if="runwayObstacles.length || obstacleAssessment.status === 'active'">{{ OBSTACLE_SCOPE }}</p>
    </fieldset>
    </AdvancedSection>

    <section class="results" :aria-label="presentation.status === 'assessed' ? 'Base performance distances' : 'Performance results'" :data-status="presentation.status" aria-live="polite">
      <section v-if="listedNotifications.length" aria-label="Performance notifications">
        <p v-for="note in listedNotifications" :key="note.id" role="alert" :data-notification="note.id" :class="{ 'banner--critical banner--flashing': note.severity === 'CRITICAL' }"><strong>{{ note.severity }} · {{ note.id }}</strong>: {{ note.message }}</p>
      </section>
      <p v-if="presentation.status !== 'assessed'" :role="presentation.status === 'blocked' ? 'alert' : 'status'">
        {{ presentation.reason }}</p>
      <section v-if="presentation.extrapolation" class="extrapolation" aria-label="Extrapolated data" data-extrapolation>
        <p role="alert"><strong>EXTRAPOLATED DATA</strong>: {{ presentation.extrapolation.warning }}</p>
        <InfoPopover term="boundedExtrapolation" />
        <ul class="scope"><li v-for="line in presentation.extrapolation.details" :key="line">{{ line }}</li></ul>
        <label class="acknowledge"><input id="performance-extrapolation-ack" v-model="extrapolationAcknowledged" type="checkbox" />
          Pilot-in-Command acknowledges extrapolated data</label>
      </section>
      <div v-if="presentation.conditions">
        <div class="help-head">
          <p>Pressure altitude used: {{ presentation.conditions.pressureAltitude }} ·
            Temperature: {{ presentation.conditions.temperature }}</p>
          <InfoPopover term="pressureAltitude" />
        </div>
        <div class="help-head">
          <p>Density altitude: {{ presentation.conditions.densityAltitude }}</p>
          <InfoPopover term="densityAltitude" />
        </div>
        <p v-if="presentation.conditions.landing" data-landing-conditions>Landing {{ presentation.conditions.landing.place }}: pressure altitude {{ presentation.conditions.landing.pressureAltitude }} ·
          Temperature: {{ presentation.conditions.landing.temperature }} · Density altitude: {{ presentation.conditions.landing.densityAltitude }}</p>
      </div>
      <section v-for="item in shownCorrected" :key="item.operation" class="group corrected" :data-corrected="item.operation"
        :aria-label="`${item.title} corrected distances`">
        <h3>{{ item.title }} {{ item.status === 'applied' && item.partial ? 'partially corrected' : 'corrected' }} distances <InfoPopover term="distanceBasis" :context="item.title" /></h3>
        <p v-if="legNotes?.[item.operation]" class="leg-note" :data-testid="`leg-note-${item.operation}`">{{ legNotes[item.operation] }}</p>
        <p v-if="item.status === 'unavailable'" role="status">Not corrected: {{ item.reason }}</p>
        <template v-else>
          <p>Source: {{ item.source }}</p>
          <dl class="distances">
            <div v-for="row in item.rows" :key="row.label">
              <dt>{{ row.label }}</dt>
              <dd>{{ row.factored }}<InfoPopover v-if="row.factored.includes('ESTIMATED (FSM 3/75)')" term="fsmEstimate" :context="`${item.title}: ${row.label}`" /><InfoPopover v-if="row.factored.includes('ESTIMATED (CAA SSL 07)')" term="caaEstimate" :context="`${item.title}: ${row.label}`" /><small class="note">Raw {{ row.raw }} · corrected {{ row.corrected }} · final incl. safety factor</small></dd>
            </div>
          </dl>
          <p>Safety factor: {{ item.safetyFactor }}</p>
          <DismissibleWarning v-if="item.safetyFactorWarning" :key="`${aircraftId} ${item.safetyFactorWarning}`" data-warning="WARN-PF-002"
            :message="`${item.title}: ${item.safetyFactorWarning}`" :dismiss-label="`Dismiss ${item.operation} safety factor warning`" />
          <p class="comparison" :class="{ 'banner--critical banner--flashing': item.comparison.status === 'insufficient' }" :data-comparison="item.comparison.status" :role="item.comparison.status === 'insufficient' ? 'alert' : 'status'">
            <strong v-if="item.comparison.status === 'insufficient'">CRITICAL · </strong>
            <strong>{{ item.comparison.status === 'insufficient' ? 'CRIT-PF-002: Insufficient runway' : item.comparison.status === 'sufficient' ? 'Fits declared runway' : 'Runway comparison unavailable' }}</strong>:
            {{ item.comparison.summary }} Required {{ item.comparison.required }} · {{ item.comparison.availableLabel }}
            {{ item.comparison.available }} · margin {{ item.comparison.margin }}.</p>
          <InfoPopover term="runwayMargin" :context="item.title" />
          <ul class="scope"><li v-for="note in item.notes" :key="note">{{ note }}</li></ul>
        </template>
      </section>
      <!-- Flight Prep only: nothing to show before the first distances. The key re-applies start-open when they appear. -->
      <AdvancedSection :key="String(!!weatherOnPage && distancesSeen)" summary="Uncorrected table distances" :start-open="(!weatherOnPage || distancesSeen) && !presentation.corrected.some(item => item.status === 'applied')">
      <p v-if="hasBaseDistances">Base distances are uncorrected table values without operational factors or runway assessment.</p>
      <div v-for="(group, index) in presentation.groups" :key="group.id" class="group" :data-group="group.id"
        :aria-label="`${group.title} raw distances`" role="group">
        <h3>{{ group.title }} base distances (uncorrected) <InfoPopover term="baseDistances" :context="group.title" /></h3>
        <p v-if="legNotes?.[group.id]" class="leg-note">{{ legNotes[group.id] }}</p>
        <p v-if="group.mass">Mass: {{ group.mass }}</p>
        <div v-if="group.status !== 'success'" :class="{ 'help-head': presentation.status !== 'assessed' && index === presentation.groups.length - 1 }">
          <p v-if="group.status === 'blocked'" :role="presentation.status === 'blocked' ? undefined : 'alert'">{{ group.title }} unavailable{{ group.massUnavailable && $slots.masses ? ' – see Masses used' : `: ${group.reason}` }}</p>
          <p v-else>Not computed.</p>
          <!-- Without a result no group has rows, so the scope help closes the last group's line. -->
          <InputHelp v-if="presentation.status !== 'assessed' && index === presentation.groups.length - 1" label="Uncorrected distances scope">{{ presentation.scope.join(' ') }}</InputHelp>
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
