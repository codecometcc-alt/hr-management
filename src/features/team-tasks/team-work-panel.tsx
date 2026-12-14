import * as React from "react"
import { Send } from "lucide-react"
import { FormField } from "@/components/shared/form-field"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { attachFile, removeFile } from "@/features/tasks/api"
import { ErrorNote } from "@/features/tasks/badges"
import { FileList } from "@/features/tasks/file-list"
import { setTeamProgress, submitTeamTask } from "@/features/team-tasks/api"
import type { Team } from "@/features/team-tasks/types"
import { useAction } from "@/features/tasks/use-action"
import type { Task } from "@/features/tasks/types"

/** A member's controls. Progress and submission apply to the whole team. */
export function TeamWorkPanel({ task, team, myId, onDone }: { task: Task; team: Team; myId: string; onDone: () => void }) {
  const { run, busy, error } = useAction(onDone)
  const [value, setValue] = React.useState(task.progress)
  const [note, setNote] = React.useState("")
  const files = team.files
  const canSubmit = team.submit_mode === "any" || team.leader_id === myId
  const nameOf = (id: string) => team.members.find((m) => m.employee_id === id)?.full_name ?? "Member"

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
        <CardTitle>Team work</CardTitle>
        <CardDescription>
          {task.status === "needs_revision"
            ? "Changes were requested. Check the history, then submit again."
            : "Progress and files are shared. One submission covers the whole team."}
        </CardDescription>
      </CardHeader>
      <CardContent className="gap-4">
        {task.status === "not_started" ? (
          <div>
            <Button variant="outline" disabled={busy} onClick={() => void run(() => setTeamProgress(task.id, 0))}>
              Start task
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-end gap-3">
            <FormField label={`Progress: ${value}%`} className="min-w-48 flex-1">
              <input type="range" min={0} max={100} step={5} value={value} onChange={(e) => setValue(Number(e.target.value))} className="h-9 w-full accent-primary" />
            </FormField>
            <Button variant="outline" disabled={busy || value === task.progress} onClick={() => void run(() => setTeamProgress(task.id, value))}>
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
            path: f.path,
            name: `${f.name} (${nameOf(f.by)})`,
            // Only your own uploads can be removed.
            onRemove: f.task_id === task.id ? () => void run(() => removeFile(f.event_id)) : undefined,
          }))}
        />

        <FormField label="Submission note" description="Required if you attach no files, e.g. add a link to your work.">
          <Textarea aria-label="Submission note" value={note} maxLength={5000} onChange={(e) => setNote(e.target.value)} />
        </FormField>
        <ErrorNote>{error}</ErrorNote>
        {!canSubmit && (
          <p className="text-sm text-muted-foreground">Only the team leader can submit.</p>
        )}
        <div>
          <Button disabled={!canSubmit || busy || (!note.trim() && files.length === 0)} onClick={() => void run(() => submitTeamTask(task.id, note))}>
            <Send data-icon="inline-start" /> {busy ? "Working…" : "Submit for the team"}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
