import { Badge } from "@/components/ui/badge"
import { priorityLabels, statusLabels } from "@/features/tasks/logic"
import type { DisplayStatus, TaskPriority } from "@/features/tasks/types"

const statusVariant = {
  not_started: "outline",
  in_progress: "secondary",
  under_review: "warning",
  completed: "success",
  needs_revision: "warning",
  overdue: "destructive",
} as const

const priorityVariant = {
  low: "outline",
  medium: "secondary",
  high: "warning",
  critical: "destructive",
} as const

export function TaskStatusBadge({ status }: { status: DisplayStatus }) {
  return <Badge variant={statusVariant[status]}>{statusLabels[status]}</Badge>
}

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  return (
    <Badge variant={priorityVariant[priority]}>{priorityLabels[priority]}</Badge>
  )
}

export function ErrorNote({ children }: { children: string | null }) {
  if (!children) return null
  return (
    <p
      role="alert"
      className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
    >
      {children}
    </p>
  )
}