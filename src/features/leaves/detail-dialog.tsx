import * as React from "react"
import { FormField } from "@/components/shared/form-field"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import type { Employee } from "@/features/employees/types"
import { cancelLeave, decideLeave } from "./api"
import { ErrorText, LeaveStatusBadge } from "./badges"
import { useLeaveAction, useLeaveEvents } from "./hooks"
import { formatRange } from "./leave-table"
import { EVENT_LABELS, fmtDays, typeLabel } from "./logic"
import type { LeaveRequest } from "./types"

type Props = {
  request: LeaveRequest | null
  employee?: Employee
  admin: boolean
  people?: Map<string, Employee>
  onClose: () => void
  onChanged: () => void
  onEdit: (r: LeaveRequest) => void
}

export function LeaveDetailDialog({ request, onClose, ...rest }: Props) {
  return (
    <Dialog open={request !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        {request && <Detail key={request.id} request={request} onClose={onClose} {...rest} />}
      </DialogContent>
    </Dialog>
  )
}

function Detail({ request: r, employee, admin, people, onClose, onChanged, onEdit }: Omit<Props, "request"> & { request: LeaveRequest }) {
  const [note, setNote] = React.useState("")
  const events = useLeaveEvents(r.id)
  const { run, busy, error } = useLeaveAction()
  const finish = (ok: boolean) => {
    if (ok) {
      onChanged()
      onClose()
    }
  }
  const mine = !admin && r.status === "pending"
  const needsNote = r.status === "approved"

  return (
    <div className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{admin ? `${employee?.full_name ?? "Employee"} · ` : ""}{typeLabel(r.leave_type)} leave</DialogTitle>
        <DialogDescription>{formatRange(r)} · {fmtDays(r.days)} day(s)</DialogDescription>
      </DialogHeader>

      <div className="flex items-center gap-2 text-sm">
        <LeaveStatusBadge status={r.status} />
        {r.decision_note && <span className="text-muted-foreground">“{r.decision_note}”</span>}
      </div>
      {r.reason && <p className="text-sm break-words whitespace-pre-wrap">{r.reason}</p>}

      <section className="grid gap-2">
        <h3 className="text-xs text-muted-foreground">History</h3>
        {events.loading && !events.data ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <ul className="grid gap-2 text-sm">
            {(events.data ?? []).map((e) => (
              <li key={e.id}>
                <span className="font-medium">{EVENT_LABELS[e.kind]}</span>
                {e.actor_id && people?.get(e.actor_id) && <span className="text-muted-foreground"> by {people.get(e.actor_id)?.full_name}</span>}
                <span className="text-muted-foreground"> · {new Date(e.created_at).toLocaleString()}</span>
                {e.note && <span className="block text-muted-foreground">{e.note}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>

      {((admin && (r.status === "pending" || r.status === "approved")) || mine) && (
        <FormField label={r.status === "pending" && admin ? "Note (required to reject)" : needsNote ? "Why cancel this leave?" : "Note (optional)"}>
          <Textarea aria-label="Note" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
        </FormField>
      )}
      <ErrorText>{error}</ErrorText>

      <DialogFooter>
        {admin && r.status === "pending" && (
          <>
            <Button variant="destructive" disabled={busy || !note.trim()} onClick={() => void run(() => decideLeave(r.id, false, note)).then(finish)}>Reject</Button>
            <Button variant="outline" disabled={busy} onClick={() => { onClose(); onEdit(r) }}>Edit</Button>
            <Button disabled={busy} onClick={() => void run(() => decideLeave(r.id, true, note)).then(finish)}>Approve</Button>
          </>
        )}
        {admin && r.status === "approved" && (
          <>
            <Button variant="destructive" disabled={busy || !note.trim()} onClick={() => void run(() => cancelLeave(r.id, note)).then(finish)}>Cancel leave</Button>
            <Button variant="outline" disabled={busy} onClick={() => { onClose(); onEdit(r) }}>Edit</Button>
          </>
        )}
        {mine && (
          <Button variant="destructive" disabled={busy} onClick={() => void run(() => cancelLeave(r.id, note)).then(finish)}>Cancel request</Button>
        )}
      </DialogFooter>
    </div>
  )
}