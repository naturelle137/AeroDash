<script setup lang="ts">
import ManualRunwayPanel from '../components/ManualRunwayPanel.vue'
</script>

<template>
  <div class="airport-view">
    <h1>Airport</h1>
    <ManualRunwayPanel />
  </div>
</template>

<style scoped>
.airport-view { max-width: 960px; margin: auto; padding: 1.25rem; color: var(--color-text-primary); }
</style>
