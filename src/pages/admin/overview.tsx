import { lazy, Suspense } from "react"
import { PageHeader } from "@/components/layout/page-header"
import { DashboardSkeleton } from "@/features/dashboard/skeleton"

// Loaded only when the dashboard is opened, so the chart library does not slow other pages.
const AdminDashboard = lazy(() => import("@/features/dashboard/admin-dashboard").then((m) => ({ default: m.AdminDashboard })))

export function AdminOverviewPage() {
  return (
    <>
      <PageHeader title="Overview" description="Company-wide snapshot of attendance, tasks and performance." />
      <Suspense fallback={<DashboardSkeleton />}>
        <AdminDashboard />
      </Suspense>
    </>
  )
}
