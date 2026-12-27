<script setup lang="ts">
import { ref, computed, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { RouterView, RouterLink, useRoute } from 'vue-router'
import { useTheme } from '@/shared/composables/useTheme'
import AppLogo from '@/shared/components/AppLogo.vue'
import AppLanguageSwitch from '@/shared/components/AppLanguageSwitch.vue'
import { bindDocumentLanguage } from '@/shared/i18n/locale'
import { useI18n } from '@/shared/i18n/translate'
import type { MessageKey } from '@/shared/i18n/catalogue'
import AppVersion from '@/shared/components/AppVersion.vue'
import ConnectivityStatus from '@/shared/components/ConnectivityStatus.vue'
import AppLockScreen from '@/shared/components/AppLockScreen.vue'
import ErrorBoundary from '@/shared/components/ErrorBoundary.vue'
import DisclaimerAcknowledgementModal from '@/shared/components/DisclaimerAcknowledgementModal.vue'
import { wipeAllLocalData } from '@/modules/aircraft/services/data-rights.service'
import { useAuthStore } from '@/modules/sync/auth.store'
import { useSyncStore } from '@/modules/sync/sync.store'
import { useAppLockStore } from '@/stores/app-lock.store'
import { usePwaUpdateStore } from '@/stores/pwa-update.store'
import { restoreNotice } from '@/stores/restore-journal'
import { useAppVersionStore, attachConnectivityRefresh } from '@/stores/app-version.store'
import { useDisclaimerAcknowledgementStore } from '@/stores/disclaimer-acknowledgement.store'

const { t } = useI18n()
const pwaStore = usePwaUpdateStore()
const appVersionStore = useAppVersionStore()
const disclaimerStore = useDisclaimerAcknowledgementStore()
const disclaimerStorageWriteFailed = ref(false)
const lockStore = useAppLockStore()
onMounted(() => {
  lockStore.load()
  disclaimerStore.loadFromStorage()
})

const erasingForLock = ref(false)
// The key, not the text, is stored so the message follows a language switch.
const lockEraseError = ref<MessageKey | null>(null)
async function onLockErase(): Promise<void> {
  erasingForLock.value = true
  lockEraseError.value = null
  try {
    const report = await wipeAllLocalData()
    if (report.complete) {
      lockStore.reload()
    } else {
      // Stay locked so the warning remains visible and Retry is possible, even
      // when the verifier itself was already removed (REQ-SYS-014).
      lockEraseError.value = 'shell.lock.eraseIncomplete'
    }
  } catch {
    lockEraseError.value = 'shell.lock.eraseFailed'
  } finally {
    erasingForLock.value = false
  }
}
async function onDisclaimerAccept(): Promise<void> {
  const ok = disclaimerStore.acknowledge()
  disclaimerStorageWriteFailed.value = !ok
  if (ok) {
    // Move focus into the now-revealed content so keyboard / AT users are not
    // stranded after the modal closes.
    await nextTick()
    document.getElementById('main-content')?.focus()
  }
}

// REQ-SYS-006 / H-019 must pre-empt REQ-SYS-016 (M2): a kill-switched cold
// start replaces the whole app with the version-blocked screen, so the
// disclaimer overlay (and its inert guard on .app-shell) must stand down to
// keep that screen reachable to assistive technologies.
const disclaimerGateActive = computed(
  () => disclaimerStore.gateOpen && !appVersionStore.versionBlocked,
)
// The access lock stands down for the version block for the same reason.
const appLockActive = computed(() => lockStore.locked && !appVersionStore.versionBlocked)
const shellGated = computed(() => disclaimerGateActive.value || appLockActive.value)

// REQ-SYS-006 / H-019: check minimum safe version on every
// mount. The check itself works offline — it reads the last-known
// minSafeVersion from IndexedDB and enforces it even when navigator.onLine
// is false — so resurrecting an old, kill-switched bundle via Service Worker
// rollback cannot bypass the gate by going offline. When connectivity is
// available we also opportunistically refresh from /version.json and bind
// `window.online` so a return to network re-checks without a cold start.
let detachVersionConnectivity: (() => void) | null = null
onMounted(() => {
  void appVersionStore.checkMinSafeVersion()
  // Detach any prior listener before re-binding. App.vue mounts once for the
  // SPA lifetime today, so this is dead-code-safe, but it hardens against a
  // future error-boundary / HMR re-mount leaking a duplicate listener (n1).
  detachVersionConnectivity?.()
  detachVersionConnectivity = attachConnectivityRefresh()
})
onBeforeUnmount(() => {
  detachVersionConnectivity?.()
  detachVersionConnectivity = null
})

bindDocumentLanguage()
// The two version numbers are bold; the sentence order differs per language, so split around markers.
const blockedVersionParts = computed(() => t('shell.blocked.version', { current: '@@current@@', min: '@@min@@' }).split(/(@@current@@|@@min@@)/))
const { theme, toggleTheme } = useTheme()
const route = useRoute()
const auth = useAuthStore()
// Starts polling once the pilot has signed in and switched synchronisation on.
useSyncStore()

const sidebarCollapsed = ref(window.matchMedia?.('(min-width: 768px) and (max-width: 1023.98px)').matches ?? false)

// iOS Safari aggressively restores SPA pages from the back/forward cache
// (bfcache) when the pilot uses the browser back button — or, more commonly
// on a tablet, the swipe-back edge gesture — to return from a deep route
// (e.g. /fleet/:id/edit → /fleet). The restored page comes back with its
// previous DOM and JS state intact, but Vue's reactive bindings and any
// pending microtasks are not re-initialised, so template @click handlers
// silently no-op even though the button itself is still focusable and
// visually enabled (the Fleet list Delete control). Listening
// for `pageshow` with `event.persisted === true` lets us spot the bfcache
// restore and force the active route component to remount cleanly via a
// route key, which re-runs `onMounted` and re-binds every reactive handler.
//
// Scope: we only force-remount on routes we can safely tear down and rebuild.
// Multi-step wizards and entry forms (/fleet/new, /fleet/:id/edit,
// /mass-balance) hold partial pilot input in component-local refs — silently
// wiping that input on an iOS app-switch / swipe-back would be a worse UX
// regression than the original Delete-button bug. List/index views like
// /fleet have no such hidden state, so a remount is safe there. Extend this
// allowlist only after confirming the target route has no unsaved local
// state (or after migrating that state to a store).
//
// The pageshow listener attaches in onMounted, so a `persisted=true` event
// fired before App.vue itself is mounted (a bfcache restore on the very
// first page load) is intentionally missed — at that point JS is freshly
// initialised anyway and there is nothing to remount.
const BFCACHE_REMOUNT_ROUTES: ReadonlySet<string> = new Set(['fleet'])
const bfcacheNonce = ref(0)

function handlePageShow(event: PageTransitionEvent): void {
  if (event.persisted && BFCACHE_REMOUNT_ROUTES.has(String(route.name ?? ''))) {
    bfcacheNonce.value += 1
  }
}

onMounted(() => {
  window.addEventListener('pageshow', handlePageShow)
})

onBeforeUnmount(() => {
  window.removeEventListener('pageshow', handlePageShow)
})

interface NavItem {
  id: string
  labelKey: MessageKey
  path: string
  icon: string
}

const navItems: NavItem[] = [
  { id: 'home',        labelKey: 'shell.nav.home', path: '/',            icon: 'home' },
  { id: 'flight-prep', labelKey: 'shell.nav.flightPrep', path: '/mass-balance', icon: 'prep' },
  { id: 'fleet',       labelKey: 'shell.nav.fleet', path: '/fleet',       icon: 'fleet' },
  { id: 'weather',     labelKey: 'shell.nav.weather', path: '/weather',     icon: 'wx' },
  { id: 'airport',     labelKey: 'shell.nav.airport', path: '/airport',     icon: 'ap' },
  { id: 'privacy',     labelKey: 'shell.nav.privacy', path: '/privacy',     icon: 'privacy' },
]

// Mobile bottom nav (phone-width < 768px, where the sidebar is hidden): the
// primary task destinations plus Privacy, so the GDPR data-rights surface
// (REQ-SYS-014/015) stays reachable on phones. The icon-rail sidebar already
// exposes every destination, including Privacy, at >= 768px.
const BOTTOM_NAV_IDS = ['home', 'flight-prep', 'fleet', 'privacy'] as const
const bottomNavItems = BOTTOM_NAV_IDS.map((id) => navItems.find((item) => item.id === id)).filter(
  (item): item is NavItem => item !== undefined,
)

function isActive(item: NavItem): boolean {
  if (item.path === '/') return route.path === '/'
  return route.path.startsWith(item.path)
}

const themeLabel = computed(() =>
  theme.value === 'dark' ? t('shell.theme.toLight') : t('shell.theme.toDark'),
)
</script>

<template>
  <div
    class="app-shell"
    :class="{ 'sidebar--collapsed': sidebarCollapsed }"
    :inert="shellGated || undefined"
    :aria-hidden="shellGated ? 'true' : undefined"
  >

    <!-- ═══ Top header ══════════════════════════════════════════════════════ -->
    <header class="app-header" role="banner">
      <div class="app-header__start">
        <!-- Sidebar collapse toggle (desktop) -->
        <button
          class="nav-collapse-btn"
          :aria-label="sidebarCollapsed ? t('shell.nav.expand') : t('shell.nav.collapse')"
          :title="sidebarCollapsed ? t('shell.nav.expand') : t('shell.nav.collapse')"
          aria-controls="app-sidebar"
          :aria-expanded="!sidebarCollapsed"
          @click="sidebarCollapsed = !sidebarCollapsed"
        >
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
            <rect x="1" y="3.5" width="16" height="2" rx="1" fill="currentColor" />
            <rect x="1" y="8" width="16" height="2" rx="1" fill="currentColor" />
            <rect x="1" y="12.5" width="16" height="2" rx="1" fill="currentColor" />
          </svg>
        </button>

        <RouterLink to="/" class="header-logo-link" :aria-label="t('shell.nav.homeLink')">
          <AppLogo :icon-only="sidebarCollapsed" :size="28" />
        </RouterLink>
      </div>

      <div class="app-header__end">
        <RouterLink v-if="auth.enabled" to="/settings" class="about-link settings-link" :aria-label="t('shell.nav.settings')">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
          <span class="settings-link__label">{{ t('shell.nav.settings') }}</span>
        </RouterLink>
        <RouterLink to="/about" class="about-link">{{ t('shell.nav.about') }}</RouterLink>
        <AppLanguageSwitch />
        <ConnectivityStatus />
        <!-- Theme toggle -->
        <button
          class="icon-btn"
          :aria-label="themeLabel"
          :title="themeLabel"
          @click="toggleTheme"
        >
          <!-- Sun icon -->
          <svg v-if="theme === 'light'" width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <circle cx="10" cy="10" r="4" fill="currentColor" />
            <path d="M10 2v2M10 16v2M2 10h2M16 10h2M4.93 4.93l1.41 1.41M13.66 13.66l1.41 1.41M4.93 15.07l1.41-1.41M13.66 6.34l1.41-1.41"
              stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
          </svg>
          <!-- Moon icon -->
          <svg v-else width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="M17.293 13.293A8 8 0 016.707 2.707a8.003 8.003 0 1010.586 10.586z" fill="currentColor" />
          </svg>
        </button>
      </div>
    </header>

    <!-- ═══ Sidebar navigation (desktop) ═══════════════════════════════════ -->
    <nav
      id="app-sidebar"
      class="app-sidebar"
      :aria-label="t('shell.nav.main')"
    >
      <ul class="sidebar-nav" role="list">
        <li v-for="item in navItems" :key="item.id" class="sidebar-nav__item">
          <component
            :is="RouterLink"
            :to="item.path"
            class="sidebar-nav__link"
            :class="{ 'sidebar-nav__link--active': isActive(item) }"
            :aria-current="isActive(item) ? 'page' : undefined"
            :title="t(item.labelKey)"
          >
            <!-- Icon -->
            <span class="sidebar-nav__icon" aria-hidden="true">
              <!-- Home -->
              <svg v-if="item.icon === 'home'" width="20" height="20" viewBox="0 0 20 20" fill="none">
                <path d="M3 9.5L10 3l7 6.5V17a1 1 0 01-1 1H4a1 1 0 01-1-1V9.5z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />
                <path d="M7 18v-6h6v6" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />
              </svg>
              <!-- Flight Prep / airplane -->
              <svg v-else-if="item.icon === 'prep'" width="20" height="20" viewBox="0 0 20 20" fill="none">
                <path d="M17 4.5L3 9.5l5 2 2 5 5-14z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" />
                <path d="M8.5 11.5L12 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
              </svg>
              <!-- Fleet -->
              <svg v-else-if="item.icon === 'fleet'" width="20" height="20" viewBox="0 0 20 20" fill="none">
                <rect x="2" y="7" width="16" height="7" rx="2" stroke="currentColor" stroke-width="1.5" />
                <path d="M6 7V5a2 2 0 014 0v2M10 7V5a2 2 0 014 0v2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
                <circle cx="6" cy="14" r="1.5" fill="currentColor" />
                <circle cx="14" cy="14" r="1.5" fill="currentColor" />
              </svg>
              <!-- Weather -->
              <svg v-else-if="item.icon === 'wx'" width="20" height="20" viewBox="0 0 20 20" fill="none">
                <path d="M15 13a4 4 0 10-7.938-.5A3 3 0 106 18h9a3 3 0 000-6h-.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <!-- Fuel -->
              <svg v-else-if="item.icon === 'fuel'" width="20" height="20" viewBox="0 0 20 20" fill="none">
                <rect x="4" y="3" width="9" height="14" rx="1.5" stroke="currentColor" stroke-width="1.5" />
                <path d="M13 7h2a1 1 0 011 1v5a1 1 0 01-1 1h-2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
                <path d="M7 7h3M7 10h3M7 13h2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
              </svg>
              <!-- Airport -->
              <svg v-else-if="item.icon === 'ap'" width="20" height="20" viewBox="0 0 20 20" fill="none">
                <circle cx="10" cy="10" r="7" stroke="currentColor" stroke-width="1.5" />
                <path d="M10 3v14M3 10h14" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
                <ellipse cx="10" cy="10" rx="4" ry="7" stroke="currentColor" stroke-width="1.5" />
              </svg>
              <!-- Privacy (shield) -->
              <svg v-else-if="item.icon === 'privacy'" width="20" height="20" viewBox="0 0 20 20" fill="none">
                <path d="M10 2l6 2.5v5c0 4-3 7-6 8-3-1-6-4-6-8v-5L10 2z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />
                <path d="M7.5 10l2 2 3-3.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </span>

            <span class="sidebar-nav__label">{{ t(item.labelKey) }}</span>
          </component>
        </li>
      </ul>

      <!-- Sidebar footer: contribute link + advisory + version -->
      <div class="sidebar-footer">
        <RouterLink
          to="/contribute"
          class="sidebar-contribute"
          :title="t('shell.nav.help')"
          data-testid="sidebar-contribute-link"
        >
          <span class="sidebar-contribute__icon" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
              <path
                d="M4 5h12a2 2 0 012 2v6a2 2 0 01-2 2h-6l-4 3v-3H4a2 2 0 01-2-2V7a2 2 0 012-2z"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linejoin="round"
              />
            </svg>
          </span>
          <span class="sidebar-contribute__label">{{ t('shell.nav.help') }}</span>
        </RouterLink>
        <button
          v-if="lockStore.enabled"
          type="button"
          class="sidebar-contribute"
          data-testid="app-lock-now"
          @click="lockStore.lock()"
        >
          <span class="sidebar-contribute__label">{{ t('shell.lock.now') }}</span>
        </button>
        <p class="sidebar-footer__text">{{ t('shell.advisory') }}</p>
        <AppVersion />
      </div>
    </nav>

    <!-- ═══ PWA update banner (INFO-SYS-001) ════════════════════════════════ -->
    <div v-if="pwaStore.needsUpdate" class="pwa-update-banner" role="status" aria-live="polite">
      <span>{{ t('notif.pwa.available') }}</span>
      <button class="pwa-update-btn" @click="pwaStore.applyUpdate()">{{ t('notif.pwa.reload') }}</button>
    </div>

    <!-- ═══ Session-storage advisory ════════════════════════════════════════
         Surfaced once per tab when sessionStorage is unreachable so the
         pilot knows cold-start silent updates have been downgraded to the
         consent-required banner path for the rest of the tab lifetime.
         Dismissible; not auto-recovered (the failure is sticky for the tab). -->
    <div
      v-if="pwaStore.sessionStorageAdvisory"
      class="session-storage-advisory"
      role="status"
      aria-live="polite"
      data-testid="session-storage-advisory"
    >
      <span>{{ t('shell.sessionStorage.advisory') }}</span>
      <button
        class="session-storage-advisory__btn"
        type="button"
        :aria-label="t('shell.sessionStorage.dismissAria')"
        @click="pwaStore.dismissSessionStorageAdvisory()"
      >
        {{ t('notif.dismiss') }}
      </button>
    </div>

    <div v-if="restoreNotice" class="session-storage-advisory" role="status" data-testid="restore-notice">
      <span>{{ t(restoreNotice) }}</span>
      <button class="session-storage-advisory__btn" type="button" :aria-label="t('data.undoneDismiss')" @click="restoreNotice = null">
        {{ t('notif.dismiss') }}
      </button>
    </div>

    <!-- ═══ Main content ════════════════════════════════════════════════════ -->
    <!-- REQ-SYS-006: Block all safety-critical features when version is below minimum -->
    <main class="app-main" id="main-content" tabindex="-1">
      <div
        v-if="appVersionStore.versionBlocked"
        class="version-blocked-screen"
        role="alert"
        aria-live="assertive"
        data-testid="version-blocked-screen"
      >
        <div class="version-blocked-screen__card">
          <div class="version-blocked-screen__icon" aria-hidden="true">⛔</div>
          <h1 class="version-blocked-screen__title">{{ t('shell.blocked.title') }}</h1>
          <p class="version-blocked-screen__body">
            <template v-for="(part, index) in blockedVersionParts" :key="index">
              <strong v-if="part === '@@current@@'">{{ appVersionStore.currentVersion }}</strong>
              <strong v-else-if="part === '@@min@@'">{{ appVersionStore.minSafeVersion }}</strong>
              <template v-else>{{ part }}</template>
            </template>
          </p>
          <p class="version-blocked-screen__body">
            {{ t('shell.blocked.featuresBefore') }}
            <strong>{{ t('shell.blocked.featuresStrong') }}</strong>
            {{ t('shell.blocked.featuresAfter') }}
          </p>
          <p class="version-blocked-screen__advisory">
            {{ t('shell.blocked.advisory') }}
          </p>
        </div>
      </div>
      <ErrorBoundary v-else-if="!shellGated">
        <RouterView :key="bfcacheNonce" />
      </ErrorBoundary>
      <p v-else class="app-main__gate-placeholder">
        {{ t('shell.gate.placeholder') }}
      </p>
    </main>

    <!-- Teleports to <body>, outside the inert .app-shell, so it stays interactive while the gate is open. -->
    <AppLockScreen
      :open="appLockActive"
      :erasing="erasingForLock"
      :erase-error="lockEraseError"
      @erase="onLockErase"
    />
    <DisclaimerAcknowledgementModal
      :open="disclaimerGateActive && !appLockActive"
      :storage-unavailable="disclaimerStore.storageUnavailable"
      :write-failed="disclaimerStorageWriteFailed"
      @accept="onDisclaimerAccept"
    />

    <!-- ═══ Bottom navigation (mobile only) ════════════════════════════════ -->
    <nav class="app-bottom-nav" :aria-label="t('shell.nav.mobile')">
      <ul class="bottom-nav" role="list">
        <li v-for="item in bottomNavItems" :key="item.id" class="bottom-nav__item">
          <component
            :is="RouterLink"
            :to="item.path"
            class="bottom-nav__link"
            :class="{ 'bottom-nav__link--active': isActive(item) }"
            :aria-current="isActive(item) ? 'page' : undefined"
          >
            <span class="bottom-nav__icon" aria-hidden="true">
              <svg v-if="item.icon === 'home'" width="22" height="22" viewBox="0 0 20 20" fill="none">
                <path d="M3 9.5L10 3l7 6.5V17a1 1 0 01-1 1H4a1 1 0 01-1-1V9.5z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />
                <path d="M7 18v-6h6v6" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />
              </svg>
              <svg v-else-if="item.icon === 'prep'" width="22" height="22" viewBox="0 0 20 20" fill="none">
                <path d="M17 4.5L3 9.5l5 2 2 5 5-14z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" />
                <path d="M8.5 11.5L12 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
              </svg>
              <svg v-else-if="item.icon === 'fleet'" width="22" height="22" viewBox="0 0 20 20" fill="none">
                <rect x="2" y="7" width="16" height="7" rx="2" stroke="currentColor" stroke-width="1.5" />
                <path d="M6 7V5a2 2 0 014 0v2M10 7V5a2 2 0 014 0v2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
                <circle cx="6" cy="14" r="1.5" fill="currentColor" />
                <circle cx="14" cy="14" r="1.5" fill="currentColor" />
              </svg>
              <svg v-else-if="item.icon === 'wx'" width="22" height="22" viewBox="0 0 20 20" fill="none">
                <path d="M15 13a4 4 0 10-7.938-.5A3 3 0 106 18h9a3 3 0 000-6h-.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <svg v-else-if="item.icon === 'privacy'" width="22" height="22" viewBox="0 0 20 20" fill="none">
                <path d="M10 2l6 2.5v5c0 4-3 7-6 8-3-1-6-4-6-8v-5L10 2z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />
                <path d="M7.5 10l2 2 3-3.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </span>
            <span class="bottom-nav__label">{{ t(item.labelKey) }}</span>
          </component>
        </li>
      </ul>
    </nav>

  </div>
</template>

<style scoped>
/* ─── PWA update banner ───────────────────────────────────────────────────── */

.pwa-update-banner {
  position: fixed;
  top: var(--nav-header-height);
  left: 0;
  right: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: var(--space-4);
  padding: var(--space-2) var(--space-4);
  background: var(--color-info, #1d4ed8);
  color: var(--color-on-info, #fff);
  font-size: var(--text-sm);
  z-index: 150; /* above main content (scrolls under banner) but below header (z-index 200) */
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.12);
}

.pwa-update-btn {
  padding: 0.25rem 0.75rem;
  border: 1px solid rgba(255, 255, 255, 0.6);
  border-radius: var(--radius-md);
  background: rgba(255, 255, 255, 0.15);
  color: #fff;
  font-size: var(--text-sm);
  font-weight: 600;
  cursor: pointer;
  transition: background var(--transition-fast);
}

.pwa-update-btn:hover {
  background: rgba(255, 255, 255, 0.25);
}

/* ─── Session-storage advisory ──────────────────────────────────────────── */

.session-storage-advisory {
  position: fixed;
  top: var(--nav-header-height);
  left: 0;
  right: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-4);
  padding: var(--space-2) var(--space-4);
  background: var(--color-warning, #b45309);
  color: #fff;
  font-size: var(--text-sm);
  z-index: 150;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.12);
}

.session-storage-advisory__btn {
  padding: 0.25rem 0.75rem;
  border: 1px solid rgba(255, 255, 255, 0.6);
  border-radius: var(--radius-md);
  background: rgba(255, 255, 255, 0.15);
  color: #fff;
  font-size: var(--text-sm);
  font-weight: 600;
  cursor: pointer;
  transition: background var(--transition-fast);
}

.session-storage-advisory__btn:hover {
  background: rgba(255, 255, 255, 0.25);
}

/* ─── Version-blocked screen (REQ-SYS-006) ───────────────────────────────── */

.version-blocked-screen {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100%;
  padding: var(--space-8);
  background: var(--color-bg);
}

.version-blocked-screen__card {
  max-width: 480px;
  width: 100%;
  padding: var(--space-8);
  background: var(--color-surface);
  border: 2px solid var(--color-critical, #dc2626);
  border-radius: var(--radius-xl);
  box-shadow: var(--shadow-lg);
  text-align: center;
}

.version-blocked-screen__icon {
  font-size: 3rem;
  margin-bottom: var(--space-4);
}

.version-blocked-screen__title {
  font-size: var(--text-xl);
  font-weight: 700;
  color: var(--color-critical, #dc2626);
  margin: 0 0 var(--space-4);
}

.version-blocked-screen__body {
  font-size: var(--text-sm);
  color: var(--color-text-primary);
  margin: 0 0 var(--space-3);
  line-height: 1.6;
}

.version-blocked-screen__advisory {
  font-size: var(--text-xs);
  color: var(--color-text-secondary);
  margin: var(--space-4) 0 0;
  line-height: 1.5;
}

/* ─── Shell grid ──────────────────────────────────────────────────────────── */

.app-shell {
  display: grid;
  grid-template-areas:
    "header header"
    "sidebar main";
  grid-template-columns: var(--nav-sidebar-width) 1fr;
  grid-template-rows: var(--nav-header-height) 1fr;
  min-height: 100vh;
  background: var(--color-bg);
}

.app-shell.sidebar--collapsed {
  grid-template-columns: var(--nav-sidebar-collapsed) 1fr;
}

/* ─── Header ──────────────────────────────────────────────────────────────── */

.app-header {
  grid-area: header;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 var(--space-4);
  background: var(--color-nav-bg);
  border-bottom: 1px solid var(--color-divider);
  box-shadow: var(--shadow-xs);
  z-index: 200;
  position: sticky;
  top: 0;
}

.app-header__start {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.app-header__end {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.about-link {
  color: var(--color-text-primary);
  font-size: var(--text-sm);
  padding: var(--space-2);
}

.settings-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-1);
  min-width: 44px;
  min-height: 44px;
}

/* Narrow phones: icon only, so the header end fits beside the logo. */
@media (max-width: 480px) {
  .app-header {
    padding: 0 var(--space-2);
  }
  .app-header__end {
    gap: 0;
  }
  .about-link {
    padding: var(--space-2) var(--space-1);
  }
  .settings-link__label {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
}

/* 320 px phones: the header holds logo, About, language, status and theme; trim its padding to keep it inside the viewport. */
@media (max-width: 360px) {
  .app-header {
    padding: 0 var(--space-1);
  }
  /* Keep slack for wider fallback fonts: header start/end must not fill the row exactly. */
  .app-header__start {
    flex-shrink: 0;
    gap: 0;
  }
  .app-header__end {
    min-width: 0;
  }
  .header-logo-link :deep(.app-logo__img) {
    height: 22px !important;
  }
  .about-link {
    padding: var(--space-2) 2px;
  }
}

.header-logo-link {
  display: flex;
  align-items: center;
  text-decoration: none;
}

/* ─── Sidebar ─────────────────────────────────────────────────────────────── */

.app-sidebar {
  grid-area: sidebar;
  display: flex;
  flex-direction: column;
  background: var(--color-nav-bg);
  border-right: 1px solid var(--color-divider);
  overflow: hidden;
  position: sticky;
  top: var(--nav-header-height);
  height: calc(100vh - var(--nav-header-height));
  overflow-y: auto;
  transition: width var(--transition-normal);
}

.sidebar-nav {
  list-style: none;
  margin: 0;
  padding: var(--space-3) var(--space-2);
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.sidebar-nav__item {
  width: 100%;
}

.sidebar-nav__link {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-lg);
  color: var(--color-nav-text);
  text-decoration: none;
  font-size: var(--text-sm);
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  cursor: pointer;
  transition:
    background var(--transition-fast),
    color var(--transition-fast);
  min-height: 44px;
}

.sidebar-nav__link:hover {
  background: var(--color-surface-hover);
  color: var(--color-text-primary);
}

.sidebar-nav__link--active {
  background: var(--color-nav-active-bg);
  color: var(--color-nav-active-text);
  font-weight: 600;
  box-shadow: var(--glow-primary);
}

.sidebar-nav__icon {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
}

.sidebar-nav__label {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: opacity var(--transition-normal), width var(--transition-normal);
}

/* Collapsed sidebar: hide labels */
.sidebar--collapsed .sidebar-nav__label,
.sidebar--collapsed .sidebar-footer__text,
.sidebar--collapsed .sidebar-contribute__label {
  display: none;
}

/* ─── Sidebar footer ──────────────────────────────────────────────────────── */

.sidebar-footer {
  padding: var(--space-4) var(--space-3);
  border-top: 1px solid var(--color-divider);
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.sidebar-footer__text {
  font-size: var(--text-xs);
  color: var(--color-text-secondary);
  margin: 0;
  line-height: 1.4;
}

.sidebar-contribute {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-md);
  color: var(--color-text-secondary);
  text-decoration: none;
  font-size: var(--text-xs);
  font-weight: 600;
  min-height: 36px;
  transition: background var(--transition-fast), color var(--transition-fast);
}

.sidebar-contribute:hover,
.sidebar-contribute:focus-visible {
  background: var(--color-surface-hover);
  color: var(--color-primary);
  outline: none;
}

.sidebar-contribute:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

.sidebar-contribute__icon {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
}

.sidebar-contribute__label {
  flex: 1;
}

/* ─── Main content ────────────────────────────────────────────────────────── */

.app-main {
  grid-area: main;
  min-width: 0;
  /* Intentionally no `overflow-y: auto` — letting the document/window be the
   * scroll container is the only reliable way to make `position: sticky`
   * children (e.g. prep-card titles) actually pin on iOS Safari, which has a
   * long-standing quirk where sticky inside an overflow:auto box fails to
   * engage. The header / sidebar / bottom-nav stay put via their own
   * `position: sticky | fixed` rules. */
}

/* ─── Icon / collapse buttons ─────────────────────────────────────────────── */

.icon-btn,
.nav-collapse-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 2.25rem;
  height: 2.25rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--color-text-secondary);
  cursor: pointer;
  transition:
    background var(--transition-fast),
    color var(--transition-fast),
    border-color var(--transition-fast);
}

.icon-btn:hover,
.nav-collapse-btn:hover {
  background: var(--color-surface-hover);
  color: var(--color-primary);
  border-color: var(--color-primary);
}

.icon-btn:focus-visible,
.nav-collapse-btn:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

/* ─── Bottom navigation (mobile only) ────────────────────────────────────── */

.app-bottom-nav {
  display: none;
}

/* ─── Responsive: mobile (< 768 px) ──────────────────────────────────────── */

@media (max-width: 767.98px) {
  .app-shell {
    grid-template-areas:
      "header"
      "main"
      "bottom-nav";
    grid-template-columns: 1fr;
    grid-template-rows: var(--nav-header-height) 1fr var(--nav-bottom-height);
  }

  /* All column variants collapse to zero on mobile */
  .app-shell,
  .app-shell.sidebar--collapsed {
    grid-template-columns: 1fr;
  }

  .app-sidebar {
    display: none;
  }

  .nav-collapse-btn {
    display: none;
  }

  .app-main {
    grid-area: main;
    padding-bottom: var(--nav-bottom-height);
  }

  .app-bottom-nav {
    display: block;
    grid-area: bottom-nav;
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    background: var(--color-nav-bg);
    border-top: 1px solid var(--color-divider);
    box-shadow: var(--shadow-lg);
    z-index: 200;
    height: var(--nav-bottom-height);
  }

  .bottom-nav {
    display: flex;
    align-items: stretch;
    justify-content: space-around;
    height: 100%;
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .bottom-nav__item {
    flex: 1;
  }

  .bottom-nav__link {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    height: 100%;
    gap: 2px;
    text-decoration: none;
    color: var(--color-nav-text);
    font-size: 0.625rem;
    font-weight: 500;
    transition: color var(--transition-fast);
    cursor: pointer;
  }

  .bottom-nav__link--active {
    color: var(--color-nav-active-text);
  }

  .bottom-nav__icon {
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .bottom-nav__label {
    text-transform: uppercase;
    letter-spacing: 0.03em;
  }
}

</style>
