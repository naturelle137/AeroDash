import { ref } from 'vue'

import type { DisclaimerLanguage } from './disclaimer-gate-text'

export const DISCLAIMER_LANGUAGE_KEY = 'aerodash.disclaimer.lang.v1'

export function isDisclaimerLanguage(value: unknown): value is DisclaimerLanguage {
  return value === 'en' || value === 'de'
}

export function detectDisclaimerLanguage(): DisclaimerLanguage {
  try {
    const stored = localStorage.getItem(DISCLAIMER_LANGUAGE_KEY)
    if (isDisclaimerLanguage(stored)) return stored
  } catch {
    /* storage unavailable: fall back to the browser language */
  }
  const nav = typeof navigator === 'undefined' ? '' : (navigator.language ?? '')
  return nav.toLowerCase().startsWith('de') ? 'de' : 'en'
}

// Shared across the gate and the About section so both always show the same language.
const language = ref<DisclaimerLanguage>(detectDisclaimerLanguage())

export function useDisclaimerLanguage() {
  function setLanguage(next: DisclaimerLanguage): void {
    language.value = next
    try {
      localStorage.setItem(DISCLAIMER_LANGUAGE_KEY, next)
    } catch {
      /* choice applies for this session only */
    }
  }
  // Re-resolve (stored choice, then navigator) — used by tests and bfcache restores.
  function reload(): void {
    language.value = detectDisclaimerLanguage()
  }
  return { language, setLanguage, reload }
}
