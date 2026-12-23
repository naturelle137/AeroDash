<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from '@/shared/i18n/translate'
import {
  BUG_SEVERITY_VALUES,
  type BugReportInput,
  type BugSeverity,
} from '@/core/logic/github-issue-url'
import type { MessageKey } from '@/shared/i18n/catalogue'
import {
  buildContributionEnvironment,
  detectEnvironmentSources,
} from '@/shared/utils/contribution-environment'

const TITLE_MAX = 200
const { t } = useI18n()

// The submitted value stays the English template option GitHub expects; only the label is translated.
const SEVERITY_LABELS: Record<BugSeverity, MessageKey> = {
  'Minor: Cosmetic or minor workaround available': 'pg.contrib.bug.sev.minor',
  'Major: Core functionality impaired, no workaround': 'pg.contrib.bug.sev.major',
  'CRITICAL: Incorrect calculations/data (Safety Hazard!)': 'pg.contrib.bug.sev.critical',
  'Blocker: App does not start / Crash': 'pg.contrib.bug.sev.blocker',
}
const severityLabel = (value: BugSeverity): string => t(SEVERITY_LABELS[value])

const emit = defineEmits<{
  back: []
  submit: [input: BugReportInput]
}>()

const title = ref('')
const description = ref('')
const reproduction = ref('')
const severity = ref<BugSeverity | ''>('')
const hazardRef = ref('')
const environment = ref('')
const showAdvanced = ref(false)
const isOnline = ref(typeof navigator === 'undefined' ? true : navigator.onLine)
const submitting = ref(false)
// Short grace period so a deliberate retry (e.g. after a blocked popup) is
// possible while still swallowing the classic tablet double-tap.
const SUBMIT_GUARD_MS = 1500
let submitGuardTimer: ReturnType<typeof setTimeout> | null = null

function updateOnline(): void {
  isOnline.value = navigator.onLine
}

function clearSubmitGuardTimer(): void {
  if (submitGuardTimer !== null) {
    clearTimeout(submitGuardTimer)
    submitGuardTimer = null
  }
}

onMounted(() => {
  environment.value = buildContributionEnvironment(detectEnvironmentSources())
  if (typeof window !== 'undefined') {
    window.addEventListener('online', updateOnline)
    window.addEventListener('offline', updateOnline)
  }
})

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('online', updateOnline)
    window.removeEventListener('offline', updateOnline)
  }
  clearSubmitGuardTimer()
})

const titleTooLong = computed(() => title.value.trim().length > TITLE_MAX)

const canSubmit = computed(() => {
  return (
    !submitting.value &&
    title.value.trim() !== '' &&
    !titleTooLong.value &&
    description.value.trim() !== '' &&
    reproduction.value.trim() !== '' &&
    severity.value !== '' &&
    environment.value.trim() !== '' &&
    isOnline.value
  )
})

function onSubmit(): void {
  if (!canSubmit.value || severity.value === '') return
  // Double-submit guard: prevents a double-tap from opening two GitHub tabs.
  // Auto-resets after SUBMIT_GUARD_MS so a deliberate retry (e.g. popup
  // blocked, pilot wants to amend and resend) is possible without forcing
  // a destructive Back-and-restart cycle.
  submitting.value = true
  clearSubmitGuardTimer()
  submitGuardTimer = setTimeout(() => {
    submitting.value = false
    submitGuardTimer = null
  }, SUBMIT_GUARD_MS)
  emit('submit', {
    title: title.value.trim(),
    description: description.value.trim(),
    reproduction: reproduction.value.trim(),
    severity: severity.value,
    environment: environment.value.trim(),
    hazard_ref: hazardRef.value.trim() === '' ? undefined : hazardRef.value.trim(),
  })
}
</script>

