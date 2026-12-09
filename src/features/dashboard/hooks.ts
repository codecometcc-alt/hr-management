import * as React from "react"
import { listActiveBreaks, listAttendanceAll } from "@/features/attendance/api"
import { isoDateDaysAgo } from "@/features/attendance/format"
import { useAttendanceSettings } from "@/features/attendance/hooks"
import {
  absenceCutoffPassed,
  attendanceIssues,
  attendanceToday,
  companyToday,
  employeeMetrics,
  rankings,
  taskCounts,
} from "@/features/dashboard/logic"
import { useEmployees } from "@/features/employees/hooks"
import { listLeaveDays } from "@/features/leaves/api"
import { useLeaveRequests, useLeaveSettings } from "@/features/leaves/hooks"
import { loadLedgerFresh } from "@/features/points/api"
import { listReviews } from "@/features/reviews/api"
import { useResource, useTasks } from "@/features/tasks/hooks"

/** Everything the admin dashboard shows, read through the existing modules. */
export function useAdminDashboard() {
  const { employees, error: employeesError, reload: reloadEmployees } = useEmployees()
  const { settings, error: settingsError } = useAttendanceSettings()
  const timeZone = settings?.timezone
  const today = companyToday(timeZone)
  const from = isoDateDaysAgo(30)

  const attendance = useResource(`dash:attendance:${from}`, () => listAttendanceAll({ from }))
  const breaks = useResource("dash:breaks", listActiveBreaks)
  const leaveToday = useResource(`dash:leave:${today}`, () => listLeaveDays(today, today))
  const leaveSettings = useLeaveSettings()
  const leaveRequests = useLeaveRequests()
  const tasks = useTasks()
  const reviews = useResource("dash:reviews:all", () => listReviews({}))
  const ledger = useResource("points-ledger:all", () => loadLedgerFresh())

  const error =
    [
      employeesError,
      settingsError,
      attendance.error,
      breaks.error,
      leaveToday.error,
      leaveSettings.error,
      leaveRequests.error,
      tasks.error,
      reviews.error,
      ledger.error,
    ].find(Boolean) ?? null

  const reload = () => {
    reloadEmployees()
    attendance.reload()
    breaks.reload()
    leaveToday.reload()
    leaveSettings.reload()
    leaveRequests.reload()
    tasks.reload()
    reviews.reload()
    ledger.reload()
  }

  const data = React.useMemo(() => {
    if (
      !employees ||
      !settings ||
      !attendance.data ||
      !breaks.data ||
      !leaveToday.data ||
      !leaveSettings.data ||
      !leaveRequests.data ||
      !tasks.data ||
      !reviews.data ||
      !ledger.data
    )
      return null
    const staff = employees.filter((e) => e.role === "employee" && e.status === "active")
    const staffIds = new Set(staff.map((e) => e.id))
    const cutoffPassed = absenceCutoffPassed(settings)
    const metrics = employeeMetrics({
      employees: staff,
      tasks: tasks.data,
      reviews: reviews.data,
      ledger: ledger.data,
      attendance: attendance.data,
      timeZone: settings.timezone,
      today,
    })
    return {
      today,
      settings,
      cutoffPassed,
      people: new Map(staff.map((e) => [e.id, e])),
      attendance: attendanceToday({
        staff,
        records: attendance.data,
        activeBreaks: breaks.data,
        leave: leaveToday.data,
        today,
        workingDays: leaveSettings.data.working_days,
        cutoffPassed,
      }),
      tasks: taskCounts(tasks.data.filter((t) => staffIds.has(t.assignee_id))),
      ranks: rankings(metrics),
      pendingLeaves: leaveRequests.data.filter((r) => r.status === "pending").length,
      issues: attendanceIssues(attendance.data, staffIds, today),
    }
  }, [
    employees,
    settings,
    today,
    attendance.data,
    breaks.data,
    leaveToday.data,
    leaveSettings.data,
    leaveRequests.data,
    tasks.data,
    reviews.data,
    ledger.data,
  ])

  return { data, error, reload }
}