import { Link } from "react-router"
import { ArrowLeft, Download, Printer } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { formatDateTime } from "@/features/attendance/format"
import { EmployeeAvatar } from "@/features/employees/employee-avatar"
import type { Employee } from "@/features/employees/types"
import { downloadCsv, printAs, reviewCsvRows, safeFileName } from "@/features/monthly-reviews/export"
import { MetricsView } from "@/features/monthly-reviews/metrics-view"
import type { MonthlyReview } from "@/features/monthly-reviews/types"
import { monthLabel } from "@/features/points/logic"

type Props = {
  review: MonthlyReview
  employee: Employee
  backTo: string
  backLabel: string
  timeZone?: string
}

const sections = [
  ["achievements", "Achievements"],
  ["improvements", "Areas to improve"],
  ["feedback", "Feedback"],
] as const

/** A published review, read-only. Shows the stored snapshot, never today's data. */
export function ReviewDocument({ review, employee, backTo, backLabel, timeZone }: Props) {
  const snapshot = review.snapshot
  if (!snapshot) return null
  const title = `${employee.full_name} - ${monthLabel(review.month, "long")} review`

  return (
    <article className="grid gap-6">
      <div className="print:hidden">
        <Button variant="ghost" size="sm" render={<Link to={backTo} />}>
          <ArrowLeft data-icon="inline-start" /> {backLabel}
        </Button>
      </div>

      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-center gap-4">
          <EmployeeAvatar employee={employee} size="lg" />
          <div className="flex min-w-0 flex-col gap-1">
            <p className="text-sm text-muted-foreground">Monthly performance review</p>
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
              {employee.full_name} · {monthLabel(review.month, "long")}
            </h1>
            <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <Badge variant="success">Published</Badge>
              <span>
                {formatDateTime(review.published_at, timeZone)}
                {review.published_by_name ? ` by ${review.published_by_name}` : ""}
              </span>
              <span className="font-mono">{employee.employee_code}</span>
            </p>
          </div>
        </div>
        <div className="flex shrink-0 gap-2 print:hidden">
          <Button
            variant="outline"
            onClick={() =>
              downloadCsv(
                `${safeFileName(employee.full_name)}-${review.month}-review.csv`,
                reviewCsvRows({
                  employeeName: employee.full_name,
                  employeeCode: employee.employee_code,
                  review,
                  current: snapshot.current,
                  previous: snapshot.previous,
                })
              )
            }
          >
            <Download data-icon="inline-start" /> Excel (CSV)
          </Button>
          <Button variant="outline" onClick={() => printAs(title)}>
            <Printer data-icon="inline-start" /> Print / PDF
          </Button>
        </div>
      </header>

      <div className="grid gap-4 md:grid-cols-2">
        {sections.map(([key, label]) => (
          <Card key={key} className={key === "feedback" ? "md:col-span-2" : undefined}>
            <CardHeader>
              <CardTitle>{label}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm break-words whitespace-pre-wrap">{review[key] || "—"}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <MetricsView current={snapshot.current} previous={snapshot.previous} />

      <p className="text-xs text-muted-foreground">
        These figures were saved when the review was published ({formatDateTime(snapshot.generatedAt, timeZone)}) and do
        not change if attendance, tasks or points are edited later.
      </p>
    </article>
  )
}