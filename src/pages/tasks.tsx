import * as React from "react"
import { Plus, Users } from "lucide-react"
import { useNavigate } from "react-router"
import { PageHeader } from "@/components/layout/page-header"
import { Button } from "@/components/ui/button"
import { useAttendanceSettings } from "@/features/attendance/hooks"
import { useEmployees } from "@/features/employees/hooks"
import { TaskDashboard } from "@/features/tasks/task-dashboard"
import { TaskFormDialog } from "@/features/tasks/task-form-dialog"
import { TeamTaskDialog } from "@/features/team-tasks/team-task-dialog"

export function AdminTasksPage() {
  const { employees } = useEmployees()
  return <TasksPage basePath="/admin/tasks" employees={employees ?? []} />
}

export function EmployeeTasksPage() {
  return <TasksPage basePath="/employee/tasks" />
}

function TasksPage({ basePath, employees }: { basePath: string; employees?: ReturnType<typeof useEmployees>["employees"] }) {
  const navigate = useNavigate()
  const { settings } = useAttendanceSettings()
  const [creating, setCreating] = React.useState(false)
  const [creatingTeam, setCreatingTeam] = React.useState(false)
  const admin = Boolean(employees)

  return (
    <>
      <PageHeader
        title={admin ? "Tasks" : "My Tasks"}
        description={admin ? "Assign, track and review work." : "Your assigned and personal tasks."}
        actions={
          <div className="flex flex-wrap gap-2">
            {admin && (
              <Button variant="outline" onClick={() => setCreatingTeam(true)} disabled={!settings}>
                <Users data-icon="inline-start" /> Team task
              </Button>
            )}
            <Button onClick={() => setCreating(true)} disabled={!settings}>
              <Plus data-icon="inline-start" /> {admin ? "Assign task" : "Personal task"}
            </Button>
          </div>
        }
      />
      <TaskDashboard basePath={basePath} employees={employees ?? undefined} />
      <TaskFormDialog
        open={creating}
        onClose={() => setCreating(false)}
        employees={employees ?? undefined}
        timeZone={settings?.timezone ?? "UTC"}
        onSaved={(id) => void navigate(`${basePath}/${id}`)}
      />
      {employees && (
        <TeamTaskDialog
          open={creatingTeam}
          onClose={() => setCreatingTeam(false)}
          employees={employees}
          timeZone={settings?.timezone ?? "UTC"}
          onSaved={(id) => void navigate(`${basePath}/${id}`)}
        />
      )}
    </>
  )
}
