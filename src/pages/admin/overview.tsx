import { CalendarCheck, CalendarOff, ListChecks, Users } from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import { EmptyState } from "@/components/shared/empty-state"
import { StatCard } from "@/components/shared/stat-card"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

export function AdminOverviewPage() {
  return (
    <>
      <PageHeader
        title="Overview"
        description="Company-wide snapshot of attendance, tasks and performance."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Employees" icon={Users} />
        <StatCard label="Present today" icon={CalendarCheck} />
        <StatCard label="Open tasks" icon={ListChecks} />
        <StatCard label="Pending leaves" icon={CalendarOff} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Attendance today</CardTitle>
            <CardDescription>Who is in, on a break, or away.</CardDescription>
          </CardHeader>
          <CardContent>
            <EmptyState
              className="py-8"
              title="No data yet"
              description="Attendance will appear here once the module is available."
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Recent activity</CardTitle>
            <CardDescription>Latest tasks, reviews and requests.</CardDescription>
          </CardHeader>
          <CardContent>
            <EmptyState
              className="py-8"
              title="No data yet"
              description="Activity will appear here once the modules are available."
            />
          </CardContent>
        </Card>
      </div>
    </>
  )
}