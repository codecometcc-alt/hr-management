import { CalendarOff } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import type { Employee } from "@/features/employees/types"
import { formatDate, todayIso } from "@/lib/format"
import { useLeaveDays } from "./hooks"
import { partLabel, typeLabel } from "./logic"

type Props = {
  from?: string
  to?: string
  employeeId?: string
  /** Pass for the admin view so each row names the employee. */
  people?: Map<string, Employee>
}

const SHOWN = 30

/**
 * Approved leave for a period, shown on the attendance pages. These are authorised days:
 * they are not absences. Data comes from leave_days, so there is no second attendance record.
 */
export function LeaveDaysPanel({ from, to, employeeId, people }: Props) {
  const { data } = useLeaveDays(from, to, employeeId)
  if (!data || data.length === 0) return null
  const rows = data.slice(0, SHOWN)
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><CalendarOff className="size-4" aria-hidden /> Approved leave in this period</CardTitle>
        <CardDescription>These days are authorised and are not counted as absences.</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="grid gap-1 text-sm">
          {rows.map((d) => (
            <li key={`${d.request_id}:${d.leave_date}:${d.day_part}`} className="flex flex-wrap gap-x-2">
              <span className="w-28 tabular-nums">{formatDate(d.leave_date)}</span>
              {people && <span className="font-medium">{people.get(d.employee_id)?.full_name ?? "—"}</span>}
              <span className="text-muted-foreground">{partLabel(d.day_part)} · {typeLabel(d.leave_type)}</span>
            </li>
          ))}
        </ul>
        {data.length > SHOWN && <p className="text-xs text-muted-foreground">And {data.length - SHOWN} more. Narrow the dates to see them.</p>}
      </CardContent>
    </Card>
  )
}

/** Banner for the employee's own attendance page when today is approved leave. */
export function TodayLeaveNotice() {
  const today = todayIso()
  const { data } = useLeaveDays(today, today)
  if (!data || data.length === 0) return null
  const total = data.reduce((s, d) => s + d.day_value, 0)
  return (
    <p role="status" className="rounded-md bg-success/10 px-3 py-2 text-sm text-success">
      You are on approved leave today ({total >= 1 ? "full day" : partLabel(data[0].day_part).toLowerCase()}). It is not counted as an absence.
    </p>
  )
}