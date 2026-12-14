import * as React from "react"
import { Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ApiError } from "@/features/employees/api"
import { TASK_BUCKET } from "@/features/tasks/api"
import { ErrorNote } from "@/features/tasks/badges"
import { messageOf } from "@/features/tasks/hooks"
import { supabase } from "@/lib/supabase"

async function deleteTask(taskId: string) {
  const { data, error } = await supabase.rpc("task_delete", { p_task: taskId })
  if (error)
    throw new ApiError(
      error.code === "P0001" ? error.message : "Could not delete the task."
    )
  const paths = data as string[]
  if (paths.length === 0) return
  // The task is already gone, so a failed file cleanup is only logged.
  const removed = await supabase.storage.from(TASK_BUCKET).remove(paths)
  if (removed.error) console.error("Task files not removed", removed.error)
}

type Props = {
  taskId: string
  title: string
  /** Number of people on a team task. Omit for an individual task. */
  teamSize?: number
  disabled?: boolean
  onDeleted: () => void
}

export function DeleteTaskButton({ taskId, title, teamSize, disabled, onDeleted }: Props) {
  const [open, setOpen] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  async function confirm() {
    setBusy(true)
    setError(null)
    try {
      await deleteTask(taskId)
      onDeleted()
    } catch (e) {
      setError(messageOf(e))
      setBusy(false)
    }
  }

  return (
    <>
      <Button
        variant="outline"
        className="text-destructive hover:text-destructive"
        disabled={disabled}
        onClick={() => {
          setError(null)
          setOpen(true)
        }}
      >
        <Trash2 data-icon="inline-start" /> Delete
      </Button>
      <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this task?</DialogTitle>
            <DialogDescription>
              “{title}” and its files, comments and history will be removed
              {teamSize ? ` for all ${teamSize} team members` : ""}. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <ErrorNote>{error}</ErrorNote>
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" disabled={busy} onClick={() => void confirm()}>
              {busy ? "Deleting…" : "Delete task"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}