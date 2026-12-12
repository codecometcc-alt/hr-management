/** Pure functions that turn loaded rows into chart data. */
import type { AttendanceRecord } from "@/features/attendance/types"
import type { Employee } from "@/features/employees/types"
import { isoWeekday } from "@/features/leaves/logic"
import type { LeaveDayRow } from "@/features/leaves/types"
import { average, criteria, type Ratings } from "@/features/reviews/logic"
import { inBucket } from "@/features/tasks/logic"
import type { Task } from "@/features/tasks/types"

export const RANGES = [7, 14, 30] as const
export type Range = (typeof RANGES)[number]

const addDays = (date: string, days: number) => {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** `count` calendar days ending on `end`, oldest first. */
export const lastDays = (end: string, count: number) =>
  Array.from({ length: count }, (_, i) => addDays(end, i - count + 1))

export const dayLabel = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone: "UTC" })

export type AttendanceDay = {
  date: string
  label: string
  onTime: number
  late: number
  leave: number
  absent: number
  /** Average hours worked by those who checked in. */
  hours: number
}

/** One row per working day (and any other day someone worked), oldest first. */
export function attendanceTrend(args: {
  staff: Employee[]
  records: AttendanceRecord[]
  leave: LeaveDayRow[]
  days: string[]
  workingDays: number[]
  today: string
  cutoffPassed: boolean
}): AttendanceDay[] {
  const { staff, records, leave, days, workingDays, today, cutoffPassed } = args
  const ids = new Set(staff.map((e) => e.id))
  return days.flatMap((date) => {
    const rows = records.filter((r) => r.work_date === date && ids.has(r.employee_id))
    const working = workingDays.includes(isoWeekday(date))
    if (!working && rows.length === 0) return []
    const present = new Set(rows.map((r) => r.employee_id))
    const onLeave = new Set(
      leave.filter((l) => l.leave_date === date && ids.has(l.employee_id) && !present.has(l.employee_id)).map((l) => l.employee_id)
    )
    // Today nobody is absent until the start time plus grace has passed.
    const absent =
      working && (date !== today || cutoffPassed)
        ? staff.filter((e) => e.joining_date <= date && !present.has(e.id) && !onLeave.has(e.id)).length
        : 0
    const late = new Set(rows.filter((r) => r.is_late).map((r) => r.employee_id)).size
    const seconds = rows.reduce((sum, r) => sum + r.work_seconds, 0)
    return [{
      date,
      label: dayLabel(date),
      onTime: present.size - late,
      late,
      leave: onLeave.size,
      absent,
      hours: present.size ? Number((seconds / present.size / 3600).toFixed(1)) : 0,
    }]
  })
}

/** Share of expected person-days that were worked. Approved leave is not expected. */
export function attendanceRate(rows: AttendanceDay[]) {
  const present = rows.reduce((n, r) => n + r.onTime + r.late, 0)
  const expected = present + rows.reduce((n, r) => n + r.absent, 0)
  return expected ? Math.round((present / expected) * 100) : null
}

/** Hours worked and on break per day for one person. Days off stay as zero. */
export function hoursByDay(records: AttendanceRecord[], days: string[]) {
  const byDate = new Map(records.map((r) => [r.work_date, r]))
  return days.map((date) => {
    const r = byDate.get(date)
    return {
      date,
      label: dayLabel(date),
      hours: r ? Number((Math.max(r.work_seconds - r.break_seconds, 0) / 3600).toFixed(2)) : 0,
      breaks: r ? Math.round(r.break_seconds / 60) : 0,
    }
  })
}

export function workload(staff: Employee[], tasks: Task[]) {
  return staff
    .map((e) => {
      const mine = tasks.filter((t) => t.assignee_id === e.id)
      const completed = mine.filter((t) => inBucket(t, "completed")).length
      const overdue = mine.filter((t) => inBucket(t, "overdue")).length
      return { name: e.full_name, completed, open: mine.length - completed - overdue, overdue }
    })
    .sort((a, b) => b.open + b.overdue - (a.open + a.overdue))
}

/** Average of each rating across approved reviews. Unrated criteria are left out. */
export function criteriaAverages(rows: (Ratings & { decision: string })[]) {
  const approved = rows.filter((r) => r.decision === "approved")
  return criteria.flatMap((c) => {
    const value = average(approved.map((r) => (r[c.key] === null || r[c.key] === undefined ? null : Number(r[c.key]))))
    return value === null ? [] : [{ name: c.label, value: Number(value.toFixed(1)) }]
  })
}
