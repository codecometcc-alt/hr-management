import * as React from "react"
import { listAttendanceAll } from "@/features/attendance/api"
import { useAttendanceSettings } from "@/features/attendance/hooks"
import { companyToday } from "@/features/dashboard/logic"
import { listLeaveDays } from "@/features/leaves/api"
import { useLeaveSettings } from "@/features/leaves/hooks"
import { monthRange, previousMonth, type ReportData } from "@/features/monthly-reviews/logic"
import { loadLedgerFresh } from "@/features/points/api"
import { listReviews } from "@/features/reviews/api"
import { useResource, useTasks } from "@/features/tasks/hooks"

/**
 * The data behind a month and the one before it, read through the existing
 * modules. Pass an employee for one person, or nothing for the whole team.
 */
export function useReportData(month: string, employeeId?: string) {
  const { settings } = useAttendanceSettings()
  const leaveSettings = useLeaveSettings()
  const from = monthRange(previousMonth(month)).start
  const to = monthRange(month).end
  const scope = employeeId ?? "all"

  const attendance = useResource(`rep:att:${scope}:${month}`, () => listAttendanceAll({ employeeId, from, to }))
  const leave = useResource(`rep:leave:${scope}:${month}`, () => listLeaveDays(from, to, employeeId))
  const tasks = useTasks(employeeId)
  const reviews = useResource(`rep:reviews:${scope}`, () => listReviews({ employeeId }))
  const ledger = useResource(`points-ledger:${scope}`, () => loadLedgerFresh(employeeId))

  const error =
    [attendance.error, leave.error, tasks.error, reviews.error, ledger.error, leaveSettings.error].find(Boolean) ?? null
  const timeZone = settings?.timezone
  const workingDays = leaveSettings.data?.working_days

  const data = React.useMemo<ReportData | null>(() => {
    if (!timeZone || !workingDays || !attendance.data || !leave.data || !tasks.data || !reviews.data || !ledger.data)
      return null
    return {
      attendance: attendance.data,
      leave: leave.data,
      tasks: tasks.data,
      reviews: reviews.data,
      ledger: ledger.data,
      workingDays,
      timeZone,
      today: companyToday(timeZone),
    }
  }, [timeZone, workingDays, attendance.data, leave.data, tasks.data, reviews.data, ledger.data])

  return { data, error }
}