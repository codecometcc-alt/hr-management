import * as React from "react"
import type { AppNotification, NotificationDraft } from "./types"

/** Bell history per signed-in person, kept in this browser. */
type State = { items: AppNotification[]; seen: string[] }

const EMPTY: State = { items: [], seen: [] }
let userId: string | null = null
let state: State = EMPTY
const listeners = new Set<() => void>()
const key = () => `notifications:${userId}`

function read(): State {
  try {
    return (JSON.parse(localStorage.getItem(key()) ?? "null") as State | null) ?? EMPTY
  } catch {
    return EMPTY
  }
}

function write(next: State) {
  state = next
  if (userId) localStorage.setItem(key(), JSON.stringify(next))
  listeners.forEach((l) => l())
}

export function setStoreUser(id: string) {
  userId = id
  state = read()
  listeners.forEach((l) => l())
}

/** Saves the drafts not seen before and returns only those. */
export function addNew(drafts: NotificationDraft[]) {
  if (!userId) return []
  const current = read() // another tab may have saved them already
  const seen = new Set(current.seen)
  const at = new Date().toISOString()
  const fresh = drafts
    .filter((d) => !seen.has(d.id))
    .map((d): AppNotification => ({ ...d, at, read: false }))
  if (fresh.length)
    write({
      items: [...fresh, ...current.items].slice(0, 100),
      seen: [...current.seen, ...fresh.map((f) => f.id)].slice(-2000),
    })
  return fresh
}

export const markAllRead = () => write({ ...state, items: state.items.map((i) => ({ ...i, read: true })) })
export const markRead = (id: string) =>
  write({ ...state, items: state.items.map((i) => (i.id === id ? { ...i, read: true } : i)) })
export const clearAll = () => write({ ...state, items: [] })

function subscribe(listener: () => void) {
  listeners.add(listener)
  const onStorage = (e: StorageEvent) => {
    if (userId && e.key === key()) {
      state = read()
      listener()
    }
  }
  window.addEventListener("storage", onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", onStorage)
  }
}

export const useNotifications = () => React.useSyncExternalStore(subscribe, () => state.items)