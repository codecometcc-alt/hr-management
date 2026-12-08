import { formatDateTime } from "@/features/attendance/format"
import type { Employee } from "@/features/employees/types"
import { FileList } from "@/features/tasks/file-list"
import type { TaskEvent } from "@/features/tasks/types"

type Props = {
  events: TaskEvent[]
  myId: string
  timeZone?: string
  /** Admin view only: employees cannot read other people's records. */
  employees?: Map<string, Employee>
}

function describe(e: TaskEvent) {
  const m = e.meta ?? {}
  switch (e.kind) {
    case "created":
      return "created the task"
    case "edited":
      return `edited ${Object.keys(m.changes ?? {}).join(", ")}`
    case "progress":
      return m.from === m.to ? `set progress to ${m.to}%` : `moved progress from ${m.from}% to ${m.to}%`
    case "comment":
      return "commented"
    case "reference_file":
      return `added a reference file: ${m.name}`
    case "work_file":
      return `attached work: ${m.name}`
    case "file_removed":
      return `removed a file: ${m.name}`
    case "submitted":
      return `submitted for review (round ${m.round})`
    case "approved":
      return `approved the task and awarded ${m.points} points`
    case "revision_requested":
      return "requested a revision"
    default:
      return e.kind
  }
}

/** Everything that has happened, newest first. Entries are never changed. */
export function TaskHistory({ events, myId, timeZone, employees }: Props) {
  const who = (e: TaskEvent) =>
    e.actor_id === myId
      ? "You"
      : (employees?.get(e.actor_id)?.full_name ?? (e.meta?.by === "admin" ? "Admin" : "Employee"))
  return (
    <ol className="grid gap-3">
      {[...events].reverse().map((e) => (
        <li key={e.id} className="border-l-2 pl-3">
          <p className="text-sm">
            <span className="font-medium">{who(e)}</span> {describe(e)}
          </p>
          {e.note && <p className="mt-1 text-sm break-words whitespace-pre-wrap">{e.note}</p>}
          {e.kind === "submitted" && <FileList files={e.meta?.files ?? []} />}
          <p className="text-xs text-muted-foreground">{formatDateTime(e.created_at, timeZone)}</p>
        </li>
      ))}
    </ol>
  )
}