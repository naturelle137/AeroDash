<script setup lang="ts">
import { RouterLink } from 'vue-router'
import type { Inline } from '@/shared/utils/markdown'

defineProps<{ parts: Inline[] }>()

// Repository-relative links in the guides, mapped to what the build serves.
const routes: Record<string, { path: string; query?: { lang: string } }> = {
  'README.md': { path: '/help' },
  'README-DE.md': { path: '/help', query: { lang: 'de' } },
}
const files: Record<string, string> = {
  '../../DISCLAIMER.md': '/DISCLAIMER.md',
  '../../ASSUMPTIONS.md': '/ASSUMPTIONS.md',
}
</script>

<template>
  <template v-for="(part, index) in parts" :key="index">
    <strong v-if="part.kind === 'strong'">{{ part.text }}</strong>
    <code v-else-if="part.kind === 'code'">{{ part.text }}</code>
    <RouterLink v-else-if="part.href && routes[part.href]" :to="routes[part.href]!">{{ part.text }}</RouterLink>
    <a v-else-if="part.kind === 'link'" :href="files[part.href!] ?? part.href" target="_blank" rel="noopener">{{ part.text }}</a>
    <template v-else>{{ part.text }}</template>
  </template>
</template>
