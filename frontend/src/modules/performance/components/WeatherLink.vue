<script setup lang="ts">
const props = defineProps<{ target: string }>()
function jump(): void {
  const field = document.getElementById(props.target)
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
