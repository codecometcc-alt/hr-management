import * as React from "react"
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Clock,
  ListChecks,
} from "lucide-react"
import { EmptyState } from "@/components/shared/empty-state"
import { LoadingScreen } from "@/components/shared/loading-screen"
import { StatCard } from "@/components/shared/stat-card"
import { Button } from "@/components/ui/button"
import { NativeSelect } from "@/components/ui/native-select"
import { useAttendanceSettings } from "@/features/attendance/hooks"
import type { Employee } from "@/features/employees/types"
import { ErrorNote } from "@/features/tasks/badges"
import { useTasks } from "@/features/tasks/hooks"
import {
  inBucket,
  priorityLabels,
  sortTasks,
  statusLabels,
  type Bucket,
} from "@/features/tasks/logic"
import { TaskTable } from "@/features/tasks/task-table"

const cards = [
  { bucket: "assigned", label: "Assigned", icon: ListChecks, hint: "Open, set by admin" },
  { bucket: "in_progress", label: "In progress", icon: Clock, hint: "Being worked on" },
  { bucket: "under_review", label: "Awaiting review", icon: ClipboardList, hint: "Submitted" },
  { bucket: "completed", label: "Completed", icon: CheckCircle2, hint: "Approved" },
  { bucket: "overdue", label: "Overdue", icon: AlertTriangle, hint: "Past deadline" },
] as const

type Props = {
  basePath: string
  /** Limit to one person (profile tab). */
  assigneeId?: string
  /** Pass in the admin view to show and filter by assignee. */
  employees?: Employee[]
}

export function TaskDashboard({ basePath, assigneeId, employees }: Props) {
  const list = useTasks(assigneeId)
  const { settings } = useAttendanceSettings()
  const [bucket, setBucket] = React.useState<Bucket>("all")
  const [person, setPerson] = React.useState("")
  const [priority, setPriority] = React.useState("")
  const byId = React.useMemo(
    () => employees && new Map(employees.map((e) => [e.id, e])),
    [employees]
  )

  if (list.loading) return <LoadingScreen label="Loading tasks…" />
  if (!list.data)
    return (
      <EmptyState
        icon={ListChecks}
        title="Could not load tasks"
        description={list.error ?? undefined}
        action={<Button variant="outline" onClick={list.reload}>Try again</Button>}
      />
    )

  const scoped = list.data.filter(
    (t) =>
      (!person || t.assignee_id === person) &&
      (!priority || t.priority === priority)
  )
  const shown = sortTasks(scoped.filter((t) => inBucket(t, bucket)))

  return (
    <div className="grid gap-4">
      <ErrorNote>{list.error}</ErrorNote>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {cards.map((c) => (
          <button
            key={c.bucket}
            type="button"
            aria-pressed={bucket === c.bucket}
            onClick={() => setBucket(bucket === c.bucket ? "all" : c.bucket)}
            className="rounded-xl text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:ring-2 aria-pressed:ring-primary"
          >
            <StatCard
              label={c.label}
              icon={c.icon}
              hint={c.hint}
              value={scoped.filter((t) => inBucket(t, c.bucket)).length}
            />
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <NativeSelect aria-label="Status" value={bucket} onChange={(e) => setBucket(e.target.value as Bucket)}>
          <option value="all">All statuses</option>
          <option value="assigned">Assigned (open)</option>
          {Object.entries(statusLabels).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </NativeSelect>
        <NativeSelect aria-label="Priority" value={priority} onChange={(e) => setPriority(e.target.value)}>
          <option value="">All priorities</option>
          {Object.entries(priorityLabels).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </NativeSelect>
        {employees && (
          <NativeSelect aria-label="Employee" value={person} onChange={(e) => setPerson(e.target.value)}>
            <option value="">All employees</option>
            {employees
              .filter((e) => e.role === "employee")
              .map((e) => (
                <option key={e.id} value={e.id}>{e.full_name}</option>
              ))}
          </NativeSelect>
        )}
      </div>

      <TaskTable tasks={shown} basePath={basePath} timeZone={settings?.timezone} employees={byId} />
    </div>
  )
}