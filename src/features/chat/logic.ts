/** Pure chat rules. No React, no network. */
import type { ChatMessage, Conversation, UiMessage } from "./types"

export const MAX_MEDIA_BYTES = 10 * 1024 * 1024
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"]
export const MAX_VOICE_SECONDS = 300

export const disappearOptions = [
  { value: "86400", label: "24 hours" },
  { value: "604800", label: "7 days" },
  { value: "7776000", label: "90 days" },
  { value: "off", label: "Off" },
] as const

export function checkImage(file: { type: string; size: number }) {
  if (!IMAGE_TYPES.includes(file.type)) return "Use a JPG, PNG, WebP or GIF image."
  if (file.size > MAX_MEDIA_BYTES) return "The image must be 10 MB or smaller."
  return null
}

export const extensionOf = (mime: string) =>
  ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif",
     "audio/webm": "webm", "audio/mp4": "m4a", "audio/ogg": "ogg" })[mime] ?? "bin"

export const isExpired = (m: { expires_at: string | null }, now: number) =>
  m.expires_at !== null && Date.parse(m.expires_at) <= now

/** Adds or replaces messages by id, oldest first. A saved copy replaces a pending one. */
export function mergeMessages(current: UiMessage[], incoming: UiMessage[]) {
  const byId = new Map(current.map((m) => [m.id, m]))
  for (const m of incoming) byId.set(m.id, { ...m, localUrl: m.localUrl ?? byId.get(m.id)?.localUrl })
  return [...byId.values()].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
}

export function conversationName(c: Conversation, me: string) {
  if (c.is_group) return c.title ?? "Group"
  return c.members.find((m) => m.id !== me)?.full_name ?? "Chat"
}

export function conversationPhoto(c: Conversation, me: string) {
  return c.is_group ? c.avatar_path : (c.members.find((m) => m.id !== me)?.avatar_path ?? null)
}

/** The size an image should be drawn at so its longest side is at most `max`. */
export function fitWithin(width: number, height: number, max: number) {
  const scale = Math.min(1, max / Math.max(width, height))
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}

export function taskOwnerLabel(assigneeId: string, name: string | null | undefined, me: string) {
  if (assigneeId === me) return "Your task"
  return name ? `${name}'s task` : "Another person's task"
}

/** True when every other member has opened the chat since the message was sent. */
export function isRead(m: ChatMessage, c: Conversation, me: string) {
  const others = c.members.filter((x) => x.id !== me)
  return others.length > 0 && others.every((x) => Date.parse(x.last_read_at) >= Date.parse(m.created_at))
}

export function previewText(m: ChatMessage | null) {
  if (!m) return "No messages yet"
  if (m.deleted_at) return "This message was deleted"
  if (m.kind === "image") return m.body ? `📷 ${m.body}` : "📷 Photo"
  if (m.kind === "voice") return `🎤 Voice message (${clock(m.duration_seconds ?? 0)})`
  if (m.kind === "task") return `📋 Task: ${m.body ?? ""}`
  return m.body ?? ""
}

export function clock(seconds: number) {
  const s = Math.max(0, Math.floor(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`
}

export const timeOf = (iso: string) =>
  new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })

export function dayLabel(iso: string, now = new Date()) {
  const date = new Date(iso)
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const days = Math.round((start(now) - start(date)) / 86_400_000)
  if (days === 0) return "Today"
  if (days === 1) return "Yesterday"
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })
}

export const listTime = (iso: string) => (dayLabel(iso) === "Today" ? timeOf(iso) : dayLabel(iso))