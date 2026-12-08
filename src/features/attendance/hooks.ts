import * as React from "react"
import { ApiError } from "@/features/employees/api"
import {
  getMyState,
  getSettings,
  listAttendance,
  listBreaks,
  listCorrections,
} from "@/features/attendance/api"
import type {
  AttendanceCorrection,
  AttendanceFilters,
  AttendanceRecord,
  AttendanceSettings,
  AttendanceState,
  BreakSession,
} from "@/features/attendance/types"

const messageOf = (e: unknown) =>
  e instanceof ApiError ? e.message : "Something went wrong. Please try again."

/** Re-renders every second while `active`, for live timers. */
export function useNow(active: boolean) {
  const [now, setNow] = React.useState(() => Date.now())
  React.useEffect(() => {
    if (!active) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [active])
  return now
}

type Snapshot = { state: AttendanceState; receivedAt: number }

/** The signed-in employee's day, plus the actions that change it. */
export function useMyAttendance() {
  const [snapshot, setSnapshot] = React.useState<Snapshot | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [actionError, setActionError] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)
  const [version, setVersion] = React.useState(0)

  React.useEffect(() => {
    let cancelled = false
    getMyState().then(
      (state) => {
        if (cancelled) return
        setSnapshot({ state, receivedAt: Date.now() })
        setError(null)
      },
      (e: unknown) => !cancelled && setError(messageOf(e))
    )
    return () => {
      cancelled = true
    }
  }, [version])

  // Coming back to the tab re-syncs with the server (other devices, midnight).
  React.useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") setVersion((v) => v + 1)
    }
    document.addEventListener("visibilitychange", onVisible)
    return () => document.removeEventListener("visibilitychange", onVisible)
  }, [])

  const run = React.useCallback(async (action: () => Promise<AttendanceState>) => {
    setBusy(true)
    setActionError(null)
    try {
      setSnapshot({ state: await action(), receivedAt: Date.now() })
    } catch (e) {
      setActionError(messageOf(e))
      setVersion((v) => v + 1) // the screen may be out of date; reload it
    } finally {
      setBusy(false)
    }
  }, [])

  return {
    state: snapshot?.state ?? null,
    receivedAt: snapshot?.receivedAt ?? 0,
    loading: snapshot === null && error === null,
    error,
    actionError,
    busy,
    run,
    reload: React.useCallback(() => setVersion((v) => v + 1), []),
  }
}

type ListState = {
  key: string
  rows: AttendanceRecord[]
  total: number
  error: string | null
}

/** A page of attendance rows. RLS decides whose rows come back. */
export function useAttendanceList(filters: AttendanceFilters, page: number) {
  const key = JSON.stringify([filters.employeeId, filters.from, filters.to, page])
  const [state, setState] = React.useState<ListState | null>(null)
  const [version, setVersion] = React.useState(0)

  React.useEffect(() => {
    let cancelled = false
    listAttendance(
      { employeeId: filters.employeeId, from: filters.from, to: filters.to },
      page
    ).then(
      ({ rows, total }) =>
        !cancelled && setState({ key, rows, total, error: null }),
      (e: unknown) =>
        !cancelled && setState({ key, rows: [], total: 0, error: messageOf(e) })
    )
    return () => {
      cancelled = true
    }
    // `key` already encodes every input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version])

  const current = state && state.key === key ? state : null
  const upsert = React.useCallback((row: AttendanceRecord) => {
    setState((prev) =>
      prev
        ? { ...prev, rows: prev.rows.map((r) => (r.id === row.id ? row : r)) }
        : prev
    )
  }, [])

  return {
    rows: current?.rows ?? [],
    total: current?.total ?? 0,
    error: current?.error ?? null,
    loading: current === null,
    reload: React.useCallback(() => setVersion((v) => v + 1), []),
    upsert,
  }
}

type DetailState = {
  id: string
  breaks: BreakSession[]
  corrections: AttendanceCorrection[]
  error: string | null
}

/** The breaks and correction history of one attendance day. */
export function useAttendanceDetail(attendanceId: string) {
  const [state, setState] = React.useState<DetailState | null>(null)
  React.useEffect(() => {
    let cancelled = false
    Promise.all([listBreaks(attendanceId), listCorrections(attendanceId)]).then(
      ([breaks, corrections]) =>
        !cancelled && setState({ id: attendanceId, breaks, corrections, error: null }),
      (e: unknown) =>
        !cancelled &&
        setState({ id: attendanceId, breaks: [], corrections: [], error: messageOf(e) })
    )
    return () => {
      cancelled = true
    }
  }, [attendanceId])
  const current = state && state.id === attendanceId ? state : null
  return {
    breaks: current?.breaks ?? [],
    corrections: current?.corrections ?? [],
    error: current?.error ?? null,
    loading: current === null,
  }
}

export function useAttendanceSettings() {
  const [settings, setSettings] = React.useState<AttendanceSettings | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  React.useEffect(() => {
    let cancelled = false
    getSettings().then(
      (s) => !cancelled && setSettings(s),
      (e: unknown) => !cancelled && setError(messageOf(e))
    )
    return () => {
      cancelled = true
    }
  }, [])
  return { settings, error, setSettings }
}