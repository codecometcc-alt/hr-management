import type {
  DisplayStatus,
  Task,
  TaskEvent,
  TaskPriority,
} from "@/features/tasks/types"

export const statusLabels: Record<DisplayStatus, string> = {
  not_started: "Not Started",
  in_progress: "In Progress",
  under_review: "Under Review",
  completed: "Completed",
  needs_revision: "Needs Revision",
  overdue: "Overdue",
}

export const priorityLabels: Record<TaskPriority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
}

export const MAX_FILE_BYTES = 10 * 1024 * 1024

export type Bucket =
  | "all"
  | "assigned"
  | "in_progress"
  | "under_review"
  | "completed"
  | "overdue"
  | "not_started"
  | "needs_revision"

/** One definition shared by the dashboard numbers and the filters. */
export function inBucket(task: Task, bucket: Bucket) {
  if (bucket === "all") return true
  if (bucket === "assigned")
    return !task.is_personal && task.status !== "completed"
  return task.display_status === bucket
}

/** The assignee can still work on it (change progress, attach, submit). */
export function isWorkable(task: Pick<Task, "status">) {
  return task.status !== "under_review" && task.status !== "completed"
}

/** Open work first by deadline; completed tasks last, newest first. */
export function sortTasks(tasks: Task[]) {
  return [...tasks].sort((a, b) => {
    const done =
      Number(a.status === "completed") - Number(b.status === "completed")
    if (done !== 0) return done
    const byDue = Date.parse(a.due_at) - Date.parse(b.due_at)
    return a.status === "completed" ? -byDue : byDue
  })
}

/** Attachments that have not been withdrawn. */
export function activeFiles(
  events: TaskEvent[],
  kind: "reference_file" | "work_file"
) {
  const removed = new Set(
    events.filter((e) => e.kind === "file_removed").map((e) => e.meta?.event_id)
  )
  return events.filter((e) => e.kind === kind && !removed.has(e.id))
}

export function latestSubmission(events: TaskEvent[]) {
  return events
    .filter((e) => e.kind === "submitted")
    .reduce<TaskEvent | null>(
      (best, e) => (!best || e.id > best.id ? e : best),
      null
    )
}

/** Work files attached since the last submission: what the next one will include. */
export function pendingWorkFiles(events: TaskEvent[]) {
  const last = latestSubmission(events)?.id ?? 0
  return activeFiles(events, "work_file").filter((e) => e.id > last)
}

/** A storage-safe object key. The original name is kept in the history entry. */
export function storagePath(taskId: string, fileName: string, unique: string) {
  const safe = fileName.replace(/[^A-Za-z0-9._-]+/g, "_").slice(-80) || "file"
  return `${taskId}/${unique}-${safe}`
}