import { z } from 'zod'

/**
 * Zod schemas for the Generic Notification System.
 * P1 Safety Core — pure TypeScript, no framework dependencies.
 *
 * @see docs/architecture/notification_schema.md
 */

export const NotificationSeveritySchema = z.enum(['INFO', 'WARNING', 'ERROR', 'CRITICAL'])

export const NotificationActionSchema = z.object({
  label: z.string(),
  labelKey: z.string().optional(),
  event: z.string(),
  payload: z.record(z.string(), z.unknown()).optional(),
})

export const NotificationSchema = z.object({
  id: z.string(),
  severity: NotificationSeveritySchema,
  message: z.string(),
  /** Catalogue key and values the UI renders in the chosen language; `message` stays the English source text. */
  messageKey: z.string().optional(),
  params: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
  context: z.string().optional(),
  persistent: z.boolean().default(false),
  dismissible: z.boolean().default(true),
  action: NotificationActionSchema.optional(),
})

export type NotificationSeverity = z.infer<typeof NotificationSeveritySchema>
export type NotificationAction = z.infer<typeof NotificationActionSchema>
export type Notification = z.infer<typeof NotificationSchema>