<template>
  <form class="contribute-form" data-testid="bug-form" @submit.prevent="onSubmit">
    <p class="contribute-form__intro">
      {{ t('pg.contrib.bug.intro') }}
    </p>

    <label class="field">
      <span class="field__label">{{ t('pg.contrib.form.title') }}</span>
      <span class="field__help">{{ t('pg.contrib.bug.titleHelp') }}</span>
      <input
        v-model="title"
        type="text"
        data-testid="bug-title"
        :aria-required="true"
        :aria-invalid="titleTooLong"
        :maxlength="TITLE_MAX + 50"
      />
      <span v-if="titleTooLong" class="field__error" role="alert">
        {{ t('pg.contrib.form.titleTooLong', { max: TITLE_MAX }) }}
      </span>
    </label>

    <label class="field">
      <span class="field__label">{{ t('pg.contrib.bug.description') }}</span>
      <span class="field__help">{{ t('pg.contrib.bug.descriptionHelp') }}</span>
      <textarea
        v-model="description"
        data-testid="bug-description"
        rows="4"
        :aria-required="true"
        :placeholder="t('pg.contrib.bug.descriptionPlaceholder')"
      />
    </label>

    <label class="field">
      <span class="field__label">{{ t('pg.contrib.bug.reproduction') }}</span>
      <span class="field__help">{{ t('pg.contrib.bug.reproductionHelp') }}</span>
      <textarea
        v-model="reproduction"
        data-testid="bug-reproduction"
        rows="5"
        :aria-required="true"
        :placeholder="t('pg.contrib.bug.reproductionPlaceholder')"
      />
    </label>

    <label class="field">
      <span class="field__label">{{ t('pg.contrib.bug.severity') }}</span>
      <span class="field__help">{{ t('pg.contrib.bug.severityHelp') }}</span>
      <select
        v-model="severity"
        data-testid="bug-severity"
        :aria-required="true"
      >
        <option value="" disabled>{{ t('pg.contrib.bug.choose') }}</option>
        <option v-for="s in BUG_SEVERITY_VALUES" :key="s" :value="s">{{ severityLabel(s) }}</option>
      </select>
    </label>

    <label class="field">
      <span class="field__label">{{ t('pg.contrib.bug.environment') }}</span>
      <span class="field__help">
        {{ t('pg.contrib.bug.environmentHelp') }}
      </span>
      <textarea
        v-model="environment"
        data-testid="bug-environment"
        rows="3"
        :aria-required="true"
      />
    </label>

    <details class="field-disclosure" :open="showAdvanced" @toggle="(e) => (showAdvanced = (e.target as HTMLDetailsElement).open)">
      <summary>{{ t('pg.contrib.form.advanced') }}</summary>
      <label class="field">
        <span class="field__label">{{ t('pg.contrib.bug.hazard') }}</span>
        <span class="field__help">{{ t('pg.contrib.bug.hazardHelp') }}</span>
        <input
          v-model="hazardRef"
          type="text"
          data-testid="bug-hazard-ref"
          placeholder="H-XXX"
        />
      </label>
    </details>

    <p
      v-if="!isOnline"
      class="contribute-form__offline-note"
      role="status"
      data-testid="bug-offline-note"
    >
      {{ t('pg.contrib.form.offline') }}
    </p>

    <div class="contribute-form__actions">
      <button
        type="button"
        class="btn"
        data-testid="bug-back"
        @click="emit('back')"
      >
        {{ t('pg.contrib.form.back') }}
      </button>
      <button
        type="submit"
        class="btn btn-primary"
        data-testid="bug-submit"
        :disabled="!canSubmit"
        :aria-label="canSubmit ? t('pg.contrib.form.submitAria') : t('pg.contrib.form.submitDisabledAria')"
      >
        {{ t('pg.contrib.form.submit') }}
      </button>
    </div>
  </form>
</template>

<style scoped>
.contribute-form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1.25rem 1.5rem;
  background: var(--color-surface-card, #f9fafb);
  border: 1px solid var(--color-border, #e5e7eb);
  border-radius: 12px;
}

.contribute-form__intro {
  margin: 0;
  color: var(--color-text-secondary, #4b5563);
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.field__label {
  font-weight: 600;
  font-size: 0.95rem;
}

.field__help {
  font-size: 0.85rem;
  color: var(--color-text-secondary, #6b7280);
}

.field input,
.field textarea,
.field select {
  padding: 0.55rem 0.75rem;
  font-size: 0.95rem;
  border: 1px solid var(--color-border, #d1d5db);
  border-radius: 6px;
  background: var(--color-surface, #ffffff);
  color: var(--color-text-primary, #111827);
  font-family: inherit;
}

.field textarea {
  resize: vertical;
  min-height: 80px;
}

.field input:focus-visible,
.field textarea:focus-visible,
.field select:focus-visible {
  outline: 2px solid var(--color-focus, #3b82f6);
  outline-offset: 1px;
}

.field__error {
  color: var(--color-critical, #b91c1c);
  font-size: 0.85rem;
}

.field-disclosure {
  border: 1px dashed var(--color-border, #d1d5db);
  border-radius: 6px;
  padding: 0.5rem 0.75rem;
}

.field-disclosure summary {
  cursor: pointer;
  font-size: 0.9rem;
  color: var(--color-text-secondary, #4b5563);
}

.field-disclosure .field {
  margin-top: 0.75rem;
}

.contribute-form__offline-note {
  margin: 0;
  padding: 0.6rem 0.8rem;
  border-radius: 6px;
  background: var(--color-warning-bg, #fef3c7);
  color: var(--color-warning, #92400e);
  border: 1px solid var(--color-warning, #f59e0b);
  font-size: 0.9rem;
}

.contribute-form__actions {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
  margin-top: 0.5rem;
}

.btn {
  min-height: 44px;
  padding: 0.55rem 1.1rem;
  font-size: 0.95rem;
  font-weight: 600;
  border-radius: 6px;
  border: 1px solid var(--color-border, #d1d5db);
  background: var(--color-surface, #ffffff);
  color: var(--color-text-primary, #111827);
  cursor: pointer;
}

.btn:focus-visible {
  outline: 2px solid var(--color-focus, #3b82f6);
  outline-offset: 2px;
}

.btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.btn-primary {
  background: var(--color-primary, #3b82f6);
  border-color: var(--color-primary, #3b82f6);
  color: var(--color-primary-text, #ffffff);
}
</style>
