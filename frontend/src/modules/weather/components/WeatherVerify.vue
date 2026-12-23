<script setup lang="ts">
import InfoPopover from '@/shared/components/InfoPopover.vue'
import { inject } from 'vue'
import { useI18n } from '@/shared/i18n/translate'
import { useWeatherInputsStore, type VerifyField, type WeatherInputsStore } from '../stores/weather-inputs.store'

const { t } = useI18n()
const props = defineProps<{ field: VerifyField; label: string }>()
// The panel provides the store of its aerodrome; standalone use reads the departure.
const weather = inject<WeatherInputsStore>('weatherInputs', () => useWeatherInputsStore(), true)
const source = props.field === 'windDirection' || props.field === 'windSpeed' || props.field === 'gustSpeed' ? 'wind' : props.field
</script>

<template>
  <div v-if="(source === 'wind' ? weather.windFieldSource(field as 'windDirection' | 'windSpeed' | 'gustSpeed') : weather.sourceOf(source)) && (field !== 'gustSpeed' || weather.wind.gustSpeed.trim()) && (field !== 'windDirection' || weather.wind.windDirection.trim())" class="verify">
    <label><input v-model="weather.verified[field]" type="checkbox" /> {{ t('wx.verify.label', { label }) }}</label>
    <InfoPopover term="weatherVerify" :context="t('wx.verify.label', { label })" />
  </div>
</template>

<style scoped>
.verify { min-height: 44px; display: flex; align-items: center; gap: .25rem; }
.verify label { display: flex; align-items: center; gap: .5rem; min-height: 44px; overflow-wrap: anywhere; }
.verify input { width: 24px; height: 24px; flex: none; }
</style>
