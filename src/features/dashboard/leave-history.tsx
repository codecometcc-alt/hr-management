import * as React from "react"
import { EmptyState } from "@/components/shared/empty-state"
import { LoadingScreen } from "@/components/shared/loading-screen"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/features/auth/auth-context"
import type { Employee } from "@/features/employees/types"
import { LeaveAdminDialog } from "@/features/leaves/admin-dialog"
import { LeaveDetailDialog } from "@/features/leaves/detail-dialog"
import { useLeaveRequests, useLeaveSettings, useLeaveSummary } from "@/features/leaves/hooks"
import { LeaveTable } from "@/features/leaves/leave-table"
import { DEFAULT_WORKING_DAYS } from "@/features/leaves/logic"
import { LeaveSummaryCards } from "@/features/leaves/summary"
import type { LeaveRequest } from "@/features/leaves/types"

const year = new Date().getFullYear()

/** Profile tab: one employee's leave balance and every request. */
export function LeaveHistory({ employee }: { employee: Employee }) {
  const { role } = useAuth()
  const admin = role === "admin"
  const requests = useLeaveRequests(employee.id)
  const summary = useLeaveSummary(employee.id, year)
  const settings = useLeaveSettings()
  const [openId, setOpenId] = React.useState<string | null>(null)
  const [editing, setEditing] = React.useState<LeaveRequest | null>(null)

  const refresh = () => {
    requests.reload()
    summary.reload()
  }
  const opened = (requests.data ?? []).find((r) => r.id === openId) ?? null
  const people = new Map([[employee.id, employee]])

  return (
    <div className="grid gap-4">
      <LeaveSummaryCards summary={summary.data} year={year} />
      {requests.error ? (
        <EmptyState
          title="Could not load leave"
          description={requests.error}
          action={<Button variant="outline" onClick={requests.reload}>Try again</Button>}
        />
      ) : !requests.data ? (
        <LoadingScreen label="Loading leave…" />
      ) : (
        <LeaveTable rows={requests.data} onOpen={(r) => setOpenId(r.id)} emptyText="No leave requests yet." />
      )}

      <LeaveDetailDialog
        request={opened}
        employee={employee}
        admin={admin}
        people={people}
        onClose={() => setOpenId(null)}
        onChanged={refresh}
        onEdit={setEditing}
      />
      {admin && (
        <LeaveAdminDialog
          open={editing !== null}
          onClose={() => setEditing(null)}
          request={editing}
          employees={[employee]}
          workingDays={settings.data?.working_days ?? DEFAULT_WORKING_DAYS}
          onSaved={refresh}
        />
      )}
    </div>
  )
}