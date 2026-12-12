/** The metrics and charts at the top of the admin dashboard. */
import * as React from "react"
import { CalendarCheck, ListChecks, Percent, Star, UserCheck } from "lucide-react"
import type { ChartConfig } from "@/components/ui/chart"
import type { useAdminDashboard } from "@/features/dashboard/hooks"
import { attendanceRate, attendanceTrend, lastDays, RANGES, workload, type Range } from "@/features/dashboard/series"
import { Bars, Donut, Kpi, NoData, Panel, RankBars, RatingLine, Segmented } from "@/features/dashboard/widgets"
import { monthLabel, monthlyBars } from "@/features/points/logic"
import { average, finalReviews, monthly, score } from "@/features/reviews/logic"

type Data = NonNullable<ReturnType<typeof useAdminDashboard>["data"]>

const attendanceConfig: ChartConfig = {
  onTime: { label: "On time", color: "var(--viz-1)" },
  late: { label: "Late", color: "var(--viz-2)" },
  leave: { label: "On leave", color: "var(--viz-4)" },
  absent: { label: "Absent", color: "var(--viz-5)" },
}
const todayConfig: ChartConfig = {
  working: { label: "Working", color: "var(--viz-1)" },
  onBreak: { label: "On break", color: "var(--viz-2)" },
  done: { label: "Checked out", color: "var(--viz-3)" },
  onLeave: { label: "On leave", color: "var(--viz-4)" },
  absent: { label: "Absent", color: "var(--viz-5)" },
  notIn: { label: "Not in / day off", color: "var(--viz-muted)" },
}
const taskConfig: ChartConfig = {
  not_started: { label: "Not started", color: "var(--viz-muted)" },
  in_progress: { label: "In progress", color: "var(--viz-1)" },
  under_review: { label: "Awaiting review", color: "var(--viz-4)" },
  needs_revision: { label: "Needs revision", color: "var(--viz-2)" },
  overdue: { label: "Overdue", color: "var(--viz-5)" },
  completed: { label: "Completed", color: "var(--viz-3)" },
}
const workloadConfig: ChartConfig = {
  completed: { label: "Completed", color: "var(--viz-3)" },
  open: { label: "Open", color: "var(--viz-1)" },
  overdue: { label: "Overdue", color: "var(--viz-5)" },
}
const pointsConfig: ChartConfig = {
  earned: { label: "Earned", color: "var(--viz-3)" },
  deducted: { label: "Deducted", color: "var(--viz-5)" },
}

const team = {
  points: { label: "Points", note: "Net points earned this month.", of: (m: Data["metrics"][number]) => m.monthPoints, format: (v: number) => `${v}` },
  quality: { label: "Quality", note: "Average approved rating, all time.", of: (m: Data["metrics"][number]) => (m.quality === null ? null : Number(m.quality.toFixed(1))), format: (v: number) => `${v}/5`, max: 5 },
  completion: { label: "Completion", note: "Share of due tasks completed.", of: (m: Data["metrics"][number]) => (m.completion === null ? null : Math.round(m.completion * 100)), format: (v: number) => `${v}%`, max: 100 },
  late: { label: "Late", note: "Late arrivals this month.", of: (m: Data["metrics"][number]) => m.lateThisMonth, format: (v: number) => `${v}` },
} as const

