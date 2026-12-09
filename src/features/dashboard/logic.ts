import { formatDuration } from "@/features/attendance/format"
import type { AttendanceRecord, AttendanceSettings, BreakSession } from "@/features/attendance/types"
import type { Employee } from "@/features/employees/types"
import { isoWeekday } from "@/features/leaves/logic"
import type { LeaveDayRow } from "@/features/leaves/types"
import { balancesByEmployee } from "@/features/points/logic"
import type { LedgerEntry } from "@/features/points/types"
import type { Review } from "@/features/reviews/api"
import { average, finalReviews, monthly } from "@/features/reviews/logic"
import { inBucket } from "@/features/tasks/logic"
import type { Task } from "@/features/tasks/types"
import { formatDate } from "@/lib/format"
import { ATTENTION } from "@/features/dashboard/config"

/** `YYYY-MM-DD` of an instant in the company time zone. */
export function companyToday(timeZone?: string, now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now)
}

export function minutesOfDay(timeZone: string | undefined, now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hourCycle: "h23",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(now)
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0)
  return get("hour") * 60 + get("minute")
}

/** Nobody is "absent" before the expected start plus the late grace period. */
export function absenceCutoffPassed(
  settings: Pick<AttendanceSettings, "expected_start_time" | "late_grace_minutes" | "timezone">,
  now = new Date()
) {
  const [h, m] = settings.expected_start_time.split(":").map(Number)
  return minutesOfDay(settings.timezone, now) >= h * 60 + m + settings.late_grace_minutes
}

// ---- attendance today -------------------------------------------------------------

export type AttendanceToday = {
  total: number
  present: number
  absent: number
  /** Working day, but the start time plus grace has not passed yet. */
  notYetIn: number
  onLeave: number
  working: number
  onBreak: number
  late: number
  workingDay: boolean
}

export function attendanceToday(args: {
  staff: Employee[]
  records: AttendanceRecord[]
  activeBreaks: BreakSession[]
  leave: LeaveDayRow[]
  today: string
  workingDays: number[]
  cutoffPassed: boolean
}): AttendanceToday {
  const { staff, records, activeBreaks, leave, today, workingDays, cutoffPassed } = args
  const ids = new Set(staff.map((e) => e.id))
  const todays = records.filter((r) => r.work_date === today && ids.has(r.employee_id))
  const present = new Set(todays.map((r) => r.employee_id))
  const open = todays.filter((r) => r.is_open)
  const breaking = new Set(activeBreaks.map((b) => b.attendance_id))
  const onBreak = open.filter((r) => breaking.has(r.id)).length
  const onLeave = new Set(
    leave.filter((l) => ids.has(l.employee_id) && !present.has(l.employee_id)).map((l) => l.employee_id)
  )
  const workingDay = workingDays.includes(isoWeekday(today))
  const missing = workingDay
    ? staff.filter((e) => !present.has(e.id) && !onLeave.has(e.id) && e.joining_date <= today).length
    : 0
  return {
    total: staff.length,
    present: present.size,
    absent: cutoffPassed ? missing : 0,
    notYetIn: cutoffPassed ? 0 : missing,
    onLeave: onLeave.size,
    working: open.length - onBreak,
    onBreak,
    late: todays.filter((r) => r.is_late).length,
    workingDay,
  }
}

export type AttendanceIssue = { id: string; employeeId: string; text: string }

/** Sessions that were never closed, and breaks over the allowance today. */
export function attendanceIssues(records: AttendanceRecord[], staffIds: Set<string>, today: string) {
  return records.flatMap((r): AttendanceIssue[] => {
    if (!staffIds.has(r.employee_id)) return []
    if (r.is_open && r.work_date < today)
      return [{ id: r.id, employeeId: r.employee_id, text: `Session from ${formatDate(r.work_date)} was never closed` }]
    if (r.work_date === today && r.break_over_seconds > 0)
      return [{ id: r.id, employeeId: r.employee_id, text: `Break is ${formatDuration(r.break_over_seconds)} over the allowance today` }]
    return []
  })
}

// ---- tasks -------------------------------------------------------------------------

