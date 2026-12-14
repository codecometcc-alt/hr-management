import * as React from "react"
import { ArrowLeft, ListChecks, Pencil } from "lucide-react"
import { Link, useNavigate, useParams } from "react-router"
import { PageHeader } from "@/components/layout/page-header"
import { EmptyState } from "@/components/shared/empty-state"
import { LoadingScreen } from "@/components/shared/loading-screen"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { formatDateTime } from "@/features/attendance/format"
import { useAttendanceSettings } from "@/features/attendance/hooks"
import { useAuth } from "@/features/auth/auth-context"
import { useEmployees } from "@/features/employees/hooks"
import { TaskReviews } from "@/features/reviews/review-views"
import { addComment, attachFile, removeFile } from "@/features/tasks/api"
import { ErrorNote, PriorityBadge, TaskStatusBadge } from "@/features/tasks/badges"
import { DeleteTaskButton } from "@/features/tasks/delete-task-button"
import { FileList } from "@/features/tasks/file-list"
import { useTask } from "@/features/tasks/hooks"
import { activeFiles, isWorkable } from "@/features/tasks/logic"
import { ReviewPanel } from "@/features/tasks/review-panel"
import { TaskFormDialog } from "@/features/tasks/task-form-dialog"
import { TaskHistory } from "@/features/tasks/task-history"
import type { Task, TaskEvent } from "@/features/tasks/types"
import { useAction } from "@/features/tasks/use-action"
import { addTeamComment } from "@/features/team-tasks/api"
import { useTeam } from "@/features/team-tasks/hooks"
import { TeamCard } from "@/features/team-tasks/team-card"
import { TeamReviewPanel } from "@/features/team-tasks/team-review-panel"
import { TeamTaskDialog } from "@/features/team-tasks/team-task-dialog"
import { TeamWorkPanel } from "@/features/team-tasks/team-work-panel"
import { WorkPanel } from "@/features/tasks/work-panel"

export function TaskDetailPage() {
  const { taskId = "" } = useParams()
  const { role } = useAuth()
  const { data, error, loading, reload } = useTask(taskId)
  const back = `/${role}/tasks`

  return (
    <div className="grid gap-4">
      <div>
        <Button variant="ghost" size="sm" render={<Link to={back} />}>
          <ArrowLeft data-icon="inline-start" /> All tasks
        </Button>
      </div>
      {loading && <LoadingScreen label="Loading task…" />}
      {!loading && !data?.task && (
        <EmptyState
          icon={ListChecks}
          title="Task not found"
          description={error ?? "It does not exist or is not yours."}
          action={<Button variant="outline" onClick={reload}>Try again</Button>}
        />
      )}
      {/* Keyed so each task starts with fresh form state. */}
      {data?.task && <Detail key={data.task.id} task={data.task} events={data.events} loadError={error} reload={reload} />}
    </div>
  )
}

