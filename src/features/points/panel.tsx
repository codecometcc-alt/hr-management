import * as React from "react"
import { NativeSelect } from "@/components/ui/native-select"
import { useAttendanceSettings } from "@/features/attendance/hooks"
import { useAuth } from "@/features/auth/auth-context"
import { listRules, loadLedgerFresh } from "@/features/points/api"
import { EntryList } from "@/features/points/entry-list"
import { emptyFilter, filterEntries, type HistoryFilter } from "@/features/points/logic"
import { HowPointsWork, MonthlyChart, PointsStats } from "@/features/points/summary"
import { ErrorNote } from "@/features/tasks/badges"
import { useResource } from "@/features/tasks/hooks"

/**
 * One employee's points: totals, monthly trend, how points work and the
 * full history with the reason for every entry. Used on My Points and on
 * the admin's employee profile.
 */
export function PointsPanel({ employeeId }: { employeeId: string }) {
  const { role } = useAuth()
  const timeZone = useAttendanceSettings().settings?.timezone
  const ledger = useResource(`points-ledger:${employeeId}`, () => loadLedgerFresh(employeeId))
  const rules = useResource("points-rules", listRules)
  const [type, setType] = React.useState<HistoryFilter["type"]>("all")

  if (!ledger.data)
    return ledger.error ? <ErrorNote>{ledger.error}</ErrorNote> : <p className="text-sm text-muted-foreground">Loading points…</p>

  const shown = filterEntries(ledger.data, { ...emptyFilter, type }, timeZone)
  return (
    <div className="grid gap-6 *:min-w-0">
      <PointsStats entries={ledger.data} timeZone={timeZone} />
      <div className="grid items-start gap-6 *:min-w-0 lg:grid-cols-2">
        <MonthlyChart entries={ledger.data} timeZone={timeZone} />
        {rules.data && <HowPointsWork rules={rules.data} />}
      </div>
      <section className="grid gap-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-semibold">Point history</h2>
            <p className="text-sm text-muted-foreground">Every point added or taken away, and why.</p>
          </div>
          <NativeSelect aria-label="Show" value={type} onChange={(e) => setType(e.target.value as HistoryFilter["type"])}>
            <option value="all">All entries</option>
            <option value="awards">Earned</option>
            <option value="deductions">Deducted</option>
            <option value="pending">Waiting for approval</option>
          </NativeSelect>
        </div>
        <ErrorNote>{ledger.error}</ErrorNote>
        <EntryList
          entries={shown}
          timeZone={timeZone}
          role={role === "admin" ? "admin" : "employee"}
          emptyText={type === "all" ? "Complete tasks, do quality work and keep good attendance to earn points." : "Nothing here for this filter."}
        />
      </section>
    </div>
  )
}