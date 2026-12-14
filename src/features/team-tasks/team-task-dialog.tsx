import * as React from "react"
import { FormField } from "@/components/shared/form-field"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import { isoToZonedInput } from "@/features/attendance/format"
import type { Employee } from "@/features/employees/types"
import { attachFile } from "@/features/tasks/api"
import { ErrorNote } from "@/features/tasks/badges"
import { messageOf } from "@/features/tasks/hooks"
import { MAX_FILE_BYTES, priorityLabels } from "@/features/tasks/logic"
import type { Task, TaskPriority } from "@/features/tasks/types"
import { saveTeamTask } from "@/features/team-tasks/api"
import { rewardModeLabels, shares, teamProblem } from "@/features/team-tasks/logic"
import { MemberPicker } from "@/features/team-tasks/member-picker"
import type { RewardMode, SubmitMode, Team } from "@/features/team-tasks/types"

type Props = {
  open: boolean
  onClose: () => void
  /** Pass both to edit. */
  task?: Task
  team?: Team
  employees: Employee[]
  timeZone: string
  onSaved: (taskId: string) => void
}

export function TeamTaskDialog({ open, ...rest }: Props) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && rest.onClose()}>
      <DialogContent className="max-h-[90svh] max-w-2xl overflow-y-auto">
        {open && <TeamTaskForm {...rest} />}
      </DialogContent>
    </Dialog>
  )
}

function TeamTaskForm({ task, team, employees, timeZone, onClose, onSaved }: Omit<Props, "open">) {
  const [members, setMembers] = React.useState(team?.members.map((m) => m.employee_id) ?? [])
  const [leader, setLeader] = React.useState(team?.leader_id ?? "")
  const [title, setTitle] = React.useState(task?.title ?? "")
  const [description, setDescription] = React.useState(task?.description ?? "")
  const [deliverables, setDeliverables] = React.useState(task?.deliverables ?? "")
  const [priority, setPriority] = React.useState<TaskPriority>(task?.priority ?? "medium")
  const [due, setDue] = React.useState(task ? isoToZonedInput(task.due_at, timeZone) : "")
  const [rewardMode, setRewardMode] = React.useState<RewardMode>(team?.reward_mode ?? "full")
  const [submitMode, setSubmitMode] = React.useState<SubmitMode>(team?.submit_mode ?? "any")
  const [reward, setReward] = React.useState(
    String(team ? (team.reward_mode === "split" ? team.total_points : team.members[0].reward_points) : 10)
  )
  const [custom, setCustom] = React.useState<Record<string, number>>(
    Object.fromEntries(team?.members.map((m) => [m.employee_id, m.reward_points]) ?? [])
  )
  const [files, setFiles] = React.useState<File[]>([])
  const [error, setError] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)
  // Set once the tasks exist, so retrying a failed upload cannot create duplicates.
  const [saved, setSaved] = React.useState<{ group_id: string; task_ids: string[] } | null>(null)

  const people = employees.filter(
    (e) => (e.role === "employee" && e.status === "active") || members.includes(e.id)
  )
  const points = shares(rewardMode, members, leader, Number(reward), custom)

  function changeMode(next: RewardMode) {
    // Start the custom inputs from what is on screen.
    if (next === "custom") setCustom(points)
    setRewardMode(next)
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const problem =
      !title.trim() ? "Enter a title."
      : !due ? "Set a deadline."
      : files.some((f) => f.size > MAX_FILE_BYTES) ? "Each file must be 10 MB or smaller."
      : teamProblem({ memberIds: members, leaderId: leader, rewardMode, reward: Number(reward), custom })
    setError(problem)
    if (problem) return

    setBusy(true)
    try {
      const result = await saveTeamTask({
        groupId: saved?.group_id ?? team?.group_id ?? null,
        memberIds: members,
        leaderId: leader,
        title,
        description,
        deliverables,
        priority,
        due,
        rewardMode,
        submitMode,
        rewardPoints: rewardMode === "custom" ? 0 : Number(reward),
        customPoints: rewardMode === "custom" ? custom : {},
      })
      setSaved(result)
      const remaining = [...files]
      while (remaining.length > 0) {
        for (const id of result.task_ids) await attachFile(id, "reference", remaining[0])
        remaining.shift()
        setFiles([...remaining])
      }
      onSaved(task?.id ?? result.task_ids[0])
      onClose()
    } catch (err) {
      setError(messageOf(err))
      setBusy(false)
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{team ? "Edit team task" : "Assign a team task"}</DialogTitle>
        <DialogDescription>
          One task, shared work, one review. Deadline is in company time ({timeZone}).
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} className="grid gap-4" noValidate>
        <MemberPicker
          people={people}
          selected={members}
          leaderId={leader}
          locked={Boolean(team) || Boolean(saved)}
          onChange={(next, nextLeader) => {
            setMembers(next)
            setLeader(nextLeader)
          }}
          points={points}
          onPoints={rewardMode === "custom" ? (id, v) => setCustom((c) => ({ ...c, [id]: v })) : undefined}
        />
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField label="Reward type">
            <NativeSelect aria-label="Reward type" value={rewardMode} onChange={(e) => changeMode(e.target.value as RewardMode)}>
              {Object.entries(rewardModeLabels).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </NativeSelect>
          </FormField>
          {rewardMode !== "custom" && (
            <FormField label={rewardMode === "split" ? "Total points" : "Points each"}>
              <Input type="number" min={0} max={1000} value={reward} onChange={(e) => setReward(e.target.value)} />
            </FormField>
          )}
          <FormField label="Who can submit">
            <NativeSelect aria-label="Who can submit" value={submitMode} onChange={(e) => setSubmitMode(e.target.value as SubmitMode)}>
              <option value="any">Any member</option>
              <option value="leader">Leader only</option>
            </NativeSelect>
          </FormField>
        </div>
        <FormField label="Title">
          <Input value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
        </FormField>
        <FormField label="Description">
          <Textarea aria-label="Description" value={description} maxLength={5000} onChange={(e) => setDescription(e.target.value)} />
        </FormField>
        <FormField label="Expected deliverables">
          <Textarea aria-label="Expected deliverables" value={deliverables} maxLength={5000} onChange={(e) => setDeliverables(e.target.value)} />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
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
        </div>
        <FormField label="Reference files" description="Up to 10 MB each. Every member gets a copy.">
          <Input type="file" multiple className="py-1.5" onChange={(e) => setFiles([...(e.target.files ?? [])])} />
        </FormField>
        <ErrorNote>{error}</ErrorNote>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
            {saved && !team ? "Close" : "Cancel"}
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : saved || team ? "Save changes" : "Create team task"}
          </Button>
        </DialogFooter>
      </form>
    </>
  )
}
