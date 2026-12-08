import * as React from "react"
import { ApiError } from "@/features/employees/api"
import { getTask, listTasks } from "@/features/tasks/api"

export const messageOf = (e: unknown) =>
  e instanceof ApiError ? e.message : "Something went wrong. Please try again."

/** Loads on mount, on `key` change, on `reload` and when the tab is focused again. */
export function useResource<T>(key: string, load: () => Promise<T>) {
  const [state, setState] = React.useState<{
    key: string
    data: T | null
    error: string | null
  } | null>(null)
  const [version, setVersion] = React.useState(0)
  const reload = React.useCallback(() => setVersion((v) => v + 1), [])

  React.useEffect(() => {
    let cancelled = false
    load().then(
      (data) => !cancelled && setState({ key, data, error: null }),
      (e: unknown) =>
        !cancelled &&
        setState((prev) => ({
          key,
          data: prev?.key === key ? prev.data : null,
          error: messageOf(e),
        }))
    )
    return () => {
      cancelled = true
    }
    // `key` already encodes every input of `load`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version])

  React.useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") reload()
    }
    document.addEventListener("visibilitychange", onVisible)
    return () => document.removeEventListener("visibilitychange", onVisible)
  }, [reload])

  const current = state?.key === key ? state : null
  return {
    data: current?.data ?? null,
    error: current?.error ?? null,
    loading: current === null,
    reload,
  }
}

export const useTasks = (assigneeId?: string) =>
  useResource(`tasks:${assigneeId ?? ""}`, () => listTasks(assigneeId))

export const useTask = (id: string) =>
  useResource(`task:${id}`, () => getTask(id))