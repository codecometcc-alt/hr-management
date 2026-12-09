import * as React from "react"
import { Link, useParams } from "react-router"
import { Download, FileText, Printer } from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import { EmptyState } from "@/components/shared/empty-state"
import { LoadingScreen } from "@/components/shared/loading-screen"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useAttendanceSettings } from "@/features/attendance/hooks"
import { EmployeeAvatar } from "@/features/employees/employee-avatar"
import { useEmployee, useEmployees } from "@/features/employees/hooks"
import { getMonthlyReview, listMonthlyReviews } from "@/features/monthly-reviews/api"
import { downloadCsv, teamCsvRows } from "@/features/monthly-reviews/export"
import { useReportData } from "@/features/monthly-reviews/hooks"
import { computeMonthMetrics, isMonth, previousMonth, resolveMetrics } from "@/features/monthly-reviews/logic"
import { ValueWithChange } from "@/features/monthly-reviews/metrics-view"
import { ReviewDocument } from "@/features/monthly-reviews/review-document"
import { ReviewEditor } from "@/features/monthly-reviews/review-editor"
import { monthLabel } from "@/features/points/logic"
import { ErrorNote } from "@/features/tasks/badges"
import { useResource } from "@/features/tasks/hooks"
import { todayIso } from "@/lib/format"

export function AdminMonthlyReviewsPage() {
  const { employees } = useEmployees()
  const [month, setMonth] = React.useState(() => previousMonth(todayIso().slice(0, 7)))
  const report = useReportData(month)
  const saved = useResource(`monthly-reviews:${month}`, () => listMonthlyReviews({ month }))

  const staff = React.useMemo(
    () => (employees ?? []).filter((e) => e.role === "employee" && e.status === "active"),
    [employees]
  )

  const body = () => {
    if (!employees || !report.data || !saved.data)
      return report.error || saved.error ? (
        <EmptyState icon={FileText} title="Could not load the report" description={report.error ?? saved.error ?? undefined} />
      ) : (
        <LoadingScreen label="Loading report…" />
      )

    const byEmployee = new Map(saved.data.map((r) => [r.employee_id, r]))
    const rows = staff.map((employee) => {
      const review = byEmployee.get(employee.id) ?? null
      return { employee, review, ...resolveMetrics(review, employee, month, report.data) }
    })
    const statusOf = (r: (typeof rows)[number]) => r.review?.status ?? "not started"

    if (rows.length === 0)
      return <EmptyState icon={FileText} title="No active employees" description="Add employees to see their monthly reports." />

    return (
      <>
        <div className="flex flex-wrap gap-2 print:hidden">
          <Button
            variant="outline"
            onClick={() =>
              downloadCsv(
                `monthly-report-${month}.csv`,
                teamCsvRows(
                  month,
                  rows.map((r) => ({ name: r.employee.full_name, code: r.employee.employee_code, status: statusOf(r), metrics: r.current }))
                )
              )
            }
          >
            <Download data-icon="inline-start" /> Excel (CSV)
          </Button>
          <Button variant="outline" onClick={() => window.print()}>
            <Printer data-icon="inline-start" /> Print / PDF
          </Button>
        </div>

        <Card className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Employee</TableHead>
                <TableHead>Attendance</TableHead>
                <TableHead className="hidden sm:table-cell">Late</TableHead>
                <TableHead className="hidden md:table-cell">Completion</TableHead>
                <TableHead>Quality</TableHead>
                <TableHead className="hidden sm:table-cell">Net points</TableHead>
                <TableHead>Review</TableHead>
                <TableHead className="w-24 print:hidden">
                  <span className="sr-only">Open</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.employee.id}>
                  <TableCell>
                    <span className="flex items-center gap-3">
                      <EmployeeAvatar employee={r.employee} size="sm" />
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate font-medium">{r.employee.full_name}</span>
                        <span className="font-mono text-xs text-muted-foreground">{r.employee.employee_code}</span>
                      </span>
                    </span>
                  </TableCell>
                  <TableCell>
                    <ValueWithChange unit="percent" value={r.current?.attendance.percentage ?? null} previous={r.previous?.attendance.percentage ?? null} />
                  </TableCell>
                  <TableCell className="hidden tabular-nums sm:table-cell">{r.current?.attendance.lateArrivals ?? "—"}</TableCell>
                  <TableCell className="hidden md:table-cell">
                    <ValueWithChange unit="percent" value={r.current?.tasks.completionRate ?? null} previous={r.previous?.tasks.completionRate ?? null} />
                  </TableCell>
                  <TableCell>
                    <ValueWithChange unit="score" value={r.current?.quality.average ?? null} previous={r.previous?.quality.average ?? null} />
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <ValueWithChange unit="points" value={r.current?.points.net ?? null} previous={r.previous?.points.net ?? null} />
                  </TableCell>
                  <TableCell>
                    {r.review?.status === "published" ? (
                      <Badge variant="success">Published</Badge>
                    ) : r.review ? (
                      <Badge variant="warning">Draft</Badge>
                    ) : (
                      <Badge variant="secondary">Not started</Badge>
                    )}
                  </TableCell>
                  <TableCell className="print:hidden">
                    <Button variant="outline" size="sm" render={<Link to={`${r.employee.id}/${month}`} />}>
                      {r.review?.status === "published" ? "View" : "Review"}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
        <p className="text-xs text-muted-foreground">
          Published months show the figures saved at publication. Drafts and months not started are calculated from
          today's records, and each cell shows its change from {monthLabel(previousMonth(month), "long")}.
        </p>
      </>
    )
  }

  return (
    <>
      <PageHeader
        title="Monthly Reviews"
        description="Monthly performance for every employee. Review, write feedback and publish."
        actions={
          <div className="print:hidden">
            <Input
              type="month"
              aria-label="Month"
              value={month}
              max={todayIso().slice(0, 7)}
              onChange={(e) => isMonth(e.target.value) && setMonth(e.target.value)}
            />
          </div>
        }
      />
      <div className="grid gap-4">
        <h2 className="hidden text-lg font-semibold print:block">Monthly report · {monthLabel(month, "long")}</h2>
        <ErrorNote>{report.data ? (report.error ?? saved.error) : null}</ErrorNote>
        {body()}
      </div>
    </>
  )
}

