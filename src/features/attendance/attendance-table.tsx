import { CalendarCheck } from "lucide-react"
import { EmptyState } from "@/components/shared/empty-state"
import { Card } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { AttendanceFlags } from "@/features/attendance/flags"
import { formatDuration, formatTime } from "@/features/attendance/format"
import type { AttendanceRecord } from "@/features/attendance/types"
import { EmployeeAvatar } from "@/features/employees/employee-avatar"
import type { Employee } from "@/features/employees/types"
import { formatDate } from "@/lib/format"

type Props = {
  rows: AttendanceRecord[]
  timeZone?: string
  /** Pass to show an Employee column (admin view). */
  employees?: Map<string, Employee>
  onOpen: (row: AttendanceRecord) => void
  emptyText?: string
}

export function AttendanceTable({ rows, timeZone, employees, onOpen, emptyText }: Props) {
  if (rows.length === 0)
    return (
      <EmptyState
        icon={CalendarCheck}
        title="No attendance records"
        description={emptyText ?? "Nothing matches these dates."}
      />
    )
  return (
    <Card className="p-0">
      <Table>
        <TableHeader>
          <TableRow>
            {employees && <TableHead>Employee</TableHead>}
            <TableHead>Date</TableHead>
            <TableHead>In</TableHead>
            <TableHead>Out</TableHead>
            <TableHead className="hidden md:table-cell">Worked</TableHead>
            <TableHead className="hidden md:table-cell">Breaks</TableHead>
            <TableHead className="hidden lg:table-cell">Productive</TableHead>
            <TableHead>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => {
            const emp = employees?.get(r.employee_id)
            return (
              <TableRow
                key={r.id}
                tabIndex={0}
                className="cursor-pointer"
                onClick={() => onOpen(r)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault()
                    onOpen(r)
                  }
                }}
              >
                {employees && (
                  <TableCell>
                    {emp ? (
                      <span className="flex items-center gap-3">
                        <EmployeeAvatar employee={emp} size="sm" />
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate font-medium">{emp.full_name}</span>
                          <span className="font-mono text-xs text-muted-foreground">{emp.employee_code}</span>
                        </span>
                      </span>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                )}
                <TableCell className="font-medium">{formatDate(r.work_date)}</TableCell>
                <TableCell className="tabular-nums">{formatTime(r.check_in_at, timeZone)}</TableCell>
                <TableCell className="tabular-nums">{formatTime(r.check_out_at, timeZone)}</TableCell>
                <TableCell className="hidden tabular-nums md:table-cell">{formatDuration(r.work_seconds)}</TableCell>
                <TableCell className="hidden tabular-nums md:table-cell">
                  {formatDuration(r.break_seconds)}
                  <span className="block text-xs text-muted-foreground">
                    {r.break_count} {r.break_count === 1 ? "break" : "breaks"}
                  </span>
                </TableCell>
                <TableCell className="hidden tabular-nums lg:table-cell">{formatDuration(r.productive_seconds)}</TableCell>
                <TableCell className="whitespace-normal">
                  <AttendanceFlags record={r} />
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </Card>
  )
}