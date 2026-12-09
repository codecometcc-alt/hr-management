import { PageHeader } from "@/components/layout/page-header"
import { AdminDashboard } from "@/features/dashboard/admin-dashboard"

export function AdminOverviewPage() {
  return (
    <>
      <PageHeader title="Overview" description="Company-wide snapshot of attendance, tasks and performance." />
      <AdminDashboard />
    </>
  )
}