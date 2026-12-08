import * as React from "react"
import { KeyRound, Pencil, Power, UserRound } from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import { EmptyState } from "@/components/shared/empty-state"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs"
import { EmployeeAvatar } from "@/features/employees/employee-avatar"
import { EmployeeFormDialog } from "@/features/employees/employee-form-dialog"
import { profileSections } from "@/features/employees/profile-sections"
import { ResetPasswordDialog } from "@/features/employees/reset-password-dialog"
import { StatusBadge } from "@/features/employees/status-badge"
import { StatusDialog } from "@/features/employees/status-dialog"
import type { Employee } from "@/features/employees/types"
import { formatDate } from "@/lib/format"

type Props = {
  employee: Employee
  /** Admin view: shows edit / activate / password actions. */
  canManage?: boolean
  onChange?: (employee: Employee) => void
}

function Detail({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm break-words">{value || "—"}</dd>
    </div>
  )
}

export function EmployeeProfile({ employee, canManage = false, onChange }: Props) {
  const [editing, setEditing] = React.useState(false)
  const [statusTarget, setStatusTarget] = React.useState<Employee | null>(null)
  const [resetting, setResetting] = React.useState(false)
  const isAdminAccount = employee.role === "admin"

  const subtitle = [employee.designation, employee.department].filter(Boolean).join(" · ")

  return (
    <>
      <PageHeader
        title={employee.full_name}
        description={subtitle || undefined}
        actions={
          canManage && (
            <>
              <Button variant="outline" onClick={() => setEditing(true)}>
                <Pencil data-icon="inline-start" /> Edit
              </Button>
              <Button variant="outline" onClick={() => setResetting(true)}>
                <KeyRound data-icon="inline-start" /> Password
              </Button>
              {!isAdminAccount && (
                <Button
                  variant={employee.status === "active" ? "destructive" : "default"}
                  onClick={() => setStatusTarget(employee)}
                >
                  <Power data-icon="inline-start" />
                  {employee.status === "active" ? "Deactivate" : "Activate"}
                </Button>
              )}
            </>
          )
        }
      />

      <Tabs defaultValue="personal">
        <TabsList aria-label="Employee sections">
          <TabsTab value="personal">
            <UserRound aria-hidden /> Personal
          </TabsTab>
          {profileSections.map(({ value, label, icon: Icon }) => (
            <TabsTab key={value} value={value}>
              <Icon aria-hidden /> {label}
            </TabsTab>
          ))}
        </TabsList>

        <TabsPanel value="personal">
          <Card>
            <CardHeader className="flex-row items-center gap-4">
              <EmployeeAvatar employee={employee} size="lg" />
              <div className="flex min-w-0 flex-col gap-1.5">
                <CardTitle className="text-lg">{employee.full_name}</CardTitle>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-muted-foreground">
                    {employee.employee_code}
                  </span>
                  <StatusBadge status={employee.status} />
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Detail label="Employee ID" value={employee.employee_code} />
                <Detail label="Email" value={employee.email} />
                <Detail label="Phone" value={employee.phone} />
                <Detail label="Department" value={employee.department} />
                <Detail label="Designation" value={employee.designation} />
                <Detail label="Joining date" value={formatDate(employee.joining_date)} />
                <Detail
                  label="Employment status"
                  value={employee.status === "active" ? "Active" : "Inactive"}
                />
              </dl>
            </CardContent>
          </Card>
        </TabsPanel>

        {profileSections.map((section) => (
          <TabsPanel key={section.value} value={section.value}>
            {section.render ? (
              section.render(employee)
            ) : (
              <EmptyState
                icon={section.icon}
                title={section.emptyTitle}
                description={section.emptyDescription}
              />
            )}
          </TabsPanel>
        ))}
      </Tabs>

      {canManage && (
        <>
          <EmployeeFormDialog
            open={editing}
            onOpenChange={setEditing}
            employee={employee}
            onSaved={(saved) => onChange?.(saved)}
          />
          <StatusDialog
            employee={statusTarget}
            onClose={() => setStatusTarget(null)}
            onChanged={(saved) => onChange?.(saved)}
          />
          <ResetPasswordDialog employee={employee} open={resetting} onOpenChange={setResetting} />
        </>
      )}
    </>
  )
}