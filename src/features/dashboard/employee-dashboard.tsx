import { Link } from "react-router"
import { AlertTriangle } from "lucide-react"
import { EmptyState } from "@/components/shared/empty-state"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { formatDateTime, formatDuration, formatTime, getPhase, liveTotals } from "@/features/attendance/format"
import { useNow } from "@/features/attendance/hooks"
import { phaseLabel } from "@/features/attendance/today-panel"
import { useAuth } from "@/features/auth/auth-context"
import { EmployeeCharts } from "@/features/dashboard/employee-charts"
import { useEmployeeDashboard } from "@/features/dashboard/hooks"
import { DashboardSkeleton, Freshness } from "@/features/dashboard/widgets"
import type { Employee } from "@/features/employees/types"
import { score } from "@/features/reviews/logic"
import { ErrorNote, TaskStatusBadge } from "@/features/tasks/badges"
import { sortTasks } from "@/features/tasks/logic"

export function EmployeeDashboard() {
  const { employee } = useAuth()
  if (!employee) return null
  return <Dashboard employee={employee} />
}

function Dashboard({ employee }: { employee: Employee }) {
  const dash = useEmployeeDashboard(employee.id)
  const { my, attendance, tasks, reviews, ledger, leave } = dash

  const tz = dash.settings?.timezone ?? my?.state.settings.timezone
  const now = useNow(Boolean(my?.state.attendance?.is_open))

  if (!my || !dash.settings || !attendance || !tasks || !reviews || !ledger || !leave)
    return dash.error ? (
      <EmptyState
        icon={AlertTriangle}
        title="Could not load the dashboard"
        description={dash.error}
        action={<Button variant="outline" onClick={dash.reload}>Try again</Button>}
      />
    ) : (
      <DashboardSkeleton />
    )

  const state = my.state
  const live = liveTotals(state, my.receivedAt, now)
  const label = phaseLabel[getPhase(state)]
  const a = state.attendance
  const allowance = a?.break_allowance_seconds ?? state.settings.break_allowance_minutes * 60

  const open = sortTasks(tasks.filter((t) => t.status !== "completed"))
  const feedback = reviews
    .filter((r) => r.note || r.positive || r.mistakes || r.improvements || r.suggestions)
    .slice(0, 3)

  return (
    <div className="grid gap-6">
      <ErrorNote>{dash.error}</ErrorNote>
      <div className="-mb-3 flex justify-end">
        <Freshness updatedAt={dash.updatedAt} fetching={dash.fetching} onRefresh={dash.reload} />
      </div>
      <EmployeeCharts
        records={attendance}
        tasks={tasks}
        reviews={reviews}
        ledger={ledger}
        leave={leave}
        year={dash.year}
        settings={dash.settings}
      />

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

    </div>
  )
}
