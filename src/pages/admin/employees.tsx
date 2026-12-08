import * as React from "react"
import { Link } from "react-router"
import { Eye, MoreHorizontal, Pencil, Plus, Power, Search, Users } from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import { EmptyState } from "@/components/shared/empty-state"
import { LoadingScreen } from "@/components/shared/loading-screen"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { EmployeeAvatar } from "@/features/employees/employee-avatar"
import { EmployeeFormDialog } from "@/features/employees/employee-form-dialog"
import { useEmployees } from "@/features/employees/hooks"
import { StatusBadge } from "@/features/employees/status-badge"
import { StatusDialog } from "@/features/employees/status-dialog"
import type { Employee } from "@/features/employees/types"
import { formatDate } from "@/lib/format"

type Filter = "all" | "active" | "inactive"

export function AdminEmployeesPage() {
  const { employees, error, reload, upsert } = useEmployees()
  const [query, setQuery] = React.useState("")
  const [filter, setFilter] = React.useState<Filter>("all")
  const [adding, setAdding] = React.useState(false)
  const [editTarget, setEditTarget] = React.useState<Employee | null>(null)
  const [statusTarget, setStatusTarget] = React.useState<Employee | null>(null)

  const visible = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    return (employees ?? []).filter((e) => {
      if (filter !== "all" && e.status !== filter) return false
      if (!q) return true
      return [e.full_name, e.email, e.employee_code, e.department, e.designation]
        .join(" ")
        .toLowerCase()
        .includes(q)
    })
  }, [employees, query, filter])

  return (
    <>
      <PageHeader
        title="Employees"
        description="Manage employee profiles and accounts."
        actions={
          <Button onClick={() => setAdding(true)}>
            <Plus data-icon="inline-start" /> Add employee
          </Button>
        }
      />

      {employees === null && !error && <LoadingScreen label="Loading employees…" />}

      {error && (
        <EmptyState
          icon={Users}
          title="Could not load employees"
          description={error}
          action={<Button variant="outline" onClick={reload}>Try again</Button>}
        />
      )}

      {employees !== null && (
        <div className="grid gap-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                aria-label="Search employees"
                placeholder="Search by name, email, ID, department…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="pl-9"
              />
            </div>
            <NativeSelect
              aria-label="Filter by status"
              value={filter}
              onChange={(e) => setFilter(e.target.value as Filter)}
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </NativeSelect>
          </div>

          {visible.length === 0 ? (
            <EmptyState
              icon={Users}
              title={employees.length === 0 ? "No employees yet" : "No matches"}
              description={
                employees.length === 0
                  ? "Add your first employee to get started."
                  : "Try a different search or status filter."
              }
            />
          ) : (
            <Card className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Employee</TableHead>
                    <TableHead>ID</TableHead>
                    <TableHead className="hidden md:table-cell">Department</TableHead>
                    <TableHead className="hidden lg:table-cell">Joined</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-10"><span className="sr-only">Actions</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visible.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell>
                        <Link to={e.id} className="flex items-center gap-3 hover:underline">
                          <EmployeeAvatar employee={e} size="sm" />
                          <span className="flex min-w-0 flex-col">
                            <span className="truncate font-medium">{e.full_name}</span>
                            <span className="truncate text-xs text-muted-foreground">{e.email}</span>
                          </span>
                        </Link>
                      </TableCell>
                      <TableCell className="font-mono text-xs">{e.employee_code}</TableCell>
                      <TableCell className="hidden md:table-cell">
                        {e.department}
                        <span className="block text-xs text-muted-foreground">{e.designation}</span>
                      </TableCell>
                      <TableCell className="hidden lg:table-cell">{formatDate(e.joining_date)}</TableCell>
                      <TableCell><StatusBadge status={e.status} /></TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${e.full_name}`} />}
                          >
                            <MoreHorizontal />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent>
                            <DropdownMenuItem render={<Link to={e.id} />}>
                              <Eye /> View profile
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => setEditTarget(e)}>
                              <Pencil /> Edit
                            </DropdownMenuItem>
                            {e.role !== "admin" && (
                              <DropdownMenuItem onClick={() => setStatusTarget(e)}>
                                <Power /> {e.status === "active" ? "Deactivate" : "Activate"}
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
        </div>
      )}

      <EmployeeFormDialog
        open={adding}
        onOpenChange={setAdding}
        all={employees ?? []}
        onSaved={upsert}
      />
      <EmployeeFormDialog
        open={editTarget !== null}
        onOpenChange={(open) => !open && setEditTarget(null)}
        employee={editTarget}
        all={employees ?? []}
        onSaved={upsert}
      />
      <StatusDialog
        employee={statusTarget}
        onClose={() => setStatusTarget(null)}
        onChanged={upsert}
      />
    </>
  )
}