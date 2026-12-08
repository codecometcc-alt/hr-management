import * as React from "react"
import { Send } from "lucide-react"
import { FormField } from "@/components/shared/form-field"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { attachFile, removeFile, setProgress, submitTask } from "@/features/tasks/api"
import { ErrorNote } from "@/features/tasks/badges"
import { FileList } from "@/features/tasks/file-list"
import { pendingWorkFiles } from "@/features/tasks/logic"
import { useAction } from "@/features/tasks/use-action"
import type { Task, TaskEvent } from "@/features/tasks/types"

/** The assignee's controls: progress, attachments and submission. */
export function WorkPanel({ task, events, onDone }: { task: Task; events: TaskEvent[]; onDone: () => void }) {
  const { run, busy, error } = useAction(onDone)
  const [value, setValue] = React.useState(task.progress)
  const [note, setNote] = React.useState("")
  const files = pendingWorkFiles(events)

  const upload = (input: HTMLInputElement) => {
    const chosen = [...(input.files ?? [])]
    input.value = ""
    void run(async () => {
      for (const file of chosen) await attachFile(task.id, "work", file)
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Your work</CardTitle>
        <CardDescription>
          {task.status === "needs_revision"
            ? "Changes were requested. Check the history, then submit again."
            : "Submitting sends the task to an admin. Points are awarded only if it is approved."}
        </CardDescription>
      </CardHeader>
      <CardContent className="gap-4">
        {task.status === "not_started" ? (
          <div>
            <Button variant="outline" disabled={busy} onClick={() => void run(() => setProgress(task.id, 0))}>
              Start task
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-end gap-3">
            <FormField label={`Progress: ${value}%`} className="min-w-48 flex-1">
              <input type="range" min={0} max={100} step={5} value={value} onChange={(e) => setValue(Number(e.target.value))} className="h-9 w-full accent-primary" />
            </FormField>
            <Button variant="outline" disabled={busy || value === task.progress} onClick={() => void run(() => setProgress(task.id, value))}>
              Save progress
            </Button>
          </div>
        )}

        <FormField label="Attach completed work" description="Up to 10 MB each.">
          <Input type="file" multiple className="py-1.5" disabled={busy} onChange={(e) => upload(e.target)} />
        </FormField>
        <FileList
          empty="No files waiting to be submitted."
          files={files.map((f) => ({
            path: f.file_path ?? "",
            name: f.meta?.name ?? "file",
            onRemove: () => void run(() => removeFile(f.id)),
          }))}
        />

        <FormField label="Submission note" description="Required if you attach no files, e.g. add a link to your work.">
          <Textarea aria-label="Submission note" value={note} maxLength={5000} onChange={(e) => setNote(e.target.value)} />
        </FormField>
        <ErrorNote>{error}</ErrorNote>
        <div>
          <Button disabled={busy || (!note.trim() && files.length === 0)} onClick={() => void run(() => submitTask(task.id, note))}>
            <Send data-icon="inline-start" /> {busy ? "Working…" : "Submit for review"}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}