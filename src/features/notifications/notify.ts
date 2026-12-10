import { toast } from "sonner"
import { playSound } from "./sounds"
import { addNew } from "./store"
import type { NotificationDraft, Tone } from "./types"

const MAX_TOASTS = 3
const priority: Tone[] = ["deadline", "error", "warning", "info", "success"]

function show(tone: Tone, title: string, message?: string, id?: string) {
  const method = tone === "deadline" ? "warning" : tone
  toast[method](title, {
    id,
    description: message,
    // A missed deadline stays on screen until the person closes it.
    duration: tone === "deadline" ? Infinity : tone === "error" ? 8000 : 5000,
  })
}

/** Instant feedback for something the person just did (not kept in the bell). */
export const notify = {
  success: (title: string, message?: string, id?: string) => {
    show("success", title, message, id)
    playSound("success")
  },
  error: (title: string, message?: string, id?: string) => {
    show("error", title, message, id)
    playSound("error")
  },
  info: (title: string, message?: string, id?: string) => {
    show("info", title, message, id)
    playSound("info")
  },
}

function desktop(d: NotificationDraft) {
  if (!document.hidden || !("Notification" in window) || Notification.permission !== "granted") return
  try {
    new Notification(d.title, { body: d.message, tag: d.id })
  } catch {
    // Some mobile browsers only allow this from a service worker.
  }
}

/** Things that happened to the person: bell, toast, one sound, desktop alert. */
export function deliver(drafts: NotificationDraft[]) {
  const fresh = addNew(drafts)
  if (fresh.length === 0) return
  const ordered = [...fresh].sort((a, b) => priority.indexOf(a.tone) - priority.indexOf(b.tone))
  ordered.slice(0, MAX_TOASTS).forEach((d) => {
    show(d.tone, d.title, d.message, d.id)
    desktop(d)
  })
  if (ordered.length > MAX_TOASTS)
    toast.info(`${ordered.length - MAX_TOASTS} more notifications`, { description: "Open the bell to see them." })
  playSound(ordered[0].tone)
}