import type { DayPart, LeaveEventKind, LeaveStatus, LeaveType } from "./types"

/** Pure leave rules. They mirror the SQL (leave_expand / leave_validate) so the UI can preview and tests can pin them down. */

export const LEAVE_TYPES: { value: LeaveType; label: string }[] = [
  { value: "casual", label: "Casual" },
  { value: "sick", label: "Sick" },
  { value: "annual", label: "Annual" },
  { value: "unpaid", label: "Unpaid" },
]

export const DAY_PARTS: { value: DayPart; label: string }[] = [
  { value: "full", label: "Full day" },
  { value: "first_half", label: "Half day (first half)" },
  { value: "second_half", label: "Half day (second half)" },
]

export const STATUS_LABELS: Record<LeaveStatus, string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  cancelled: "Cancelled",
}

export const EVENT_LABELS: Record<LeaveEventKind, string> = {
  requested: "Requested",
  assigned: "Assigned by admin",
  approved: "Approved",
  rejected: "Rejected",
  cancelled: "Cancelled",
  edited: "Edited",
}

export const WEEKDAYS = [
  { value: 1, label: "Mon" },
  { value: 2, label: "Tue" },
  { value: 3, label: "Wed" },
  { value: 4, label: "Thu" },
  { value: 5, label: "Fri" },
  { value: 6, label: "Sat" },
  { value: 7, label: "Sun" },
]

export const DEFAULT_WORKING_DAYS = [1, 2, 3, 4, 5]
const MAX_SPAN_DAYS = 365
const DAY_MS = 86_400_000

export type LeaveDay = { date: string; part: DayPart; value: number }

export const typeLabel = (t: LeaveType) => LEAVE_TYPES.find((x) => x.value === t)?.label ?? t
export const partLabel = (p: DayPart) => DAY_PARTS.find((x) => x.value === p)?.label ?? p
export const isHalf = (p: DayPart) => p !== "full"

/** Unpaid leave never touches the balance. */
export const countsAgainstBalance = (t: LeaveType) => t !== "unpaid"

/** 1 for a full day, 0.5 for a half day. */
export const deductionFor = (p: DayPart) => (p === "full" ? 1 : 0.5)

export const fmtDays = (n: number | null | undefined) =>
  n === null || n === undefined ? "—" : Number.isInteger(n) ? String(n) : n.toFixed(1)

const toMs = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number)
  return Date.UTC(y, m - 1, d)
}

/** ISO weekday: Monday = 1 … Sunday = 7. */
export function isoWeekday(iso: string) {
  const d = new Date(toMs(iso)).getUTCDay()
  return d === 0 ? 7 : d
}

export const yearOf = (iso: string) => Number(iso.slice(0, 4))

/** The individual leave days a request covers. Non-working days are skipped. Invalid input gives []. */
export function expandLeave(
  start: string,
  end: string,
  part: DayPart,
  workingDays: number[] = DEFAULT_WORKING_DAYS
): LeaveDay[] {
  if (!start || !end) return []
  const from = toMs(start)
  const to = toMs(end)
  if (Number.isNaN(from) || Number.isNaN(to) || to < from) return []
  if (isHalf(part) && from !== to) return []
  if ((to - from) / DAY_MS > MAX_SPAN_DAYS) return []
  const days: LeaveDay[] = []
  for (let t = from; t <= to; t += DAY_MS) {
    const date = new Date(t).toISOString().slice(0, 10)
    if (workingDays.includes(isoWeekday(date))) days.push({ date, part, value: deductionFor(part) })
  }
  return days
}

export function countLeaveDays(start: string, end: string, part: DayPart, workingDays?: number[]) {
  return expandLeave(start, end, part, workingDays).reduce((sum, d) => sum + d.value, 0)
}

/** A half day only clashes with the same half or with a full day. */
export function leaveConflict(a: LeaveDay[], b: LeaveDay[]) {
  return a.some((x) =>
    b.some((y) => x.date === y.date && (x.part === "full" || y.part === "full" || x.part === y.part))
  )
}

/** Days still free once approved (`used`) and pending requests are counted. */
export const availableBalance = (allocated: number, used: number, pending: number) =>
  Math.max(allocated - used - pending, 0)

export function hasEnoughBalance(allocated: number, used: number, pending: number, requested: number) {
  return used + pending + requested <= allocated
}