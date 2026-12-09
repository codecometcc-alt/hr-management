import { PageHeader } from "@/components/layout/page-header"
import { EmployeeDashboard } from "@/features/dashboard/employee-dashboard"

export function EmployeeOverviewPage() {
  return (
    <>
      <PageHeader title="Overview" description="Your day and performance at a glance." />
      <EmployeeDashboard />
    </>
  )
}