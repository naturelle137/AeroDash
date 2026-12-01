<script setup lang="ts">
import { computed, ref } from 'vue'
import ContributeCategoryGrid from '@/shared/components/ContributeCategoryGrid.vue'
import ContributeBugForm from '@/shared/components/ContributeBugForm.vue'
import ContributeFeatureForm from '@/shared/components/ContributeFeatureForm.vue'
import ContributeSecurityCard from '@/shared/components/ContributeSecurityCard.vue'
import ContributePromotionPanel from '@/shared/components/ContributePromotionPanel.vue'
import {
  buildBugReportUrl,
  buildFeatureRequestUrl,
  type BugReportInput,
  type FeatureRequestInput,
} from '@/core/logic/github-issue-url'

type Screen = 'category' | 'defect' | 'feature' | 'security'

const screen = ref<Screen>('category')
const blockedUrl = ref<string | null>(null)
const handedOff = ref(false)
const heading = computed(() => {
  switch (screen.value) {
    case 'defect':
      return 'Report a defect'
    case 'feature':
      return 'Request a feature'
    case 'security':
      return 'Report a security vulnerability'
    default:
      return 'Help us improve AeroDash'
  }
})

function pickCategory(next: Screen): void {
  blockedUrl.value = null
  handedOff.value = false
  screen.value = next
}

function backToCategory(): void {
  blockedUrl.value = null
  screen.value = 'category'
}

function openInNewTab(url: string): void {
  if (typeof window === 'undefined') return
  // The features string is intentionally omitted: per the HTML spec any
  // `noopener`/`noreferrer` token forces `window.open` to return `null`,
  // which would defeat the popup-blocker check below. Modern browsers add
  // an implicit `noopener` to cross-origin `target=_blank` opens, so the
  // tabnabbing posture against github.com remains intact; the explicit
  // `rel="noopener noreferrer"` on the fallback anchor covers the second
  // hand-off path. `opened === null` therefore now means "the popup was
  // actually blocked" and we surface the in-page fallback link.
  const opened = window.open(url, '_blank')
  if (opened === null) {
    blockedUrl.value = url
    return
  }
  discardReport()
}

// Unmounting the form drops the typed values; nothing is kept once GitHub has them.
function discardReport(): void {
  blockedUrl.value = null
  screen.value = 'category'
  handedOff.value = true
}

function onSubmitBug(input: BugReportInput): void {
  openInNewTab(buildBugReportUrl(input))
}

function onSubmitFeature(input: FeatureRequestInput): void {
  openInNewTab(buildFeatureRequestUrl(input))
}
</script>

<template>
  <section class="contribute-view" aria-labelledby="contribute-heading">
    <header class="contribute-view__header">
      <h1 id="contribute-heading">{{ heading }}</h1>
      <p v-if="screen === 'category'" class="contribute-view__intro">
        Found something that doesn't work? Have an idea for an improvement?
        Noticed a security concern? Pick the closest match below — we'll guide you
        through what to write, then hand off to GitHub for submission.
      </p>
    </header>

    <p
      v-if="handedOff && screen === 'category'"
      class="contribute-view__handoff"
      role="status"
      aria-live="polite"
      data-testid="contribute-handoff-status"
    >
      Your report was handed to GitHub and has been cleared here. Submit it
      there to send it.
    </p>

    <ContributeCategoryGrid
      v-if="screen === 'category'"
      data-testid="contribute-category-grid"
      @pick="pickCategory"
    />

    <ContributeBugForm
      v-else-if="screen === 'defect'"
      data-testid="contribute-bug-form"
      @back="backToCategory"
      @submit="onSubmitBug"
    />

    <ContributeFeatureForm
      v-else-if="screen === 'feature'"
      data-testid="contribute-feature-form"
      @back="backToCategory"
      @submit="onSubmitFeature"
    />

    <ContributeSecurityCard
      v-else-if="screen === 'security'"
      data-testid="contribute-security-card"
      @back="backToCategory"
    />

    <div
      v-if="blockedUrl !== null"
      class="contribute-view__popup-blocked"
      role="alert"
      data-testid="contribute-popup-blocked"
    >
      <p>
        Your browser blocked the new tab. Open this link in a new tab to finish
        submitting on GitHub:
      </p>
      <a
        :href="blockedUrl"
        target="_blank"
        rel="noopener noreferrer"
        data-testid="contribute-popup-blocked-link"
        @click="discardReport"
      >
        Open GitHub submission ↗
      </a>
    </div>

    <ContributePromotionPanel data-testid="contribute-promotion" />
  </section>
</template>

<style scoped>
.contribute-view {
  max-width: 760px;
  margin: 0 auto;
  padding: 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  color: var(--color-text-primary, #111827);
}

.contribute-view__header h1 {
  margin: 0 0 0.5rem;
  font-size: 1.75rem;
  font-weight: 700;
}

.contribute-view__intro {
  margin: 0;
  color: var(--color-text-secondary, #4b5563);
  line-height: 1.5;
}

.contribute-view__popup-blocked {
  padding: 0.85rem 1rem;
  border-radius: 8px;
  background: var(--color-warning-bg, #fef3c7);
  color: var(--color-warning, #92400e);
  border: 1px solid var(--color-warning, #f59e0b);
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.contribute-view__handoff {
  margin: 0;
  padding: 0.85rem 1rem;
  border-radius: 8px;
  border: 1px solid var(--color-border, #e5e7eb);
  background: var(--color-surface-card, #f9fafb);
}

.contribute-view__popup-blocked p {
  margin: 0;
  font-size: 0.95rem;
}

.contribute-view__popup-blocked a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  font-weight: 600;
  color: inherit;
  text-decoration: underline;
  word-break: break-all;
}
</style>
