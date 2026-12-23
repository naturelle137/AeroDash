import { CATALOGUE, type MessageKey, type MessageParams } from '@/shared/i18n/catalogue'
import { translate } from '@/shared/i18n/translate'
import type { AppLocale } from '@/shared/i18n/locale'

/**
 * The core, the store and the repositories emit English source text. This maps it to the
 * catalogue at the display layer: exact sentences by lookup, sentences with variable parts
 * by the pattern of their `apt.msg.*` template. Unknown text is shown unchanged.
 */
const PREFIX = 'apt.msg.'

interface Entry { key: MessageKey; names: string[]; pattern: RegExp }

const LABEL_PREFIX = 'apt.label.'
const labelKeys = Object.keys(CATALOGUE.en).filter((key) => key.startsWith(LABEL_PREFIX)) as MessageKey[]
const labelByEnglish = new Map(labelKeys.map((key) => [CATALOGUE.en[key]!.toLowerCase(), key]))

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const ENTRIES: Entry[] = Object.keys(CATALOGUE.en)
  .filter((key) => key.startsWith(PREFIX))
  .map((key) => {
    const names: string[] = []
    const source = CATALOGUE.en[key]!
    const pattern = source.split(/\{(\w+)\}/).map((part, index) => {
      if (index % 2 === 0) return escape(part)
      names.push(part)
      return '([\\s\\S]*?)'
    }).join('')
    return { key: key as MessageKey, names, pattern: new RegExp(`^${pattern}$`) }
  })
  // Sentences without placeholders first, then the more specific patterns.
  .sort((a, b) => a.names.length - b.names.length || b.pattern.source.length - a.pattern.source.length)

export function localizeAirportText(text: string, locale: AppLocale): string {
  if (locale === 'en') return text
  for (const entry of ENTRIES) {
    const match = entry.pattern.exec(text)
    if (!match) continue
    const params: Record<string, string> = {}
    let resolvable = true
    entry.names.forEach((name, index) => {
      const value = match[index + 1] ?? ''
      if (name === 'label') {
        const key = labelByEnglish.get(value.toLowerCase())
        if (key) params[name] = translate(key, undefined, locale)
        else resolvable = false
      } else params[name] = value
    })
    if (resolvable) return translate(entry.key, params satisfies MessageParams, locale)
  }
  return text
}
