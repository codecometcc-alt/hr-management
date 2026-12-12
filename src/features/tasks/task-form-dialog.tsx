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
import { NativeSelect } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import { isoToZonedInput } from "@/features/attendance/format"
import type { Employee } from "@/features/employees/types"
import { attachFile, saveTask } from "@/features/tasks/api"
import { ErrorNote } from "@/features/tasks/badges"
import { messageOf } from "@/features/tasks/hooks"
import { MAX_FILE_BYTES, priorityLabels } from "@/features/tasks/logic"
import type { Task, TaskPriority } from "@/features/tasks/types"

type Props = {
  open: boolean
  onClose: () => void
  /** Omit to create. */
  task?: Task
  /** Pass for the admin form. Without it this is a personal task. */
  employees?: Employee[]
  timeZone: string
  onSaved: (taskId: string) => void
}

export function TaskFormDialog({ open, ...rest }: Props) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && rest.onClose()}>
      <DialogContent className="max-w-2xl">
        {/* Mounted only while open, so every opening starts from fresh state. */}
        {open && <TaskForm {...rest} />}
      </DialogContent>
    </Dialog>
  )
}

function TaskForm({ task, employees, timeZone, onClose, onSaved }: Omit<Props, "open">) {
  const admin = employees !== undefined
  const initialDue = task ? isoToZonedInput(task.due_at, timeZone) : ""
  const [assignee, setAssignee] = React.useState(task?.assignee_id ?? "")
  const [title, setTitle] = React.useState(task?.title ?? "")
  const [description, setDescription] = React.useState(task?.description ?? "")
  const [deliverables, setDeliverables] = React.useState(task?.deliverables ?? "")
  const [priority, setPriority] = React.useState<TaskPriority>(task?.priority ?? "medium")
  const [due, setDue] = React.useState(initialDue)
  const [reward, setReward] = React.useState(String(task?.reward_points ?? 10))
  const [files, setFiles] = React.useState<File[]>([])
  const [error, setError] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)
  // Set once the task exists, so retrying a failed upload cannot create a duplicate.
  const [savedId, setSavedId] = React.useState(task?.id ?? null)

  const choices = (employees ?? []).filter(
    (e) => (e.role === "employee" && e.status === "active") || e.id === task?.assignee_id
  )

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const points = Number(reward)
    const problem =
      admin && !assignee ? "Choose who the task is for."
      : !title.trim() ? "Enter a title."
      : !due ? "Set a deadline."
      : admin && !(Number.isInteger(points) && points >= 0 && points <= 1000)
        ? "Reward points must be a whole number from 0 to 1000."
      : files.some((f) => f.size > MAX_FILE_BYTES) ? "Each file must be 10 MB or smaller."
      : null
    setError(problem)
    if (problem) return

    setBusy(true)
    try {
      const id = await saveTask({
        id: savedId,
        assigneeId: admin ? assignee : null,
        title,
        description,
        deliverables,
        priority,
        due,
        rewardPoints: admin ? points : 0,
      })
      setSavedId(id)
      const remaining = [...files]
      while (remaining.length > 0) {
        await attachFile(id, "reference", remaining[0])
        remaining.shift()
        setFiles([...remaining])
      }
      onSaved(id)
      onClose()
    } catch (err) {
      setError(messageOf(err))
      setBusy(false)
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{task ? "Edit task" : admin ? "Assign a task" : "New personal task"}</DialogTitle>
        <DialogDescription>
          {admin
            ? `Deadline is in company time (${timeZone}).`
            : `An admin reviews personal tasks before any points are awarded. Time zone: ${timeZone}.`}
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} className="grid gap-4" noValidate>
        {admin && (
          <FormField label="Assign to">
            <NativeSelect
              aria-label="Assign to"
              value={assignee}
              disabled={Boolean(task && (task.is_personal || task.status !== "not_started"))}
              onChange={(e) => setAssignee(e.target.value)}
            >
              <option value="">Choose an employee</option>
              {choices.map((e) => (
                <option key={e.id} value={e.id}>{e.full_name}</option>
              ))}
            </NativeSelect>
          </FormField>
        )}
        <FormField label="Title">
          <Input value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
        </FormField>
        <FormField label="Description">
          <Textarea aria-label="Description" value={description} maxLength={5000} onChange={(e) => setDescription(e.target.value)} />
        </FormField>
        <FormField label="Expected deliverables">
          <Textarea aria-label="Expected deliverables" value={deliverables} maxLength={5000} onChange={(e) => setDeliverables(e.target.value)} />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField label="Priority">
            <NativeSelect aria-label="Priority" value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)}>
              {Object.entries(priorityLabels).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Deadline">
            <Input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
          </FormField>
          {admin && (
            <FormField label="Reward points">
              <Input type="number" min={0} max={1000} step={1} value={reward} onChange={(e) => setReward(e.target.value)} />
            </FormField>
          )}
        </div>
        <FormField label="Reference files" description="Up to 10 MB each.">
          <Input type="file" multiple className="py-1.5" onChange={(e) => setFiles([...(e.target.files ?? [])])} />
        </FormField>
        <ErrorNote>{error}</ErrorNote>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => { if (savedId && !task) onSaved(savedId); onClose() }} disabled={busy}>
            {savedId && !task ? "Close" : "Cancel"}
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : savedId ? "Save changes" : "Create task"}
          </Button>
        </DialogFooter>
      </form>
    </>
  )
}