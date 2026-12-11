<script setup lang="ts">
import type { ReviewStatus } from '@/core/logic/training-review'

defineProps<{ status: ReviewStatus; label: string }>()
</script>

<template>
  <!-- Approved and not approved differ in wording, symbol and border style, not only in colour. -->
  <p class="review-badge" :class="status === 'approved' ? 'review-badge--approved' : 'review-badge--open'" role="status" data-testid="review-badge" :data-status="status">
    <span aria-hidden="true">{{ status === 'approved' ? '✔' : '✖' }}</span>
    {{ label }}
  </p>
</template>

<style scoped>
.review-badge { margin: 0.5rem 0; padding: 0.5rem 0.75rem; font-weight: 700; overflow-wrap: anywhere; }
.review-badge--open { border: 3px dashed currentColor; }
.review-badge--approved { border: 3px solid currentColor; }
</style>
