<script setup lang="ts">
import { useWeatherInputsStore, type VerifyField } from '../stores/weather-inputs.store'

const props = defineProps<{ field: VerifyField; label: string }>()
const weather = useWeatherInputsStore()
const source = props.field === 'windDirection' || props.field === 'windSpeed' || props.field === 'gustSpeed' ? 'wind' : props.field
</script>

<template>
  <label v-if="(source === 'wind' ? weather.windFieldSource(field as 'windDirection' | 'windSpeed' | 'gustSpeed') : weather.sourceOf(source)) && (field !== 'gustSpeed' || weather.wind.gustSpeed.trim()) && (field !== 'windDirection' || weather.wind.windDirection.trim())" class="verify">
    <input v-model="weather.verified[field]" type="checkbox" /> Verify {{ label }}
  </label>
</template>

<style scoped>
.verify { min-height: 44px; display: flex; align-items: center; gap: .5rem; overflow-wrap: anywhere; }
.verify input { width: 24px; height: 24px; flex: none; }
</style>
