import * as React from "react"
import { CalendarCheck } from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import { EmptyState } from "@/components/shared/empty-state"
import { FormField } from "@/components/shared/form-field"
import { LoadingScreen } from "@/components/shared/loading-screen"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { AttendanceTable } from "@/features/attendance/attendance-table"
import { CorrectionDialog } from "@/features/attendance/correction-dialog"
import { AttendanceDetailDialog } from "@/features/attendance/detail-dialog"
import { isoDateDaysAgo } from "@/features/attendance/format"
import { useAttendanceList, useAttendanceSettings } from "@/features/attendance/hooks"
import { Pager } from "@/features/attendance/pager"
import { useEmployees } from "@/features/employees/hooks"
import { LeaveDaysPanel } from "@/features/leaves/leave-days-panel"

export function AdminAttendancePage() {
  const { employees } = useEmployees()
  const { settings } = useAttendanceSettings()
  const [employeeId, setEmployeeId] = React.useState("")
  const [from, setFrom] = React.useState(isoDateDaysAgo(7))
  const [to, setTo] = React.useState("")
  const [page, setPage] = React.useState(0)
  const [openId, setOpenId] = React.useState<string | null>(null)
  const [correctId, setCorrectId] = React.useState<string | null>(null)

  const list = useAttendanceList(
    { employeeId: employeeId || undefined, from: from || undefined, to: to || undefined },
    page
  )
  const byId = React.useMemo(
    () => new Map((employees ?? []).map((e) => [e.id, e])),
    [employees]
  )
  const staff = (employees ?? []).filter((e) => e.role === "employee")
  const tz = settings?.timezone
  const opened = list.rows.find((r) => r.id === openId) ?? null
  const correcting = list.rows.find((r) => r.id === correctId) ?? null

  const reset = (fn: () => void) => { fn(); setPage(0) }

  return (
    <>
      <PageHeader title="Attendance" description="Daily attendance and break records for every employee." />

      <div className="grid gap-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end">
          <FormField label="Employee">
            <NativeSelect aria-label="Employee" value={employeeId} onChange={(e) => reset(() => setEmployeeId(e.target.value))}>
              <option value="">All employees</option>
              {staff.map((e) => (
                <option key={e.id} value={e.id}>{e.full_name}</option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="From">
            <Input type="date" value={from} max={to || undefined} onChange={(e) => reset(() => setFrom(e.target.value))} />
          </FormField>
          <FormField label="To">
            <Input type="date" value={to} min={from || undefined} onChange={(e) => reset(() => setTo(e.target.value))} />
          </FormField>
          <Button variant="outline" onClick={() => reset(() => { setEmployeeId(""); setFrom(""); setTo("") })}>
            Clear filters
          </Button>
        </div>

        {/* Approved leave for the same filters: authorised days, not absences. */}
        <LeaveDaysPanel from={from || undefined} to={to || undefined} employeeId={employeeId || undefined} people={byId} />

        {list.error ? (
          <EmptyState icon={CalendarCheck} title="Could not load attendance" description={list.error}
            action={<Button variant="outline" onClick={list.reload}>Try again</Button>} />
        ) : list.loading ? (
          <LoadingScreen label="Loading attendance…" />
        ) : (
          <>
            <AttendanceTable rows={list.rows} timeZone={tz} employees={byId} onOpen={(r) => setOpenId(r.id)} />
            {list.total > 0 && <Pager page={page} total={list.total} onPage={setPage} />}
          </>
        )}
      </div>

      <AttendanceDetailDialog
        record={opened}
        employee={opened ? byId.get(opened.employee_id) : undefined}
        timeZone={tz}
        people={byId}
        onClose={() => setOpenId(null)}
        onCorrect={(r) => { setOpenId(null); setCorrectId(r.id) }}
      />
      <CorrectionDialog
        record={correcting}
        employee={correcting ? byId.get(correcting.employee_id) : undefined}
        timeZone={tz ?? "UTC"}
        onClose={() => setCorrectId(null)}
        onSaved={(row) => { list.upsert(row); setOpenId(row.id) }}
      />
    </>
  )
}