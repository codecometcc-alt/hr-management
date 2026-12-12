import * as React from "react"

/**
 * A small stale-while-revalidate cache that lives outside React, so data
 * survives page switches. Cached data is shown at once; it is fetched again
 * only when it is older than `staleTime`, after a save, or on Refresh.
 */

type Entry = {
  data?: unknown
  error: unknown
  updatedAt: number
  /** Set by a save: the data may still be shown, but must be fetched again. */
  stale: boolean
  promise: Promise<void> | null
  load: () => Promise<unknown>
  listeners: Set<() => void>
  snapshot: { data: unknown; error: unknown; updatedAt: number; fetching: boolean }
}

const cache = new Map<string, Entry>()
/** Bumped by every save, so a read that started before it is not trusted. */
let generation = 0

function entryFor(key: string, load: () => Promise<unknown>) {
  let entry = cache.get(key)
  if (!entry) {
    entry = {
      error: null,
      updatedAt: 0,
      stale: true,
      promise: null,
      load,
      listeners: new Set(),
      snapshot: { data: undefined, error: null, updatedAt: 0, fetching: false },
    }
    cache.set(key, entry)
  }
  return entry
}

function publish(e: Entry) {
  e.snapshot = { data: e.data, error: e.error, updatedAt: e.updatedAt, fetching: e.promise !== null }
  e.listeners.forEach((l) => l())
}

/** Starts a fetch unless one is already running (so requests are never doubled). */
function fetchEntry(e: Entry): Promise<void> {
  if (e.promise) return e.promise
  const startedAt = generation
  e.promise = e
    .load()
    .then(
      (data) => {
        e.data = data
        e.error = null
        e.updatedAt = Date.now()
        e.stale = false
      },
      (error: unknown) => {
        e.error = error // keep the old data on screen
      }
    )
    .then(() => {
      e.promise = null
      // A save happened while this was loading: read once more.
      if (startedAt !== generation && e.listeners.size > 0) {
        e.stale = true
        void fetchEntry(e)
      } else {
        if (startedAt !== generation) e.stale = true
        publish(e)
      }
    })
  publish(e)
  return e.promise
}

const isStale = (e: Entry, staleTime: number) => e.stale || Date.now() - e.updatedAt > staleTime

/** Call after anything is saved. Screens that are open refresh, the rest refresh on next visit. */
export function invalidateQueries() {
  generation += 1
  cache.forEach((e) => {
    e.stale = true
    if (e.listeners.size > 0) void fetchEntry(e)
  })
}

/** Call on sign-out so the next person never sees the previous person's data. */
export function clearQueries() {
  generation += 1
  cache.clear()
}

export function useCachedQuery<T>(key: string, load: () => Promise<T>, staleTime = 5 * 60_000) {
  const entry = entryFor(key, load)
  entry.load = load

  const subscribe = React.useCallback(
    (listener: () => void) => {
      entry.listeners.add(listener)
      return () => {
        entry.listeners.delete(listener)
      }
    },
    [entry]
  )
  const snapshot = React.useSyncExternalStore(subscribe, () => entry.snapshot)

  React.useEffect(() => {
    const revalidate = () => {
      if (document.visibilityState === "visible" && isStale(entry, staleTime)) void fetchEntry(entry)
    }
    revalidate()
    document.addEventListener("visibilitychange", revalidate)
    return () => document.removeEventListener("visibilitychange", revalidate)
  }, [entry, staleTime])

  const reload = React.useCallback(() => void fetchEntry(entry), [entry])

  return {
    data: snapshot.data as T | undefined,
    error: snapshot.error,
    updatedAt: snapshot.updatedAt,
    fetching: snapshot.fetching,
    reload,
  }
}
