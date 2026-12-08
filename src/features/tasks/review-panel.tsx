import * as React from "react"
import { Check, Undo2 } from "lucide-react"
import { FormField } from "@/components/shared/form-field"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { reviewTask } from "@/features/tasks/api"
import { ErrorNote } from "@/features/tasks/badges"
import { FileList } from "@/features/tasks/file-list"
import { latestSubmission } from "@/features/tasks/logic"
import type { Task, TaskEvent } from "@/features/tasks/types"
import { useAction } from "@/features/tasks/use-action"

export function ReviewPanel({ task, events, onDone }: { task: Task; events: TaskEvent[]; onDone: () => void }) {
  const { run, busy, error } = useAction(onDone)
  const submission = latestSubmission(events)
  const cap = task.is_personal ? 1000 : task.reward_points
  const [points, setPoints] = React.useState(String(task.reward_points))
  const [note, setNote] = React.useState("")
  const value = Number(points)
  const validPoints = points !== "" && Number.isInteger(value) && value >= 0 && value <= cap

  const decide = (approve: boolean) =>
    void run(() =>
      reviewTask({
        taskId: task.id,
        submissionId: submission?.id ?? null,
        approve,
        note,
        points: approve ? value : null,
      })
    )

  return (
    <Card>
      <CardHeader>
        <CardTitle>Review submission</CardTitle>
        <CardDescription>
          {task.submitted_late ? "Submitted after the deadline." : "Submitted on time."}
        </CardDescription>
      </CardHeader>
      <CardContent className="gap-4">
        {submission?.note && <p className="break-words whitespace-pre-wrap">{submission.note}</p>}
        <FileList files={submission?.meta?.files ?? []} empty="No new files in this round. Earlier files are in the history." />
        <FormField
          label="Points to award"
          description={task.is_personal ? "Personal task: you decide, 0 to 1000." : `0 to ${cap}.`}
          error={validPoints ? undefined : `Enter a whole number from 0 to ${cap}.`}
        >
          <Input type="number" min={0} max={cap} step={1} value={points} onChange={(e) => setPoints(e.target.value)} />
        </FormField>
        <FormField label="Review note" description="Required when requesting a revision.">
          <Textarea aria-label="Review note" value={note} maxLength={5000} onChange={(e) => setNote(e.target.value)} />
        </FormField>
        <ErrorNote>{error}</ErrorNote>
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy || !validPoints} onClick={() => decide(true)}>
            <Check data-icon="inline-start" /> Approve
          </Button>
          <Button variant="outline" disabled={busy || !note.trim()} onClick={() => decide(false)}>
            <Undo2 data-icon="inline-start" /> Request revision
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}