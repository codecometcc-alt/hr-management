import * as React from "react"
import { FormField } from "@/components/shared/form-field"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { reverseEntry } from "@/features/points/api"
import { entryTitle, signed } from "@/features/points/logic"
import type { LedgerEntry } from "@/features/points/types"
import { ErrorNote } from "@/features/tasks/badges"
import { useAction } from "@/features/tasks/use-action"

/** Undo an entry by adding the opposite one. The original stays in the history. */
export function ReverseDialog({ entry, onClose, onSaved }: { entry: LedgerEntry | null; onClose: () => void; onSaved: () => void }) {
  return (
    <Dialog open={entry !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>{entry && <ReverseForm entry={entry} onClose={onClose} onSaved={onSaved} />}</DialogContent>
    </Dialog>
  )
}

function ReverseForm({ entry, onClose, onSaved }: { entry: LedgerEntry; onClose: () => void; onSaved: () => void }) {
  const [reason, setReason] = React.useState("")
  const { run, busy, error } = useAction(() => undefined)
  const ok = reason.trim().length >= 5

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (await run(() => reverseEntry(entry.id, reason.trim()))) {
      onSaved()
      onClose()
    }
  }

  return (
    <form className="grid gap-4" onSubmit={(e) => void submit(e)}>
      <DialogHeader>
        <DialogTitle>Reverse this entry?</DialogTitle>
        <DialogDescription>
          {`${entry.employee_name}: ${signed(entry.amount)} for “${entryTitle(entry)}”. `}
          A new entry of {signed(-entry.amount)} is added and both stay in the history, so the record is never rewritten.
        </DialogDescription>
      </DialogHeader>
      <p className="rounded-lg bg-muted/60 p-3 text-sm">{entry.reason}</p>
      <FormField label="Why are you reversing it?" description="The employee sees this.">
        <Textarea aria-label="Why are you reversing it?" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormField>
      <ErrorNote>{error}</ErrorNote>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="destructive" disabled={busy || !ok}>Reverse entry</Button>
      </DialogFooter>
    </form>
  )
}