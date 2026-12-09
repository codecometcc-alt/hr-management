import { StatCard } from "@/components/shared/stat-card"
import { Button } from "@/components/ui/button"
import { useAttendanceSettings } from "@/features/attendance/hooks"
import { formatDateTime } from "@/features/attendance/format"
import { useAuth } from "@/features/auth/auth-context"
import type { Employee } from "@/features/employees/types"
import { summarize, type Entry } from "@/features/points/logic"
import { ErrorNote } from "@/features/tasks/badges"
import { useResource } from "@/features/tasks/hooks"
import { useAction } from "@/features/tasks/use-action"
import { supabase } from "@/lib/supabase"

type Tx = Entry & { id: number; employee_id: string; category: string; reason: string; task_id: string | null; attendance_id: string | null; created_by: string | null }

async function load(employeeId?: string) {
  const all: Tx[] = []
  for (let from = 0; ; from += 1000) {
    let q = supabase.from("point_transactions").select("*").order("id", { ascending: false }).range(from, from + 999)
    if (employeeId) q = q.eq("employee_id", employeeId)
    const { data, error } = await q
    if (error) throw error
    all.push(...(data as Tx[]))
    if (data.length < 1000) return all
  }
}

export function PointsPanel({ employeeId, staff }: { employeeId?: string; staff?: Employee[] }) {
  const { role } = useAuth()
  const tz = useAttendanceSettings().settings?.timezone
  const { data, error, reload } = useResource(`points:${employeeId ?? ""}`, () => load(employeeId))
  const action = useAction(reload)
  if (!data) return <ErrorNote>{error}</ErrorNote>
  const total = summarize(data, tz)
  const name = (id: string | null) => staff?.find((e) => e.id === id)?.full_name
  const decide = (id: number, approve: boolean) =>
    void action.run(async () => {
      const { error } = await supabase.rpc("points_decide", { p_id: id, p_approve: approve })
      if (error) throw error
    })

  return (
    <div className="grid gap-4 text-sm">
      {employeeId ? (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard label="Current points" value={total.balance} />
            <StatCard label="Total earned" value={total.earned} />
            <StatCard label="Total deducted" value={total.deducted} />
          </div>
          <p>Monthly: {Object.entries(total.months).sort().reverse().slice(0, 6).map(([m, v]) => `${m}: ${v}`).join(", ") || "none yet"}</p>
        </>
      ) : (
        <ul>
          {staff?.map((e) => (
            <li key={e.id} className="flex justify-between border-b py-1">
              <span>{e.full_name}</span>
              <b>{summarize(data.filter((t) => t.employee_id === e.id)).balance}</b>
            </li>
          ))}
        </ul>
      )}
      <h2 className="font-semibold">History</h2>
      <ErrorNote>{action.error}</ErrorNote>
      <ul>
        {data.map((t) => (
          <li key={t.id} className="flex flex-wrap items-center gap-2 border-b py-2">
            <b className="w-12 tabular-nums">{t.amount > 0 ? `+${t.amount}` : t.amount}</b>
            <span className="flex-1">
              {staff && `${name(t.employee_id) ?? ""}: `}{t.reason}
              <span className="block text-xs text-muted-foreground">
                {t.category}, {formatDateTime(t.created_at, tz)}, by {t.created_by ? "Admin" : "System"}
                {t.attendance_id && ", linked to attendance"}
                {t.status !== "posted" && `, ${t.status}`}
              </span>
            </span>
            {t.task_id && <a className="underline" href={`/${role}/tasks/${t.task_id}`}>Task</a>}
            {role === "admin" && t.status === "pending" && (
              <>
                <Button size="sm" disabled={action.busy} onClick={() => decide(t.id, true)}>Approve</Button>
                <Button size="sm" variant="outline" disabled={action.busy} onClick={() => decide(t.id, false)}>Reject</Button>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}