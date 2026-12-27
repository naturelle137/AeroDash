import type { Localized } from '@/shared/i18n/localized'
import { translate } from '@/shared/i18n/translate'
import type { MessageKey } from '@/shared/i18n/catalogue'
// Instructor-authored teaching notes anchored to result endpoints. They are advisory human
// content stored on this device only; nothing here reads, clears or alters system notifications.

export const ANNOTATION_ANCHORS = [
  { id: 'takeoff' },
  { id: 'zeroFuel' },
  { id: 'fuelBurned' },
  { id: 'takeoffDistance' },
  { id: 'landingDistance' },
] as const

export type AnnotationAnchor = (typeof ANNOTATION_ANCHORS)[number]['id'] | `warning:${'mb' | 'performance'}:${string}`

export const warningAnchor = (scope: 'mb' | 'performance', warning: string): AnnotationAnchor =>
  `warning:${scope}:${encodeURIComponent(warning)}`

export interface Annotation {
  id: string
  aircraftId: string
  anchor: AnnotationAnchor
  /** Self-declared and unauthenticated. */
  author: string
  text: string
  createdAt: string
  updatedAt: string
}

export const AUTHOR_MAX = 80
export const TEXT_MAX = 500
export const STORAGE_KEY = 'aerodash:annotations:v1'

export const anchorLabel = (anchor: AnnotationAnchor): string =>
  anchor.startsWith('warning:')
    ? translate('fpx.anno.warning', { text: decodeURIComponent(anchor.split(':').slice(2).join(':')) })
    : translate(`fpx.anno.${anchor}` as MessageKey)

export function validateDraft(author: string, text: string): Localized | null {
  if (!author.trim()) return { key: 'svc.note.authorRequired' }
  if (author.trim().length > AUTHOR_MAX) return { key: 'svc.note.authorTooLong', params: { max: AUTHOR_MAX } }
  if (!text.trim()) return { key: 'svc.note.textRequired' }
  if (text.trim().length > TEXT_MAX) return { key: 'svc.note.textTooLong', params: { max: TEXT_MAX } }
  return null
}

function isAnnotation(value: unknown): value is Annotation {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  return ['id', 'aircraftId', 'author', 'text', 'createdAt', 'updatedAt'].every(k => typeof v[k] === 'string') &&
    (ANNOTATION_ANCHORS.some(a => a.id === v.anchor) || (typeof v.anchor === 'string' && /^warning:(mb|performance):(?:[^%]|%[0-9A-Fa-f]{2})+$/.test(v.anchor) && (() => { try { decodeURIComponent(v.anchor as string); return true } catch { return false } })())) &&
    validateDraft(v.author as string, v.text as string) === null
}

/** Drops malformed entries; corrupt storage yields an empty list rather than an error. */
export function parseStored(raw: string | null): Annotation[] {
  if (!raw) return []
  try {
    const data: unknown = JSON.parse(raw)
    return Array.isArray(data) ? data.filter(isAnnotation) : []
  } catch {
    return []
  }
}
