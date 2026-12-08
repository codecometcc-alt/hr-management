import type { AttendanceState } from "@/features/attendance/types"

/** `2h 05m`, `45m`, `<1m` or `0m`. */
export function formatDuration(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`
  if (m > 0) return `${m}m`
  return s > 0 ? "<1m" : "0m"
}

export function formatMinutes(minutes: number) {
  return formatDuration(minutes * 60)
}

/** A running clock, `H:MM:SS`. */
export function formatTimer(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`
}

export function formatTime(iso: string | null | undefined, timeZone?: string) {
  if (!iso) return "—"
  return new Date(iso).toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  })
}

export function formatDateTime(iso: string | null | undefined, timeZone?: string) {
  if (!iso) return "—"
  return new Date(iso).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  })
}

/** The wall-clock value of an instant in a time zone, shaped for `<input type="datetime-local">`. */
export function isoToZonedInput(iso: string | null, timeZone: string) {
  if (!iso) return ""
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(iso))
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ""
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`
}

/** `YYYY-MM-DD` for a date `daysAgo` days before today, in the viewer's time zone. */
export function isoDateDaysAgo(daysAgo: number) {
  const d = new Date()
  d.setDate(d.getDate() - daysAgo)
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export type DayPhase =
  | "not_started"
  | "working"
  | "on_break"
  | "break_paused"
  | "done"
  | "stale"

export function getPhase(state: AttendanceState): DayPhase {
  if (state.stale_open) return "stale"
  const a = state.attendance
  if (!a) return "not_started"
  if (!a.is_open) return "done"
  const active = state.breaks.find((b) => b.status !== "ended")
  if (!active) return "working"
  return active.status === "running" ? "on_break" : "break_paused"
}

export type LiveTotals = {
  workSeconds: number
  breakSeconds: number
  productiveSeconds: number
  remainingBreakSeconds: number
  overBreakSeconds: number
  /** Seconds the current break has counted so far. */
  activeBreakSeconds: number
}

/**
 * Totals as of `nowMs`. The server's numbers were true when they arrived
 * (`receivedAt`); time since then is added to whatever is still counting, so
 * the screen never depends on the browser clock being correct.
 */
export function liveTotals(
  state: AttendanceState,
  receivedAt: number,
  nowMs: number
): LiveTotals | null {
  const a = state.attendance
  if (!a) return null
  const elapsed = a.is_open ? Math.max(0, Math.floor((nowMs - receivedAt) / 1000)) : 0
  const active = state.breaks.find((b) => b.status !== "ended")
  const breakGrowing = active?.status === "running" ? elapsed : 0
  const workSeconds = a.work_seconds + elapsed
  const breakSeconds = a.break_seconds + breakGrowing
  return {
    workSeconds,
    breakSeconds,
    productiveSeconds: Math.max(workSeconds - breakSeconds, 0),
    remainingBreakSeconds: Math.max(a.break_allowance_seconds - breakSeconds, 0),
    overBreakSeconds: Math.max(breakSeconds - a.break_allowance_seconds, 0),
    activeBreakSeconds: active ? active.duration_seconds + breakGrowing : 0,
  }
}