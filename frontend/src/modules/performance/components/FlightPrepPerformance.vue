<script setup lang="ts">
import AdvancedSection from '@/shared/components/AdvancedSection.vue'
import LegWindLimits from './LegWindLimits.vue'
import ManualWindComponentPanel from './ManualWindComponentPanel.vue'
import PerformanceStepPanel from './PerformanceStepPanel.vue'
import PerformanceTableBounds from './PerformanceTableBounds.vue'
import UnitPreferencesFieldset from './UnitPreferencesFieldset.vue'
import type { PerformanceStep, PerformanceStepContext } from '../composables/performance-step'
import type { WindComponentInput } from '@/core/logic/wind-components'
import { useI18n } from '@/shared/i18n/translate'

const { t } = useI18n()
const wind = defineModel<WindComponentInput>('wind', { required: true })
const props = defineProps<{ step: PerformanceStep; context: PerformanceStepContext }>()
defineEmits<{ windCompared: [complete: boolean] }>()
const { tables, rangeAttention, windLimitLegs } = props.step
</script>

<template>
  <div class="flight-prep-performance">
    <p v-if="!context.profile" role="status">{{ context.ready ? t('perf.selectAircraft') : context.notReadyReason }}</p>
    <template v-else>
      <p v-if="context.profile.status !== 'verified'" class="aircraft">{{ t('perf.draftProfile') }}</p>
      <PerformanceTableBounds v-if="tables?.status === 'blocked'" :tables="tables" />
      <AdvancedSection v-if="rangeAttention || tables?.status !== 'ready'" class="ranges-fold" :summary="t('perf.ranges.summary')" :active="rangeAttention" stack>
        <p><RouterLink to="/fleet">{{ t('perf.openFleet') }}</RouterLink></p>
        <PerformanceTableBounds v-if="tables?.status === 'ready'" :tables="tables" />
      </AdvancedSection>
    </template>
    <section class="panel" :aria-label="t('perf.lookup.heading')">
      <PerformanceStepPanel weather-on-page :step="step" :can-compute="context.ready && !!context.profile">
        <template #overrides>
          <AdvancedSection :summary="t('perf.unitsAndSources')">
            <UnitPreferencesFieldset />
          </AdvancedSection>
        </template>
      </PerformanceStepPanel>
    </section>
    <ManualWindComponentPanel v-model="wind" weather-on-page :aircraft-id="context.profile?.id" :wind-limits="context.profile?.windLimits" @compared="$emit('windCompared', $event)" />
    <LegWindLimits :legs="windLimitLegs" :aircraft-id="context.profile?.id" :wind-limits="context.profile?.windLimits" />
  </div>
</template>

<style scoped>
.flight-prep-performance { display: grid; gap: 1rem; min-width: 0; }
p { margin: 0; line-height: 1.6; overflow-wrap: anywhere; }
.aircraft { font-weight: 600; }
.panel { padding: 1rem; border: 1px solid var(--color-border); border-radius: 12px; min-width: 0; }
h3 { margin: 0 0 .75rem; }
a { color: var(--color-primary); text-decoration: underline; display: inline-flex; align-items: center; min-height: 44px; min-width: 44px; }
[role="alert"] { padding: .75rem; border-left: 4px solid var(--color-warning, #ba7b24); }
</style>