function Detail({ task, events, loadError, reload }: { task: Task; events: TaskEvent[]; loadError: string | null; reload: () => void }) {
  const { employee: me } = useAuth()
  const { employees } = useEmployees()
  const { settings } = useAttendanceSettings()
  const navigate = useNavigate()
  const [editing, setEditing] = React.useState(false)
  const [comment, setComment] = React.useState("")
  // Rounds are part of the key so the panels reset after each submission or review.
  const round = events.filter((e) => ["submitted", "approved", "revision_requested"].includes(e.kind)).length
  // `events.length` reloads shared files after an upload or removal.
  const teamState = useTeam(task.id, events.length)
  const team = teamState.data
  const individual = !teamState.loading && !teamState.error && !team
  const { run, busy, error } = useAction(() => {
    reload()
    teamState.reload()
  })
  if (!me) return null

  const admin = me.role === "admin"
  const mine = task.assignee_id === me.id
  const ownPersonal = mine && task.is_personal
  const open = task.status !== "completed"
  const canEdit = open && (admin || (ownPersonal && task.status !== "under_review"))
  const canReference = open && (admin || ownPersonal)
  // The database also refuses tasks that have points history.
  const canDelete = admin || (ownPersonal && open && task.status !== "under_review")
  const byId = admin ? new Map((employees ?? []).map((e) => [e.id, e])) : undefined
  const tz = settings?.timezone
  const references = activeFiles(events, "reference_file")

  return (
    <>
      <PageHeader
        title={task.title}
        description={admin ? (team ? "Team task" : `Assigned to ${byId?.get(task.assignee_id)?.full_name ?? "…"}`) : undefined}
        actions={
          <div className="flex flex-wrap gap-2">
            {canEdit && (
              <Button variant="outline" onClick={() => setEditing(true)} disabled={!settings || teamState.loading}>
                <Pencil data-icon="inline-start" /> Edit
              </Button>
            )}
            {canDelete && (
              <DeleteTaskButton
                taskId={task.id}
                title={task.title}
                teamSize={team?.members.length}
                disabled={teamState.loading}
                onDeleted={() => void navigate(`/${me.role}/tasks`, { replace: true })}
              />
            )}
          </div>
        }
      />
      <ErrorNote>{loadError}</ErrorNote>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <TaskStatusBadge status={task.display_status} />
        <PriorityBadge priority={task.priority} />
        {task.is_personal && <Badge variant="outline">Personal</Badge>}
        <span>Due {formatDateTime(task.due_at, tz)}</span>
        <span className="text-muted-foreground">· {task.progress}% done</span>
        <span className="text-muted-foreground">
          ·{" "}
          {task.awarded_points !== null
            ? `${task.awarded_points} points awarded`
            : task.reward_points > 0
              ? `${task.reward_points} points possible`
              : "No points set"}
        </span>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="grid gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <CardContent className="gap-4">
              <section>
                <h3 className="text-xs text-muted-foreground">Description</h3>
                <p className="break-words whitespace-pre-wrap">{task.description || "—"}</p>
              </section>
              <section>
                <h3 className="text-xs text-muted-foreground">Expected deliverables</h3>
                <p className="break-words whitespace-pre-wrap">{task.deliverables || "—"}</p>
              </section>
              <section className="grid gap-2">
                <h3 className="text-xs text-muted-foreground">Reference files</h3>
                <FileList
                  empty="None."
                  files={references.map((f) => ({
                    path: f.file_path ?? "",
                    name: f.meta?.name ?? "file",
                    onRemove:
                      individual && canReference && (admin || f.actor_id === me.id)
                        ? () => void run(() => removeFile(f.id))
                        : undefined,
                  }))}
                />
                {canReference && (
                  <Input
                    type="file"
                    aria-label="Add reference file"
                    className="py-1.5"
                    disabled={busy}
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      e.target.value = ""
                      if (file)
                        void run(async () => {
                          const ids = team?.members.map((m) => m.task_id) ?? [task.id]
                          for (const id of ids) await attachFile(id, "reference", file)
                        })
                    }}
                  />
                )}
              </section>
            </CardContent>
          </Card>

          {team && <TeamCard team={team} myId={me.id} />}
          <ErrorNote>{teamState.error}</ErrorNote>
          {team && mine && !admin && isWorkable(task) && (
            <TeamWorkPanel key={`work:${round}`} task={task} team={team} myId={me.id} onDone={() => { reload(); teamState.reload() }} />
          )}
          {team && admin && task.status === "under_review" && (
            <TeamReviewPanel key={`review:${round}`} task={task} team={team} events={events} onDone={reload} />
          )}
          {individual && mine && !admin && isWorkable(task) && (
            <WorkPanel key={`work:${round}`} task={task} events={events} onDone={reload} />
          )}
          {individual && admin && task.status === "under_review" && (
            <ReviewPanel key={`review:${round}`} task={task} events={events} onDone={reload} />
          )}
          {!admin && task.status === "under_review" && (
            <p role="status" className="rounded-md bg-warning/10 px-3 py-2 text-sm text-warning">
              Waiting for an admin to review your submission.
            </p>
          )}
          <TaskReviews key={`reviews:${round}`} taskId={task.id} />
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Comments and history</CardTitle>
          </CardHeader>
          <CardContent className="gap-4">
            <form
              className="grid gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                void run(() => (team ? addTeamComment : addComment)(task.id, comment)).then((ok) => ok && setComment(""))
              }}
            >
              <Textarea aria-label="Comment" placeholder="Add a comment" value={comment} maxLength={2000} onChange={(e) => setComment(e.target.value)} />
              <div>
                <Button type="submit" variant="outline" size="sm" disabled={busy || teamState.loading || !comment.trim()}>
                  Add comment
                </Button>
              </div>
            </form>
            <ErrorNote>{error}</ErrorNote>
            <TaskHistory events={events} myId={me.id} timeZone={tz} employees={byId} />
          </CardContent>
        </Card>
      </div>

      {team && (
        <TeamTaskDialog
          open={editing}
          onClose={() => { setEditing(false); reload(); teamState.reload() }}
          task={task}
          team={team}
          employees={employees ?? []}
          timeZone={tz ?? "UTC"}
          onSaved={reload}
        />
      )}
      <TaskFormDialog
        open={editing && individual}
        onClose={() => { setEditing(false); reload() }}
        task={task}
        employees={admin ? (employees ?? []) : undefined}
        timeZone={tz ?? "UTC"}
        onSaved={reload}
      />
    </>
  )
}