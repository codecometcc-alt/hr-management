import { Link, useParams } from "react-router"
import { ArrowLeft, UserX } from "lucide-react"
import { EmptyState } from "@/components/shared/empty-state"
import { LoadingScreen } from "@/components/shared/loading-screen"
import { Button } from "@/components/ui/button"
import { EmployeeProfile } from "@/features/employees/employee-profile"
import { useEmployee } from "@/features/employees/hooks"

export function AdminEmployeeDetailPage() {
  const { employeeId = "" } = useParams()
  const { employee, error, loading, setEmployee } = useEmployee(employeeId)

  return (
    <div className="grid gap-4">
      <div>
        <Button variant="ghost" size="sm" render={<Link to="/admin/employees" />}>
          <ArrowLeft data-icon="inline-start" /> All employees
        </Button>
      </div>
      {loading && <LoadingScreen label="Loading profile…" />}
      {!loading && (error || !employee) && (
        <EmptyState
          icon={UserX}
          title="Employee not found"
          description={error ?? "This employee does not exist."}
        />
      )}
      {employee && (
        <EmployeeProfile employee={employee} canManage onChange={setEmployee} />
      )}
    </div>
  )
}