export function AdminCharts({ data }: { data: Data }) {
  const [range, setRange] = React.useState<Range>(14)
  const [trendView, setTrendView] = React.useState<"people" | "hours">("people")
  const [taskView, setTaskView] = React.useState<"status" | "people">("status")
  const [metric, setMetric] = React.useState<keyof typeof team>("points")
  const [history, setHistory] = React.useState<"points" | "quality">("points")

  const { attendance: a, tasks: t, today, staff, settings } = data

  const { trend, rate, rateChange } = React.useMemo(() => {
    const days = lastDays(today, range * 2)
    const build = (d: string[]) =>
      attendanceTrend({ staff, records: data.records, leave: data.leaveDays, days: d, workingDays: data.workingDays, today, cutoffPassed: data.cutoffPassed })
    const trend = build(days.slice(range))
    const rate = attendanceRate(trend)
    const before = attendanceRate(build(days.slice(0, range)).filter((r) => r.onTime + r.late > 0))
    return { trend, rate, rateChange: rate !== null && before !== null ? rate - before : null }
  }, [data, staff, today, range])

  const final = React.useMemo(() => finalReviews(data.reviews), [data.reviews])
  const quality = average(final.map((r) => r.overall))
  const completion = t.total ? Math.round((t.completed / t.total) * 100) : null

  const teamView = team[metric]
  const teamRows = data.metrics
    .flatMap((m) => {
      const value = teamView.of(m)
      return value === null ? [] : [{ name: m.employee.full_name, value }]
    })
    .sort((x, y) => y.value - x.value)

  const pointBars = monthlyBars(data.ledger, 6, settings.timezone).map((b) => ({ ...b, label: monthLabel(b.month) }))
  const ratings = monthly(final, settings.timezone).slice(-6).map((m) => ({ label: monthLabel(m.month), rating: Number(m.score.toFixed(1)) }))

  const offline = Math.max(a.total - a.present - a.onLeave - a.absent, 0)

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi
          label="Present today"
          icon={UserCheck}
          value={`${a.present}/${a.total}`}
          progress={a.total ? (a.present / a.total) * 100 : 0}
          hint={a.workingDay ? `${a.late} late · ${a.onLeave} on leave` : "Not a working day"}
          to="/admin/attendance"
        />
        <Kpi
          label="Attendance rate"
          icon={Percent}
          value={rate === null ? "—" : `${rate}%`}
          progress={rate}
          change={rateChange}
          hint={`Last ${range} days, against the ${range} before`}
        />
        <Kpi
          label="Tasks completed"
          icon={ListChecks}
          value={`${t.completed}/${t.total}`}
          progress={completion}
          hint={t.overdue ? `${t.overdue} overdue` : "Nothing overdue"}
          to="/admin/tasks"
        />
        <Kpi
          label="Average quality"
          icon={Star}
          value={score(quality)}
          progress={quality === null ? null : quality * 20}
          hint={`${final.length} approved reviews`}
          to="/admin/work-reviews"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel
          className="lg:col-span-2"
          title="Attendance trend"
          description={trendView === "people" ? "People per working day." : "Average hours worked by those who checked in."}
          actions={
            <div className="flex flex-wrap gap-2">
              <Segmented label="Show" value={trendView} onChange={setTrendView} options={[{ value: "people", label: "People" }, { value: "hours", label: "Hours" }]} />
              <Segmented label="Date range" value={range} onChange={setRange} options={RANGES.map((r) => ({ value: r, label: `${r}d` }))} />
            </div>
          }
        >
          {trend.length === 0 ? (
            <NoData>No working days in this range.</NoData>
          ) : trendView === "people" ? (
            <Bars key="people" data={trend} config={attendanceConfig} stacked label={`Attendance for the last ${range} days`} />
          ) : (
            <Bars
              key="hours"
              data={trend}
              config={{ hours: { label: "Average hours", color: "var(--viz-1)" } }}
              format={(v) => `${v}h`}
              reference={{ value: settings.work_minutes / 60, label: "Expected" }}
              label={`Average working hours for the last ${range} days`}
            />
          )}
        </Panel>

        <Panel title="Right now" description="Where everyone is today." actions={<CalendarCheck className="size-4 text-muted-foreground" aria-hidden />}>
          <Donut
            config={todayConfig}
            values={{ working: a.working, onBreak: a.onBreak, done: a.present - a.working - a.onBreak, onLeave: a.onLeave, absent: a.absent, notIn: offline }}
            total={a.total}
            caption="employees"
            empty="No active employees yet."
          />
        </Panel>

        <Panel
          title="Tasks"
          description={taskView === "status" ? "All tasks by status." : "Tasks per person, busiest first."}
          actions={<Segmented label="Group tasks" value={taskView} onChange={setTaskView} options={[{ value: "status", label: "Status" }, { value: "people", label: "Person" }]} />}
        >
          {taskView === "status" ? (
            <Donut config={taskConfig} values={t} total={t.total} caption="tasks" empty="No tasks yet." />
          ) : t.total === 0 ? (
            <NoData>No tasks yet.</NoData>
          ) : (
            <RankBars data={workload(staff, data.staffTasks)} config={workloadConfig} label="Tasks per person" />
          )}
        </Panel>

        <Panel
          title="Team comparison"
          description={teamView.note}
          actions={
            <Segmented label="Compare by" value={metric} onChange={setMetric} options={(Object.keys(team) as (keyof typeof team)[]).map((k) => ({ value: k, label: team[k].label }))} />
          }
        >
          {teamRows.length === 0 ? (
            <NoData>Not enough data to compare yet.</NoData>
          ) : (
            <RankBars key={metric} data={teamRows} config={{ value: { label: teamView.label, color: "var(--viz-1)" } }} max={"max" in teamView ? teamView.max : undefined} format={teamView.format} label={teamView.note} />
          )}
        </Panel>

        <Panel
          title="Six-month history"
          description={history === "points" ? "Team points earned and deducted." : "Team average rating out of 5."}
          actions={<Segmented label="History of" value={history} onChange={setHistory} options={[{ value: "points", label: "Points" }, { value: "quality", label: "Quality" }]} />}
        >
          {history === "points" ? (
            <Bars data={pointBars} config={pointsConfig} label="Points per month" />
          ) : ratings.length === 0 ? (
            <NoData>No approved work reviews yet.</NoData>
          ) : (
            <RatingLine data={ratings} />
          )}
        </Panel>
      </div>
    </div>
  )
}
