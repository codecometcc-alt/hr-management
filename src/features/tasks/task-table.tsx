import { ListChecks } from "lucide-react"
import { Link } from "react-router"
import { EmptyState } from "@/components/shared/empty-state"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { formatDateTime } from "@/features/attendance/format"
import type { Employee } from "@/features/employees/types"
import { PriorityBadge, TaskStatusBadge } from "@/features/tasks/badges"
import type { Task } from "@/features/tasks/types"
import { useTeamTaskIds } from "@/features/team-tasks/hooks"

type Props = {
  tasks: Task[]
  /** `/admin/tasks` or `/employee/tasks`. */
  basePath: string
  timeZone?: string
  /** Pass to show an Assignee column (admin view). */
  employees?: Map<string, Employee>
}

export function TaskTable({ tasks, basePath, timeZone, employees }: Props) {
  const teamIds = useTeamTaskIds().data
  if (tasks.length === 0)
    return (
      <EmptyState
        icon={ListChecks}
        title="No tasks"
        description="Nothing matches this view."
      />
    )
  return (
    <Card className="p-0">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Task</TableHead>
            {employees && <TableHead>Assignee</TableHead>}
            <TableHead>Status</TableHead>
            <TableHead className="hidden sm:table-cell">Priority</TableHead>
            <TableHead>Deadline</TableHead>
            <TableHead className="hidden md:table-cell">Progress</TableHead>
            <TableHead className="hidden lg:table-cell">Points</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {tasks.map((t) => (
            <TableRow key={t.id}>
              <TableCell className="max-w-72 whitespace-normal">
                <Link
                  to={`${basePath}/${t.id}`}
                  className="font-medium underline-offset-4 hover:underline"
                >
                  {t.title}
                </Link>
                {teamIds?.has(t.id) && (
                  <Badge variant="outline" className="ml-2">
                    Team
                  </Badge>
                )}
                {t.is_personal && (
                  <Badge variant="outline" className="ml-2">
                    Personal
                  </Badge>
                )}
              </TableCell>
              {employees && (
                <TableCell>
                  {employees.get(t.assignee_id)?.full_name ?? "—"}
                </TableCell>
              )}
              <TableCell>
                <TaskStatusBadge status={t.display_status} />
              </TableCell>
              <TableCell className="hidden sm:table-cell">
                <PriorityBadge priority={t.priority} />
              </TableCell>
              <TableCell className="tabular-nums">
                {formatDateTime(t.due_at, timeZone)}
              </TableCell>
              <TableCell className="hidden tabular-nums md:table-cell">
                {t.progress}%
              </TableCell>
              <TableCell className="hidden tabular-nums lg:table-cell">
                {t.awarded_points !== null
                  ? `${t.awarded_points} awarded`
                  : t.reward_points > 0
                    ? `${t.reward_points} possible`
                    : "—"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  )
}
