import * as React from "react"
import { PageHeader } from "@/components/layout/page-header"
import { useAuth } from "@/features/auth/auth-context"
import { useEmployees } from "@/features/employees/hooks"
import { PointsPanel } from "@/features/points/panel"
import { AddPoints, Rules } from "@/features/points/admin"

export function AdminPointsPage() {
  const { employees } = useEmployees()
  const [version, setVersion] = React.useState(0)
  const staff = (employees ?? []).filter((e) => e.role === "employee")
  return (
    <>
      <PageHeader title="Points" description="Balances, approvals and rules." />
      <div className="grid gap-6">
        <AddPoints staff={staff} onSaved={() => setVersion((v) => v + 1)} />
        <PointsPanel key={version} staff={staff} />
        <Rules />
      </div>
    </>
  )
}

export function EmployeePointsPage() {
  const { employee } = useAuth()
  if (!employee) return null
  return (
    <>
      <PageHeader title="My Points" description="Points you have earned." />
      <PointsPanel employeeId={employee.id} />
    </>
  )
}