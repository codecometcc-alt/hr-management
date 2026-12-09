import { CalendarCheck, Star, Target, Wallet } from "lucide-react"
import { StatCard } from "@/components/shared/stat-card"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  changeOf,
  changeTone,
  formatChange,
  formatValue,
  metricRows,
  previousMonth,
  type Group,
  type MetricRow,
  type Unit,
} from "@/features/monthly-reviews/logic"
import type { MonthMetrics } from "@/features/monthly-reviews/types"
import { monthLabel } from "@/features/points/logic"
import { cn } from "@/lib/utils"

const groups: Group[] = ["Attendance", "Tasks", "Work quality", "Points"]

const notes: Record<Group, (m: MonthMetrics) => string> = {
  Attendance: (m) =>
    `${m.attendance.presentDays} of ${Number(m.attendance.expectedDays.toFixed(1))} expected working days. Approved leave and non-working days are not expected. Unclosed sessions are left out of hours and breaks.`,
  Tasks: () => "Tasks assigned by an admin whose deadline falls in this month.",
  "Work quality": (m) => `From ${m.quality.reviews} approved work reviews. Not Applicable ratings are left out.`,
  Points: (m) =>
    m.points.pendingEntries > 0
      ? `${m.points.pendingEntries} entries were waiting for approval and are not counted.`
      : "Posted entries only.",
}

function Change({ row }: { row: MetricRow }) {
  const tone = changeTone(row)
  return (
    <span
      className={cn(
        "tabular-nums",
        tone === "good" && "text-success",
        tone === "bad" && "text-destructive",
        tone === "flat" && "text-muted-foreground"
      )}
    >
      {formatChange(row.unit, changeOf(row))}
    </span>
  )
}

/** A value with its change from the previous month underneath, for compact tables. */
export function ValueWithChange({ unit, value, previous }: { unit: Unit; value: number | null; previous: number | null }) {
  const row = { current: value, previous } as MetricRow
  return (
    <span className="flex flex-col">
      <span className="tabular-nums">{formatValue(unit, value)}</span>
      {previous !== null && value !== null && (
        <span className="text-xs text-muted-foreground tabular-nums">{formatChange(unit, changeOf(row))}</span>
      )}
    </span>
  )
}

/** Headline numbers, then each area with last month, this month and the change. */
export function MetricsView({ current, previous }: { current: MonthMetrics; previous: MonthMetrics | null }) {
  const rows = metricRows(current, previous)
  const find = (key: string) => rows.find((r) => r.key === key)!
  const headline = [
    { row: find("attendance"), label: "Attendance", icon: CalendarCheck },
    { row: find("onTime"), label: "On-time completion", icon: Target },
    { row: find("quality"), label: "Average quality", icon: Star },
    { row: find("end"), label: "Ending points", icon: Wallet },
  ]
  const previousLabel = monthLabel(previousMonth(current.month), "long")

  return (
    <div className="grid gap-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {headline.map(({ row, label, icon }) => (
          <StatCard
            key={row.key}
            label={label}
            icon={icon}
            value={formatValue(row.unit, row.current)}
            hint={row.previous === null ? undefined : `${formatChange(row.unit, changeOf(row))} vs ${monthLabel(previousMonth(current.month))}`}
          />
        ))}
      </div>

      {groups.map((group) => (
        <Card key={group}>
          <CardHeader>
            <CardTitle>{group}</CardTitle>
            <CardDescription>{notes[group](current)}</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Metric</TableHead>
                  <TableHead className="text-right">{previousLabel}</TableHead>
                  <TableHead className="text-right">{monthLabel(current.month, "long")}</TableHead>
                  <TableHead className="text-right">Change</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows
                  .filter((r) => r.group === group)
                  .map((r) => (
                    <TableRow key={r.key}>
                      <TableCell className="font-medium">{r.label}</TableCell>
                      <TableCell className="text-right text-muted-foreground tabular-nums">
                        {formatValue(r.unit, r.previous)}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">{formatValue(r.unit, r.current)}</TableCell>
                      <TableCell className="text-right">
                        <Change row={r} />
                      </TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}