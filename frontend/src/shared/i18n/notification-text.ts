import type { Notification } from '@/core/domain/notification.schema'

import type { MessageKey, MessageParams } from './catalogue'
import { translate } from './translate'

type Localisable = Pick<Notification, 'message' | 'messageKey' | 'params'>

/** The notification text in the chosen language; entries without a key keep their source text. */
export function notificationText(n: Localisable): string {
  return n.messageKey ? translate(n.messageKey as MessageKey, n.params as MessageParams | undefined) : n.message
}

export function notificationActionLabel(action: { label: string; labelKey?: string | undefined }): string {
  return action.labelKey ? translate(action.labelKey as MessageKey) : action.label
}

/** Builds the `message`/`messageKey`/`params` triple: English source text plus the key to re-render from. */
export function keyed(key: MessageKey, params?: MessageParams): { message: string; messageKey: MessageKey; params?: MessageParams } {
  const message = translate(key, params, 'en')
  return params ? { message, messageKey: key, params } : { message, messageKey: key }
}
