import { Link } from "react-router"
import { CalendarOff, ClipboardList, ListChecks, Star, Trophy, Wallet } from "lucide-react"
import { StatCard } from "@/components/shared/stat-card"
import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { formatDateTime, formatDuration, formatTime, getPhase, liveTotals } from "@/features/attendance/format"
import { useAttendanceSettings, useMyAttendance, useNow } from "@/features/attendance/hooks"
import { phaseLabel } from "@/features/attendance/today-panel"
import { useAuth } from "@/features/auth/auth-context"
import { QualityTrend } from "@/features/dashboard/charts"
import type { Employee } from "@/features/employees/types"
import { useLeaveSummary } from "@/features/leaves/hooks"
import { fmtDays } from "@/features/leaves/logic"
import { loadLedgerFresh } from "@/features/points/api"
import { monthOf, signed, summarize } from "@/features/points/logic"
import { MonthlyChart } from "@/features/points/summary"
import { listReviews } from "@/features/reviews/api"
import { average, finalReviews, score } from "@/features/reviews/logic"
import { ErrorNote, TaskStatusBadge } from "@/features/tasks/badges"
import { useResource, useTasks } from "@/features/tasks/hooks"
import { inBucket, sortTasks } from "@/features/tasks/logic"

const year = new Date().getFullYear()

export function EmployeeDashboard() {
  const { employee } = useAuth()
  if (!employee) return null
  return <Dashboard employee={employee} />
}

function Dashboard({ employee }: { employee: Employee }) {
  const my = useMyAttendance()
  const { settings } = useAttendanceSettings()
  const tasks = useTasks(employee.id)
  const reviews = useResource(`dash:reviews:${employee.id}`, () => listReviews({ employeeId: employee.id }))
  const ledger = useResource(`points-ledger:${employee.id}`, () => loadLedgerFresh(employee.id))
  const leave = useLeaveSummary(employee.id, year)

  const tz = settings?.timezone ?? my.state?.settings.timezone
  const now = useNow(Boolean(my.state?.attendance?.is_open))
  const state = my.state
  const live = state ? liveTotals(state, my.receivedAt, now) : null
  const label = state ? phaseLabel[getPhase(state)] : null
  const a = state?.attendance ?? null
  const allowance = a?.break_allowance_seconds ?? (state ? state.settings.break_allowance_minutes * 60 : 0)

  const open = sortTasks((tasks.data ?? []).filter((t) => t.status !== "completed"))
  const assigned = (tasks.data ?? []).filter((t) => inBucket(t, "assigned")).length

  const totals = ledger.data ? summarize(ledger.data, tz) : null
  const monthPoints = totals ? (totals.months[monthOf(new Date().toISOString(), tz)] ?? 0) : undefined

  const final = reviews.data ? finalReviews(reviews.data) : []
  const quality = average(final.map((r) => r.overall))
  const feedback = (reviews.data ?? [])
    .filter((r) => r.note || r.positive || r.mistakes || r.improvements || r.suggestions)
    .slice(0, 3)

  const s = leave.data
  const available = s ? Math.max(s.remaining - s.pending_days, 0) : undefined
  const error = my.error ?? tasks.error ?? reviews.error ?? ledger.error ?? leave.error

  return (
    <div className="grid gap-6">
      <ErrorNote>{error}</ErrorNote>

      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2">
            Today {label && <Badge variant={label.variant}>{label.text}</Badge>}
          </CardTitle>
          <CardDescription>Your attendance and breaks for today.</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <dt className="text-xs text-muted-foreground">Checked in</dt>
              <dd className="text-lg font-semibold tabular-nums">{formatTime(a?.check_in_at, tz)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Checked out</dt>
              <dd className="text-lg font-semibold tabular-nums">{formatTime(a?.check_out_at, tz)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Working hours</dt>
              <dd className="text-lg font-semibold tabular-nums">{live ? formatDuration(live.workSeconds) : "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Break</dt>
              <dd className="text-lg font-semibold tabular-nums">{live ? formatDuration(live.breakSeconds) : "—"}</dd>
              <dd className="text-xs text-muted-foreground">Allowed {formatDuration(allowance)}</dd>
            </div>
          </dl>
          <div>
            <Link to="/employee/attendance" className={buttonVariants({ variant: "outline" })}>
              Check in, take a break or check out
            </Link>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Assigned tasks" icon={ListChecks} value={tasks.data ? assigned : undefined} hint="Open, set by admin" />
        <StatCard label="Pending tasks" icon={ClipboardList} value={tasks.data ? open.length : undefined} hint="Not completed yet" />
        <StatCard label="Current points" icon={Wallet} value={totals?.balance} />
        <StatCard label="Points this month" icon={Trophy} value={monthPoints === undefined ? undefined : signed(monthPoints)} />
        <StatCard label="Average quality" icon={Star} value={reviews.data ? score(quality) : undefined} hint={reviews.data ? `${final.length} approved reviews` : undefined} />
        <StatCard
          label="Leave balance"
          icon={CalendarOff}
          value={available === undefined ? undefined : fmtDays(available)}
          hint={s ? `of ${fmtDays(s.allocated)} days in ${year}` : undefined}
        />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Pending tasks</CardTitle>
            <CardDescription>Soonest deadline first.</CardDescription>
          </CardHeader>
          <CardContent>
            {open.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing pending. Nice work.</p>
            ) : (
              <ul className="grid gap-3">
                {open.slice(0, 5).map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <Link to={`/employee/tasks/${t.id}`} className="block truncate text-sm font-medium hover:underline">
                        {t.title}
                      </Link>
                      <span className="text-xs text-muted-foreground">Due {formatDateTime(t.due_at, tz)}</span>
                    </div>
                    <TaskStatusBadge status={t.display_status} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent feedback</CardTitle>
            <CardDescription>From your latest work reviews.</CardDescription>
          </CardHeader>
          <CardContent>
            {feedback.length === 0 ? (
              <p className="text-sm text-muted-foreground">No feedback yet.</p>
            ) : (
              <ul className="grid gap-4">
                {feedback.map((r) => (
                  <li key={r.id} className="grid gap-1 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link to={`/employee/tasks/${r.task_id}`} className="font-medium hover:underline">
                        {r.tasks?.title ?? "Task"}
                      </Link>
                      <Badge variant={r.decision === "approved" ? "success" : "warning"}>
                        {r.decision === "approved" ? score(r.overall === null ? null : Number(r.overall)) : "Revision requested"}
                      </Badge>
                    </div>
                    {r.note && <p className="break-words whitespace-pre-wrap">{r.note}</p>}
                    {r.positive && <p className="break-words whitespace-pre-wrap"><b className="font-medium">Went well:</b> {r.positive}</p>}
                    {r.improvements && <p className="break-words whitespace-pre-wrap"><b className="font-medium">To improve:</b> {r.improvements}</p>}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <QualityTrend rows={final} timeZone={tz} />
        {ledger.data && <MonthlyChart entries={ledger.data} timeZone={tz} />}
      </div>
    </div>
  )
}