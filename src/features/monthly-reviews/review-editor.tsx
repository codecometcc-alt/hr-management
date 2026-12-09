import * as React from "react"
import { Link } from "react-router"
import { ArrowLeft, Save, Send } from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import { FormField } from "@/components/shared/form-field"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import type { Employee } from "@/features/employees/types"
import { publishReview, saveReviewDraft } from "@/features/monthly-reviews/api"
import { MetricsView } from "@/features/monthly-reviews/metrics-view"
import type { MonthMetrics, MonthlyReview } from "@/features/monthly-reviews/types"
import { monthLabel } from "@/features/points/logic"
import { ErrorNote } from "@/features/tasks/badges"
import { useAction } from "@/features/tasks/use-action"

type Props = {
  employee: Employee
  month: string
  review: MonthlyReview | null
  current: MonthMetrics
  previous: MonthMetrics
  /** Today in the company time zone, `YYYY-MM-DD`. */
  today: string
  onChanged: () => void
}

/** The admin's draft: live metrics, three written parts, save and publish. */
export function ReviewEditor({ employee, month, review, current, previous, today, onChanged }: Props) {
  const [achievements, setAchievements] = React.useState(review?.achievements ?? "")
  const [improvements, setImprovements] = React.useState(review?.improvements ?? "")
  const [feedback, setFeedback] = React.useState(review?.feedback ?? "")
  const [confirming, setConfirming] = React.useState(false)
  const [savedNote, setSavedNote] = React.useState(false)
  const { run, busy, error } = useAction(onChanged)

  const input = { employeeId: employee.id, month, achievements, improvements, feedback }
  const finished = month < today.slice(0, 7)
  const blockers: string[] = []
  if (!finished) blockers.push("This month has not ended yet. A review can only be published after the month ends.")
  if (feedback.trim().length < 5) blockers.push("Write some feedback before publishing.")
  if (current.attendance.openSessions > 0)
    blockers.push(
      `${current.attendance.openSessions} attendance ${current.attendance.openSessions === 1 ? "session was" : "sessions were"} never closed. Correct ${current.attendance.openSessions === 1 ? "it" : "them"} on the Attendance page first.`
    )

  async function save() {
    setSavedNote(false)
    if (await run(() => saveReviewDraft(input))) setSavedNote(true)
  }

  async function publish() {
    const ok = await run(() =>
      publishReview({
        ...input,
        snapshot: { version: 1, generatedAt: new Date().toISOString(), current, previous },
      })
    )
    if (ok) setConfirming(false)
  }

  return (
    <div className="grid gap-6">
      <div>
        <Button variant="ghost" size="sm" render={<Link to="/admin/monthly-reviews" />}>
          <ArrowLeft data-icon="inline-start" /> All reviews
        </Button>
      </div>
      <PageHeader
        title={`${employee.full_name} · ${monthLabel(month, "long")}`}
        description="Check the figures, write your review, then publish it."
        actions={<Badge variant="warning">{review ? "Draft" : "Not started"}</Badge>}
      />

      <MetricsView current={current} previous={previous} />

      <Card>
        <CardHeader>
          <CardTitle>Your review</CardTitle>
          <CardDescription>
            The employee sees this and the figures above once you publish. Until then nothing is visible to them.
          </CardDescription>
        </CardHeader>
        <CardContent className="gap-4">
          <div className="grid gap-4 md:grid-cols-2">
            <FormField label="Achievements">
              <Textarea
                aria-label="Achievements"
                className="min-h-28"
                maxLength={5000}
                value={achievements}
                onChange={(e) => setAchievements(e.target.value)}
              />
            </FormField>
            <FormField label="Areas to improve">
              <Textarea
                aria-label="Areas to improve"
                className="min-h-28"
                maxLength={5000}
                value={improvements}
                onChange={(e) => setImprovements(e.target.value)}
              />
            </FormField>
          </div>
          <FormField label="Feedback" description="Required to publish.">
            <Textarea
              aria-label="Feedback"
              className="min-h-32"
              maxLength={5000}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
            />
          </FormField>

          <ErrorNote>{error}</ErrorNote>
          {savedNote && !error && (
            <p role="status" className="text-sm text-success">
              Draft saved.
            </p>
          )}
          {blockers.length > 0 && (
            <ul className="grid gap-1 text-sm text-muted-foreground">
              {blockers.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={busy} onClick={() => void save()}>
              <Save data-icon="inline-start" /> Save draft
            </Button>
            <Button disabled={busy || blockers.length > 0} onClick={() => setConfirming(true)}>
              <Send data-icon="inline-start" /> Publish review
            </Button>
          </div>
        </CardContent>
      </Card>

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Publish this review?</DialogTitle>
            <DialogDescription>
              {employee.full_name} will be able to see the {monthLabel(month, "long")} review. The figures are saved
              exactly as shown now and cannot be edited or changed afterwards, even if attendance, tasks or points
              change later.
            </DialogDescription>
          </DialogHeader>
          <ErrorNote>{error}</ErrorNote>
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setConfirming(false)}>
              Cancel
            </Button>
            <Button disabled={busy} onClick={() => void publish()}>
              {busy ? "Publishing…" : "Publish"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}