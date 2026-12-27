/**
 * One area's UI strings in both languages. The German object must carry exactly
 * the English keys, so a missing translation fails type-check and the parity test.
 */
export interface MessageSet<K extends string> {
  readonly en: Readonly<Record<K, string>>
  readonly de: Readonly<Record<K, string>>
}

export function defineMessages<const T extends Record<string, string>>(set: {
  readonly en: T
  readonly de: { readonly [K in keyof T]: string }
}): MessageSet<Extract<keyof T, string>> {
  return set
}
