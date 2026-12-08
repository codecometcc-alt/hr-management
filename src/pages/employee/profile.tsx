import { EmployeeProfile } from "@/features/employees/employee-profile"
import { useAuth } from "@/features/auth/auth-context"

/** Read-only: employees see their own record; only an admin can change it. */
export function EmployeeProfilePage() {
  const { employee } = useAuth()
  if (!employee) return null
  return <EmployeeProfile employee={employee} />
}