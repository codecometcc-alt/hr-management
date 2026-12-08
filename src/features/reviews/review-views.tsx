import { Link } from "react-router"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { formatDateTime } from "@/features/attendance/format"
import { useAttendanceSettings } from "@/features/attendance/hooks"
import { listReviews, type Review } from "@/features/reviews/api"
import { average, criteria, monthly, score } from "@/features/reviews/logic"
import { ErrorNote } from "@/features/tasks/badges"
import { useResource } from "@/features/tasks/hooks"

const feedbackLabels = [
  ["note", "Summary"], ["positive", "What went well"], ["mistakes", "Mistakes"],
  ["improvements", "To improve"], ["suggestions", "Suggestions"],
] as const

function ReviewCard({ review: r, basePath }: { review: Review; basePath?: string }) {
  const { settings } = useAttendanceSettings()
  return (
    <article className="grid gap-2 rounded-md border p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={r.decision === "approved" ? "success" : "warning"}>
          {r.decision === "approved" ? "Approved" : "Revision requested"}
        </Badge>
        <span className="font-medium">{score(r.overall)}</span>
        {basePath && <Link className="underline" to={`${basePath}/${r.task_id}`}>{r.tasks?.title}</Link>}
        <span className="text-xs text-muted-foreground">{formatDateTime(r.created_at, settings?.timezone)}</span>
      </div>
      {r.overall !== null && (
        <dl className="grid grid-cols-2 gap-x-4 sm:grid-cols-3">
          {criteria.map((c) => (
            <div key={c.key} className="flex justify-between gap-2">
              <dt className="text-muted-foreground">{c.label}</dt>
              <dd>{r[c.key] === null ? "N/A" : `${r[c.key]}/5`}</dd>
            </div>
          ))}
        </dl>
      )}
      {feedbackLabels.map(([key, label]) => r[key] && (
        <p key={key} className="break-words whitespace-pre-wrap"><b className="font-medium">{label}:</b> {r[key]}</p>
      ))}
    </article>
  )
}

export function TaskReviews({ taskId }: { taskId: string }) {
  const { data, error } = useResource(`reviews:task:${taskId}`, () => listReviews({ taskId }))
  if (error) return <ErrorNote>{error}</ErrorNote>
  if (!data?.length) return null
  return <div className="grid gap-2">{data.map((r) => <ReviewCard key={r.id} review={r} />)}</div>
}

function List({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

/** Analytics use final (approved) ratings; history also shows revision rounds. */
export function QualityDashboard({ employeeId, basePath }: { employeeId?: string; basePath: string }) {
  const { settings } = useAttendanceSettings()
  const { data, error, loading } = useResource(`reviews:${employeeId ?? "all"}`, () => listReviews({ employeeId }))
  if (loading) return <p className="text-sm text-muted-foreground">Loading reviews…</p>
  if (!data) return <ErrorNote>{error}</ErrorNote>
  if (!data.length) return <p className="text-sm text-muted-foreground">No work reviews yet.</p>

  const final = data.flatMap((r) =>
    r.decision === "approved" && r.overall !== null ? [{ ...r, overall: Number(r.overall) }] : [])
  const months = monthly(final, settings?.timezone)
  const ranked = [...final].sort((a, b) => b.overall - a.overall)
  const rows = (list: typeof ranked) => list.map((r) => (
    <Link key={r.id} to={`${basePath}/${r.task_id}`} className="flex justify-between gap-2 hover:underline">
      <span className="truncate">{r.tasks?.title}</span><span>{score(r.overall)}</span>
    </Link>
  ))

  return (
    <div className="grid gap-4">
      <p className="text-sm">
        Average quality <b className="text-2xl">{score(average(final.map((r) => r.overall)))}</b> from {final.length} approved tasks
      </p>
      <List title="Monthly quality score">
        {months.slice(-6).map((m) => (
          <div key={m.month} className="grid grid-cols-[5rem_1fr_6rem] items-center gap-2">
            <span>{m.month}</span>
            <span className="h-2 rounded bg-muted"><span className="block h-2 rounded bg-primary" style={{ width: `${m.score * 20}%` }} /></span>
            <span className="text-right">{score(m.score)} ({m.count})</span>
          </div>
        ))}
      </List>
      <div className="grid gap-4 lg:grid-cols-2">
        <List title="Highest-rated tasks">{rows(ranked.slice(0, 3))}</List>
        <List title="Lowest-rated tasks">{rows(ranked.slice(-3).reverse())}</List>
      </div>
      <List title="Review history">
        {data.map((r) => <ReviewCard key={r.id} review={r} basePath={basePath} />)}
      </List>
    </div>
  )
}