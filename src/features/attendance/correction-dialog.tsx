import * as React from "react"
import { FormField } from "@/components/shared/form-field"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { correctAttendance } from "@/features/attendance/api"
import { isoToZonedInput } from "@/features/attendance/format"
import type { AttendanceRecord } from "@/features/attendance/types"
import { ApiError } from "@/features/employees/api"
import type { Employee } from "@/features/employees/types"
import { formatDate } from "@/lib/format"

type Props = {
  record: AttendanceRecord | null
  employee?: Employee
  timeZone: string
  onClose: () => void
  onSaved: (record: AttendanceRecord) => void
}

export function CorrectionDialog({ record, ...rest }: Props) {
  return (
    <Dialog open={record !== null} onOpenChange={(open) => !open && rest.onClose()}>
      <DialogContent>
        {/* Mounted only while open, so every opening starts from fresh state. */}
        {record && <CorrectionForm record={record} {...rest} />}
      </DialogContent>
    </Dialog>
  )
}

const MIN_REASON = 5

function CorrectionForm({
  record,
  employee,
  timeZone,
  onClose,
  onSaved,
}: { record: AttendanceRecord } & Omit<Props, "record">) {
  const initialIn = isoToZonedInput(record.check_in_at, timeZone)
  const initialOut = isoToZonedInput(record.check_out_at, timeZone)
  const [checkIn, setCheckIn] = React.useState(initialIn)
  const [checkOut, setCheckOut] = React.useState(initialOut)
  const [reason, setReason] = React.useState("")
  const [errors, setErrors] = React.useState<Record<string, string>>({})
  const [formError, setFormError] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const next: Record<string, string> = {}
    if (!checkIn) next.checkIn = "Choose the check-in time."
    if (checkOut && checkIn && checkOut <= checkIn)
      next.checkOut = "Check-out must be after check-in."
    if (reason.trim().length < MIN_REASON)
      next.reason = `Give a reason (at least ${MIN_REASON} characters).`
    if (!next.checkIn && !next.checkOut && checkIn === initialIn && checkOut === initialOut)
      setFormError("Change a time before saving.")
    else setFormError(null)
    setErrors(next)
    if (Object.keys(next).length > 0 || (checkIn === initialIn && checkOut === initialOut))
      return

    setBusy(true)
    try {
      onSaved(
        await correctAttendance({
          id: record.id,
          checkIn,
          checkOut: checkOut || null,
          reason: reason.trim(),
        })
      )
      onClose()
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Something went wrong.")
      setBusy(false)
    }
  }

  const day = record.work_date
  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>Correct attendance</DialogTitle>
        <DialogDescription>
          {employee?.full_name ?? "Employee"} · {formatDate(day)}. Times are in {timeZone}. The
          original times and your reason are kept in the record's history.
        </DialogDescription>
      </DialogHeader>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Check-in" error={errors.checkIn}>
          <Input
            type="datetime-local"
            value={checkIn}
            min={`${day}T00:00`}
            max={`${day}T23:59`}
            onChange={(e) => setCheckIn(e.target.value)}
          />
        </FormField>
        <FormField
          label="Check-out"
          description="Leave empty if still working."
          error={errors.checkOut}
        >
          <Input
            type="datetime-local"
            value={checkOut}
            onChange={(e) => setCheckOut(e.target.value)}
          />
        </FormField>
      </div>

      <FormField label="Reason (required)" error={errors.reason}>
        <textarea
          aria-label="Reason"
          aria-invalid={Boolean(errors.reason)}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={3}
          maxLength={500}
          placeholder="e.g. Forgot to check out; confirmed with the employee."
          className="w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive dark:bg-input/30"
        />
      </FormField>

      {formError && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {formError}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save correction"}
        </Button>
      </DialogFooter>
    </form>
  )
}