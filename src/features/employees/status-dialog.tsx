import * as React from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ApiError, setEmployeeStatus } from "@/features/employees/api"
import type { Employee } from "@/features/employees/types"

type Props = {
  /** The employee to (de)activate; null closes the dialog. */
  employee: Employee | null
  onClose: () => void
  onChanged: (employee: Employee) => void
}

export function StatusDialog({ employee, onClose, onChanged }: Props) {
  return (
    <Dialog open={employee !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        {employee && (
          <StatusForm employee={employee} onClose={onClose} onChanged={onChanged} />
        )}
      </DialogContent>
    </Dialog>
  )
}

function StatusForm({
  employee,
  onClose,
  onChanged,
}: { employee: Employee } & Pick<Props, "onClose" | "onChanged">) {
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const deactivating = employee.status === "active"

  async function confirm() {
    setBusy(true)
    setError(null)
    try {
      onChanged(
        await setEmployeeStatus(employee.id, deactivating ? "inactive" : "active")
      )
      onClose()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong.")
      setBusy(false)
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {deactivating ? "Deactivate" : "Activate"} {employee.full_name}?
        </DialogTitle>
        <DialogDescription>
          {deactivating
            ? "They will no longer be able to sign in, and will lose access to their data. All their records are kept and you can activate them again at any time."
            : "They will be able to sign in again and see their own records."}
        </DialogDescription>
      </DialogHeader>
      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}
      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button
          variant={deactivating ? "destructive" : "default"}
          onClick={confirm}
          disabled={busy}
        >
          {busy ? "Working…" : deactivating ? "Deactivate" : "Activate"}
        </Button>
      </DialogFooter>
    </>
  )
}