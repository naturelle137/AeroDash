<script setup lang="ts">
import { nextTick } from 'vue'
import type { ManualRunwayRecord } from '@/core/logic/manual-runway'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
const props = defineProps<{ target: string; runway?: ManualRunwayRecord | null }>()
async function jump(): Promise<void> {
  if (props.runway && !useManualRunwayStore().editLibrary(props.runway)) return
  await nextTick()
  const field = document.getElementById(props.target)
  // A field inside a folded section is only reachable once its sections are open.
  for (let parent = field?.closest('details'); parent; parent = parent.parentElement?.closest('details') ?? null) parent.open = true
  field?.scrollIntoView({ block: 'center' })
  field?.focus({ preventScroll: true })
}
</script>

<template>
  <a class="weather-link" :href="`#${target}`" @click.prevent="jump"><slot /></a>
</template>

<style scoped>
.weather-link { display: inline-flex; align-items: center; justify-self: start; min-height: 44px; margin: .25rem; color: var(--color-primary); text-decoration: underline; }
</style>
