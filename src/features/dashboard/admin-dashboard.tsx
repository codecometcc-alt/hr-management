import * as React from "react"
import { Link } from "react-router"
import {
  AlertTriangle,
  Briefcase,
  CalendarCheck,
  CalendarOff,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Coffee,
  ListChecks,
  UserX,
  Users,
} from "lucide-react"
import { EmptyState } from "@/components/shared/empty-state"
import { LoadingScreen } from "@/components/shared/loading-screen"
import { StatCard } from "@/components/shared/stat-card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { useAdminDashboard } from "@/features/dashboard/hooks"
import { EmployeeAvatar } from "@/features/employees/employee-avatar"
import type { Employee } from "@/features/employees/types"
import { score } from "@/features/reviews/logic"
import { ErrorNote } from "@/features/tasks/badges"
import { formatDate } from "@/lib/format"
import { cn } from "@/lib/utils"

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-3">
      <div>
        <h2 className="text-base font-semibold">{title}</h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  )
}

function PersonRow({ employee, value, hint }: { employee: Employee; value?: string; hint?: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3">
      <EmployeeAvatar employee={employee} size="sm" />
      <div className="min-w-0 flex-1">
        <Link to={`/admin/employees/${employee.id}`} className="block truncate text-sm font-medium hover:underline">
          {employee.full_name}
        </Link>
        {hint && <div className="text-xs text-muted-foreground">{hint}</div>}
      </div>
      {value && <span className="shrink-0 text-sm font-semibold tabular-nums">{value}</span>}
    </li>
  )
}

function ListCard({
  title,
  description,
  empty,
  rows,
}: {
  title: string
  description: string
  empty: string
  rows: React.ReactNode[]
}) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? <p className="text-sm text-muted-foreground">{empty}</p> : <ul className="grid gap-3">{rows}</ul>}
      </CardContent>
    </Card>
  )
}

