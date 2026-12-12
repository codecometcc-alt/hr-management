/** The metrics and charts at the top of the employee dashboard. */
import * as React from "react"
import { CalendarOff, Clock, ListChecks, Star, Wallet } from "lucide-react"
import type { ChartConfig } from "@/components/ui/chart"
import { formatDuration, isoDateDaysAgo } from "@/features/attendance/format"
import type { AttendanceRecord, AttendanceSettings } from "@/features/attendance/types"
import { companyToday, taskCounts } from "@/features/dashboard/logic"
import { criteriaAverages, hoursByDay, lastDays, RANGES, type Range } from "@/features/dashboard/series"
import { Bars, Donut, Kpi, NoData, Panel, RankBars, RatingLine, Segmented } from "@/features/dashboard/widgets"
import { fmtDays } from "@/features/leaves/logic"
import type { LeaveSummary } from "@/features/leaves/types"
import { monthLabel, monthlyBars, monthOf, signed, summarize } from "@/features/points/logic"
import type { LedgerEntry } from "@/features/points/types"
import type { Review } from "@/features/reviews/api"
import { average, finalReviews, monthly, score } from "@/features/reviews/logic"
import type { Task } from "@/features/tasks/types"

const taskConfig: ChartConfig = {
  not_started: { label: "Not started", color: "var(--viz-muted)" },
  in_progress: { label: "In progress", color: "var(--viz-1)" },
  under_review: { label: "Awaiting review", color: "var(--viz-4)" },
  needs_revision: { label: "Needs revision", color: "var(--viz-2)" },
  overdue: { label: "Overdue", color: "var(--viz-5)" },
  completed: { label: "Completed", color: "var(--viz-3)" },
}
const pointsConfig: ChartConfig = {
  earned: { label: "Earned", color: "var(--viz-3)" },
  deducted: { label: "Deducted", color: "var(--viz-5)" },
}

export function EmployeeCharts({
  records,
  tasks,
  reviews,
  ledger,
  leave,
  year,
  settings,
}: {
  records: AttendanceRecord[]
  tasks: Task[]
  reviews: Review[]
  ledger: LedgerEntry[]
  leave: LeaveSummary
  year: number
  settings: AttendanceSettings
}) {
  const [range, setRange] = React.useState<Range>(14)
  const [dayView, setDayView] = React.useState<"hours" | "breaks">("hours")
  const [history, setHistory] = React.useState<"points" | "quality">("points")

  const tz = settings.timezone
  const days = React.useMemo(
    () => hoursByDay(records, lastDays(companyToday(tz), range)),
    [records, range, tz]
  )
  const worked = records.filter((r) => r.work_date > isoDateDaysAgo(range) && !r.is_open)
  const avgSeconds = average(worked.map((r) => Math.max(r.work_seconds - r.break_seconds, 0)))

  const t = taskCounts(tasks)
  const final = finalReviews(reviews)
  const quality = average(final.map((r) => r.overall))
  const points = summarize(ledger, tz)
  const monthPoints = points.months[monthOf(new Date().toISOString(), tz)] ?? 0
  const available = Math.max(leave.remaining - leave.pending_days, 0)

  const pointBars = monthlyBars(ledger, 6, tz).map((b) => ({ ...b, label: monthLabel(b.month) }))
  const ratings = monthly(final, tz).slice(-6).map((m) => ({ label: monthLabel(m.month), rating: Number(m.score.toFixed(1)) }))
  const byCriterion = criteriaAverages(reviews)

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi label="Average day" icon={Clock} value={avgSeconds === null ? "—" : formatDuration(avgSeconds)} hint={`Without breaks, last ${range} days`} to="/employee/attendance" />
        <Kpi label="Tasks completed" icon={ListChecks} value={`${t.completed}/${t.total}`} progress={t.total ? (t.completed / t.total) * 100 : null} hint={`${t.total - t.completed} pending`} to="/employee/tasks" />
        <Kpi label="Points" icon={Wallet} value={points.balance} hint={`${signed(monthPoints)} this month`} to="/employee/points" />
        <Kpi label="Average quality" icon={Star} value={score(quality)} progress={quality === null ? null : quality * 20} hint={`${final.length} approved reviews`} to="/employee/performance" />
        <Kpi label="Leave balance" icon={CalendarOff} value={fmtDays(available)} progress={leave.allocated ? (available / leave.allocated) * 100 : null} hint={`of ${fmtDays(leave.allocated)} days in ${year}`} to="/employee/leaves" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel
          className="lg:col-span-2"
          title="My working days"
          description={dayView === "hours" ? "Hours worked each day, without breaks." : "Minutes spent on break each day."}
          actions={
            <div className="flex flex-wrap gap-2">
              <Segmented label="Show" value={dayView} onChange={setDayView} options={[{ value: "hours", label: "Hours" }, { value: "breaks", label: "Breaks" }]} />
              <Segmented label="Date range" value={range} onChange={setRange} options={RANGES.map((r) => ({ value: r, label: `${r}d` }))} />
            </div>
          }
        >
          {dayView === "hours" ? (
            <Bars
              key="hours"
              data={days}
              config={{ hours: { label: "Hours worked", color: "var(--viz-1)" } }}
              format={(v) => formatDuration(v * 3600)}
              reference={{ value: settings.work_minutes / 60, label: "Expected" }}
              label={`Hours worked in the last ${range} days`}
            />
          ) : (
            <Bars
              key="breaks"
              data={days}
              config={{ breaks: { label: "Break minutes", color: "var(--viz-2)" } }}
              format={(v) => `${v}m`}
              reference={{ value: settings.break_allowance_minutes, label: "Allowed" }}
              label={`Break minutes in the last ${range} days`}
            />
          )}
        </Panel>

        <Panel title="My tasks" description="By status.">
          <Donut config={taskConfig} values={t} total={t.total} caption="tasks" empty="No tasks yet." />
        </Panel>

        <Panel
          className="lg:col-span-2"
          title="Six-month progress"
          description={history === "points" ? "Points earned and deducted." : "Average rating of approved work, out of 5."}
          actions={<Segmented label="History of" value={history} onChange={setHistory} options={[{ value: "points", label: "Points" }, { value: "quality", label: "Quality" }]} />}
        >
          {history === "points" ? (
            <Bars data={pointBars} config={pointsConfig} label="Points per month" />
          ) : ratings.length === 0 ? (
            <NoData>Your rating history appears after your first approved review.</NoData>
          ) : (
            <RatingLine data={ratings} />
          )}
        </Panel>

        <Panel title="Where I am strong" description="Average rating per review area.">
          {byCriterion.length === 0 ? (
            <NoData>Appears after your first approved review.</NoData>
          ) : (
            <RankBars data={byCriterion} config={{ value: { label: "Rating", color: "var(--viz-1)" } }} max={5} format={(v) => `${v}/5`} label="Average rating per review area" />
          )}
        </Panel>
      </div>
    </div>
  )
}
