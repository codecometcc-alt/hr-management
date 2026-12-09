import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { EmptyState } from "@/components/shared/empty-state"
import type { Employee } from "@/features/employees/types"
import { formatDate } from "@/lib/format"
import { CalendarOff } from "lucide-react"
import { LeaveStatusBadge } from "./badges"
import { fmtDays, isHalf, partLabel, typeLabel } from "./logic"
import type { LeaveRequest } from "./types"

export function formatRange(r: Pick<LeaveRequest, "start_date" | "end_date" | "day_part">) {
  if (r.start_date === r.end_date) return `${formatDate(r.start_date)}${isHalf(r.day_part) ? ` · ${partLabel(r.day_part)}` : ""}`
  return `${formatDate(r.start_date)} – ${formatDate(r.end_date)}`
}

type Props = {
  rows: LeaveRequest[]
  /** Pass for the admin view to show who each request belongs to. */
  people?: Map<string, Employee>
  onOpen: (r: LeaveRequest) => void
  emptyText?: string
}

export function LeaveTable({ rows, people, onOpen, emptyText = "No leave requests yet." }: Props) {
  if (rows.length === 0) return <EmptyState icon={CalendarOff} title={emptyText} />
  return (
    <Card className="p-0">
      <Table>
        <TableHeader>
          <TableRow>
            {people && <TableHead>Employee</TableHead>}
            <TableHead>Dates</TableHead>
            <TableHead>Type</TableHead>
            <TableHead>Days</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="w-10"><span className="sr-only">Open</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id}>
              {people && <TableCell className="font-medium">{people.get(r.employee_id)?.full_name ?? "—"}</TableCell>}
              <TableCell>{formatRange(r)}</TableCell>
              <TableCell>
                {typeLabel(r.leave_type)}
                {r.source === "assigned" && <span className="block text-xs text-muted-foreground">Assigned by admin</span>}
              </TableCell>
              <TableCell className="tabular-nums">{fmtDays(r.days)}</TableCell>
              <TableCell><LeaveStatusBadge status={r.status} /></TableCell>
              <TableCell>
                <Button variant="ghost" size="sm" onClick={() => onOpen(r)}>View</Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  )
}