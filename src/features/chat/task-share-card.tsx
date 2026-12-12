import { ClipboardList, UserRound } from "lucide-react"
import { Link } from "react-router"
import { formatDateTime } from "@/features/attendance/format"
import { PriorityBadge, TaskStatusBadge } from "@/features/tasks/badges"
import { taskOwnerLabel } from "./logic"
import type { TaskCard } from "./types"

type Props = { title: string; card: TaskCard | null; me: string; href?: string }

export function TaskShareCard({ title, card, me, href }: Props) {
  return (
    <div className="w-64 max-w-full rounded-lg bg-background p-2.5 text-foreground">
      <p className="flex items-start gap-2 font-semibold">
        <ClipboardList className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden />
        <span className="wrap-anywhere">{title}</span>
      </p>
      {card && (
        <>
          <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium">
            <UserRound className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            <span className="truncate">{taskOwnerLabel(card.assignee_id, card.assignee_name, me)}</span>
          </p>
          <p className="mt-2 flex flex-wrap gap-1.5">
            <TaskStatusBadge status={card.status} />
            <PriorityBadge priority={card.priority} />
          </p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Progress" aria-valuenow={card.progress} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-emerald-600" style={{ width: `${card.progress}%` }} />
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">
            {card.is_personal ? "Personal task" : "Assigned task"} · {card.progress}% · due {formatDateTime(card.due_at)}
          </p>
        </>
      )}
      {href && (
        <Link to={href} className="mt-2 block rounded-md border py-1 text-center text-xs font-medium hover:bg-muted">
          Open task
        </Link>
      )}
    </div>
  )
}