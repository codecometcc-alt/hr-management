import { AlertTriangle, CalendarOff, Clock, ListChecks, Star, Trophy } from "lucide-react"
import { StatCard } from "@/components/shared/stat-card"
import { Badge } from "@/components/ui/badge"
import { listAttendanceAll } from "@/features/attendance/api"
import { isoDateDaysAgo } from "@/features/attendance/format"
import { useAttendanceSettings } from "@/features/attendance/hooks"
import type { AttendanceRecord } from "@/features/attendance/types"
import { BarRows, ChartCard, QualityTrend, type BarItem } from "@/features/dashboard/charts"
import { companyToday, employeeMetrics } from "@/features/dashboard/logic"
import type { Employee } from "@/features/employees/types"
import { useLeaveSummary } from "@/features/leaves/hooks"
import { fmtDays } from "@/features/leaves/logic"
import { loadLedgerFresh } from "@/features/points/api"
import { monthLabel, signed } from "@/features/points/logic"
import { MonthlyChart } from "@/features/points/summary"
import { listReviews } from "@/features/reviews/api"
import { finalReviews, score } from "@/features/reviews/logic"
import { ErrorNote } from "@/features/tasks/badges"
import { useResource, useTasks } from "@/features/tasks/hooks"
import { statusLabels } from "@/features/tasks/logic"
import { taskCounts } from "@/features/dashboard/logic"

const year = new Date().getFullYear()

function attendanceByMonth(records: AttendanceRecord[]): BarItem[] {
  const months = new Map<string, { present: number; late: number }>()
  for (const r of records) {
    const key = r.work_date.slice(0, 7)
    const m = months.get(key) ?? { present: 0, late: 0 }
    m.present += 1
    if (r.is_late) m.late += 1
    months.set(key, m)
  }
  const rows = [...months].sort(([x], [y]) => x.localeCompare(y)).slice(-6)
  const max = Math.max(1, ...rows.map(([, m]) => m.present))
  return rows.map(([month, m]) => ({
    key: month,
    label: monthLabel(month),
    value: m.present,
    max,
    text: `${m.present} days${m.late ? ` · ${m.late} late` : ""}`,
    tone: m.late > 0 ? "warning" : "default",
  }))
}

/** Attendance, tasks, quality, points and leave of one employee, side by side. */
export function PerformanceProfile({ employee }: { employee: Employee }) {
  const { settings } = useAttendanceSettings()
  const tz = settings?.timezone
  const from = isoDateDaysAgo(180)
  const attendance = useResource(`perf:attendance:${employee.id}:${from}`, () =>
    listAttendanceAll({ employeeId: employee.id, from })
  )
  const tasks = useTasks(employee.id)
  const reviews = useResource(`perf:reviews:${employee.id}`, () => listReviews({ employeeId: employee.id }))
  const ledger = useResource(`points-ledger:${employee.id}`, () => loadLedgerFresh(employee.id))
  const leave = useLeaveSummary(employee.id, year)

  const error = attendance.error ?? tasks.error ?? reviews.error ?? ledger.error ?? leave.error
  if (!settings || !attendance.data || !tasks.data || !reviews.data || !ledger.data)
    return error ? <ErrorNote>{error}</ErrorNote> : <p className="text-sm text-muted-foreground">Loading performance…</p>

  const [m] = employeeMetrics({
    employees: [employee],
    tasks: tasks.data,
    reviews: reviews.data,
    ledger: ledger.data,
    attendance: attendance.data,
    timeZone: tz,
    today: companyToday(tz),
  })
  const counts = taskCounts(tasks.data)
  const breakdown = (Object.keys(statusLabels) as (keyof typeof statusLabels)[])
    .filter((k) => k !== "overdue" || counts.overdue > 0)
    .map((k): BarItem => ({
      key: k,
      label: statusLabels[k],
      value: counts[k],
      max: counts.total,
      text: String(counts[k]),
      tone: k === "overdue" ? "destructive" : "default",
    }))
  const s = leave.data

  return (
    <div className="grid gap-6">
      <ErrorNote>{error}</ErrorNote>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Average quality" icon={Star} value={score(m.quality)} hint={`${m.reviews} approved reviews`} />
        <StatCard
          label="Task completion"
          icon={ListChecks}
          value={m.completion === null ? "—" : `${Math.round(m.completion * 100)}%`}
          hint={m.completion === null ? "Needs 3 due tasks" : `of ${m.dueTasks} due tasks`}
        />
        <StatCard label="Overdue tasks" icon={AlertTriangle} value={m.overdue} />
        <StatCard label="Late this month" icon={Clock} value={m.lateThisMonth} />
        <StatCard label="Points" icon={Trophy} value={m.pointsBalance} hint={`${signed(m.monthPoints)} this month`} />
        <StatCard label="Leave used" icon={CalendarOff} value={s ? fmtDays(s.used) : undefined} hint={s ? `of ${fmtDays(s.allocated)} in ${year}` : undefined} />
      </div>

      {m.reasons.length > 0 && (
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-medium">Needs attention:</span>
          {m.reasons.map((r) => (
            <Badge key={r} variant="warning">{r}</Badge>
          ))}
        </p>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <QualityTrend rows={finalReviews(reviews.data)} timeZone={tz} />
        <MonthlyChart entries={ledger.data} timeZone={tz} />
        <ChartCard title="Attendance by month" description="Days checked in, and how many were late.">
          <BarRows items={attendanceByMonth(attendance.data)} empty="No attendance in the last 180 days." />
        </ChartCard>
        <ChartCard title="Tasks by status" description={`${counts.total} tasks in total.`}>
          <BarRows items={breakdown} empty="No tasks yet." />
        </ChartCard>
      </div>
    </div>
  )
}