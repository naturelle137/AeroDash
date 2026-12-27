import { watchEffect } from 'vue'

import { useDisclaimerLanguage } from '../disclaimer/useDisclaimerLanguage'

export type AppLocale = 'en' | 'de'

/**
 * The app language is the one persisted choice the disclaimer gate already uses,
 * so the gate, the About section and every migrated view always agree.
 */
export function useLocale() {
  const { language, setLanguage } = useDisclaimerLanguage()
  return { locale: language, setLocale: setLanguage }
}

/** Keeps `<html lang>` in step with the chosen language; call once from the app root. */
export function bindDocumentLanguage(): void {
  const { locale } = useLocale()
  watchEffect(() => {
    if (typeof document !== 'undefined') document.documentElement.lang = locale.value
  })
}
