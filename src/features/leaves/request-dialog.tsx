import * as React from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { requestLeave } from "./api"
import { ErrorText } from "./badges"
import { useLeaveAction } from "./hooks"
import { LeaveFields, emptyLeave } from "./leave-form"
import { countLeaveDays, countsAgainstBalance, fmtDays } from "./logic"

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  workingDays: number[]
  /** Days still free after pending requests; undefined while loading. */
  available?: number
  onSaved: () => void
}

export function LeaveRequestDialog({ open, onOpenChange, workingDays, available, onSaved }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {/* Mounted only while open, so every request starts with a blank form. */}
        {open && (
          <RequestForm
            workingDays={workingDays}
            available={available}
            onDone={() => {
              onOpenChange(false)
              onSaved()
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function RequestForm({ workingDays, available, onDone }: { workingDays: number[]; available?: number; onDone: () => void }) {
  const [v, setV] = React.useState(emptyLeave)
  const { run, busy, error } = useLeaveAction()
  const days = countLeaveDays(v.start, v.end, v.part, workingDays)
  const tooMany = available !== undefined && countsAgainstBalance(v.type) && days > available
  const blocked = busy || days === 0 || !v.reason.trim() || tooMany

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        void run(() => requestLeave(v)).then((ok) => ok && onDone())
      }}
    >
      <DialogHeader>
        <DialogTitle>Request leave</DialogTitle>
        <DialogDescription>
          {available === undefined ? "Your request goes to an admin for approval." : `You have ${fmtDays(available)} day(s) available. An admin approves your request.`}
        </DialogDescription>
      </DialogHeader>
      <LeaveFields value={v} onChange={setV} workingDays={workingDays} />
      {tooMany && <ErrorText>This is more than your available balance. Choose fewer days or unpaid leave.</ErrorText>}
      <ErrorText>{error}</ErrorText>
      <DialogFooter>
        <Button type="submit" disabled={blocked}>{busy ? "Sending…" : "Send request"}</Button>
      </DialogFooter>
    </form>
  )
}