export function AdminDashboard() {
  const { data, error, reload } = useAdminDashboard()

  if (!data)
    return error ? (
      <EmptyState
        icon={AlertTriangle}
        title="Could not load the dashboard"
        description={error}
        action={<Button variant="outline" onClick={reload}>Try again</Button>}
      />
    ) : (
      <LoadingScreen label="Loading dashboard…" />
    )

  const { attendance: a, tasks: t, ranks, people, issues, today, settings } = data
  const absentHint = !a.workingDay
    ? "Not a working day"
    : a.notYetIn > 0
      ? `${a.notYetIn} not in yet · counted absent after ${settings.expected_start_time.slice(0, 5)} + ${settings.late_grace_minutes} min`
      : "No check-in and no leave"

  const pending = [
    { label: "Awaiting quality review", count: t.under_review, to: "/admin/work-reviews" },
    { label: "Tasks needing revision", count: t.needs_revision, to: "/admin/tasks" },
    { label: "Pending leave requests", count: data.pendingLeaves, to: "/admin/leaves" },
    { label: "Attendance issues", count: issues.length, to: "/admin/attendance" },
  ]

  return (
    <div className="grid gap-8">
      <ErrorNote>{error}</ErrorNote>

      <Section title="Attendance today" description={`${formatDate(today)} · ${settings.timezone}`}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <StatCard label="Total employees" icon={Users} value={a.total} hint="Active staff" />
          <StatCard label="Present" icon={CalendarCheck} value={a.present} hint="Checked in today" />
          <StatCard label="Absent" icon={UserX} value={a.absent} hint={absentHint} />
          <StatCard label="On approved leave" icon={CalendarOff} value={a.onLeave} hint="Not counted as absent" />
          <StatCard label="Currently working" icon={Briefcase} value={a.working} hint="Checked in, not on break" />
          <StatCard label="On break" icon={Coffee} value={a.onBreak} hint="Running or paused" />
          <StatCard label="Late arrivals" icon={Clock} value={a.late} hint="Today" />
        </div>
      </Section>

      <Section title="Tasks">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <StatCard label="Total tasks" icon={ListChecks} value={t.total} hint={`${t.assigned} open, set by admin`} />
          <StatCard label="Completed" icon={CheckCircle2} value={t.completed} />
          <StatCard label="In progress" icon={ClipboardList} value={t.in_progress} />
          <StatCard label="Overdue" icon={AlertTriangle} value={t.overdue} hint="Past deadline" />
          <StatCard label="Awaiting review" icon={ClipboardCheck} value={t.under_review} />
        </div>
      </Section>

      <Section title="Pending actions" description="Things that need an admin.">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {pending.map((p) => (
            <Link
              key={p.label}
              to={p.to}
              className="rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <Card size="sm" className="h-full transition-colors hover:bg-muted/40">
                <CardHeader>
                  <CardDescription>{p.label}</CardDescription>
                </CardHeader>
                <CardContent>
                  <p className={cn("text-2xl font-semibold tabular-nums", p.count > 0 && "text-warning")}>{p.count}</p>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
        {issues.length > 0 && (
          <Card size="sm">
            <CardHeader>
              <CardTitle>Attendance issues</CardTitle>
              <CardDescription>Unclosed sessions need a correction from the Attendance page.</CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="grid gap-3">
                {issues.slice(0, 5).map((i) => {
                  const person = people.get(i.employeeId)
                  return person ? <PersonRow key={i.id} employee={person} hint={i.text} /> : null
                })}
              </ul>
              {issues.length > 5 && <p className="text-xs text-muted-foreground">And {issues.length - 5} more on the Attendance page.</p>}
            </CardContent>
          </Card>
        )}
      </Section>

      <Section title="Performance" description="From approved work reviews, task deadlines and this month's points.">
        <div className="grid gap-3 lg:grid-cols-2">
          <ListCard
            title="Highest performing"
            description="Most points this month."
            empty="No points awarded this month yet."
            rows={ranks.topPerformers.map((m) => (
              <PersonRow
                key={m.employee.id}
                employee={m.employee}
                value={`${m.monthPoints} pts`}
                hint={m.quality !== null ? `Quality ${score(m.quality)}` : undefined}
              />
            ))}
          />
          <ListCard
            title="Highest average quality"
            description="Approved reviews, all time."
            empty="No approved reviews yet."
            rows={ranks.bestQuality.map((m) => (
              <PersonRow key={m.employee.id} employee={m.employee} value={score(m.quality)} hint={`${m.reviews} reviews`} />
            ))}
          />
          <ListCard
            title="Declining quality"
            description="Latest month is well below the one before."
            empty="No one is declining."
            rows={ranks.declining.map((m) => (
              <PersonRow
                key={m.employee.id}
                employee={m.employee}
                value={m.trend ? `${m.trend.change.toFixed(1)}` : undefined}
                hint={m.trend ? `${score(m.trend.previous)} → ${score(m.trend.latest)}` : undefined}
              />
            ))}
          />
          <ListCard
            title="Low task completion"
            description="Share of due tasks completed."
            empty="Everyone is keeping up."
            rows={ranks.lowCompletion.map((m) => (
              <PersonRow
                key={m.employee.id}
                employee={m.employee}
                value={`${Math.round((m.completion ?? 0) * 100)}%`}
                hint={`${m.dueTasks} tasks due${m.overdue ? `, ${m.overdue} overdue` : ""}`}
              />
            ))}
          />
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Needs attention</CardTitle>
            <CardDescription>Anyone flagged above, plus low quality, overdue work, repeated lateness or negative points.</CardDescription>
          </CardHeader>
          <CardContent>
            {ranks.attention.length === 0 ? (
              <p className="text-sm text-muted-foreground">No one needs attention right now.</p>
            ) : (
              <ul className="grid gap-4">
                {ranks.attention.map((m) => (
                  <PersonRow
                    key={m.employee.id}
                    employee={m.employee}
                    hint={
                      <span className="mt-1 flex flex-wrap gap-1">
                        {m.reasons.map((r) => (
                          <Badge key={r} variant="warning">{r}</Badge>
                        ))}
                      </span>
                    }
                  />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </Section>
    </div>
  )
}