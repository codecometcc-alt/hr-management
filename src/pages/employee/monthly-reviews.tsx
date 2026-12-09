import { Link, useParams } from "react-router"
import { FileText } from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import { EmptyState } from "@/components/shared/empty-state"
import { LoadingScreen } from "@/components/shared/loading-screen"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useAttendanceSettings } from "@/features/attendance/hooks"
import { useAuth } from "@/features/auth/auth-context"
import { getMonthlyReview, listMonthlyReviews } from "@/features/monthly-reviews/api"
import { isMonth } from "@/features/monthly-reviews/logic"
import { ValueWithChange } from "@/features/monthly-reviews/metrics-view"
import { ReviewDocument } from "@/features/monthly-reviews/review-document"
import { monthLabel } from "@/features/points/logic"
import { useResource } from "@/features/tasks/hooks"

/** The employee's published reviews. Drafts are hidden by row-level security. */
export function EmployeeMonthlyReviewsPage() {
  const { employee } = useAuth()
  const list = useResource(`my-monthly-reviews:${employee?.id ?? ""}`, () =>
    listMonthlyReviews({ employeeId: employee?.id })
  )
  if (!employee) return null

  return (
    <>
      <PageHeader title="My Monthly Reviews" description="Your published monthly performance reviews." />
      {list.loading ? (
        <LoadingScreen label="Loading reviews…" />
      ) : !list.data ? (
        <EmptyState icon={FileText} title="Could not load your reviews" description={list.error ?? undefined} />
      ) : list.data.length === 0 ? (
        <EmptyState icon={FileText} title="No reviews yet" description="Your monthly reviews appear here once your admin publishes them." />
      ) : (
        <Card className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Month</TableHead>
                <TableHead>Attendance</TableHead>
                <TableHead>Quality</TableHead>
                <TableHead className="hidden sm:table-cell">Net points</TableHead>
                <TableHead className="w-24">
                  <span className="sr-only">Open</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.data.map((r) => {
                const cur = r.snapshot?.current
                const prev = r.snapshot?.previous
                return (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">
                      {monthLabel(r.month, "long")} <Badge variant="success">Published</Badge>
                    </TableCell>
                    <TableCell>
                      <ValueWithChange unit="percent" value={cur?.attendance.percentage ?? null} previous={prev?.attendance.percentage ?? null} />
                    </TableCell>
                    <TableCell>
                      <ValueWithChange unit="score" value={cur?.quality.average ?? null} previous={prev?.quality.average ?? null} />
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <ValueWithChange unit="points" value={cur?.points.net ?? null} previous={prev?.points.net ?? null} />
                    </TableCell>
                    <TableCell>
                      <Button variant="outline" size="sm" render={<Link to={r.month} />}>
                        View
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </Card>
      )}
    </>
  )
}

export function EmployeeMonthlyReviewPage() {
  const { employee } = useAuth()
  const { month = "" } = useParams()
  const valid = isMonth(month)
  const { settings } = useAttendanceSettings()
  const review = useResource(`my-monthly-review:${employee?.id ?? ""}:${month}`, () =>
    valid && employee ? getMonthlyReview(employee.id, month) : Promise.resolve(null)
  )
  if (!employee) return null
  if (review.loading) return <LoadingScreen label="Loading review…" />
  if (!review.data || review.data.status !== "published")
    return (
      <EmptyState
        icon={FileText}
        title="Review not found"
        description={review.error ?? "This review does not exist or has not been published yet."}
      />
    )
  return (
    <ReviewDocument
      review={review.data}
      employee={employee}
      backTo="/employee/monthly-reviews"
      backLabel="All reviews"
      timeZone={settings?.timezone}
    />
  )
}