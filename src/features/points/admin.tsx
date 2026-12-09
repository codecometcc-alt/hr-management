import * as React from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { listAttendance } from "@/features/attendance/api"
import { ApiError, } from "@/features/employees/api"
import type { Employee } from "@/features/employees/types"
import { listReviews } from "@/features/reviews/api"
import { listTasks } from "@/features/tasks/api"
import { ErrorNote } from "@/features/tasks/badges"
import { useResource } from "@/features/tasks/hooks"
import { useAction } from "@/features/tasks/use-action"
import { supabase } from "@/lib/supabase"

type Rule = { id: string; name: string; points: number; kind: string; category: string; active: boolean; requires_approval: boolean; trigger: string | null; threshold: number | null }

function check(error: { message: string } | null) {
  if (error) throw new ApiError(error.message)
}
async function loadRules() {
  const { data, error } = await supabase.from("point_rules").select("*").order("name")
  check(error)
  return data as Rule[]
}

export function AddPoints({ staff, onSaved }: { staff: Employee[]; onSaved: () => void }) {
  const rules = useResource("rules", loadRules)
  const [f, setF] = React.useState({ employee: "", rule: "", points: "", reason: "", related: "" })
  const [request, setRequest] = React.useState(() => crypto.randomUUID())
  const rule = rules.data?.find((r) => r.id === f.rule)
  const quality = rule?.category === "quality"
  const records = useResource(`related:${f.employee}:${quality}`, async () => {
    if (!f.employee) return []
    if (quality)
      return (await listReviews({ employeeId: f.employee }))
        .filter((r) => r.decision === "approved")
        .map((r) => [`review:${r.id}`, `${r.tasks?.title} (${r.overall}/5)`])
    const [tasks, days] = await Promise.all([listTasks(f.employee), listAttendance({ employeeId: f.employee }, 0)])
    return [
      ...tasks.map((t) => [`task:${t.id}`, `Task: ${t.title}`]),
      ...days.rows.map((d) => [`day:${d.id}`, `Attendance: ${d.work_date}`]),
    ]
  })
  const { run, busy, error } = useAction(rules.reload)
  const set = (key: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [key]: e.target.value })

  async function submit() {
    const [type, id] = f.related.split(":")
    const ok = await run(async () => {
      const { error } = await supabase.rpc("points_add", {
        p_employee: f.employee, p_rule: f.rule, p_points: Number(f.points), p_reason: f.reason, p_request: request,
        p_task: type === "task" ? id : null,
        p_attendance: type === "day" ? id : null,
        p_review: type === "review" ? Number(id) : null,
      })
      check(error)
    })
    if (!ok) return
    setF({ employee: "", rule: "", points: "", reason: "", related: "" })
    setRequest(crypto.randomUUID())
    onSaved()
  }

  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <NativeSelect aria-label="Employee" value={f.employee} onChange={(e) => setF({ ...f, employee: e.target.value, related: "" })}>
        <option value="">Employee</option>
        {staff.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
      </NativeSelect>
      <NativeSelect aria-label="Rule" value={f.rule} onChange={(e) => setF({ ...f, rule: e.target.value, related: "", points: String(rules.data?.find((r) => r.id === e.target.value)?.points ?? "") })}>
        <option value="">Activity</option>
        {rules.data?.filter((r) => r.active).map((r) => <option key={r.id} value={r.id}>{r.name} ({r.kind})</option>)}
      </NativeSelect>
      <Input aria-label="Points" type="number" min={1} max={1000} placeholder="Points" value={f.points} onChange={set("points")} />
      <NativeSelect aria-label="Related record" value={f.related} onChange={set("related")}>
        <option value="">{quality ? "Approved review (required)" : "Related record (optional)"}</option>
        {records.data?.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </NativeSelect>
      <Input aria-label="Reason" placeholder="Reason (required)" value={f.reason} onChange={set("reason")} />
      <Button disabled={busy || !f.employee || !f.rule || !f.points || !f.reason.trim()} onClick={() => void submit()}>
        {rule?.kind === "deduction" ? "Deduct points" : "Add points"}
      </Button>
      <ErrorNote>{error}</ErrorNote>
    </div>
  )
}

function RuleRow({ rule, onSaved }: { rule: Partial<Rule>; onSaved: () => void }) {
  const [r, setR] = React.useState(rule)
  const { run, busy, error } = useAction(onSaved)
  const save = () => void run(async () => {
    const table = supabase.from("point_rules")
    check((await (r.id ? table.update(r).eq("id", r.id) : table.insert(r))).error)
  })
  return (
    <div className="flex flex-wrap items-center gap-2 border-b py-2 text-sm">
      <Input aria-label="Activity name" className="w-52" placeholder="New activity" value={r.name ?? ""} onChange={(e) => setR({ ...r, name: e.target.value })} />
      <Input aria-label="Points" className="w-20" type="number" value={r.points ?? ""} onChange={(e) => setR({ ...r, points: Number(e.target.value) })} />
      <NativeSelect aria-label="Type" disabled={!!r.trigger} value={r.kind} onChange={(e) => setR({ ...r, kind: e.target.value })}>
        <option value="award">Award</option>
        <option value="deduction">Deduction</option>
      </NativeSelect>
      <Input aria-label="Category" className="w-32" disabled={!!r.trigger} value={r.category ?? ""} onChange={(e) => setR({ ...r, category: e.target.value })} />
      {r.threshold != null && (
        <Input aria-label="Threshold" title={r.trigger === "late" ? "Late days per month" : "Minimum quality rating"} className="w-20" type="number" step="0.1" value={r.threshold} onChange={(e) => setR({ ...r, threshold: Number(e.target.value) })} />
      )}
      <label><input type="checkbox" checked={r.active} onChange={(e) => setR({ ...r, active: e.target.checked })} /> Active</label>
      {r.trigger && <label><input type="checkbox" checked={r.requires_approval} onChange={(e) => setR({ ...r, requires_approval: e.target.checked })} /> Needs approval</label>}
      <Button size="sm" variant="outline" disabled={busy || !r.name || !r.points || !r.category} onClick={save}>Save</Button>
      <ErrorNote>{error}</ErrorNote>
    </div>
  )
}

export function Rules() {
  const rules = useResource("rules-settings", loadRules)
  const count = rules.data?.length ?? 0
  return (
    <section>
      <h2 className="font-semibold">Point rules</h2>
      <ErrorNote>{rules.error}</ErrorNote>
      {rules.data?.map((r) => <RuleRow key={r.id} rule={r} onSaved={rules.reload} />)}
      <RuleRow key={`new:${count}`} rule={{ kind: "award", active: true }} onSaved={rules.reload} />
    </section>
  )
}