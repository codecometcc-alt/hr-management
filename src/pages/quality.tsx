import { PageHeader } from "@/components/layout/page-header"
import { useAuth } from "@/features/auth/auth-context"
import { useAttendanceSettings } from "@/features/attendance/hooks"
import { useEmployees } from "@/features/employees/hooks"
import { QualityDashboard } from "@/features/reviews/review-views"
import { ErrorNote } from "@/features/tasks/badges"
import { useTasks } from "@/features/tasks/hooks"
import { TaskTable } from "@/features/tasks/task-table"
import * as React from "react"
import { NativeSelect } from "@/components/ui/native-select"

export function AdminWorkReviewsPage() {
  const tasks = useTasks()
  const { employees } = useEmployees()
  const { settings } = useAttendanceSettings()
  const [person, setPerson] = React.useState("")
  return (
    <>
      <PageHeader title="Work Reviews" description="Rate the quality of submitted work." />
      <div className="grid gap-4">
        <h2 className="font-semibold">Waiting for review</h2>
        <ErrorNote>{tasks.error}</ErrorNote>
        {tasks.loading ? <p>Loading…</p> : (
          <TaskTable
            tasks={(tasks.data ?? []).filter((t) => t.status === "under_review")}
            basePath="/admin/tasks"
            timeZone={settings?.timezone}
            employees={new Map((employees ?? []).map((e) => [e.id, e]))}
          />
        )}
        <h2 className="mt-4 font-semibold">Quality analytics</h2>
        <NativeSelect aria-label="Employee" value={person} onChange={(e) => setPerson(e.target.value)}>
          <option value="">Whole team</option>
          {(employees ?? []).filter((e) => e.role === "employee").map((e) => (
            <option key={e.id} value={e.id}>{e.full_name}</option>
          ))}
        </NativeSelect>
        <QualityDashboard employeeId={person || undefined} basePath="/admin/tasks" />
      </div>
    </>
  )
}

export function EmployeePerformancePage() {
  const { employee } = useAuth()
  if (!employee) return null
  return (
    <>
      <PageHeader title="My Performance" description="Your ratings, feedback and trends." />
      <QualityDashboard employeeId={employee.id} basePath="/employee/tasks" />
    </>
  )
}