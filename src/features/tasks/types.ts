/** `assignee_id`, `created_by` and `actor_id` are all `employees.id`. */

export type TaskPriority = "low" | "medium" | "high" | "critical"

/** What is stored. "Overdue" is calculated from the deadline. */
export type TaskStatus =
  | "not_started"
  | "in_progress"
  | "under_review"
  | "completed"
  | "needs_revision"

export type DisplayStatus = TaskStatus | "overdue"

/** A row of the `task_overview` view. */
export type Task = {
  id: string
  assignee_id: string
  created_by: string
  title: string
  description: string
  deliverables: string
  priority: TaskPriority
  due_at: string
  reward_points: number
  awarded_points: number | null
  progress: number
  status: TaskStatus
  created_at: string
  is_personal: boolean
  is_overdue: boolean
  display_status: DisplayStatus
  submitted_at: string | null
  submitted_late: boolean
}

export type TaskFile = { path: string; name: string }

export type TaskEventKind =
  | "created"
  | "edited"
  | "progress"
  | "comment"
  | "reference_file"
  | "work_file"
  | "file_removed"
  | "submitted"
  | "approved"
  | "revision_requested"

export type TaskEvent = {
  id: number
  task_id: string
  actor_id: string
  kind: TaskEventKind
  note: string | null
  file_path: string | null
  meta: {
    by?: "admin" | "employee"
    name?: string
    from?: number
    to?: number
    points?: number
    round?: number
    event_id?: number
    submission_id?: number
    files?: TaskFile[]
    changes?: Record<string, { from: unknown; to: unknown }>
  } | null
  created_at: string
}

export type TaskInput = {
  id: string | null
  assigneeId: string | null
  title: string
  description: string
  deliverables: string
  priority: TaskPriority
  /** Wall-clock `YYYY-MM-DDTHH:mm` in the company time zone. */
  due: string
  rewardPoints: number
}