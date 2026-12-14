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
import type { Feedback } from "@/features/reviews/api"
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
import { reviewTeamTask } from "@/features/team-tasks/api"
import type { Team } from "@/features/team-tasks/types"
import { useAction } from "@/features/tasks/use-action"

const fields = [
  ["positive", "What went well"],
  ["mistakes", "Mistakes"],
  ["improvements", "Areas to improve"],
  ["suggestions", "Suggestions"],
] as const

export function TeamReviewPanel({
  task,
  team,
  events,
  onDone,
}: {
  task: Task
  team: Team
  events: TaskEvent[]
  onDone: () => void
}) {
  const { run, busy, error } = useAction(onDone)
  const submission = latestSubmission(events)
  const [points, setPoints] = React.useState<Record<string, string>>(
    Object.fromEntries(team.members.map((m) => [m.employee_id, String(m.reward_points)]))
  )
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
  const isValid = (id: string, cap: number) => {
    const value = Number(points[id])
    return points[id] !== "" && Number.isInteger(value) && value >= 0 && value <= cap
  }
  const validPoints = team.members.every((m) => isValid(m.employee_id, m.reward_points))
  const rated = criteria.every((c) => picked[c.key]) && overall !== null

  const decide = (approve: boolean) =>
    void run(() =>
      reviewTeamTask({
        taskId: task.id,
        submissionId: submission?.id ?? null,
        approve,
        note,
        points: Object.fromEntries(
          team.members.map((m) => [m.employee_id, Number(points[m.employee_id]) || 0])
        ),
        ratings,
        feedback,
      })
    )

  return (
    <Card>
      <CardHeader>
        <CardTitle>Review team submission</CardTitle>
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
        <fieldset className="grid gap-2">
          <legend className="mb-2 font-medium">Points per member</legend>
          <p className="text-xs text-muted-foreground">
            The rating and feedback apply to everyone. Lower a number if someone contributed less.
          </p>
          {team.members.map((m) => (
            <label key={m.employee_id} className="flex items-center justify-between gap-3 text-sm">
              <span>
                {m.full_name}
                <span className="block text-xs text-muted-foreground">0 to {m.reward_points}</span>
              </span>
              <Input
                type="number"
                min={0}
                max={m.reward_points}
                className="w-24"
                aria-invalid={!isValid(m.employee_id, m.reward_points)}
                value={points[m.employee_id]}
                onChange={(e) => setPoints({ ...points, [m.employee_id]: e.target.value })}
              />
            </label>
          ))}
        </fieldset>
        <ErrorNote>{error}</ErrorNote>
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={busy || !validPoints || !rated}
            onClick={() => decide(true)}
          >
            <Check data-icon="inline-start" /> Approve for the team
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

