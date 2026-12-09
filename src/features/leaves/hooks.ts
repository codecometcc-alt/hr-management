import * as React from "react"
import * as api from "./api"

type Loaded<T> = { id: string; data?: T; error?: string }

/** Loads on mount and whenever `key` changes. Keeps the previous data on screen while reloading. */
function useQuery<T>(key: string, load: () => Promise<T>) {
  const [tick, setTick] = React.useState(0)
  const [result, setResult] = React.useState<Loaded<T> | null>(null)
  const id = `${key}#${tick}`

  React.useEffect(() => {
    let live = true
    load().then(
      (data) => live && setResult({ id, data }),
      (e: unknown) => live && setResult({ id, error: e instanceof Error ? e.message : String(e) })
    )
    return () => {
      live = false
    }
    // `load` is rebuilt every render; `id` already captures everything it depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const reload = React.useCallback(() => setTick((t) => t + 1), [])
  const settled = result?.id === id
  return {
    data: result?.data,
    error: settled ? (result?.error ?? null) : null,
    loading: !settled,
    reload,
  }
}

export const useLeaveRequests = (employeeId?: string) =>
  useQuery(`requests:${employeeId ?? "all"}`, () => api.listLeaveRequests(employeeId))

export const useLeaveEvents = (requestId: string) =>
  useQuery(`events:${requestId}`, () => api.listLeaveEvents(requestId))

export const useLeaveSummary = (employeeId: string | undefined, year: number) =>
  useQuery(`summary:${employeeId ?? "self"}:${year}`, () => api.getLeaveSummary(employeeId, year))

export const useLeaveBalances = (year: number) => useQuery(`balances:${year}`, () => api.getLeaveBalances(year))

export const useLeaveSettings = () => useQuery("settings", () => api.getLeaveSettings())

export const useLeaveDays = (from?: string, to?: string, employeeId?: string) =>
  useQuery(`days:${from ?? ""}:${to ?? ""}:${employeeId ?? ""}`, () => api.listLeaveDays(from, to, employeeId))

/** Runs one action at a time and keeps its error message. Resolves true on success. */
export function useLeaveAction() {
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const run = React.useCallback(async (fn: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      return false
    } finally {
      setBusy(false)
    }
  }, [])
  return { run, busy, error }
}