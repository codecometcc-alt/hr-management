import * as React from "react"
import { Plus } from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import { EmptyState } from "@/components/shared/empty-state"
import { LoadingScreen } from "@/components/shared/loading-screen"
import { Button } from "@/components/ui/button"
import { NativeSelect } from "@/components/ui/native-select"
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs"
import { useAuth } from "@/features/auth/auth-context"
import { useEmployees } from "@/features/employees/hooks"
import { LeaveAdminDialog } from "@/features/leaves/admin-dialog"
import { LeaveDetailDialog } from "@/features/leaves/detail-dialog"
import { EntitlementPanel } from "@/features/leaves/entitlement-panel"
import { useLeaveRequests, useLeaveSettings, useLeaveSummary } from "@/features/leaves/hooks"
import { LeaveTable } from "@/features/leaves/leave-table"
import { DEFAULT_WORKING_DAYS, STATUS_LABELS } from "@/features/leaves/logic"
import { LeaveRequestDialog } from "@/features/leaves/request-dialog"
import { LeaveSummaryCards } from "@/features/leaves/summary"
import type { LeaveRequest, LeaveStatus } from "@/features/leaves/types"

const year = new Date().getFullYear()

export function AdminLeavesPage() {
  const { employees } = useEmployees()
  const requests = useLeaveRequests()
  const summary = useLeaveSummary(undefined, year)
  const settings = useLeaveSettings()
  const [status, setStatus] = React.useState<LeaveStatus | "all">("pending")
  const [person, setPerson] = React.useState("")
  const [assigning, setAssigning] = React.useState(false)
  const [openId, setOpenId] = React.useState<string | null>(null)
  const [editing, setEditing] = React.useState<LeaveRequest | null>(null)

  const people = React.useMemo(() => new Map((employees ?? []).map((e) => [e.id, e])), [employees])
  const workingDays = settings.data?.working_days ?? DEFAULT_WORKING_DAYS
  const refresh = () => {
    requests.reload()
    summary.reload()
  }
  const rows = (requests.data ?? []).filter(
    (r) => (status === "all" || r.status === status) && (!person || r.employee_id === person)
  )
  const opened = (requests.data ?? []).find((r) => r.id === openId) ?? null

  return (
    <>
      <PageHeader
        title="Leaves"
        description="Review requests, assign leave and set entitlement."
        actions={
          <Button onClick={() => setAssigning(true)} disabled={!employees}>
            <Plus data-icon="inline-start" /> Assign leave
          </Button>
        }
      />
      <LeaveSummaryCards summary={summary.data} year={year} team />

      <Tabs defaultValue="requests" className="mt-6">
        <TabsList>
          <TabsTab value="requests">Requests</TabsTab>
          <TabsTab value="entitlement">Entitlement</TabsTab>
        </TabsList>
        <TabsPanel value="requests" className="grid gap-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <NativeSelect aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value as LeaveStatus | "all")}>
              <option value="all">All statuses</option>
              {(Object.keys(STATUS_LABELS) as LeaveStatus[]).map((s) => (
                <option key={s} value={s}>{STATUS_LABELS[s]}</option>
              ))}
            </NativeSelect>
            <NativeSelect aria-label="Filter by employee" value={person} onChange={(e) => setPerson(e.target.value)}>
              <option value="">All employees</option>
              {(employees ?? []).filter((e) => e.role === "employee").map((e) => (
                <option key={e.id} value={e.id}>{e.full_name}</option>
              ))}
            </NativeSelect>
          </div>
          {requests.error ? (
            <EmptyState title="Could not load leave requests" description={requests.error} action={<Button variant="outline" onClick={requests.reload}>Try again</Button>} />
          ) : !requests.data ? (
            <LoadingScreen label="Loading leave requests…" />
          ) : (
            <LeaveTable rows={rows} people={people} onOpen={(r) => setOpenId(r.id)} emptyText="No leave requests match." />
          )}
        </TabsPanel>
        <TabsPanel value="entitlement">
          <EntitlementPanel year={year} employees={employees ?? []} onChanged={refresh} />
        </TabsPanel>
      </Tabs>

      <LeaveDetailDialog
        request={opened}
        employee={opened ? people.get(opened.employee_id) : undefined}
        admin
        people={people}
        onClose={() => setOpenId(null)}
        onChanged={refresh}
        onEdit={setEditing}
      />
      <LeaveAdminDialog open={assigning} onClose={() => setAssigning(false)} employees={employees ?? []} workingDays={workingDays} onSaved={refresh} />
      <LeaveAdminDialog open={editing !== null} onClose={() => setEditing(null)} request={editing} employees={employees ?? []} workingDays={workingDays} onSaved={refresh} />
    </>
  )
}

export function EmployeeLeavesPage() {
  const { employee } = useAuth()
  const requests = useLeaveRequests(employee?.id)
  const summary = useLeaveSummary(employee?.id, year)
  const settings = useLeaveSettings()
  const [requesting, setRequesting] = React.useState(false)
  const [openId, setOpenId] = React.useState<string | null>(null)
  if (!employee) return null

  const refresh = () => {
    requests.reload()
    summary.reload()
  }
  const s = summary.data
  const available = s ? Math.max(s.remaining - s.pending_days, 0) : undefined
  const opened = (requests.data ?? []).find((r) => r.id === openId) ?? null

  return (
    <>
      <PageHeader
        title="My Leaves"
        description="Request leave, see its status and your balance."
        actions={
          <Button onClick={() => setRequesting(true)} disabled={!settings.data}>
            <Plus data-icon="inline-start" /> Request leave
          </Button>
        }
      />
      <LeaveSummaryCards summary={s} year={year} />

      <h2 className="mt-8 mb-3 text-base font-semibold">History</h2>
      {requests.error ? (
        <EmptyState title="Could not load your leave" description={requests.error} action={<Button variant="outline" onClick={requests.reload}>Try again</Button>} />
      ) : !requests.data ? (
        <LoadingScreen label="Loading your leave…" />
      ) : (
        <LeaveTable rows={requests.data} onOpen={(r) => setOpenId(r.id)} />
      )}

      <LeaveRequestDialog
        open={requesting}
        onOpenChange={setRequesting}
        workingDays={settings.data?.working_days ?? DEFAULT_WORKING_DAYS}
        available={available}
        onSaved={refresh}
      />
      <LeaveDetailDialog request={opened} admin={false} onClose={() => setOpenId(null)} onChanged={refresh} onEdit={() => undefined} />
    </>
  )
}