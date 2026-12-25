<script setup lang="ts">
import { formatWhen } from '@/shared/i18n/date-text'
import { computed, ref, watch, shallowRef } from 'vue'
import type { AircraftProfile } from '@/core/adapters/aircraft.schema'
import { useI18n } from '@/shared/i18n/translate'
import type { MessageKey } from '@/shared/i18n/catalogue'
import { useAuthStore } from '@/modules/sync/auth.store'
import {
  listShares,
  previewSharePayload,
  publishShare,
  redeemShare,
  revokeShare,
  SHARE_EXCLUDED_FIELDS,
  SHARE_TTL_DEFAULT_DAYS,
  ShareError,
  type PublishedShare,
  type ShareSummary,
} from '@/modules/sync/share.service'
import { useFleetStore } from '../stores/fleet.store'
import { importProfileFromJson } from '../services/profile.import'
import { errorText } from '@/shared/i18n/localized'
import { useWorded } from '@/shared/i18n/worded'

const { t } = useI18n()
const auth = useAuthStore()
const fleet = useFleetStore()

const TTL_CHOICES = [1, 3, 7, 14, 30]
const signedIn = computed(() => auth.status === 'signed-in')

const selectedId = ref('')
const ttlDays = ref(SHARE_TTL_DEFAULT_DAYS)
const preview = ref<AircraftProfile | null>(null)
const published = ref<PublishedShare | null>(null)
const [publishError, sayPublishError] = useWorded()
const busy = ref(false)
const copied = ref(false)

const codeInput = ref('')
const importMessage = shallowRef<{ kind: 'ok' | 'error'; text: () => string } | null>(null)
const importing = ref(false)

const shares = ref<ShareSummary[]>([])
const [sharesError, saySharesError] = useWorded()

const selected = computed(() => fleet.profiles.find((p) => p.id === selectedId.value) ?? null)
const previewJson = computed(() => (preview.value ? JSON.stringify(preview.value, null, 2) : ''))

/** Stored timestamps are shown in UTC so the same code reads the same on every device. */
const utc = (iso: string): string => formatWhen(new Date(iso).toISOString())
const SHARE_ERRORS = ['invalid_code', 'unknown_code', 'expired', 'revoked', 'invalid_payload', 'invalid_profile', 'too_many_share_codes', 'rate_limited', 'unavailable']
/** The service words its errors in English; known codes are shown in the chosen language. */
const shareErrorText = (err: ShareError): string =>
  SHARE_ERRORS.includes(err.code) ? t(`fleet.share.err.${err.code}` as MessageKey) : err.message
const EXCLUDED_KEYS: Record<string, MessageKey> = {
  'Passenger profiles': 'fleet.share.excl.passengers',
  'Operating costs': 'fleet.share.excl.costs',
  'Verification sign-off (verifier initials, date, POH revision)': 'fleet.share.excl.verification',
  'Owner and previous share code': 'fleet.share.excl.owner',
}
const excludedLabel = (field: string): string => (EXCLUDED_KEYS[field] ? t(EXCLUDED_KEYS[field]) : field)
const message = (err: unknown): string => (err instanceof ShareError ? shareErrorText(err) : t('fleet.share.err.generic'))

watch([selectedId, ttlDays], () => {
  preview.value = null
  published.value = null
  sayPublishError(null)
  copied.value = false
})

async function refreshShares(): Promise<void> {
  saySharesError(null)
  try {
    shares.value = await listShares()
  } catch (err) {
    shares.value = []
    saySharesError(() => message(err))
  }
}

watch(signedIn, (yes) => (yes ? void refreshShares() : (shares.value = [])), { immediate: true })

function onPreview(): void {
  sayPublishError(null)
  if (selected.value) preview.value = previewSharePayload(selected.value)
}

async function onPublish(): Promise<void> {
  // Only the previewed payload is published: the server applies the same minimisation.
  if (!selected.value || !preview.value || busy.value) return
  busy.value = true
  sayPublishError(null)
  try {
    published.value = await publishShare(selected.value, ttlDays.value)
    preview.value = null
    await refreshShares()
  } catch (err) {
    sayPublishError(() => message(err))
  } finally {
    busy.value = false
  }
}

async function onCopy(): Promise<void> {
  if (!published.value) return
  try {
    await navigator.clipboard.writeText(published.value.code)
    copied.value = true
  } catch {
    copied.value = false
  }
}

