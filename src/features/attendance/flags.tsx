import { Badge } from "@/components/ui/badge"
import { formatMinutes } from "@/features/attendance/format"
import type { AttendanceRecord, BreakStatus } from "@/features/attendance/types"

type Flags = Pick<
  AttendanceRecord,
  "is_late" | "late_minutes" | "is_early_departure" | "early_departure_minutes" | "is_corrected" | "is_open"
>

/** Late / early / corrected / in-progress markers for one day. */
export function AttendanceFlags({ record }: { record: Flags }) {
  const none =
    !record.is_late && !record.is_early_departure && !record.is_corrected && !record.is_open
  return (
    <span className="flex flex-wrap gap-1">
      {record.is_open && <Badge variant="secondary">In progress</Badge>}
      {record.is_late && (
        <Badge variant="warning">Late {formatMinutes(record.late_minutes)}</Badge>
      )}
      {record.is_early_departure && (
        <Badge variant="warning">
          Left {formatMinutes(record.early_departure_minutes)} early
        </Badge>
      )}
      {record.is_corrected && <Badge variant="outline">Corrected</Badge>}
      {none && <span className="text-muted-foreground">On time</span>}
    </span>
  )
}

export function BreakStatusBadge({ status }: { status: BreakStatus }) {
  if (status === "running") return <Badge variant="success">Running</Badge>
  if (status === "paused") return <Badge variant="warning">Paused</Badge>
  return <Badge variant="secondary">Ended</Badge>
}