export function AdminMonthlyReviewPage() {
  const { employeeId = "", month = "" } = useParams()
  const valid = isMonth(month)
  const safeMonth = valid ? month : "2000-01"
  const { employee, loading, error } = useEmployee(employeeId)
  const review = useResource(`monthly-review:${employeeId}:${safeMonth}`, () => getMonthlyReview(employeeId, safeMonth))
  const report = useReportData(safeMonth, employeeId)
  const { settings } = useAttendanceSettings()

  if (!valid) return <EmptyState icon={FileText} title="Invalid month" description="Use a month like 2026-11." />
  if (loading || review.loading) return <LoadingScreen label="Loading review…" />
  if (!employee || employee.role !== "employee")
    return <EmptyState icon={FileText} title="Employee not found" description={error ?? "This employee does not exist."} />

  const saved = review.data
  if (saved?.status === "published")
    return (
      <ReviewDocument
        review={saved}
        employee={employee}
        backTo="/admin/monthly-reviews"
        backLabel="All reviews"
        timeZone={settings?.timezone}
      />
    )

  if (!report.data)
    return report.error ? (
      <EmptyState icon={FileText} title="Could not load the figures" description={report.error} />
    ) : (
      <LoadingScreen label="Calculating the month…" />
    )

  return (
    <ReviewEditor
      key={`${employee.id}:${month}:${saved?.updated_at ?? "new"}`}
      employee={employee}
      month={month}
      review={saved}
      current={computeMonthMetrics(employee, month, report.data)}
      previous={computeMonthMetrics(employee, previousMonth(month), report.data)}
      today={report.data.today}
      onChanged={review.reload}
    />
  )
}