import type { PostgrestError } from "@supabase/supabase-js"
import { ApiError } from "@/features/employees/api"
import { MAX_FILE_BYTES, storagePath } from "@/features/tasks/logic"
import type { Task, TaskEvent, TaskInput } from "@/features/tasks/types"
import { supabase } from "@/lib/supabase"

export const TASK_BUCKET = "task-files"
const BATCH = 1000

/** Business-rule errors are raised as P0001 with a readable message. */
function toApiError(error: PostgrestError, fallback: string) {
  if (error.code === "P0001" && error.hint)
    return new ApiError(error.message, {}, error.hint)
  if (/failed to fetch|network/i.test(error.message))
    return new ApiError(
      "Could not reach the server. Check your connection and try again."
    )
  return new ApiError(fallback)
}

async function rpc<T = void>(
  fn: string,
  args: Record<string, unknown>,
  fallback: string
) {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw toApiError(error, fallback)
  return data as T
}

// ---- reads (row-level security decides what comes back) ----------------------

export async function listTasks(assigneeId?: string): Promise<Task[]> {
  const all: Task[] = []
  // The API returns at most 1000 rows per request, so read until a short page.
  for (let from = 0; ; from += BATCH) {
    let query = supabase
      .from("task_overview")
      .select("*")
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, from + BATCH - 1)
    if (assigneeId) query = query.eq("assignee_id", assigneeId)
    const { data, error } = await query
    if (error) throw toApiError(error, "Could not load tasks.")
    all.push(...(data as Task[]))
    if (data.length < BATCH) return all
  }
}

export async function getTask(id: string) {
  const [task, events] = await Promise.all([
    supabase.from("task_overview").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("task_events")
      .select("*")
      .eq("task_id", id)
      .order("id", { ascending: true }),
  ])
  if (task.error) throw toApiError(task.error, "Could not load the task.")
  if (events.error)
    throw toApiError(events.error, "Could not load the task history.")
  return {
    task: task.data as Task | null,
    events: events.data as TaskEvent[],
  }
}

// ---- actions -----------------------------------------------------------------

export const saveTask = (input: TaskInput) =>
  rpc<string>(
    "task_save",
    {
      p_id: input.id,
      p_assignee: input.assigneeId,
      p_title: input.title,
      p_description: input.description,
      p_deliverables: input.deliverables,
      p_priority: input.priority,
      p_due: input.due,
      p_reward: input.rewardPoints,
    },
    "Could not save the task."
  )

export const setProgress = (taskId: string, progress: number) =>
  rpc(
    "task_set_progress",
    { p_task: taskId, p_progress: progress },
    "Could not update the progress."
  )

export const addComment = (taskId: string, note: string) =>
  rpc(
    "task_add_comment",
    { p_task: taskId, p_note: note },
    "Could not add the comment."
  )

export const submitTask = (taskId: string, note: string) =>
  rpc(
    "task_submit",
    { p_task: taskId, p_note: note },
    "Could not submit the task."
  )

export const reviewTask = (input: {
  taskId: string
  submissionId: number | null
  approve: boolean
  note: string
  points: number | null
}) =>
  rpc(
    "task_review",
    {
      p_task: input.taskId,
      p_submission: input.submissionId,
      p_approve: input.approve,
      p_note: input.note,
      p_points: input.points,
    },
    "Could not save the review."
  )

export const removeFile = (eventId: number) =>
  rpc("task_remove_file", { p_event: eventId }, "Could not remove the file.")

export async function attachFile(
  taskId: string,
  kind: "reference" | "work",
  file: File
) {
  if (file.size > MAX_FILE_BYTES)
    throw new ApiError(`${file.name} is larger than 10 MB.`)
  const path = storagePath(taskId, file.name, crypto.randomUUID())
  const { error } = await supabase.storage
    .from(TASK_BUCKET)
    .upload(path, file, { contentType: file.type || undefined })
  if (error) throw new ApiError(`${file.name} could not be uploaded.`)
  await rpc(
    "task_add_file",
    { p_task: taskId, p_kind: kind, p_path: path, p_name: file.name },
    "Could not attach the file."
  )
}

/** A short-lived link that downloads under the original file name. */
export async function getFileUrl(path: string, name: string) {
  const { data, error } = await supabase.storage
    .from(TASK_BUCKET)
    .createSignedUrl(path, 60, { download: name })
  if (error || !data) throw new ApiError("Could not open the file.")
  return data.signedUrl
}