import * as React from "react"
import { MinusCircle, PlusCircle } from "lucide-react"
import { FormField } from "@/components/shared/form-field"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import { listAttendance } from "@/features/attendance/api"
import type { Employee } from "@/features/employees/types"
import { addPoints } from "@/features/points/api"
import { ruleCondition, signed } from "@/features/points/logic"
import type { Rule, RuleKind } from "@/features/points/types"
import { listReviews } from "@/features/reviews/api"
import { listTasks } from "@/features/tasks/api"
import { ErrorNote } from "@/features/tasks/badges"
import { useResource } from "@/features/tasks/hooks"
import { useAction } from "@/features/tasks/use-action"
import { formatDate } from "@/lib/format"
import { cn } from "@/lib/utils"

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  staff: Employee[]
  rules: Rule[]
  balances: Map<string, { balance: number }>
  /** Preselects an employee, e.g. from the balances table. */
  initialEmployeeId?: string
  initialKind?: RuleKind
  onSaved: () => void
}

type Need = "review" | "task" | "date" | "optional"

function needOf(rule: Rule | undefined): Need {
  if (!rule) return "optional"
  if (rule.category === "quality" || rule.trigger === "quality_high" || rule.trigger === "quality_exceptional") return "review"
  if (rule.trigger === "task_completed" || rule.trigger === "task_early" || rule.trigger === "deadline_missed") return "task"
  if (rule.trigger === "absence") return "date"
  return "optional"
}

export function AdjustPointsDialog(props: Props) {
  // Remount on open so every opening starts with a clean form and a new request id.
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-w-xl">{props.open && <AdjustForm {...props} />}</DialogContent>
    </Dialog>
  )
}