async function onRevoke(share: ShareSummary): Promise<void> {
  saySharesError(null)
  try {
    await revokeShare(share.id)
    await refreshShares()
  } catch (err) {
    saySharesError(() => message(err))
  }
}

async function onImport(): Promise<void> {
  if (importing.value || !codeInput.value.trim()) return
  importing.value = true
  importMessage.value = null
  try {
    const shared = await redeemShare(codeInput.value)
    const profile = importProfileFromJson(JSON.stringify(shared))
    const created = await fleet.createProfile(profile)
    codeInput.value = ''
    importMessage.value = {
      kind: 'ok',
      text: () => t('fleet.share.imported', { reg: created.registration }),
    }
  } catch (err) {
    importMessage.value = {
      kind: 'error',
      text: () => err instanceof ShareError ? shareErrorText(err) : t('fleet.share.importFailed') + (err instanceof Error ? ` ${errorText(err, 'fleet.share.err.generic')}` : ''),
    }
  } finally {
    importing.value = false
  }
}
</script>

<template>
  <section class="share" aria-labelledby="share-heading" data-testid="share-panel">
    <h2 id="share-heading">{{ t('fleet.share.title') }}</h2>

    <p v-if="!signedIn" data-testid="share-signed-out">
      {{ t('fleet.share.signedOutA') }} <RouterLink to="/settings">{{ t('fleet.share.openSettings') }}</RouterLink>
      {{ t('fleet.share.signedOutB') }}
    </p>

    <template v-else>
      <div class="share__block">
        <h3>{{ t('fleet.share.publishTitle') }}</h3>
        <div class="share__row">
          <div class="share__field">
            <label for="share-aircraft">{{ t('fleet.share.aircraft') }}</label>
            <select id="share-aircraft" v-model="selectedId" data-testid="share-aircraft">
              <option value="" disabled>{{ t('fleet.share.choose') }}</option>
              <option v-for="p in fleet.profiles" :key="p.id" :value="p.id">{{ p.registration }} — {{ p.manufacturer }} {{ p.model }}</option>
            </select>
          </div>
          <div class="share__field">
            <label for="share-ttl">{{ t('fleet.share.validFor') }}</label>
            <select id="share-ttl" v-model.number="ttlDays" data-testid="share-ttl">
              <option v-for="d in TTL_CHOICES" :key="d" :value="d">{{ d === 1 ? t('fleet.share.day', { n: d }) : t('fleet.share.days', { n: d }) }}</option>
            </select>
          </div>
        </div>
        <button type="button" class="share__btn" :disabled="!selected || busy" data-testid="share-preview-btn" @click="onPreview">
          {{ t('fleet.share.preview') }}
        </button>

        <div v-if="preview" class="share__preview" data-testid="share-preview-block">
          <p>{{ t('fleet.share.previewIntro') }}</p>
          <pre data-testid="share-preview" tabindex="0">{{ previewJson }}</pre>
          <p>{{ t('fleet.share.notIncluded') }}</p>
          <ul>
            <li v-for="f in SHARE_EXCLUDED_FIELDS" :key="f">{{ excludedLabel(f) }}</li>
          </ul>
          <p class="share__warn">
            {{ t('fleet.share.warn') }}
          </p>
          <button type="button" class="share__btn share__btn--primary" :disabled="busy" data-testid="share-publish" @click="onPublish">
            {{ t('fleet.share.publish') }}
          </button>
        </div>
        <p v-if="publishError" role="alert" class="share__error">{{ publishError }}</p>

        <div v-if="published" class="share__code" role="status" data-testid="share-code-block">
          <p>{{ t('fleet.share.codeIntro') }}</p>
          <output class="share__code-value" data-testid="share-code">{{ published.code }}</output>
          <button type="button" class="share__btn" @click="onCopy">{{ copied ? t('fleet.share.copied') : t('fleet.share.copy') }}</button>
          <p>{{ t('fleet.share.validUntil', { when: utc(published.expiresAt) }) }}</p>
        </div>
      </div>

      <div class="share__block">
        <h3>{{ t('fleet.share.importTitle') }}</h3>
        <form class="share__row" @submit.prevent="onImport">
          <div class="share__field share__field--grow">
            <label for="share-code-input">{{ t('fleet.share.code') }}</label>
            <input
              id="share-code-input"
              v-model="codeInput"
              type="text"
              autocomplete="off"
              autocapitalize="characters"
              spellcheck="false"
              maxlength="64"
              data-testid="share-code-input"
            />
          </div>
          <button type="submit" class="share__btn share__btn--primary" :disabled="importing || !codeInput.trim()" data-testid="share-import">
            {{ t('fleet.share.importBtn') }}
          </button>
        </form>
        <p
          v-if="importMessage"
          :role="importMessage.kind === 'error' ? 'alert' : 'status'"
          :class="{ share__error: importMessage.kind === 'error' }"
          data-testid="share-import-result"
        >
          {{ importMessage.text() }}
        </p>
      </div>

      <div class="share__block">
        <h3>{{ t('fleet.share.yourCodes') }}</h3>
        <p v-if="sharesError" role="alert" class="share__error">{{ sharesError }}</p>
        <p v-else-if="shares.length === 0">{{ t('fleet.share.none') }}</p>
        <ul v-else class="share__list" data-testid="share-list">
          <li v-for="s in shares" :key="s.id" class="share__item">
            <span class="share__label">{{ s.label }}</span>
            <span class="share__status" :data-status="s.status">
              {{ s.status === 'active' ? t('fleet.share.activeUntil', { when: utc(s.expiresAt) }) : s.status === 'revoked' ? t('fleet.share.revoked') : t('fleet.share.expiredAt', { when: utc(s.expiresAt) }) }}
            </span>
            <button v-if="s.status === 'active'" type="button" class="share__btn" :aria-label="t('fleet.share.revokeAria', { label: s.label })" @click="onRevoke(s)">
              {{ t('fleet.share.revoke') }}
            </button>
          </li>
        </ul>
      </div>
    </template>
  </section>
