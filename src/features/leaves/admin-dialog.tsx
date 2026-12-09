import * as React from "react"
import { FormField } from "@/components/shared/form-field"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { NativeSelect } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import type { Employee } from "@/features/employees/types"
import { assignLeave, editLeave } from "./api"
import { ErrorText } from "./badges"
import { useLeaveAction } from "./hooks"
import { LeaveFields, emptyLeave } from "./leave-form"
import { countLeaveDays } from "./logic"
import type { LeaveInput, LeaveRequest } from "./types"

type Props = {
  open: boolean
  onClose: () => void
  employees: Employee[]
  /** When set the dialog edits this leave; otherwise it assigns new leave. */
  request?: LeaveRequest | null
  workingDays: number[]
  onSaved: () => void
}

export function LeaveAdminDialog({ open, onClose, ...rest }: Props) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        {open && <AdminForm key={rest.request?.id ?? "new"} onClose={onClose} {...rest} />}
      </DialogContent>
    </Dialog>
  )
}

function AdminForm({ onClose, employees, request, workingDays, onSaved }: Omit<Props, "open">) {
  const editing = Boolean(request)
  const staff = employees.filter((e) => e.role === "employee" && e.status === "active")
  const [employeeId, setEmployeeId] = React.useState("")
  const [v, setV] = React.useState<LeaveInput>(() =>
    request
      ? { type: request.leave_type, part: request.day_part, start: request.start_date, end: request.end_date, reason: request.reason }
      : emptyLeave()
  )
  const [changeReason, setChangeReason] = React.useState("")
  const { run, busy, error } = useLeaveAction()
  const days = countLeaveDays(v.start, v.end, v.part, workingDays)
  const blocked = busy || days === 0 || (editing ? !changeReason.trim() : !employeeId)

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        const action = request ? () => editLeave(request.id, v, changeReason) : () => assignLeave(employeeId, v)
        void run(action).then((ok) => {
          if (ok) {
            onSaved()
            onClose()
          }
        })
      }}
    >
      <DialogHeader>
        <DialogTitle>{editing ? "Edit leave" : "Assign leave"}</DialogTitle>
        <DialogDescription>
          {editing
            ? "The previous version stays in the leave history."
            : "Assigned leave is approved straight away and shows in attendance."}
        </DialogDescription>
      </DialogHeader>
      {!editing && (
        <FormField label="Employee">
          <NativeSelect aria-label="Employee" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
            <option value="">Choose an employee…</option>
            {staff.map((e) => (
              <option key={e.id} value={e.id}>{e.full_name}</option>
            ))}
          </NativeSelect>
        </FormField>
      )}
      <LeaveFields value={v} onChange={setV} workingDays={workingDays} reasonLabel={editing ? "Leave reason" : "Reason (optional)"} />
      {editing && (
        <FormField label="Why are you changing this?">
          <Textarea aria-label="Reason for the change" value={changeReason} maxLength={500} onChange={(e) => setChangeReason(e.target.value)} />
        </FormField>
      )}
      <ErrorText>{error}</ErrorText>
      <DialogFooter>
        <Button type="submit" disabled={blocked}>{busy ? "Saving…" : editing ? "Save changes" : "Assign leave"}</Button>
      </DialogFooter>
    </form>
  )
}