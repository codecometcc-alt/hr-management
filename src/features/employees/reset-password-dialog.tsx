import * as React from "react"
import { parsePassword } from "@shared/employee-validation.ts"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ApiError, setEmployeePassword } from "@/features/employees/api"
import { PasswordField } from "@/features/employees/password-field"
import type { Employee } from "@/features/employees/types"

type Props = { employee: Employee; open: boolean; onOpenChange: (open: boolean) => void }

export function ResetPasswordDialog({ employee, open, onOpenChange }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <ResetForm employee={employee} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

function ResetForm({ employee, onClose }: { employee: Employee; onClose: () => void }) {
  const [password, setPassword] = React.useState("")
  const [error, setError] = React.useState<string | undefined>()
  const [formError, setFormError] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)
  const [done, setDone] = React.useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const parsed = parsePassword(password)
    if (!parsed.ok) return setError(parsed.errors.password)
    setError(undefined)
    setFormError(null)
    setBusy(true)
    try {
      await setEmployeePassword(employee.id, parsed.value)
      setDone(true)
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Something went wrong.")
    }
    setBusy(false)
  }

  if (done)
    return (
      <>
        <DialogHeader>
          <DialogTitle>Password updated</DialogTitle>
          <DialogDescription>
            {employee.full_name} can now sign in with the new password. Share it with them privately.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </>
    )

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Set a new password</DialogTitle>
        <DialogDescription>For {employee.full_name} ({employee.email}).</DialogDescription>
      </DialogHeader>
      {formError && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {formError}
        </p>
      )}
      <PasswordField label="New password" value={password} onChange={setPassword} error={error} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : "Set password"}
        </Button>
      </DialogFooter>
    </form>
  )
}