import { Pencil } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { BreakList } from "@/features/attendance/break-list"
import { AttendanceFlags } from "@/features/attendance/flags"
import { formatDateTime, formatDuration, formatTime } from "@/features/attendance/format"
import { useAttendanceDetail } from "@/features/attendance/hooks"
import type { AttendanceRecord } from "@/features/attendance/types"
import type { Employee } from "@/features/employees/types"
import { formatDate } from "@/lib/format"

type Props = {
  record: AttendanceRecord | null
  employee?: Employee
  timeZone?: string
  onClose: () => void
  /** Admin only: shows a Correct button. */
  onCorrect?: (record: AttendanceRecord) => void
  /** Names of admins by employee id, for the correction history. */
  people?: Map<string, Employee>
}

export function AttendanceDetailDialog({ record, ...rest }: Props) {
  return (
    <Dialog open={record !== null} onOpenChange={(open) => !open && rest.onClose()}>
      <DialogContent className="max-w-2xl">
        {/* Keyed so a saved correction reloads the breaks and history. */}
        {record && <Detail key={`${record.id}:${record.updated_at}`} record={record} {...rest} />}
      </DialogContent>
    </Dialog>
  )
}

function Detail({
  record,
  employee,
  timeZone,
  onCorrect,
  people,
}: { record: AttendanceRecord } & Omit<Props, "record" | "onClose">) {
  const { breaks, corrections, error, loading } = useAttendanceDetail(record.id)
  const row = (label: string, value: string) => (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums">{value}</dd>
    </div>
  )
  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {employee ? `${employee.full_name} · ` : ""}
          {formatDate(record.work_date)}
        </DialogTitle>
        <DialogDescription>
          <AttendanceFlags record={record} />
        </DialogDescription>
      </DialogHeader>

      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {row("Checked in", formatTime(record.check_in_at, timeZone))}
        {row("Checked out", formatTime(record.check_out_at, timeZone))}
        {row("Working time", formatDuration(record.work_seconds))}
        {row("Productive", formatDuration(record.productive_seconds))}
        {row("Break taken", formatDuration(record.break_seconds))}
        {row("Break allowed", formatDuration(record.break_allowance_seconds))}
        {row("Break remaining", formatDuration(record.remaining_break_seconds))}
        {row("Expected", `${formatTime(record.expected_start_at, timeZone)} – ${formatTime(record.expected_end_at, timeZone)}`)}
      </dl>

      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
      )}

      <section className="grid gap-2">
        <h3 className="text-sm font-medium">Breaks</h3>
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <BreakList breaks={breaks} timeZone={timeZone} />
        )}
      </section>

      {corrections.length > 0 && (
        <section className="grid gap-2">
          <h3 className="text-sm font-medium">Corrections</h3>
          <ul className="grid gap-2">
            {corrections.map((c) => (
              <li key={c.id} className="rounded-md border px-3 py-2 text-sm">
                <p>{c.reason}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {people?.get(c.corrected_by)?.full_name ?? "Admin"} · {formatDateTime(c.created_at, timeZone)} ·{" "}
                  {formatTime(c.old_check_in_at, timeZone)}–{formatTime(c.old_check_out_at, timeZone)} →{" "}
                  {formatTime(c.new_check_in_at, timeZone)}–{formatTime(c.new_check_out_at, timeZone)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {onCorrect && (
        <div className="flex justify-end">
          <Button variant="outline" onClick={() => onCorrect(record)}>
            <Pencil data-icon="inline-start" /> Correct this record
          </Button>
        </div>
      )}
    </>
  )
}