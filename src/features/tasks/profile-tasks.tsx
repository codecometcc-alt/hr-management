import { useAuth } from "@/features/auth/auth-context"
import type { Employee } from "@/features/employees/types"
import { TaskDashboard } from "@/features/tasks/task-dashboard"

/** The Tasks tab of an employee profile. */
export function ProfileTasks({ employee }: { employee: Employee }) {
  const { role } = useAuth()
  return <TaskDashboard basePath={`/${role}/tasks`} assigneeId={employee.id} />
}