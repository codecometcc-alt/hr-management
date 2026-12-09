import * as React from "react"
import { CalendarCheck } from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import { EmptyState } from "@/components/shared/empty-state"
import { LoadingScreen } from "@/components/shared/loading-screen"
import { FormField } from "@/components/shared/form-field"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AttendanceTable } from "@/features/attendance/attendance-table"
import { AttendanceDetailDialog } from "@/features/attendance/detail-dialog"
import { isoDateDaysAgo } from "@/features/attendance/format"
import { useAttendanceList, useMyAttendance } from "@/features/attendance/hooks"
import { Pager } from "@/features/attendance/pager"
import { TodayPanel } from "@/features/attendance/today-panel"
import type { AttendanceRecord } from "@/features/attendance/types"
import { LeaveDaysPanel, TodayLeaveNotice } from "@/features/leaves/leave-days-panel"

export function EmployeeAttendancePage() {
  const my = useMyAttendance()
  const [from, setFrom] = React.useState(isoDateDaysAgo(30))
  const [to, setTo] = React.useState("")
  const [page, setPage] = React.useState(0)
  const [openId, setOpenId] = React.useState<string | null>(null)
  const history = useAttendanceList({ from: from || undefined, to: to || undefined }, page)
  const tz = my.state?.settings.timezone
  const opened = history.rows.find((r) => r.id === openId) ?? null

  // After an action, the history behind it is stale.
  const run = React.useCallback<typeof my.run>(
    async (action) => {
      await my.run(action)
      history.reload()
    },
    [my, history]
  )

  function open(row: AttendanceRecord) {
    setOpenId(row.id)
  }

  return (
    <>
      <PageHeader title="Attendance" description="Check in, take breaks and review your history." />

      <TodayLeaveNotice />
      {my.loading && <LoadingScreen label="Loading your attendance…" />}
      {my.error && !my.state && (
        <EmptyState
          icon={CalendarCheck}
          title="Could not load your attendance"
          description={my.error}
          action={<Button variant="outline" onClick={my.reload}>Try again</Button>}
        />
      )}
      {my.state && (
        <TodayPanel
          state={my.state}
          receivedAt={my.receivedAt}
          busy={my.busy}
          actionError={my.actionError}
          run={run}
        />
      )}

      <h2 className="mt-8 mb-3 text-base font-semibold">History</h2>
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

        <LeaveDaysPanel from={from || undefined} to={to || undefined} />

        {history.error ? (
          <EmptyState icon={CalendarCheck} title="Could not load history" description={history.error}
            action={<Button variant="outline" onClick={history.reload}>Try again</Button>} />
        ) : history.loading ? (
          <LoadingScreen label="Loading history…" />
        ) : (
          <>
            <AttendanceTable rows={history.rows} timeZone={tz} onOpen={open} emptyText="No attendance in this period yet." />
            {history.total > 0 && <Pager page={page} total={history.total} onPage={setPage} />}
          </>
        )}
      </div>

      <AttendanceDetailDialog record={opened} timeZone={tz} onClose={() => setOpenId(null)} />
    </>
  )
}