import * as React from "react"
import { Check, Undo2 } from "lucide-react"
import { FormField } from "@/components/shared/form-field"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import { submitReview, type Feedback } from "@/features/reviews/api"
import {
  average,
  criteria,
  score,
  type Ratings,
} from "@/features/reviews/logic"
import { ErrorNote } from "@/features/tasks/badges"
import { FileList } from "@/features/tasks/file-list"
import { latestSubmission } from "@/features/tasks/logic"
import type { Task, TaskEvent } from "@/features/tasks/types"
import { useAction } from "@/features/tasks/use-action"

const fields = [
  ["positive", "What went well"],
  ["mistakes", "Mistakes"],
  ["improvements", "Areas to improve"],
  ["suggestions", "Suggestions"],
] as const

export function ReviewPanel({
  task,
  events,
  onDone,
}: {
  task: Task
  events: TaskEvent[]
  onDone: () => void
}) {
  const { run, busy, error } = useAction(onDone)
  const submission = latestSubmission(events)
  const cap = task.is_personal ? 1000 : task.reward_points
  const [points, setPoints] = React.useState(String(task.reward_points))
  const [note, setNote] = React.useState("")
  // "" = not chosen yet, "na" = not applicable
  const [picked, setPicked] = React.useState<Record<string, string>>({})
  const [feedback, setFeedback] = React.useState<Feedback>({
    positive: "",
    mistakes: "",
    improvements: "",
    suggestions: "",
  })

  const ratings = Object.fromEntries(
    criteria.map((c) => [c.key, Number(picked[c.key]) || null])
  ) as Ratings
  const overall = average(Object.values(ratings))
  const value = Number(points)
  const validPoints =
    points !== "" && Number.isInteger(value) && value >= 0 && value <= cap
  const rated = criteria.every((c) => picked[c.key]) && overall !== null

  const decide = (approve: boolean) =>
    void run(() =>
      submitReview({
        taskId: task.id,
        submissionId: submission?.id ?? null,
        approve,
        note,
        points: approve ? value : null,
        ratings,
        feedback,
      })
    )

  return (
    <Card>
      <CardHeader>
        <CardTitle>Review submission</CardTitle>
        <CardDescription>
          {task.submitted_late
            ? "Submitted after the deadline."
            : "Submitted on time."}
        </CardDescription>
      </CardHeader>
      <CardContent className="gap-4">
        {submission?.note && (
          <p className="break-words whitespace-pre-wrap">{submission.note}</p>
        )}
        <FileList
          files={submission?.meta?.files ?? []}
          empty="No new files in this round. Earlier files are in the history."
        />

        <fieldset className="grid gap-2">
          <legend className="mb-2 font-medium">
            Quality rating: {score(overall)}
          </legend>
          {criteria.map((c) => (
            <label
              key={c.key}
              className="flex items-center justify-between gap-3"
            >
              <span>
                {c.label}
                <span className="block text-xs text-muted-foreground">
                  {c.question}
                </span>
              </span>
              <NativeSelect
                value={picked[c.key] ?? ""}
                onChange={(e) =>
                  setPicked({ ...picked, [c.key]: e.target.value })
                }
              >
                <option value="">Rate</option>
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
                <option value="na">Not applicable</option>
              </NativeSelect>
            </label>
          ))}
        </fieldset>

        {fields.map(([key, label]) => (
          <FormField key={key} label={label}>
            <Textarea
              aria-label={label}
              maxLength={5000}
              value={feedback[key]}
              onChange={(e) =>
                setFeedback({ ...feedback, [key]: e.target.value })
              }
            />
          </FormField>
        ))}
        <FormField
          label="Summary or revision request"
          description="Required when requesting a revision."
        >
          <Textarea
            aria-label="Summary or revision request"
            maxLength={5000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </FormField>
        <FormField
          label="Reward points"
          description={`Set separately from the rating. 0 to ${cap}.`}
          error={
            validPoints ? undefined : `Enter a whole number from 0 to ${cap}.`
          }
        >
          {value === 0 && (
            <p className="text-sm text-warning">
              Reward is 0. To give points, first set the task's reward with
              Edit.
            </p>
          )}
          <Input
            type="number"
            min={0}
            max={cap}
            step={1}
            value={points}
            onChange={(e) => setPoints(e.target.value)}
          />
        </FormField>
        <ErrorNote>{error}</ErrorNote>
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={busy || !validPoints || !rated}
            onClick={() => decide(true)}
          >
            <Check data-icon="inline-start" /> Approve
          </Button>
          <Button
            variant="outline"
            disabled={busy || !note.trim()}
            onClick={() => decide(false)}
          >
            <Undo2 data-icon="inline-start" /> Request revision
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