function AdjustForm({ onOpenChange, staff, rules, balances, initialEmployeeId, initialKind, onSaved }: Props) {
  const [kind, setKind] = React.useState<RuleKind>(initialKind ?? "award")
  const [employeeId, setEmployeeId] = React.useState(initialEmployeeId ?? "")
  const [ruleId, setRuleId] = React.useState("")
  const [points, setPoints] = React.useState("")
  const [related, setRelated] = React.useState("")
  const [date, setDate] = React.useState("")
  const [reason, setReason] = React.useState("")
  const [requestId] = React.useState(() => crypto.randomUUID())
  const { run, busy, error } = useAction(() => undefined)

  const choices = rules.filter((r) => r.active && r.kind === kind)
  const rule = rules.find((r) => r.id === ruleId)
  const need = needOf(rule)
  const employee = staff.find((e) => e.id === employeeId)

  const records = useResource(`points-related:${employeeId}:${need}`, async (): Promise<[string, string][]> => {
    if (!employeeId || need === "date") return []
    if (need === "review")
      return (await listReviews({ employeeId }))
        .filter((r) => r.decision === "approved")
        .map((r) => [`review:${r.id}`, `${r.tasks?.title ?? "Task"} · rated ${Number(Number(r.overall).toFixed(1))}/5`])
    const tasks = (await listTasks(employeeId)).map((t): [string, string] => [`task:${t.id}`, `Task: ${t.title}`])
    if (need === "task") return tasks
    const days = (await listAttendance({ employeeId }, 0)).rows.map((d): [string, string] => [
      `day:${d.id}`,
      `Attendance: ${formatDate(d.work_date)}${d.is_late ? " (late)" : ""}`,
    ])
    return [...tasks, ...days]
  })

  const value = Number(points)
  const pointsOk = Number.isInteger(value) && value >= 1 && value <= 1000
  const relatedOk = need === "optional" || (need === "date" ? date !== "" : related !== "")
  const reasonOk = reason.trim().length >= 5
  const ready = employee && rule && pointsOk && relatedOk && reasonOk
  const current = balances.get(employeeId)?.balance ?? 0
  const change = kind === "award" ? value : -value

  function pickKind(k: RuleKind) {
    setKind(k)
    setRuleId("")
    setPoints("")
    setRelated("")
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!ready) return
    const [type, id] = related.split(":")
    const ok = await run(() =>
      addPoints({
        employeeId,
        ruleId,
        points: value,
        reason: reason.trim(),
        requestId,
        taskId: type === "task" ? id : null,
        attendanceId: type === "day" ? id : null,
        reviewId: type === "review" ? Number(id) : null,
        date: need === "date" ? date : null,
      })
    )
    if (ok) {
      onSaved()
      onOpenChange(false)
    }
  }

  return (
    <form className="grid gap-5" onSubmit={(e) => void submit(e)}>
      <DialogHeader>
        <DialogTitle>Add or deduct points</DialogTitle>
        <DialogDescription>The employee sees the reason you write here next to the points.</DialogDescription>
      </DialogHeader>

      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Add or deduct">
        {(["award", "deduction"] as const).map((k) => {
          const on = kind === k
          const Icon = k === "award" ? PlusCircle : MinusCircle
          return (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => pickKind(k)}
              className={cn(
                "flex h-11 items-center justify-center gap-2 rounded-lg text-sm font-medium ring-1 outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                on
                  ? k === "award"
                    ? "bg-success/10 text-success ring-success/40"
                    : "bg-destructive/10 text-destructive ring-destructive/40"
                  : "text-muted-foreground ring-border hover:bg-muted"
              )}
            >
              <Icon className="size-4" aria-hidden /> {k === "award" ? "Add points" : "Deduct points"}
            </button>
          )
        })}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Employee">
          <NativeSelect aria-label="Employee" value={employeeId} onChange={(e) => { setEmployeeId(e.target.value); setRelated("") }}>
            <option value="">Choose…</option>
            {staff.map((e) => (
              <option key={e.id} value={e.id}>{e.full_name}</option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField label={kind === "award" ? "Reason type" : "Deduction type"}>
          <NativeSelect
            aria-label={kind === "award" ? "Reason type" : "Deduction type"}
            value={ruleId}
            onChange={(e) => {
              const r = rules.find((x) => x.id === e.target.value)
              setRuleId(e.target.value)
              setPoints(r ? String(r.points) : "")
              setRelated("")
              setDate("")
            }}
          >
            <option value="">Choose…</option>
            {choices.map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </NativeSelect>
        </FormField>
      </div>
      {rule && <p className="-mt-2 text-xs text-muted-foreground">{ruleCondition(rule)}</p>}

      <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
        <FormField label="Points" error={points !== "" && !pointsOk ? "1 to 1000" : undefined}>
          <Input aria-label="Points" type="number" min={1} max={1000} step={1} value={points} onChange={(e) => setPoints(e.target.value)} />
        </FormField>
        {need === "date" ? (
          <FormField label="Day of the absence">
            <Input aria-label="Day of the absence" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </FormField>
        ) : (
          <FormField
            label={need === "review" ? "Approved work review" : need === "task" ? "Task" : "Link to a task or day (optional)"}
            description={need === "review" ? "Quality points always come from an approved review." : undefined}
          >
            <NativeSelect aria-label={need === "review" ? "Approved work review" : need === "task" ? "Task" : "Linked task or day"} value={related} disabled={!employeeId} onChange={(e) => setRelated(e.target.value)}>
              <option value="">{!employeeId ? "Choose an employee first" : records.loading ? "Loading…" : need === "optional" ? "None" : "Choose…"}</option>
              {records.data?.map(([v, label]) => (
                <option key={v} value={v}>{label}</option>
              ))}
            </NativeSelect>
          </FormField>
        )}
      </div>

      <FormField label="Reason" description="Required. Be specific: what happened and when." error={reason !== "" && !reasonOk ? "At least 5 characters." : undefined}>
        <Textarea aria-label="Reason" maxLength={500} placeholder={kind === "award" ? "e.g. Fixed the invoice bug over the weekend without being asked." : "e.g. Shared a client password over chat on 3 Dec (IT policy 4.2)."} value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormField>

      {employee && rule && pointsOk && (
        <p className={cn("rounded-lg px-3 py-2 text-sm", kind === "award" ? "bg-success/10" : "bg-destructive/10")}>
          <b>{employee.full_name}</b> {kind === "award" ? "gets" : "loses"}{" "}
          <b className="tabular-nums">{Math.abs(change)} points</b> for “{rule.name}”. Balance {current} → <b className="tabular-nums">{current + change}</b>.
        </p>
      )}

      <ErrorNote>{error}</ErrorNote>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
        <Button type="submit" variant={kind === "award" ? "default" : "destructive"} disabled={busy || !ready}>
          {kind === "award" ? `Add ${pointsOk ? signed(value) : ""} points` : `Deduct ${pointsOk ? value : ""} points`}
        </Button>
      </DialogFooter>
    </form>
  )
}