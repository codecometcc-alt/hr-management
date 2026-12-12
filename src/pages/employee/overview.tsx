import { lazy, Suspense } from "react"
import { PageHeader } from "@/components/layout/page-header"
import { DashboardSkeleton } from "@/features/dashboard/skeleton"

// Loaded only when the dashboard is opened, so the chart library does not slow other pages.
const EmployeeDashboard = lazy(() => import("@/features/dashboard/employee-dashboard").then((m) => ({ default: m.EmployeeDashboard })))

export function EmployeeOverviewPage() {
  return (
    <>
      <PageHeader title="Overview" description="Your day and performance at a glance." />
      <Suspense fallback={<DashboardSkeleton />}>
        <EmployeeDashboard />
      </Suspense>
    </>
  )
}
