import type { AttendanceRecord } from "@/features/attendance/types"
import { formatDuration } from "@/features/attendance/format"
import type { Employee } from "@/features/employees/types"
import { isoWeekday } from "@/features/leaves/logic"
import type { LeaveDayRow } from "@/features/leaves/types"
import { monthOf, summarize } from "@/features/points/logic"
import type { LedgerEntry } from "@/features/points/types"
import type { Review } from "@/features/reviews/api"
import { average, finalReviews, type CriterionKey } from "@/features/reviews/logic"
import { inBucket } from "@/features/tasks/logic"
import type { Task } from "@/features/tasks/types"
import type { MonthMetrics, MonthlyReview } from "@/features/monthly-reviews/types"

// ---- months -------------------------------------------------------------------------

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/
const DAY_MS = 86_400_000

export const isMonth = (value: string) => MONTH_RE.test(value)

/** First and last `YYYY-MM-DD` of a `YYYY-MM` month. */
export function monthRange(month: string) {
  const [y, m] = month.split("-").map(Number)
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return { start: `${month}-01`, end: `${month}-${String(last).padStart(2, "0")}` }
}

export function previousMonth(month: string) {
  const [y, m] = month.split("-").map(Number)
  const d = new Date(Date.UTC(y, m - 2, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`
}

const dayMs = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number)
  return Date.UTC(y, m - 1, d)
}

/** Dates in `from`..`to` (inclusive) that fall on a working weekday (Mon = 1 … Sun = 7). */
export function workingDatesBetween(from: string, to: string, workingDays: number[]) {
  const out: string[] = []
  for (let t = dayMs(from); t <= dayMs(to); t += DAY_MS) {
    const date = new Date(t).toISOString().slice(0, 10)
    if (workingDays.includes(isoWeekday(date))) out.push(date)
  }
  return out
}

// ---- monthly metrics, built from the existing modules' data and rules ---------------

/** Everything the calculations read. Pass team-wide data; each call filters to one person. */
export type ReportData = {
  attendance: AttendanceRecord[]
  /** Approved leave days (`daily_leave`). */
  leave: LeaveDayRow[]
  tasks: Task[]
  reviews: Review[]
  ledger: LedgerEntry[]
  workingDays: number[]
  timeZone: string
  /** Today in the company time zone, `YYYY-MM-DD`. */
  today: string
}

type Person = Pick<Employee, "id" | "joining_date">

export function attendanceMetrics(person: Person, month: string, d: ReportData): MonthMetrics["attendance"] {
  const { start, end } = monthRange(month)
  const from = person.joining_date > start ? person.joining_date : start
  const to = d.today < end ? d.today : end
  const days = from <= to ? workingDatesBetween(from, to, d.workingDays) : []
  const working = new Set(days)

  const leaveDays = d.leave
    .filter((l) => l.employee_id === person.id && working.has(l.leave_date))
    .reduce((sum, l) => sum + l.day_value, 0)
  const rows = d.attendance.filter((r) => r.employee_id === person.id && r.work_date.startsWith(month))
  const closed = rows.filter((r) => !r.is_open)

  const presentDays = new Set(rows.filter((r) => working.has(r.work_date)).map((r) => r.work_date)).size
  const expectedDays = Math.max(days.length - leaveDays, 0)
  const breakSeconds = closed.reduce((sum, r) => sum + r.break_seconds, 0)

  return {
    expectedDays,
    presentDays,
    leaveDays,
    percentage: expectedDays > 0 ? Math.min(presentDays / expectedDays, 1) : null,
    lateArrivals: rows.filter((r) => r.is_late).length,
    workSeconds: closed.reduce((sum, r) => sum + r.work_seconds, 0),
    avgBreakSeconds: closed.length ? breakSeconds / closed.length : null,
    openSessions: rows.filter((r) => r.is_open).length,
  }
}

/** Admin-assigned tasks whose deadline falls in the month, counted with the Tasks page buckets. */
export function taskMetrics(person: Person, month: string, d: ReportData): MonthMetrics["tasks"] {
  const mine = d.tasks.filter(
    (t) => t.assignee_id === person.id && !t.is_personal && monthOf(t.due_at, d.timeZone) === month
  )
  const completed = mine.filter((t) => inBucket(t, "completed"))
  const onTime = completed.filter((t) => !t.submitted_late).length
  return {
    total: mine.length,
    completed: completed.length,
    overdue: mine.filter((t) => inBucket(t, "overdue")).length,
    onTime,
    onTimeRate: completed.length ? onTime / completed.length : null,
    completionRate: mine.length ? completed.length / mine.length : null,
  }
}

/** Approved reviews created in the month. `average` already skips Not Applicable (null) ratings. */
export function qualityMetrics(person: Person, month: string, d: ReportData): MonthMetrics["quality"] {
  const final = finalReviews(
    d.reviews.filter((r) => r.assignee_id === person.id && monthOf(r.created_at, d.timeZone) === month)
  )
  const by = (key: CriterionKey) => average(final.map((r) => r[key]))
  return {
    average: average(final.map((r) => r.overall)),
    reviews: final.length,
    accuracy: by("accuracy"),
    completeness: by("completeness"),
    quality: by("quality"),
    creativity: by("creativity"),
    timeliness: by("timeliness"),
  }
}

/** Balance before the month, what was earned and deducted in it, and the balance after. */
export function pointsMetrics(person: Person, month: string, d: ReportData): MonthMetrics["points"] {
  const mine = d.ledger.filter((e) => e.employee_id === person.id)
  const before = mine.filter((e) => monthOf(e.created_at, d.timeZone) < month)
  const within = mine.filter((e) => monthOf(e.created_at, d.timeZone) === month)
  const start = summarize(before, d.timeZone).balance
  const m = summarize(within, d.timeZone)
  return {
    start,
    earned: m.earned,
    deducted: m.deducted,
    net: m.balance,
    end: start + m.balance,
    pendingEntries: within.filter((e) => e.status === "pending").length,
  }
}

export function computeMonthMetrics(person: Person, month: string, d: ReportData): MonthMetrics {
  return {
    version: 1,
    employeeId: person.id,
    month,
    attendance: attendanceMetrics(person, month, d),
    tasks: taskMetrics(person, month, d),
    quality: qualityMetrics(person, month, d),
    points: pointsMetrics(person, month, d),
  }
}

/**
 * A published review always shows its stored snapshot, never today's data.
 * Anything else (draft, not started) is calculated live.
 */
export function resolveMetrics(
  review: Pick<MonthlyReview, "status" | "snapshot"> | null,
  person: Person,
  month: string,
  data: ReportData | null
): { current: MonthMetrics | null; previous: MonthMetrics | null; frozen: boolean } {
  if (review?.status === "published" && review.snapshot)
    return { current: review.snapshot.current, previous: review.snapshot.previous, frozen: true }
  if (!data) return { current: null, previous: null, frozen: false }
  return {
    current: computeMonthMetrics(person, month, data),
    previous: computeMonthMetrics(person, previousMonth(month), data),
    frozen: false,
  }
}

// ---- one list of metrics, used by the screens and the exports -----------------------

export type Unit = "percent" | "count" | "duration" | "score" | "points"
export type Group = "Attendance" | "Tasks" | "Work quality" | "Points"

export type MetricDef = {
  key: string
  group: Group
  label: string
  unit: Unit
  /** Which direction is an improvement; null when neither is. */
  better: "higher" | "lower" | null
  pick: (m: MonthMetrics) => number | null
}

const def = (
  group: Group,
  key: string,
  label: string,
  unit: Unit,
  better: MetricDef["better"],
  pick: MetricDef["pick"]
): MetricDef => ({ group, key, label, unit, better, pick })

export const METRIC_DEFS: MetricDef[] = [
  def("Attendance", "attendance", "Attendance", "percent", "higher", (m) => m.attendance.percentage),
  def("Attendance", "present", "Days present", "count", "higher", (m) => m.attendance.presentDays),
  def("Attendance", "late", "Late arrivals", "count", "lower", (m) => m.attendance.lateArrivals),
  def("Attendance", "hours", "Total working hours", "duration", null, (m) => m.attendance.workSeconds),
  def("Attendance", "break", "Average break per day", "duration", null, (m) => m.attendance.avgBreakSeconds),
  def("Tasks", "assigned", "Tasks assigned", "count", null, (m) => m.tasks.total),
  def("Tasks", "completed", "Tasks completed", "count", "higher", (m) => m.tasks.completed),
  def("Tasks", "overdue", "Overdue tasks", "count", "lower", (m) => m.tasks.overdue),
  def("Tasks", "onTime", "On-time completion rate", "percent", "higher", (m) => m.tasks.onTimeRate),
  def("Tasks", "completion", "Completion rate", "percent", "higher", (m) => m.tasks.completionRate),
  def("Work quality", "quality", "Overall quality", "score", "higher", (m) => m.quality.average),
  def("Work quality", "accuracy", "Accuracy", "score", "higher", (m) => m.quality.accuracy),
  def("Work quality", "completeness", "Completeness", "score", "higher", (m) => m.quality.completeness),
  def("Work quality", "workQuality", "Work quality", "score", "higher", (m) => m.quality.quality),
  def("Work quality", "creativity", "Creativity", "score", "higher", (m) => m.quality.creativity),
  def("Work quality", "timeliness", "Timeliness", "score", "higher", (m) => m.quality.timeliness),
  def("Points", "start", "Starting balance", "points", null, (m) => m.points.start),
  def("Points", "earned", "Points earned", "points", "higher", (m) => m.points.earned),
  def("Points", "deducted", "Points deducted", "points", "lower", (m) => m.points.deducted),
  def("Points", "net", "Net points this month", "points", "higher", (m) => m.points.net),
  def("Points", "end", "Ending balance", "points", null, (m) => m.points.end),
]

export type MetricRow = MetricDef & { current: number | null; previous: number | null }

export function metricRows(current: MonthMetrics, previous: MonthMetrics | null): MetricRow[] {
  return METRIC_DEFS.map((d) => ({
    ...d,
    current: d.pick(current),
    previous: previous ? d.pick(previous) : null,
  }))
}

/** Current minus previous; null when either month has no value. */
export function changeOf(row: Pick<MetricRow, "current" | "previous">) {
  return row.current === null || row.previous === null ? null : row.current - row.previous
}

export function formatValue(unit: Unit, v: number | null) {
  if (v === null) return "—"
  if (unit === "percent") return `${Number((v * 100).toFixed(1))}%`
  if (unit === "duration") return formatDuration(v)
  if (unit === "score") return `${Number(v.toFixed(1))}/5`
  return String(Number(v.toFixed(1)))
}

export function formatChange(unit: Unit, change: number | null) {
  if (change === null) return "—"
  const abs = Math.abs(change)
  const rounded = unit === "percent" ? Number((abs * 100).toFixed(1)) : unit === "duration" ? Math.round(abs) : Number(abs.toFixed(1))
  if (rounded === 0) return "No change"
  const sign = change > 0 ? "+" : "−"
  if (unit === "percent") return `${sign}${rounded} pts`
  if (unit === "duration") return `${sign}${formatDuration(abs)}`
  return `${sign}${rounded}`
}

/** Colour of a change: good, bad, or flat (no change, unknown, or neither direction is better). */
export function changeTone(row: MetricRow): "good" | "bad" | "flat" {
  const change = changeOf(row)
  if (change === null || row.better === null || formatChange(row.unit, change) === "No change") return "flat"
  return (row.better === "higher") === change > 0 ? "good" : "bad"
}