/**
 * Components that must carry no raw UI text: every visible string, `aria-label`,
 * `title`, `placeholder` and `alt` goes through the message catalogue. Globs are
 * relative to `src/`; a migrated component is listed here in the same change.
 * One section per area so areas can grow independently.
 */
export const ENFORCED_SHELL = [
  'shared/components/AppLanguageSwitch.vue',
] as const

export const ENFORCED_MASS_BALANCE = [] as readonly string[]
export const ENFORCED_PERFORMANCE = [] as readonly string[]
export const ENFORCED_FUEL_WEATHER_AIRPORT = [] as readonly string[]
export const ENFORCED_NOTIFICATIONS = [] as readonly string[]

export const ENFORCED_COMPONENTS: readonly string[] = [
  ...ENFORCED_SHELL,
  ...ENFORCED_MASS_BALANCE,
  ...ENFORCED_PERFORMANCE,
  ...ENFORCED_FUEL_WEATHER_AIRPORT,
  ...ENFORCED_NOTIFICATIONS,
]