export function taskCounts(tasks: Task[]) {
  const count = (b: Parameters<typeof inBucket>[1]) => tasks.filter((t) => inBucket(t, b)).length
  return {
    total: tasks.length,
    assigned: count("assigned"),
    completed: count("completed"),
    in_progress: count("in_progress"),
    overdue: count("overdue"),
    under_review: count("under_review"),
    needs_revision: count("needs_revision"),
    not_started: count("not_started"),
  }
}

// ---- per-employee performance ------------------------------------------------------

export type EmployeeMetric = {
  employee: Employee
  quality: number | null
  reviews: number
  trend: { previous: number; latest: number; change: number } | null
  declining: boolean
  /** Completed share of admin-assigned tasks that have come due; null until enough are due. */
  completion: number | null
  dueTasks: number
  overdue: number
  monthPoints: number
  pointsBalance: number
  lateThisMonth: number
  reasons: string[]
}

export function employeeMetrics(args: {
  employees: Employee[]
  tasks: Task[]
  reviews: Review[]
  ledger: LedgerEntry[]
  attendance: AttendanceRecord[]
  timeZone?: string
  today: string
  now?: Date
}): EmployeeMetric[] {
  const { employees, tasks, reviews, ledger, attendance, timeZone, today, now = new Date() } = args
  const balances = balancesByEmployee(ledger, timeZone, now)
  const month = today.slice(0, 7)

  return employees.map((employee) => {
    const mine = tasks.filter((t) => t.assignee_id === employee.id)
    const due = mine.filter(
      (t) =>
        !t.is_personal &&
        (inBucket(t, "completed") || (t.status !== "under_review" && Date.parse(t.due_at) < now.getTime()))
    )
    const completed = due.filter((t) => inBucket(t, "completed")).length
    const completion = due.length >= ATTENTION.minDueTasks ? completed / due.length : null
    const overdue = mine.filter((t) => inBucket(t, "overdue")).length

    const final = finalReviews(reviews.filter((r) => r.assignee_id === employee.id))
    const months = monthly(final, timeZone)
    const last = months.at(-1)
    const prev = months.at(-2)
    const trend = last && prev ? { previous: prev.score, latest: last.score, change: last.score - prev.score } : null
    const declining = trend !== null && trend.change <= -ATTENTION.decline
    const quality = average(final.map((r) => r.overall))

    const b = balances.get(employee.id)
    const lateThisMonth = attendance.filter(
      (r) => r.employee_id === employee.id && r.is_late && r.work_date.startsWith(month)
    ).length

    const reasons: string[] = []
    if (declining && trend) reasons.push(`Quality down ${Math.abs(trend.change).toFixed(1)} vs previous month`)
    if (completion !== null && completion < ATTENTION.lowCompletion)
      reasons.push(`Only ${Math.round(completion * 100)}% of due tasks completed`)
    if (quality !== null && quality < ATTENTION.lowQuality) reasons.push(`Average quality ${quality.toFixed(1)}/5`)
    if (overdue > 0) reasons.push(`${overdue} overdue ${overdue === 1 ? "task" : "tasks"}`)
    if (lateThisMonth >= ATTENTION.lateMonth) reasons.push(`${lateThisMonth} late arrivals this month`)
    if ((b?.month ?? 0) < 0) reasons.push("Net negative points this month")

    return {
      employee,
      quality,
      reviews: final.length,
      trend,
      declining,
      completion,
      dueTasks: due.length,
      overdue,
      monthPoints: b?.month ?? 0,
      pointsBalance: b?.balance ?? 0,
      lateThisMonth,
      reasons,
    }
  })
}

export function rankings(metrics: EmployeeMetric[]) {
  return {
    topPerformers: metrics
      .filter((m) => m.monthPoints > 0)
      .sort((a, b) => b.monthPoints - a.monthPoints)
      .slice(0, 3),
    bestQuality: metrics
      .filter((m) => m.quality !== null)
      .sort((a, b) => (b.quality ?? 0) - (a.quality ?? 0))
      .slice(0, 3),
    declining: metrics
      .filter((m) => m.declining)
      .sort((a, b) => (a.trend?.change ?? 0) - (b.trend?.change ?? 0)),
    lowCompletion: metrics
      .filter((m) => m.completion !== null && m.completion < ATTENTION.lowCompletion)
      .sort((a, b) => (a.completion ?? 0) - (b.completion ?? 0)),
    attention: metrics
      .filter((m) => m.reasons.length > 0)
      .sort((a, b) => b.reasons.length - a.reasons.length),
  }
}