import * as React from "react"
import { CalendarCheck } from "lucide-react"
import { EmptyState } from "@/components/shared/empty-state"
import { FormField } from "@/components/shared/form-field"
import { LoadingScreen } from "@/components/shared/loading-screen"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AttendanceTable } from "@/features/attendance/attendance-table"
import { AttendanceDetailDialog } from "@/features/attendance/detail-dialog"
import { isoDateDaysAgo } from "@/features/attendance/format"
import { useAttendanceList, useAttendanceSettings } from "@/features/attendance/hooks"
import { Pager } from "@/features/attendance/pager"
import type { Employee } from "@/features/employees/types"
import { LeaveDaysPanel } from "@/features/leaves/leave-days-panel"

/** Profile tab: one employee's attendance days, with their approved leave. */
export function AttendanceHistory({ employee }: { employee: Employee }) {
  const { settings } = useAttendanceSettings()
  const [from, setFrom] = React.useState(isoDateDaysAgo(30))
  const [to, setTo] = React.useState("")
  const [page, setPage] = React.useState(0)
  const [openId, setOpenId] = React.useState<string | null>(null)
  const list = useAttendanceList(
    { employeeId: employee.id, from: from || undefined, to: to || undefined },
    page
  )
  const opened = list.rows.find((r) => r.id === openId) ?? null

  return (
    <div className="grid gap-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <FormField label="From">
          <Input type="date" value={from} max={to || undefined} onChange={(e) => { setFrom(e.target.value); setPage(0) }} />
        </FormField>
        <FormField label="To">
          <Input type="date" value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); setPage(0) }} />
        </FormField>
        <Button variant="outline" onClick={() => { setFrom(""); setTo(""); setPage(0) }}>All time</Button>
      </div>

      <LeaveDaysPanel from={from || undefined} to={to || undefined} employeeId={employee.id} />

      {list.error ? (
        <EmptyState
          icon={CalendarCheck}
          title="Could not load attendance"
          description={list.error}
          action={<Button variant="outline" onClick={list.reload}>Try again</Button>}
        />
      ) : list.loading ? (
        <LoadingScreen label="Loading attendance…" />
      ) : (
        <>
          <AttendanceTable
            rows={list.rows}
            timeZone={settings?.timezone}
            onOpen={(r) => setOpenId(r.id)}
            emptyText="No attendance in this period."
          />
          {list.total > 0 && <Pager page={page} total={list.total} onPage={setPage} />}
        </>
      )}

      <AttendanceDetailDialog record={opened} timeZone={settings?.timezone} onClose={() => setOpenId(null)} />
    </div>
  )
}