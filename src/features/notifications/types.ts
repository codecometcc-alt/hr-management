export type Tone = "success" | "info" | "warning" | "error" | "deadline"

export type NotificationDraft = {
  /** Stable per real-world event, so it is never shown twice. */
  id: string
  tone: Tone
  title: string
  message: string
  /** In-app path opened from the bell list. */
  href?: string
}

export type AppNotification = NotificationDraft & { at: string; read: boolean }