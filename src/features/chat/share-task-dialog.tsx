import * as React from "react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Tabs, TabsList, TabsTab } from "@/components/ui/tabs"
import { useAuth } from "@/features/auth/auth-context"
import { useEmployees } from "@/features/employees/hooks"
import { PriorityBadge, TaskStatusBadge } from "@/features/tasks/badges"
import { useTasks } from "@/features/tasks/hooks"
import { sortTasks } from "@/features/tasks/logic"
import type { Task } from "@/features/tasks/types"
import { taskOwnerLabel } from "./logic"

type Filter = "all" | "personal" | "assigned"

export function ShareTaskDialog({ onClose, onShare }: { onClose: () => void; onShare: (task: Task) => void }) {
  const { employee, role } = useAuth()
  const isAdmin = role === "admin"
  const me = employee?.id ?? ""
  // Employees can share their own tasks; admins can share any task.
  // The database checks this again, so it cannot be bypassed from the browser.
  const tasks = useTasks(isAdmin ? undefined : me)
  const { employees } = useEmployees()
  const names = new Map(employees?.map((e) => [e.id, e.full_name]))
  const ownerOf = (task: Task) => taskOwnerLabel(task.assignee_id, names.get(task.assignee_id), me)
  const [filter, setFilter] = React.useState<Filter>("all")
  const [search, setSearch] = React.useState("")
  const query = search.trim().toLowerCase()
  const shown = sortTasks(tasks.data ?? []).filter(
    (t) =>
      (isAdmin || t.assignee_id === me) &&
      (filter === "all" || (filter === "personal") === t.is_personal) &&
      `${t.title} ${ownerOf(t)}`.toLowerCase().includes(query)
  )

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Share a task</DialogTitle>
          <DialogDescription>Everyone in this chat will see its title, status, progress and deadline.</DialogDescription>
        </DialogHeader>
        <Tabs value={filter} onValueChange={(value) => setFilter(value as Filter)}>
          <TabsList>
            <TabsTab value="all">All</TabsTab>
            <TabsTab value="personal">Personal</TabsTab>
            <TabsTab value="assigned">Assigned</TabsTab>
          </TabsList>
        </Tabs>
        <Input aria-label="Search tasks" placeholder={isAdmin ? "Search by task or person" : "Search your tasks"} value={search} onChange={(e) => setSearch(e.target.value)} />
        <ul className="max-h-72 space-y-1 overflow-y-auto">
          {shown.map((task) => (
            <li key={task.id}>
              <button type="button" onClick={() => onShare(task)} className="w-full cursor-pointer rounded-md border p-2.5 text-left hover:bg-muted">
                <span className="block truncate font-medium">{task.title}</span>
                <span className="block truncate text-xs text-muted-foreground">{ownerOf(task)}</span>
                <span className="mt-1 flex flex-wrap gap-1.5">
                  <TaskStatusBadge status={task.display_status} />
                  <PriorityBadge priority={task.priority} />
                </span>
              </button>
            </li>
          ))}
          {shown.length === 0 && (
            <li className="p-4 text-center text-muted-foreground">
              {tasks.loading ? "Loading tasks…" : (tasks.error ?? "No tasks to share.")}
            </li>
          )}
        </ul>
      </DialogContent>
    </Dialog>
  )
}