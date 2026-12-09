import { PageHeader } from "@/components/layout/page-header"
import { useAuth } from "@/features/auth/auth-context"
import { AdminPointsView } from "@/features/points/admin-view"
import { PointsPanel } from "@/features/points/panel"

export function AdminPointsPage() {
  return <AdminPointsView />
}

export function EmployeePointsPage() {
  const { employee } = useAuth()
  if (!employee) return null
  return (
    <>
      <PageHeader title="My Points" description="What you have earned, what was deducted, and why." />
      <PointsPanel employeeId={employee.id} />
    </>
  )
}