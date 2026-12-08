import { Badge } from "@/components/ui/badge"
import type { EmployeeStatus } from "@/features/employees/types"

export function StatusBadge({ status }: { status: EmployeeStatus }) {
  return status === "active" ? (
    <Badge variant="success">Active</Badge>
  ) : (
    <Badge variant="secondary">Inactive</Badge>
  )
}