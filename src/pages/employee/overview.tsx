import { CalendarCheck, CalendarOff, ListChecks, Trophy } from "lucide-react"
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

export function EmployeeOverviewPage() {
  return (
    <>
      <PageHeader
        title="Overview"
        description="Your day and performance at a glance."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Open tasks" icon={ListChecks} />
        <StatCard label="Days present" icon={CalendarCheck} />
        <StatCard label="Points" icon={Trophy} />
        <StatCard label="Leave requests" icon={CalendarOff} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>My tasks</CardTitle>
            <CardDescription>What is assigned to you right now.</CardDescription>
          </CardHeader>
          <CardContent>
            <EmptyState
              className="py-8"
              title="No data yet"
              description="Your tasks will appear here once the module is available."
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>My performance</CardTitle>
            <CardDescription>Ratings and reviews over time.</CardDescription>
          </CardHeader>
          <CardContent>
            <EmptyState
              className="py-8"
              title="No data yet"
              description="Your performance will appear here once the modules are available."
            />
          </CardContent>
        </Card>
      </div>
    </>
  )
}