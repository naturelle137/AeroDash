import { CATALOGUE, type MessageKey, type MessageParams } from './catalogue'
import { useLocale } from './locale'
import { translate } from './translate'

/**
 * A message held as key plus values, so whoever shows it words it in the language chosen at that
 * moment. A value named `<name>Key` is a catalogue key itself and fills `{<name>}`; a value named
 * `<name>Num` is number text written with a point and fills `{<name>}` with the language's decimal sign.
 */
export interface Localized {
  readonly key: MessageKey
  readonly params?: MessageParams | undefined
}

export function textOf({ key, params }: Localized, locale?: 'en' | 'de'): string {
  const lang = locale ?? useLocale().locale.value
  const values: Record<string, string | number> = { ...params }
  for (const [name, value] of Object.entries(values)) {
    if (name.endsWith('Key')) values[name.slice(0, -3)] = translate(String(value) as MessageKey, params, lang)
    if (name.endsWith('Num')) values[name.slice(0, -3)] = lang === 'de' ? String(value).replace(/(\d)\.(\d)/g, '$1,$2') : value
  }
  return translate(key, values, lang)
}

/** A failure raised by a service or store. `message` stays English for logs; `errorText` words it for the pilot. */
export class LocalizedError extends Error implements Localized {
  readonly key: MessageKey
  readonly params: MessageParams | undefined

  constructor(key: MessageKey, params?: MessageParams) {
    super(textOf({ key, params }, 'en'))
    this.key = key
    this.params = params
  }
}

export function errorText(error: unknown, fallback: MessageKey): string {
  if (error instanceof LocalizedError) return textOf(error)
  return error instanceof Error ? error.message : translate(fallback)
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * The pure core words its refusals in English and stays free of UI language. Its sentences are
 * listed under `svc.core.*`; this recognises them for display. Anything unknown is shown unchanged.
 */
const CORE_SENTENCES = (Object.keys(CATALOGUE.en) as MessageKey[])
  .filter((key) => key.startsWith('svc.core.'))
  .map((key) => {
    const names: string[] = []
    const pattern = CATALOGUE.en[key]!.split(/\{(\w+)\}/).map((part, index) => {
      if (index % 2 === 0) return escape(part)
      names.push(part)
      return '([\\s\\S]*?)'
    }).join('')
    return { key, names, pattern: new RegExp(`^${pattern}$`) }
  })
  .sort((a, b) => a.names.length - b.names.length || b.pattern.source.length - a.pattern.source.length)

export function coreMessageText(text: string): string {
  for (const { key, names, pattern } of CORE_SENTENCES) {
    const match = pattern.exec(text)
    if (match) return translate(key, Object.fromEntries(names.map((name, i) => [name, match[i + 1]!])))
  }
  return text
}
