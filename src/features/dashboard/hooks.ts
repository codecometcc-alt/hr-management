import * as React from "react"
import { getMyState, getSettings, listActiveBreaks, listAttendanceAll } from "@/features/attendance/api"
import { isoDateDaysAgo } from "@/features/attendance/format"
import {
  absenceCutoffPassed,
  attendanceIssues,
  attendanceToday,
  companyToday,
  employeeMetrics,
  rankings,
  taskCounts,
} from "@/features/dashboard/logic"
import { listEmployees } from "@/features/employees/api"
import { getLeaveSettings, getLeaveSummary, listLeaveDays, listLeaveRequests } from "@/features/leaves/api"
import { loadLedgerFresh } from "@/features/points/api"
import { listReviews } from "@/features/reviews/api"
import { listTasks } from "@/features/tasks/api"
import { messageOf } from "@/features/tasks/hooks"
import { useCachedQuery } from "@/lib/query-cache"

/** How old data may get before a visit fetches it again. Saves refresh it straight away. */
const LIVE = 60_000 // who is in, on break, working hours
const RARE = 30 * 60_000 // settings

/** Enough history for a 30-day range plus the 30 days before it. */
const HISTORY_DAYS = 60

function combine(queries: { error: unknown; updatedAt: number; fetching: boolean; reload: () => void }[]) {
  const failed = queries.find((q) => q.error)
  return {
    error: failed ? messageOf(failed.error) : null,
    /** The oldest piece on screen. */
    updatedAt: Math.min(...queries.map((q) => q.updatedAt)),
    fetching: queries.some((q) => q.fetching),
    reload: () => queries.forEach((q) => q.reload()),
  }
}

/** Everything the admin dashboard shows, read through the existing modules. */
export function useAdminDashboard() {
  const from = isoDateDaysAgo(HISTORY_DAYS)
  const employees = useCachedQuery("employees", listEmployees)
  const settings = useCachedQuery("attendance-settings", getSettings, RARE)
  const attendance = useCachedQuery(`attendance:all:${from}`, () => listAttendanceAll({ from }), LIVE)
  const breaks = useCachedQuery("breaks:active", listActiveBreaks, LIVE)
  const leaveDays = useCachedQuery(`leave-days:${from}`, () => listLeaveDays(from))
  const leaveSettings = useCachedQuery("leave-settings", getLeaveSettings, RARE)
  const leaveRequests = useCachedQuery("leave-requests:all", () => listLeaveRequests())
  const tasks = useCachedQuery("tasks:all", () => listTasks())
  const reviews = useCachedQuery("reviews:all", () => listReviews({}))
  const ledger = useCachedQuery("ledger:all", () => loadLedgerFresh())

  const status = combine([employees, settings, attendance, breaks, leaveDays, leaveSettings, leaveRequests, tasks, reviews, ledger])

  const data = React.useMemo(() => {
    if (
      !employees.data || !settings.data || !attendance.data || !breaks.data || !leaveDays.data ||
      !leaveSettings.data || !leaveRequests.data || !tasks.data || !reviews.data || !ledger.data
    )
      return null
    const timeZone = settings.data.timezone
    const today = companyToday(timeZone)
    const staff = employees.data.filter((e) => e.role === "employee" && e.status === "active")
    const staffIds = new Set(staff.map((e) => e.id))
    const cutoffPassed = absenceCutoffPassed(settings.data)
    const workingDays = leaveSettings.data.working_days
    const staffTasks = tasks.data.filter((t) => staffIds.has(t.assignee_id))
    const metrics = employeeMetrics({
      employees: staff,
      tasks: tasks.data,
      reviews: reviews.data,
      ledger: ledger.data,
      attendance: attendance.data,
      timeZone,
      today,
    })
    const issuesFrom = isoDateDaysAgo(30)
    return {
      today,
      settings: settings.data,
      cutoffPassed,
      workingDays,
      staff,
      people: new Map(staff.map((e) => [e.id, e])),
      records: attendance.data,
      leaveDays: leaveDays.data,
      attendance: attendanceToday({
        staff,
        records: attendance.data,
        activeBreaks: breaks.data,
        leave: leaveDays.data.filter((l) => l.leave_date === today),
        today,
        workingDays,
        cutoffPassed,
      }),
      staffTasks,
      tasks: taskCounts(staffTasks),
      metrics,
      ranks: rankings(metrics),
      reviews: reviews.data.filter((r) => staffIds.has(r.assignee_id)),
      ledger: ledger.data.filter((e) => staffIds.has(e.employee_id)),
      pendingLeaves: leaveRequests.data.filter((r) => r.status === "pending").length,
      issues: attendanceIssues(attendance.data.filter((r) => r.work_date >= issuesFrom), staffIds, today),
    }
  }, [
    employees.data, settings.data, attendance.data, breaks.data, leaveDays.data,
    leaveSettings.data, leaveRequests.data, tasks.data, reviews.data, ledger.data,
  ])

  return { data, ...status }
}

export function useEmployeeDashboard(employeeId: string) {
  const year = new Date().getFullYear()
  const from = isoDateDaysAgo(30)
  const my = useCachedQuery(
    `my-attendance:${employeeId}`,
    async () => ({ state: await getMyState(), receivedAt: Date.now() }),
    LIVE
  )
  const settings = useCachedQuery("attendance-settings", getSettings, RARE)
  const attendance = useCachedQuery(`attendance:${employeeId}:${from}`, () => listAttendanceAll({ employeeId, from }), LIVE)
  const tasks = useCachedQuery(`tasks:${employeeId}`, () => listTasks(employeeId))
  const reviews = useCachedQuery(`reviews:${employeeId}`, () => listReviews({ employeeId }))
  const ledger = useCachedQuery(`ledger:${employeeId}`, () => loadLedgerFresh(employeeId))
  const leave = useCachedQuery(`leave-summary:${employeeId}:${year}`, () => getLeaveSummary(employeeId, year))

  return {
    year,
    my: my.data,
    settings: settings.data,
    attendance: attendance.data,
    tasks: tasks.data,
    reviews: reviews.data,
    ledger: ledger.data,
    leave: leave.data,
    ...combine([my, settings, attendance, tasks, reviews, ledger, leave]),
  }
}