</template>

<style scoped>
.share { min-width: 0; border: 1px solid var(--color-border, #e5e7eb); border-radius: 8px; padding: 1.5rem; background: var(--color-surface-card, #f9fafb); color: var(--color-text, #212121); }
.share h2 { font-size: 1.25rem; font-weight: 600; margin: 0 0 1rem; }
.share h3 { font-size: 1.0625rem; margin: 0 0 .5rem; }
.share__block { display: flex; flex-direction: column; gap: .75rem; padding-top: 1rem; }
.share__block + .share__block { border-top: 1px dashed var(--color-border, #e5e7eb); margin-top: 1rem; }
.share__row { display: flex; flex-wrap: wrap; gap: .75rem; align-items: flex-end; }
.share__field { display: flex; flex-direction: column; gap: .25rem; min-width: 0; flex: 1 1 12rem; }
.share__field--grow { flex: 1 1 16rem; }
.share select, .share input { min-height: 44px; max-width: 100%; min-width: 0; font-size: 1rem; }
.share__btn { min-height: 44px; padding: .5rem 1rem; border: 1px solid var(--color-border, #9ca3af); border-radius: 4px; background: transparent; color: inherit; font-size: 1rem; font-weight: 600; cursor: pointer; align-self: flex-start; }
.share__btn--primary { background: var(--color-primary, #3b82f6); color: var(--color-primary-text, #fff); border-color: transparent; }
.share__btn:disabled { opacity: .6; cursor: not-allowed; }
.share__preview { display: flex; flex-direction: column; gap: .5rem; min-width: 0; }
.share__preview pre { max-height: 18rem; overflow: auto; margin: 0; padding: .75rem; border: 1px solid var(--color-border, #e5e7eb); border-radius: 4px; font-size: .8125rem; white-space: pre-wrap; overflow-wrap: anywhere; }
.share__warn { font-weight: 600; }
.share__error { color: var(--color-critical, #b91c1c); }
.share__code { display: flex; flex-direction: column; gap: .5rem; min-width: 0; }
.share__code-value { font-family: ui-monospace, monospace; font-size: 1.25rem; font-weight: 700; overflow-wrap: anywhere; user-select: all; }
.share__list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: .5rem; }
.share__item { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem 1rem; min-width: 0; }
.share__label { font-weight: 600; overflow-wrap: anywhere; flex: 1 1 12rem; }
.share__status { overflow-wrap: anywhere; }
a[href="/settings"] { display: inline-flex; align-items: center; min-height: 44px; }
</style>
